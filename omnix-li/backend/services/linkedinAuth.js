import { query } from '../db/index.js';
import dotenv from 'dotenv';
dotenv.config();

const LI_AUTH_URL  = 'https://www.linkedin.com/oauth/v2/authorization';
const LI_TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
const LI_API_BASE  = 'https://api.linkedin.com';

const SCOPES_PERSONAL = [
  'openid',                // identity after login
  'profile',               // name, photo
  'email',                 // email address
  'w_member_social',       // post as personal profile
  'w_organization_social', // post as company page
].join(' ');

const SCOPES_ORG = [
  'w_organization_social', // post as company page
].join(' ');

function getScopes(accountLabel) {
  return accountLabel === 'company' ? SCOPES_ORG : SCOPES_PERSONAL;
}

function getCredentials(accountLabel) {
  if (accountLabel === 'company') {
    return {
      clientId:     process.env.LI_CLIENT_ID_ORG,
      clientSecret: process.env.LI_PRIMARY_CLIENT_SECRET_ORG,
    };
  }
  return {
    clientId:     process.env.LI_CLIENT_ID,
    clientSecret: process.env.LI_PRIMARY_CLIENT_SECRET,
  };
}

// In-memory state store for CSRF protection (state param → account label)
const pendingStates = new Map();

function getRedirectUri() {
  return `http://localhost:${process.env.PORT || 3000}/api/linkedin/callback`;
}

// ── Build authorization URL ────────────────────────────────────────────────────
export function getAuthUrl(accountLabel) {
  const state = `${accountLabel}:${Math.random().toString(36).slice(2)}`;
  pendingStates.set(state, accountLabel);
  // Clean up after 10 min
  setTimeout(() => pendingStates.delete(state), 10 * 60 * 1000);

  const { clientId } = getCredentials(accountLabel);
  const params = new URLSearchParams({
    response_type: 'code',
    client_id:     clientId,
    redirect_uri:  getRedirectUri(),
    state,
    scope:         getScopes(accountLabel),
  });

  return { url: `${LI_AUTH_URL}?${params}`, state };
}

export function resolveState(state) {
  return pendingStates.get(state) || null;
}

// ── Exchange code for tokens ───────────────────────────────────────────────────
export async function exchangeCode(code, accountLabel = 'aram') {
  const { clientId, clientSecret } = getCredentials(accountLabel);
  const params = new URLSearchParams({
    grant_type:    'authorization_code',
    code,
    redirect_uri:  getRedirectUri(),
    client_id:     clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(LI_TOKEN_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    params,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed (${res.status}): ${text}`);
  }
  return res.json();
}

// ── Get member profile (name + LinkedIn sub/ID) ────────────────────────────────
export async function getMemberProfile(accessToken) {
  const res = await fetch(`${LI_API_BASE}/v2/userinfo`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Profile fetch failed (${res.status}): ${await res.text()}`);
  return res.json();
  // returns { sub, name, given_name, family_name, email, ... }
}

// ── Persist tokens ─────────────────────────────────────────────────────────────
export async function saveTokens({ accountLabel, personId, personName, accessToken, refreshToken, expiresIn, refreshExpiresIn }) {
  const expiresAt        = new Date(Date.now() + expiresIn * 1000);
  const refreshExpiresAt = refreshExpiresIn
    ? new Date(Date.now() + refreshExpiresIn * 1000)
    : new Date(Date.now() + 365 * 24 * 3600 * 1000);

  await query(
    `INSERT INTO li_tokens
       (account_label, account_type, person_id, person_name, access_token, refresh_token, expires_at, refresh_expires_at, scopes)
     VALUES ($1, 'personal', $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (account_label) DO UPDATE SET
       person_id          = EXCLUDED.person_id,
       person_name        = EXCLUDED.person_name,
       access_token       = EXCLUDED.access_token,
       refresh_token      = EXCLUDED.refresh_token,
       expires_at         = EXCLUDED.expires_at,
       refresh_expires_at = EXCLUDED.refresh_expires_at,
       scopes             = EXCLUDED.scopes,
       updated_at         = NOW()`,
    [accountLabel, personId, personName, accessToken, refreshToken, expiresAt, refreshExpiresAt, getScopes(accountLabel)]
  );
}

// ── Auto-refresh access token ──────────────────────────────────────────────────
async function refreshToken(row) {
  if (!row.refresh_token) throw new Error(`No refresh token for ${row.account_label}`);

  const { clientId, clientSecret } = getCredentials(row.account_label);
  const params = new URLSearchParams({
    grant_type:    'refresh_token',
    refresh_token: row.refresh_token,
    client_id:     clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(LI_TOKEN_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    params,
  });

  if (!res.ok) throw new Error(`Token refresh failed (${res.status}): ${await res.text()}`);
  const data = await res.json();

  const expiresAt = new Date(Date.now() + data.expires_in * 1000);
  await query(
    `UPDATE li_tokens SET access_token = $1, expires_at = $2, updated_at = NOW()
     WHERE account_label = $3`,
    [data.access_token, expiresAt, row.account_label]
  );

  console.log(`[linkedin] Refreshed token for ${row.account_label}, expires ${expiresAt.toISOString()}`);
  return data.access_token;
}

// ── Get a valid access token for an account (auto-refreshes) ──────────────────
export async function getValidToken(accountLabel) {
  const res = await query('SELECT * FROM li_tokens WHERE account_label = $1', [accountLabel]);
  const row = res.rows[0];
  if (!row) {
    console.warn(`[linkedin] No token row found for "${accountLabel}"`);
    return null;
  }
  console.log(`[linkedin] Token found for "${accountLabel}" expires_at=${row.expires_at} has_token=${!!row.access_token}`);

  const msUntilExpiry = new Date(row.expires_at) - Date.now();

  // Refresh if expires within 24 hours
  if (msUntilExpiry < 24 * 3600 * 1000) {
    try {
      return await refreshToken(row);
    } catch (err) {
      console.error(`[linkedin] Token refresh failed for ${row.account_label}:`, err.message);
      return null;
    }
  }

  return row.access_token;
}

// ── Get token status for all accounts ─────────────────────────────────────────
export async function getTokenStatuses() {
  const res = await query(
    `SELECT account_label, person_id, person_name, expires_at, refresh_expires_at, updated_at
     FROM li_tokens ORDER BY account_label`
  );
  return res.rows.map(r => ({
    account:              r.account_label,
    person_name:          r.person_name,
    expires_at:           r.expires_at,
    expires_in_days:      Math.floor((new Date(r.expires_at) - Date.now()) / 86400000),
    is_expired:           new Date(r.expires_at) < new Date(),
    refresh_expired:      r.refresh_expires_at && new Date(r.refresh_expires_at) < new Date(),
    last_updated:         r.updated_at,
  }));
}

// ── Revoke / disconnect an account ────────────────────────────────────────────
export async function revokeToken(accountLabel) {
  await query('DELETE FROM li_tokens WHERE account_label = $1', [accountLabel]);
}
