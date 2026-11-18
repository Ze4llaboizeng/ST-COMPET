-- Clean install: run once in a NEW PostgreSQL database.
-- For previously provisioned Discord schema, back up first and migrate manually.
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'judge' CHECK (role IN ('admin', 'judge')),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'ทั่วไป',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS scores (
  username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category_1 INTEGER NOT NULL CHECK (category_1 BETWEEN 0 AND 60),
  category_2 INTEGER NOT NULL CHECK (category_2 BETWEEN 0 AND 60),
  category_3 INTEGER NOT NULL CHECK (category_3 BETWEEN 0 AND 60),
  reason TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (username, project_id)
);
CREATE TABLE IF NOT EXISTS score_history (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  project_id TEXT NOT NULL,
  category_1 INTEGER NOT NULL CHECK (category_1 BETWEEN 0 AND 60),
  category_2 INTEGER NOT NULL CHECK (category_2 BETWEEN 0 AND 60),
  category_3 INTEGER NOT NULL CHECK (category_3 BETWEEN 0 AND 60),
  reason TEXT NOT NULL DEFAULT '',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_score_history_user_day ON score_history (username, changed_at);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  locked BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;
INSERT INTO projects (id, name, group_name)
SELECT 'A' || lpad(n::text, 2, '0'), 'ผลงาน ' || n, 'กลุ่มทั่วไป'
FROM generate_series(1, 11) AS n
ON CONFLICT DO NOTHING;
