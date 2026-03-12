import { Router } from 'express';
import { getDrafts, getDraftById, updateDraftStatus, insertAnalytics, getStats } from '../db/index.js';

const router = Router();

// GET /api/drafts — list drafts with optional filters
router.get('/', async (req, res) => {
  try {
    const { status, profile_type, platform, limit = 100, offset = 0 } = req.query;
    const drafts = await getDrafts({ status, profile_type, platform, limit: +limit, offset: +offset });
    res.json(drafts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/drafts/stats — aggregate stats
router.get('/stats', async (req, res) => {
  try {
    const stats = await getStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/drafts/:id — single draft
router.get('/:id', async (req, res) => {
  try {
    const draft = await getDraftById(+req.params.id);
    if (!draft) return res.status(404).json({ error: 'Not found' });
    res.json(draft);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/drafts/:id — update status / content / notes
router.patch('/:id', async (req, res) => {
  try {
    const { status, content, editor_notes } = req.body;
    const updated = await updateDraftStatus(+req.params.id, status, { content, editor_notes });
    if (!updated) return res.status(404).json({ error: 'Not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/drafts/:id/analytics — log performance data
router.post('/:id/analytics', async (req, res) => {
  try {
    const { impressions, likes, comments, shares, notes } = req.body;
    const row = await insertAnalytics({ draft_id: +req.params.id, impressions, likes, comments, shares, notes });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
