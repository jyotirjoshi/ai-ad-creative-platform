-- Initial migration for AI Ad Creative Platform
-- Run: npx drizzle-kit push

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ─── Enums ──────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "plan" AS ENUM ('free', 'starter', 'pro', 'scale');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "credit_txn_type" AS ENUM ('debit', 'credit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ad_format" AS ENUM ('meme', 'tweet', 'notes_app', 'billboard', 'chalkboard', 'podcast', 'ugc_video', 'static_image', 'custom');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ad_status" AS ENUM ('draft', 'generating', 'ready', 'approved', 'rejected', 'scheduled', 'published', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "campaign_status" AS ENUM ('draft', 'approved', 'generating', 'partial', 'complete', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "asset_type" AS ENUM ('static_ad', 'ugc_video', 'creator_sheet', 'remix');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "learning_source" AS ENUM ('rejection', 'result', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ─── Tables ─────────────────────────────────────────────
-- All tables are created by drizzle-kit push from the schema.
-- This file is a reference for the initial state.

-- users, accounts, sessions — created by Drizzle adapter
-- workspaces, workspace_members
-- credit_transactions
-- brand_profiles
-- ad_radar_items, ad_radar_tags
-- audience_research, personas, audience_gaps
-- campaigns, campaign_concepts
-- format_templates
-- generated_assets
-- ai_creators
-- approval_queue_items
-- calendar_events
-- meta_launches
-- ad_results
-- learnings
-- chat_sessions

-- ─── Indexes ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ad_radar_workspace ON ad_radar_items (workspace_id);
CREATE INDEX IF NOT EXISTS idx_ad_radar_winner ON ad_radar_items (is_likely_winner) WHERE is_likely_winner = true;
CREATE INDEX IF NOT EXISTS idx_brand_profiles_workspace ON brand_profiles (workspace_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_workspace ON campaigns (workspace_id);
CREATE INDEX IF NOT EXISTS idx_generated_assets_workspace ON generated_assets (workspace_id);
CREATE INDEX IF NOT EXISTS idx_generated_assets_status ON generated_assets (status);
CREATE INDEX IF NOT EXISTS idx_learnings_workspace ON learnings (workspace_id);
CREATE INDEX IF NOT EXISTS idx_personas_research ON personas (research_id);
CREATE INDEX IF NOT EXISTS idx_credit_txn_user ON credit_transactions (user_id);

-- ─── Vector Indexes ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ad_radar_embedding ON ad_radar_items USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX IF NOT EXISTS idx_learnings_embedding ON learnings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX IF NOT EXISTS idx_personas_embedding ON personas USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
