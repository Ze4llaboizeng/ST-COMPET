-- ST-COMPET local SQLite schema.
-- The server and setup scripts create these tables automatically.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'judge' CHECK (role IN ('admin', 'judge')),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'ทั่วไป',
  project_url TEXT,
  disqualified INTEGER NOT NULL DEFAULT 0 CHECK (disqualified IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS scores (
  username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category_1 INTEGER NOT NULL CHECK (category_1 BETWEEN 0 AND 60),
  category_2 INTEGER NOT NULL CHECK (category_2 BETWEEN 0 AND 60),
  category_3 INTEGER NOT NULL CHECK (category_3 BETWEEN 0 AND 60),
  reason TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
  sub_scores TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (username, project_id)
);

-- Drafts are intentionally isolated from published scores and score history.
CREATE TABLE IF NOT EXISTS score_drafts (
  username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  sub_scores TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (username, project_id)
);

CREATE TABLE IF NOT EXISTS score_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  project_id TEXT NOT NULL,
  category_1 INTEGER NOT NULL CHECK (category_1 BETWEEN 0 AND 60),
  category_2 INTEGER NOT NULL CHECK (category_2 BETWEEN 0 AND 60),
  category_3 INTEGER NOT NULL CHECK (category_3 BETWEEN 0 AND 60),
  reason TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
  sub_scores TEXT,
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_score_history_user_day ON score_history (username, changed_at);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),
  closes_at INTEGER
);
INSERT OR IGNORE INTO settings (id, locked) VALUES (1, 0);

WITH RECURSIVE nums(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM nums WHERE n < 11)
INSERT OR IGNORE INTO projects (id, name, group_name)
  SELECT 'A' || printf('%02d', n), 'ผลงาน ' || n, 'กลุ่มทั่วไป' FROM nums;
