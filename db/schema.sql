-- Run this in your PostgreSQL database once.
CREATE TABLE IF NOT EXISTS users (
  discord_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT 'Judge',
  role TEXT NOT NULL DEFAULT 'judge' CHECK (role IN ('admin', 'judge')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'ทั่วไป',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS scores (
  discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category_1 INTEGER NOT NULL CHECK (category_1 BETWEEN 0 AND 60),
  category_2 INTEGER NOT NULL CHECK (category_2 BETWEEN 0 AND 60),
  category_3 INTEGER NOT NULL CHECK (category_3 BETWEEN 0 AND 60),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (discord_id, project_id)
);
CREATE TABLE IF NOT EXISTS score_history (
  id BIGSERIAL PRIMARY KEY,
  discord_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  category_1 INTEGER NOT NULL,
  category_2 INTEGER NOT NULL,
  category_3 INTEGER NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  locked BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS reminder_runs (
  reminder_date DATE PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Optional example projects: replace names and group labels in the Admin page.
INSERT INTO projects (id, name, group_name)
SELECT 'A' || lpad(n::text, 2, '0'), 'ผลงาน ' || n, 'กลุ่มทั่วไป'
FROM generate_series(1, 11) AS n
ON CONFLICT DO NOTHING;