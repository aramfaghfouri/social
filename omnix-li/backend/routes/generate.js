import { Router } from 'express';
import { PILLARS, FORMATS } from '../config/pillars.js';
import { generateDailyBatch, generateOnDemand, regenerateDraft } from '../services/contentGenerator.js';

const router = Router();

// GET /api/generate/options — return available pillars and formats
router.get('/options', (req, res) => {
  res.json({
    pillars: Object.entries(PILLARS).map(([key, p]) => ({
      key,
      label:       p.label,
      description: p.description,
      platforms:   p.platforms || ['linkedin'],
    })),
    formats: Object.entries(FORMATS).map(([key, f]) => ({
      key,
      label:    f.label,
      platform: f.platform || 'linkedin',
    })),
  });
});

// POST /api/generate/batch — trigger a full daily batch
router.post('/batch', async (req, res) => {
  res.json({ message: 'Batch generation started. Check Telegram or refresh the dashboard.' });

  setImmediate(async () => {
    try {
      const result = await generateDailyBatch('manual');
      console.log(`[generate route] Batch: ${result.generated} drafts`);
    } catch (err) {
      console.error('[generate route] Batch error:', err.message);
    }
  });
});

// POST /api/generate/single — generate one specific post
router.post('/single', async (req, res) => {
  try {
    const { pillarKey, formatKey, profileType, platform = 'linkedin', extraContext, newsItemId } = req.body;

    if (!pillarKey || !formatKey || !profileType) {
      return res.status(400).json({ error: 'pillarKey, formatKey, and profileType are required' });
    }
    if (!PILLARS[pillarKey]) return res.status(400).json({ error: `Unknown pillar: ${pillarKey}` });
    if (!FORMATS[formatKey]) return res.status(400).json({ error: `Unknown format: ${formatKey}` });

    res.json({ message: 'Generating... check Telegram or the dashboard shortly.' });

    setImmediate(async () => {
      try {
        await generateOnDemand({ pillarKey, formatKey, profileType, platform, extraContext, newsItemId });
      } catch (err) {
        console.error('[generate route] Single gen error:', err.message);
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/generate/regenerate/:id — regenerate an existing draft
router.post('/regenerate/:id', async (req, res) => {
  try {
    const { editorNotes } = req.body;
    res.json({ message: 'Regenerating...' });

    setImmediate(async () => {
      try {
        await regenerateDraft(+req.params.id, editorNotes || 'Rewrite with a fresh angle.');
      } catch (err) {
        console.error('[generate route] Regen error:', err.message);
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
