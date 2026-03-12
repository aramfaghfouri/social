import { Router } from 'express';
import {
  getAuthUrl, resolveState, exchangeCode,
  getMemberProfile, saveTokens, getTokenStatuses, revokeToken,
} from '../services/linkedinAuth.js';
import { postDraftToLinkedIn, scheduleDraft } from '../services/linkedinPost.js';

const router = Router();

// ── GET /api/linkedin/status — token health for all connected accounts ─────────
router.get('/status', async (req, res) => {
  try {
    const statuses = await getTokenStatuses();
    res.json(statuses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/linkedin/auth?account=aram — start OAuth flow ────────────────────
// Open this URL in the browser (not via fetch).
// account: 'aram' | 'aidin'
router.get('/auth', (req, res) => {
  const account = req.query.account || 'aram';
  const { url } = getAuthUrl(account);
  res.redirect(url);
});

// ── GET /api/linkedin/callback — LinkedIn redirects here with ?code=...&state= ─
router.get('/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  if (error) {
    return res.send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>❌ LinkedIn auth failed</h2>
        <p>${error_description || error}</p>
        <a href="/" style="color:#5b6ef5">← Back to dashboard</a>
      </body></html>
    `);
  }

  const accountLabel = resolveState(state);
  if (!accountLabel) {
    return res.status(400).send('Invalid or expired state. Please try again from the dashboard.');
  }

  try {
    // Exchange code for tokens
    const tokens = await exchangeCode(code, accountLabel);

    // For company account, token has no openid/profile scope — skip profile fetch
    let personId   = null;
    let personName = accountLabel === 'company' ? 'Company Page' : null;
    if (accountLabel !== 'company') {
      const profile = await getMemberProfile(tokens.access_token);
      personId   = profile.sub;
      personName = profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim();
    }

    // Persist
    console.log(`[linkedin] Saving token for "${accountLabel}" expires_in=${tokens.expires_in} has_refresh=${!!tokens.refresh_token}`);
    await saveTokens({
      accountLabel,
      personId,
      personName,
      accessToken:       tokens.access_token,
      refreshToken:      tokens.refresh_token,
      expiresIn:         tokens.expires_in,
      refreshExpiresIn:  tokens.refresh_token_expires_in,
    });
    console.log(`[linkedin] Token saved for "${accountLabel}"`);

    res.send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>✅ LinkedIn connected!</h2>
        <p>Account <strong>${accountLabel}</strong> (${personName}) is now connected.</p>
        <p>You can close this tab and return to the dashboard.</p>
        <script>setTimeout(() => window.close(), 2000);</script>
      </body></html>
    `);
  } catch (err) {
    console.error('[linkedin] Callback error:', err.message);
    res.status(500).send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>❌ Error</h2><p>${err.message}</p>
        <a href="/" style="color:#5b6ef5">← Back to dashboard</a>
      </body></html>
    `);
  }
});

// ── DELETE /api/linkedin/disconnect/:account — remove stored token ─────────────
router.delete('/disconnect/:account', async (req, res) => {
  try {
    await revokeToken(req.params.account);
    res.json({ message: `Disconnected account: ${req.params.account}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/linkedin/post/:draftId — post a draft immediately ────────────────
router.post('/post/:draftId', async (req, res) => {
  console.log('[linkedin] POST /post/:draftId', req.params.draftId);
  try {
    const result = await postDraftToLinkedIn(+req.params.draftId);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[linkedin] Post error:', err);
    res.status(500).json({ error: err.message || String(err) });
  }
});

// ── POST /api/linkedin/schedule/:draftId — schedule a draft ───────────────────
// Body: { scheduledFor: ISO datetime string }
router.post('/schedule/:draftId', async (req, res) => {
  try {
    const { scheduledFor } = req.body;
    if (!scheduledFor) return res.status(400).json({ error: 'scheduledFor is required' });
    await scheduleDraft(+req.params.draftId, scheduledFor);
    res.json({ success: true, scheduledFor });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
