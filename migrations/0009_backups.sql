CREATE TABLE workspace_backups(
 id TEXT PRIMARY KEY,
 office_id TEXT NOT NULL REFERENCES offices(id),
 revision INTEGER NOT NULL,
 payload TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('manual','before_restore'))
);
CREATE INDEX backups_office ON workspace_backups(office_id,created_at DESC);
ALTER TABLE workspaces ADD COLUMN restore_marker TEXT;
CREATE TRIGGER backup_before_restore BEFORE UPDATE OF restore_marker ON workspaces
WHEN NEW.restore_marker IS NOT OLD.restore_marker
BEGIN
 INSERT INTO workspace_backups VALUES(NEW.restore_marker,OLD.office_id,OLD.revision,OLD.payload,NEW.updated_by,NEW.updated_at,'before_restore');
END;
CREATE TRIGGER backup_audit AFTER INSERT ON workspace_backups
BEGIN
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 VALUES(NEW.office_id,NEW.created_by,NEW.revision,NEW.created_at,'create','Backup',NEW.id,'');
END;
