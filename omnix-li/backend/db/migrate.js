/**
 * Runs on every server startup.
 * Applies any schema additions that are not in the original docker-init schema.sql
 * (which only runs once on first container creation).
 */
import { query } from './index.js';

export async function runMigrations() {
  console.log('[db] Running migrations...');

  await query(`
    CREATE TABLE IF NOT EXISTS li_tokens (
      id                   SERIAL PRIMARY KEY,
      account_label        VARCHAR(50)  NOT NULL UNIQUE,
      account_type         VARCHAR(20)  NOT NULL,
      person_id            VARCHAR(100),
      person_name          VARCHAR(200),
      access_token         TEXT         NOT NULL,
      refresh_token        TEXT,
      expires_at           TIMESTAMPTZ  NOT NULL,
      refresh_expires_at   TIMESTAMPTZ,
      scopes               TEXT,
      created_at           TIMESTAMPTZ  DEFAULT NOW(),
      updated_at           TIMESTAMPTZ  DEFAULT NOW()
    )
  `);

  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS li_post_id  TEXT`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS li_post_url TEXT`);

  // ── News deduplication ────────────────────────────────────────────────────
  await query(`ALTER TABLE news_items ADD COLUMN IF NOT EXISTS title_fingerprint TEXT`);
  await query(`CREATE INDEX IF NOT EXISTS idx_news_fingerprint ON news_items(title_fingerprint)`);

  // ── Multi-platform additions ───────────────────────────────────────────────
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS platform         VARCHAR(20) NOT NULL DEFAULT 'linkedin'`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS thread_tweets    TEXT[]`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS source_draft_id  INTEGER REFERENCES content_drafts(id) ON DELETE SET NULL`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS tw_post_id       TEXT`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS tw_post_url      TEXT`);
  await query(`ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS ig_post_url      TEXT`);

  await query(`
    CREATE TABLE IF NOT EXISTS tw_tokens (
      id                  SERIAL PRIMARY KEY,
      account_label       VARCHAR(50)  NOT NULL UNIQUE,
      twitter_user_id     VARCHAR(50),
      twitter_username    VARCHAR(100),
      access_token        TEXT         NOT NULL,
      refresh_token       TEXT,
      expires_at          TIMESTAMPTZ,
      scopes              TEXT,
      created_at          TIMESTAMPTZ  DEFAULT NOW(),
      updated_at          TIMESTAMPTZ  DEFAULT NOW()
    )
  `);

  console.log('[db] Migrations complete.');
}
