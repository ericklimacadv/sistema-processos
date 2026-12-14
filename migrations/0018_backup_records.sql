-- Individual backup records; legacy payload retained during transition.
CREATE TABLE workspace_backup_records(
 backup_id TEXT NOT NULL REFERENCES workspace_backups(id) ON DELETE CASCADE,
 collection TEXT NOT NULL, record_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 PRIMARY KEY(backup_id,collection,record_id)
);
ALTER TABLE workspace_backups ADD COLUMN record_count INTEGER NOT NULL DEFAULT 0;
CREATE VIEW workspace_backup_record_source AS
 SELECT b.id backup_id,k.key collection,json_extract(r.value,'$.id') record_id,CAST(r.key AS INTEGER) ordinal,json(r.value) payload
 FROM workspace_backups b JOIN json_each(b.payload) k JOIN json_each(k.value) r
 WHERE k.key IN ('cases','folders','tags','activities')
 UNION ALL
 SELECT b.id,'module:'||m.key,json_extract(r.value,'$.id'),CAST(r.key AS INTEGER),json(r.value)
 FROM workspace_backups b JOIN json_each(b.payload,'$.modules') m JOIN json_each(m.value,'$.rows') r;
INSERT INTO workspace_backup_records SELECT * FROM workspace_backup_record_source;
UPDATE workspace_backups SET record_count=(SELECT count(*) FROM workspace_backup_records r WHERE r.backup_id=workspace_backups.id);
CREATE TRIGGER backup_record_copy AFTER INSERT ON workspace_backups
BEGIN
 INSERT INTO workspace_backup_records SELECT * FROM workspace_backup_record_source WHERE backup_id=NEW.id;
 UPDATE workspace_backups SET record_count=(SELECT count(*) FROM workspace_backup_records WHERE backup_id=NEW.id) WHERE id=NEW.id;
END;
DROP TRIGGER backup_before_restore;
CREATE TRIGGER backup_before_restore BEFORE UPDATE OF restore_marker ON workspaces
WHEN NEW.restore_marker IS NOT OLD.restore_marker
BEGIN
 INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind)
 VALUES(NEW.restore_marker,OLD.office_id,OLD.revision,OLD.payload,NEW.updated_by,NEW.updated_at,'before_restore');
END;
