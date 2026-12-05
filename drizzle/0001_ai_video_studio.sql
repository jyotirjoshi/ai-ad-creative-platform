-- Additive migration for an existing InBFF database created by drizzle-kit push.
-- Run with npm run db:ugc-migrate. Existing products, workspaces, and campaigns remain authoritative.
CREATE TABLE IF NOT EXISTS video_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  product_id text NOT NULL, product jsonb NOT NULL,
  provider text NOT NULL DEFAULT 'heygen-avatar-iv+creatomate',
  avatar_id text NOT NULL, avatar jsonb NOT NULL,
  script text NOT NULL, video_type text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  provider_job_id text, render_job_id text, presenter_url text,
  video_url text, thumbnail_url text, storage_key text, thumbnail_key text,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  affiliate_url text,
  request_id uuid NOT NULL UNIQUE, request_hash text NOT NULL,
  approved_at timestamp NOT NULL, rights_confirmed_at timestamp NOT NULL,
  estimated_cost_usd numeric(10,4), duration_seconds numeric(10,2),
  error text, attempts integer NOT NULL DEFAULT 0,
  lease_token uuid, lease_until timestamp,
  next_attempt_at timestamp NOT NULL DEFAULT now(),
  created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now(), completed_at timestamp,
  CONSTRAINT video_format_check CHECK (video_type IN ('product_recommendation','product_showcase','ugc_advertisement')),
  CONSTRAINT video_status_check CHECK (status IN ('queued','submitting_presenter','presenter','submitting_render','rendering','storing','completed','failed','needs_review')),
  CONSTRAINT video_completed_check CHECK (status <> 'completed' OR (storage_key IS NOT NULL AND video_url IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS video_one_active_per_user ON video_generations(user_id)
  WHERE status IN ('queued','submitting_presenter','presenter','submitting_render','rendering','storing','needs_review');
CREATE INDEX IF NOT EXISTS video_history_idx ON video_generations(user_id, workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS video_recovery_idx ON video_generations(status, next_attempt_at);
CREATE TABLE IF NOT EXISTS ai_video_usage (
  key text PRIMARY KEY, count integer NOT NULL DEFAULT 1, expires_at timestamp NOT NULL
);
-- Auth.js expects account type and numeric epoch expiry. Retain the legacy timestamp column.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'oauth';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS expires_at integer;
