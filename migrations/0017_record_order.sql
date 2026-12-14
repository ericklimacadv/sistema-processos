-- Preserve array order for compatibility with existing lists and backups.
ALTER TABLE workspace_records ADD COLUMN ordinal INTEGER NOT NULL DEFAULT 0;
DROP TRIGGER sync_workspace_records;
DROP TRIGGER insert_workspace_records;
DROP VIEW workspace_record_source;
CREATE VIEW workspace_record_source AS
 SELECT w.office_id,w.revision,k.key collection,json_extract(r.value,'$.id') record_id,json(r.value) payload,CAST(r.key AS INTEGER) ordinal
 FROM workspaces w JOIN json_each(w.payload) k JOIN json_each(k.value) r
 WHERE k.key IN ('cases','folders','tags','activities')
 UNION ALL
 SELECT w.office_id,w.revision,'module:'||m.key,json_extract(r.value,'$.id'),json(r.value),CAST(r.key AS INTEGER)
 FROM workspaces w JOIN json_each(w.payload,'$.modules') m JOIN json_each(m.value,'$.rows') r;
UPDATE workspace_records SET ordinal=(SELECT s.ordinal FROM workspace_record_source s WHERE s.office_id=workspace_records.office_id AND s.collection=workspace_records.collection AND s.record_id=workspace_records.record_id);
CREATE TRIGGER sync_workspace_records AFTER UPDATE OF payload ON workspaces
BEGIN
 DELETE FROM workspace_records WHERE office_id=NEW.office_id AND NOT EXISTS(
 SELECT 1 FROM workspace_record_source s WHERE s.office_id=NEW.office_id AND s.collection=workspace_records.collection AND s.record_id=workspace_records.record_id);
 INSERT INTO workspace_records(office_id,collection,record_id,payload,changed_revision,ordinal)
 SELECT office_id,collection,record_id,payload,revision,ordinal FROM workspace_record_source WHERE office_id=NEW.office_id
 ON CONFLICT(office_id,collection,record_id) DO UPDATE SET payload=excluded.payload,ordinal=excluded.ordinal,
 changed_revision=CASE WHEN workspace_records.payload<>excluded.payload THEN excluded.changed_revision ELSE workspace_records.changed_revision END
 WHERE workspace_records.payload<>excluded.payload OR workspace_records.ordinal<>excluded.ordinal;
END;
CREATE TRIGGER insert_workspace_records AFTER INSERT ON workspaces
BEGIN
 INSERT INTO workspace_records(office_id,collection,record_id,payload,changed_revision,ordinal) SELECT office_id,collection,record_id,payload,revision,ordinal FROM workspace_record_source WHERE office_id=NEW.office_id;
END;
CREATE INDEX workspace_records_order ON workspace_records(office_id,collection,ordinal,record_id);
