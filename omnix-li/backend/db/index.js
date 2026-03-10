import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected DB pool error:', err.message);
});

export const query = (text, params) => pool.query(text, params);

// ─── News Items ──────────────────────────────────────────────────────────────

export async function insertNewsItem(item) {
  const { source_name, category, title, url, summary, published_at, relevance_score } = item;
  const res = await query(
    `INSERT INTO news_items (source_name, category, title, url, summary, published_at, relevance_score)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (url) DO NOTHING
     RETURNING id`,
    [source_name, category, title, url, summary, published_at, relevance_score ?? 0]
  );
  return res.rows[0] ?? null;
}

export async function getRecentNews({ limit = 50, unused = false } = {}) {
  const usedFilter = unused ? 'AND used_in_post = FALSE' : '';
  const res = await query(
    `SELECT * FROM news_items
     WHERE relevance_score >= 5 ${usedFilter}
     ORDER BY ingested_at DESC
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}

export async function markNewsUsed(id) {
  await query('UPDATE news_items SET used_in_post = TRUE WHERE id = $1', [id]);
}

// ─── Drafts ───────────────────────────────────────────────────────────────────

export async function insertDraft(draft) {
  const { profile_type, pillar, format, content, hashtags, news_item_id, generation_prompt, scheduled_for } = draft;
  const res = await query(
    `INSERT INTO content_drafts
       (profile_type, pillar, format, content, hashtags, news_item_id, generation_prompt, scheduled_for)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [profile_type, pillar, format, content, hashtags ?? [], news_item_id ?? null, generation_prompt ?? null, scheduled_for ?? null]
  );
  return res.rows[0];
}

export async function getDrafts({ status, profile_type, limit = 100, offset = 0 } = {}) {
  const conditions = [];
  const params = [];
  let i = 1;

  if (status) { conditions.push(`d.status = $${i++}`); params.push(status); }
  if (profile_type) { conditions.push(`d.profile_type = $${i++}`); params.push(profile_type); }

  params.push(limit, offset);
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const res = await query(
    `SELECT d.*, n.title AS news_title, n.url AS news_url, n.source_name
     FROM content_drafts d
     LEFT JOIN news_items n ON d.news_item_id = n.id
     ${where}
     ORDER BY d.created_at DESC
     LIMIT $${i++} OFFSET $${i++}`,
    params
  );
  return res.rows;
}

export async function getDraftById(id) {
  const res = await query(
    `SELECT d.*, n.title AS news_title, n.url AS news_url
     FROM content_drafts d
     LEFT JOIN news_items n ON d.news_item_id = n.id
     WHERE d.id = $1`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function updateDraftStatus(id, status, extra = {}) {
  const fields = ['status = $2'];
  const params = [id, status];
  let i = 3;

  if (status === 'approved') { fields.push(`approved_at = $${i++}`); params.push(new Date()); }
  if (status === 'posted')   { fields.push(`posted_at = $${i++}`);   params.push(new Date()); }
  if (extra.editor_notes !== undefined) { fields.push(`editor_notes = $${i++}`); params.push(extra.editor_notes); }
  if (extra.content !== undefined)      { fields.push(`content = $${i++}`);       params.push(extra.content); }
  if (extra.telegram_message_id !== undefined) { fields.push(`telegram_message_id = $${i++}`); params.push(extra.telegram_message_id); }

  const res = await query(
    `UPDATE content_drafts SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    params
  );
  return res.rows[0] ?? null;
}

export async function getDraftByTelegramMessageId(msgId) {
  const res = await query(
    'SELECT * FROM content_drafts WHERE telegram_message_id = $1',
    [msgId]
  );
  return res.rows[0] ?? null;
}

// ─── Analytics ────────────────────────────────────────────────────────────────

export async function insertAnalytics(data) {
  const { draft_id, impressions, likes, comments, shares, notes } = data;
  const res = await query(
    `INSERT INTO post_analytics (draft_id, impressions, likes, comments, shares, notes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [draft_id, impressions ?? 0, likes ?? 0, comments ?? 0, shares ?? 0, notes ?? null]
  );
  return res.rows[0];
}

export async function getStats() {
  const res = await query(`
    SELECT
      COUNT(*) FILTER (WHERE status = 'pending')  AS pending,
      COUNT(*) FILTER (WHERE status = 'approved') AS approved,
      COUNT(*) FILTER (WHERE status = 'posted')   AS posted,
      COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
      COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days') AS last_7_days
    FROM content_drafts
  `);
  const news = await query('SELECT COUNT(*) AS total FROM news_items');
  return { drafts: res.rows[0], news: news.rows[0] };
}

// ─── Batches ──────────────────────────────────────────────────────────────────

export async function createBatch(triggered_by) {
  const res = await query(
    'INSERT INTO generation_batches (triggered_by) VALUES ($1) RETURNING *',
    [triggered_by]
  );
  return res.rows[0];
}

export async function completeBatch(id, drafts_generated, failed = false) {
  await query(
    `UPDATE generation_batches
     SET status = $2, completed_at = NOW(), drafts_generated = $3
     WHERE id = $1`,
    [id, failed ? 'failed' : 'completed', drafts_generated]
  );
}

export default pool;
