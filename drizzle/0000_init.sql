-- Initial Neon Postgres schema for DSA Atlas

CREATE TABLE IF NOT EXISTS problems (
  id SERIAL PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  topics TEXT[] NOT NULL DEFAULT '{}',
  original_link TEXT NOT NULL,
  is_premium BOOLEAN NOT NULL DEFAULT FALSE,
  catalog_source TEXT NOT NULL DEFAULT 'kamyu104/LeetCode-Solutions (MIT)',
  primary_pattern TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'generating', 'tested', 'needs-review', 'failed')),
  review_reason TEXT,
  confidence_level TEXT CHECK (confidence_level IN ('high', 'uncertain')),
  is_title_guess BOOLEAN NOT NULL DEFAULT FALSE,
  sections_json JSONB,
  python_code TEXT,
  test_code TEXT,
  test_summary JSONB,
  model_used TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_at TIMESTAMPTZ,
  generated_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_problems_status_number ON problems (status, number);
CREATE INDEX IF NOT EXISTS idx_problems_difficulty ON problems (difficulty);
CREATE INDEX IF NOT EXISTS idx_problems_primary_pattern ON problems (primary_pattern);
CREATE INDEX IF NOT EXISTS idx_problems_topics_gin ON problems USING GIN (topics);
CREATE INDEX IF NOT EXISTS idx_problems_number ON problems (number);

CREATE TABLE IF NOT EXISTS generation_runs (
  id SERIAL PRIMARY KEY,
  github_run_id TEXT,
  trigger_type TEXT NOT NULL DEFAULT 'schedule',
  model_used TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'partial', 'stopped_budget', 'failed')),
  batch_size INTEGER NOT NULL DEFAULT 0,
  attempted_count INTEGER NOT NULL DEFAULT 0,
  tested_count INTEGER NOT NULL DEFAULT 0,
  needs_review_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  prompt_tokens BIGINT NOT NULL DEFAULT 0,
  completion_tokens BIGINT NOT NULL DEFAULT 0,
  total_tokens BIGINT NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  billed_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  notes TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_generation_runs_started_at ON generation_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS token_usage_logs (
  id SERIAL PRIMARY KEY,
  run_id INTEGER REFERENCES generation_runs(id) ON DELETE SET NULL,
  problem_number INTEGER,
  problem_slug TEXT,
  provider TEXT NOT NULL DEFAULT 'google-gemini',
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  billed_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  free_tier_mode BOOLEAN NOT NULL DEFAULT TRUE,
  http_status INTEGER,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_token_usage_logs_created_at ON token_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_token_usage_logs_run_id ON token_usage_logs (run_id);

CREATE TABLE IF NOT EXISTS pipeline_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  spend_limit_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  free_tier_only BOOLEAN NOT NULL DEFAULT TRUE,
  daily_request_limit INTEGER NOT NULL DEFAULT 400,
  rpm_limit INTEGER NOT NULL DEFAULT 8,
  catalog_total_count INTEGER NOT NULL DEFAULT 0,
  catalog_source TEXT NOT NULL DEFAULT 'kamyu104/LeetCode-Solutions (MIT)',
  catalog_synced_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO pipeline_settings (id, spend_limit_usd, free_tier_only, daily_request_limit, rpm_limit)
VALUES (1, 0, TRUE, 400, 8)
ON CONFLICT (id) DO NOTHING;
