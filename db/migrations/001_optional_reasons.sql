-- Run on existing ST-COMPET PostgreSQL databases after a backup.
-- Safe for repeated runs; preserves previously entered scores and history.
BEGIN;
ALTER TABLE scores ADD COLUMN IF NOT EXISTS reason TEXT NOT NULL DEFAULT '';
ALTER TABLE score_history ADD COLUMN IF NOT EXISTS reason TEXT NOT NULL DEFAULT '';
COMMIT;
