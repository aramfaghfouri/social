-- Omnix LinkedIn Growth System — Database Schema

CREATE TABLE IF NOT EXISTS news_items (
  id            SERIAL PRIMARY KEY,
  source_name   VARCHAR(100) NOT NULL,
  category      VARCHAR(50)  NOT NULL,
  title         TEXT         NOT NULL,
  url           TEXT         NOT NULL UNIQUE,
  summary       TEXT,
  published_at  TIMESTAMPTZ,
  ingested_at   TIMESTAMPTZ  DEFAULT NOW(),
  relevance_score SMALLINT   DEFAULT 0,  -- 0-10, set by Claude during ingestion
  used_in_post  BOOLEAN      DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS content_drafts (
  id              SERIAL PRIMARY KEY,
  profile_type    VARCHAR(20)  NOT NULL CHECK (profile_type IN ('personal', 'company')),
  pillar          VARCHAR(50)  NOT NULL,
  format          VARCHAR(50)  NOT NULL,
  content         TEXT         NOT NULL,
  hashtags        TEXT[]       DEFAULT '{}',
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'posted', 'regenerate_requested')),
  news_item_id    INTEGER      REFERENCES news_items(id) ON DELETE SET NULL,
  generation_prompt TEXT,
  editor_notes    TEXT,
  telegram_message_id BIGINT,
  created_at      TIMESTAMPTZ  DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  DEFAULT NOW(),
  approved_at     TIMESTAMPTZ,
  posted_at       TIMESTAMPTZ,
  scheduled_for   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS generation_batches (
  id              SERIAL PRIMARY KEY,
  triggered_by    VARCHAR(20)  NOT NULL CHECK (triggered_by IN ('cron', 'manual')),
  started_at      TIMESTAMPTZ  DEFAULT NOW(),
  completed_at    TIMESTAMPTZ,
  drafts_generated INTEGER     DEFAULT 0,
  status          VARCHAR(20)  NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running', 'completed', 'failed'))
);

CREATE TABLE IF NOT EXISTS post_analytics (
  id          SERIAL PRIMARY KEY,
  draft_id    INTEGER     REFERENCES content_drafts(id) ON DELETE CASCADE,
  impressions INTEGER     DEFAULT 0,
  likes       INTEGER     DEFAULT 0,
  comments    INTEGER     DEFAULT 0,
  shares      INTEGER     DEFAULT 0,
  notes       TEXT,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS li_tokens (
  id                   SERIAL PRIMARY KEY,
  account_label        VARCHAR(50)  NOT NULL UNIQUE, -- 'aram', 'aidin'
  account_type         VARCHAR(20)  NOT NULL CHECK (account_type IN ('personal', 'company')),
  person_id            VARCHAR(100),                 -- LinkedIn member ID (sub from userinfo)
  person_name          VARCHAR(200),
  access_token         TEXT         NOT NULL,
  refresh_token        TEXT,
  expires_at           TIMESTAMPTZ  NOT NULL,
  refresh_expires_at   TIMESTAMPTZ,
  scopes               TEXT,
  created_at           TIMESTAMPTZ  DEFAULT NOW(),
  updated_at           TIMESTAMPTZ  DEFAULT NOW()
);

-- Also track LinkedIn post IDs so we can link back to them
ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS li_post_id TEXT;
ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS li_post_url TEXT;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_drafts_status ON content_drafts(status);
CREATE INDEX IF NOT EXISTS idx_drafts_profile ON content_drafts(profile_type);
CREATE INDEX IF NOT EXISTS idx_drafts_created ON content_drafts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_ingested ON news_items(ingested_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_used ON news_items(used_in_post);

-- Auto-update updated_at on content_drafts
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_updated_at ON content_drafts;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON content_drafts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
