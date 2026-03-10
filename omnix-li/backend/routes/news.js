import { Router } from 'express';
import { query } from '../db/index.js';
import { ingestAllFeeds, ingestCategory } from '../services/newsIngestion.js';

const router = Router();

// GET /api/news — list recent news items
router.get('/', async (req, res) => {
  try {
    const { category, unused, limit = 50, offset = 0 } = req.query;
    const conditions = ['1=1'];
    const params = [];
    let i = 1;

    if (category) { conditions.push(`category = $${i++}`); params.push(category); }
    if (unused === 'true') { conditions.push(`used_in_post = FALSE`); }
    conditions.push(`relevance_score >= 5`);

    params.push(+limit, +offset);
    const res2 = await query(
      `SELECT * FROM news_items WHERE ${conditions.join(' AND ')}
       ORDER BY ingested_at DESC LIMIT $${i++} OFFSET $${i++}`,
      params
    );
    res.json(res2.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/news/ingest — trigger manual ingestion
router.post('/ingest', async (req, res) => {
  const { category } = req.body;
  res.json({ message: 'Ingestion started' });

  // Run async after response
  setImmediate(async () => {
    try {
      if (category) {
        await ingestCategory(category);
      } else {
        await ingestAllFeeds();
      }
    } catch (err) {
      console.error('[news route] Ingestion error:', err.message);
    }
  });
});

export default router;
