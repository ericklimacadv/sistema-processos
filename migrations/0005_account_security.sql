ALTER TABLE users ADD COLUMN totp_secret TEXT;
ALTER TABLE users ADD COLUMN totp_pending TEXT;
ALTER TABLE users ADD COLUMN totp_pending_until INTEGER;
ALTER TABLE users ADD COLUMN totp_last INTEGER NOT NULL DEFAULT -1;
CREATE TABLE account_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL REFERENCES users(id),event TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX account_audit_user ON account_audit(user_id,created_at);
