ALTER TABLE expenses ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual','csv'));

CREATE TABLE IF NOT EXISTS expense_import_rows (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  expense_id TEXT NOT NULL UNIQUE REFERENCES expenses(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (workspace_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS expense_import_workspace ON expense_import_rows(workspace_id, created_at);
