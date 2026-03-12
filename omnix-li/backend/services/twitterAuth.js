import { createHash, randomBytes } from 'crypto';
import { query } from '../db/index.js';
import dotenv from 'dotenv';
dotenv.config();

const TW_AUTH_URL  = 'https://twitter.com/i/oauth2/authorize';
const TW_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token';
const SCOPES       = 'tweet.read tweet.write users.read';

// In-memory PKCE state store: state → { accountLabel, codeVerifier }
const pendingStates = new Map();

function getRedirectUri() {
  return `http://localhost:${process.env.PORT || 3000}/api/twitter/callback`;
}

function base64url(buffer) {
  return buffer.toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

// ── Build OAuth 2.0 PKCE authorization URL ────────────────────────────────────
export function getAuthUrl(accountLabel) {
  const codeVerifier  = base64url(randomBytes(32));
  const codeChallenge = base64url(createHash('sha256').update(codeVerifier).digest());
  const state         = `${accountLabel}:${randomBytes(8).toString('hex')}`;

  pendingStates.set(state, { accountLabel, codeVerifier });
  setTimeout(() => pendingStates.delete(state), 10 * 60 * 1000);

  const params = new URLSearchParams({
    response_type:         'code',
    client_id:             process.env.TW_CLIENT_ID,
    redirect_uri:          getRedirectUri(),
    scope:                 SCOPES,
    state,
    code_challenge:        codeChallenge,
    code_challenge_method: 'S256',
  });

  return { url: `${TW_AUTH_URL}?${params}`, state };
}

export function resolveState(state) {
  return pendingStates.get(state) || null;
}

// ── Exchange authorization code for tokens ────────────────────────────────────
export async function exchangeCode(code, codeVerifier) {
  const params = new URLSearchParams({
    grant_type:    'authorization_code',
    code,
    redirect_uri:  getRedirectUri(),
    code_verifier: codeVerifier,
  });

  const credentials = Buffer.from(
    `${process.env.TW_CLIENT_ID}:${process.env.TW_CLIENT_SECRET}`
  ).toString('base64');

  const res = await fetch(TW_TOKEN_URL, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/x-www-form-urlencoded',
      'Authorization': `Basic ${credentials}`,
    },
    body: params,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Twitter token exchange failed (${res.status}): ${text}`);
  }
  return res.json();
}

// ── Get authenticated user info ───────────────────────────────────────────────
export async function getTwitterUser(accessToken) {
  const res = await fetch('https://api.twitter.com/2/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Twitter user fetch failed (${res.status}): ${await res.text()}`);
  return res.json();
  // returns { data: { id, name, username } }
}

// ── Persist tokens ────────────────────────────────────────────────────────────
export async function saveTokens({ accountLabel, twitterUserId, twitterUsername, accessToken, refreshToken, expiresIn }) {
  const expiresAt = expiresIn ? new Date(Date.now() + expiresIn * 1000) : null;

  await query(
    `INSERT INTO tw_tokens
       (account_label, twitter_user_id, twitter_username, access_token, refresh_token, expires_at, scopes)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (account_label) DO UPDATE SET
       twitter_user_id  = EXCLUDED.twitter_user_id,
       twitter_username = EXCLUDED.twitter_username,
       access_token     = EXCLUDED.access_token,
       refresh_token    = EXCLUDED.refresh_token,
       expires_at       = EXCLUDED.expires_at,
       scopes           = EXCLUDED.scopes,
       updated_at       = NOW()`,
    [accountLabel, twitterUserId, twitterUsername, accessToken, refreshToken ?? null, expiresAt, SCOPES]
  );
}

// ── Auto-refresh access token ─────────────────────────────────────────────────
async function refreshAccessToken(row) {
  if (!row.refresh_token) throw new Error(`No refresh token for ${row.account_label}`);

  const params = new URLSearchParams({
    grant_type:    'refresh_token',
    refresh_token: row.refresh_token,
  });

  const credentials = Buffer.from(
    `${process.env.TW_CLIENT_ID}:${process.env.TW_CLIENT_SECRET}`
  ).toString('base64');

  const res = await fetch(TW_TOKEN_URL, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/x-www-form-urlencoded',
      'Authorization': `Basic ${credentials}`,
    },
    body: params,
  });

  if (!res.ok) throw new Error(`Twitter token refresh failed (${res.status}): ${await res.text()}`);
  const data = await res.json();

  const expiresAt = data.expires_in ? new Date(Date.now() + data.expires_in * 1000) : null;
  await query(
    `UPDATE tw_tokens
     SET access_token = $1, refresh_token = $2, expires_at = $3, updated_at = NOW()
     WHERE account_label = $4`,
    [data.access_token, data.refresh_token || row.refresh_token, expiresAt, row.account_label]
  );

  console.log(`[twitter] Refreshed token for ${row.account_label}`);
  return data.access_token;
}

// ── Get valid access token (auto-refreshes within 1h of expiry) ───────────────
export async function getValidToken(accountLabel) {
  const res = await query('SELECT * FROM tw_tokens WHERE account_label = $1', [accountLabel]);
  const row = res.rows[0];
  if (!row) return null;

  if (!row.expires_at) return row.access_token;

  const msUntilExpiry = new Date(row.expires_at) - Date.now();
  if (msUntilExpiry > 3600 * 1000) return row.access_token;

  try {
    return await refreshAccessToken(row);
  } catch (err) {
    console.error(`[twitter] Token refresh failed for ${row.account_label}:`, err.message);
    return null;
  }
}

// ── Get token status for all accounts ────────────────────────────────────────
export async function getTokenStatuses() {
  const res = await query(
    `SELECT account_label, twitter_user_id, twitter_username, expires_at, updated_at
     FROM tw_tokens ORDER BY account_label`
  );
  return res.rows.map(r => ({
    account:         r.account_label,
    username:        r.twitter_username,
    expires_at:      r.expires_at,
    expires_in_days: r.expires_at ? Math.floor((new Date(r.expires_at) - Date.now()) / 86400000) : null,
    is_expired:      r.expires_at ? new Date(r.expires_at) < new Date() : false,
    last_updated:    r.updated_at,
  }));
}

// ── Revoke / disconnect an account ───────────────────────────────────────────
export async function revokeToken(accountLabel) {
  await query('DELETE FROM tw_tokens WHERE account_label = $1', [accountLabel]);
}
