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

  console.log('[db] Migrations complete.');
}
