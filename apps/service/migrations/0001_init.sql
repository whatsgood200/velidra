-- Every table is keyed by the Jira site (cloud_id) taken from the verified
-- Forge Invocation Token, so one site can never read another's rows.

CREATE TABLE targets (
  cloud_id TEXT NOT NULL,
  project_key TEXT NOT NULL,
  is_demo INTEGER NOT NULL,
  base_url TEXT NOT NULL,
  smoke_path TEXT NOT NULL,
  verification_token TEXT NOT NULL,
  verified_host TEXT,
  fix_deployed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (cloud_id, project_key)
);

CREATE TABLE runs (
  cloud_id TEXT NOT NULL,
  issue_key TEXT NOT NULL,
  project_key TEXT NOT NULL,
  issue_summary TEXT NOT NULL,
  verdict TEXT,
  fingerprint_hash TEXT,
  ran_at TEXT NOT NULL,
  record TEXT NOT NULL,
  PRIMARY KEY (cloud_id, issue_key)
);
CREATE INDEX runs_by_fingerprint ON runs (cloud_id, project_key, fingerprint_hash);
CREATE INDEX runs_by_project ON runs (cloud_id, project_key);

CREATE TABLE tasks (
  cloud_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (cloud_id, account_id, id)
);

-- Per-site daily replay counter (abuse cap).
CREATE TABLE usage (
  cloud_id TEXT NOT NULL,
  day TEXT NOT NULL,
  runs INTEGER NOT NULL,
  PRIMARY KEY (cloud_id, day)
);
