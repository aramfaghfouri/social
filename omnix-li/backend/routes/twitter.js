import { Router } from 'express';
import {
  getAuthUrl, resolveState, exchangeCode,
  getTwitterUser, saveTokens, getTokenStatuses, revokeToken,
} from '../services/twitterAuth.js';
import { postDraftToTwitter, scheduleDraft } from '../services/twitterPost.js';

const router = Router();

// ── GET /api/twitter/status — token health for all connected accounts ─────────
router.get('/status', async (req, res) => {
  try {
    const statuses = await getTokenStatuses();
    res.json(statuses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/twitter/auth?account=aram — start OAuth 2.0 PKCE flow ───────────
router.get('/auth', (req, res) => {
  const account = req.query.account || 'aram';
  const { url } = getAuthUrl(account);
  res.redirect(url);
});

// ── GET /api/twitter/callback — Twitter redirects here with ?code=...&state= ──
router.get('/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  if (error) {
    return res.send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>❌ Twitter auth failed</h2>
        <p>${error_description || error}</p>
        <a href="/" style="color:#5b6ef5">← Back to dashboard</a>
      </body></html>
    `);
  }

  const pending = resolveState(state);
  if (!pending) {
    return res.status(400).send('Invalid or expired state. Please try again from the dashboard.');
  }

  try {
    const tokens  = await exchangeCode(code, pending.codeVerifier);
    const userRes = await getTwitterUser(tokens.access_token);
    const { id: twitterUserId, username: twitterUsername } = userRes.data;

    await saveTokens({
      accountLabel:    pending.accountLabel,
      twitterUserId,
      twitterUsername,
      accessToken:     tokens.access_token,
      refreshToken:    tokens.refresh_token,
      expiresIn:       tokens.expires_in,
    });

    res.send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>✅ Twitter connected!</h2>
        <p>Account <strong>${pending.accountLabel}</strong> (@${twitterUsername}) is now connected.</p>
        <p>You can close this tab and return to the dashboard.</p>
        <script>setTimeout(() => window.close(), 2000);</script>
      </body></html>
    `);
  } catch (err) {
    console.error('[twitter] Callback error:', err.message);
    res.status(500).send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f1117;color:#e2e4f0">
        <h2>❌ Error</h2><p>${err.message}</p>
        <a href="/" style="color:#5b6ef5">← Back to dashboard</a>
      </body></html>
    `);
  }
});

// ── DELETE /api/twitter/disconnect/:account ───────────────────────────────────
router.delete('/disconnect/:account', async (req, res) => {
  try {
    await revokeToken(req.params.account);
    res.json({ message: `Disconnected account: ${req.params.account}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/twitter/post/:draftId — post immediately ───────────────────────
router.post('/post/:draftId', async (req, res) => {
  try {
    const result = await postDraftToTwitter(+req.params.draftId);
    res.json({ success: true, postUrl: result.postUrl, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/twitter/schedule/:draftId — schedule a draft ───────────────────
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
