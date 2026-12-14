ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1));
CREATE TABLE workspaces (
 office_id TEXT PRIMARY KEY REFERENCES offices(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL DEFAULT 0,
 payload TEXT NOT NULL DEFAULT '{}',
 updated_by TEXT REFERENCES users(id),
 updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE workspace_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 office_id TEXT NOT NULL REFERENCES offices(id),
 user_id TEXT NOT NULL REFERENCES users(id),
 revision INTEGER NOT NULL,
 changed_at INTEGER NOT NULL,
 UNIQUE(office_id,revision)
);
CREATE TRIGGER workspace_audit_update AFTER UPDATE ON workspaces
WHEN NEW.revision > OLD.revision
BEGIN
 INSERT INTO workspace_audit(office_id,user_id,revision,changed_at)
 VALUES(NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at);
END;
