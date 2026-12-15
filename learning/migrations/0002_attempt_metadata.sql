-- Andrix Learning: metadata for category and review attempts.
-- Additive migration: preserves all existing attempt and answer rows.
-- Apply to the existing Cloudflare D1 database before deploying the Worker
-- version that reads/writes these columns.

ALTER TABLE attempts ADD COLUMN category_id TEXT;
ALTER TABLE attempts ADD COLUMN source TEXT NOT NULL DEFAULT 'full';
ALTER TABLE attempts ADD COLUMN parent_attempt_id TEXT;

CREATE INDEX IF NOT EXISTS idx_attempts_parent
  ON attempts(parent_attempt_id);

CREATE INDEX IF NOT EXISTS idx_attempts_category
  ON attempts(student_id, paragraph_id, category_id, completed_at);
