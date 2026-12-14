-- Transitional individual record storage. Existing snapshot remains authoritative
-- until reads, backups and ACL projections have been migrated and homologated.
CREATE TABLE workspace_records (
 office_id TEXT NOT NULL REFERENCES offices(id), collection TEXT NOT NULL,
 record_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
 changed_revision INTEGER NOT NULL,
 PRIMARY KEY(office_id,collection,record_id)
);
CREATE VIEW workspace_record_source AS
 SELECT w.office_id,w.revision,k.key collection,json_extract(r.value,'$.id') record_id,json(r.value) payload
 FROM workspaces w JOIN json_each(w.payload) k JOIN json_each(k.value) r
 WHERE k.key IN ('cases','folders','tags','activities')
 UNION ALL
 SELECT w.office_id,w.revision,'module:'||m.key,json_extract(r.value,'$.id'),json(r.value)
 FROM workspaces w JOIN json_each(w.payload,'$.modules') m JOIN json_each(m.value,'$.rows') r;
INSERT INTO workspace_records SELECT office_id,collection,record_id,payload,revision FROM workspace_record_source;
CREATE TRIGGER sync_workspace_records AFTER UPDATE OF payload ON workspaces
BEGIN
 DELETE FROM workspace_records WHERE office_id=NEW.office_id AND NOT EXISTS(
 SELECT 1 FROM workspace_record_source s WHERE s.office_id=NEW.office_id AND s.collection=workspace_records.collection AND s.record_id=workspace_records.record_id);
 INSERT INTO workspace_records(office_id,collection,record_id,payload,changed_revision)
 SELECT office_id,collection,record_id,payload,revision FROM workspace_record_source WHERE office_id=NEW.office_id
 ON CONFLICT(office_id,collection,record_id) DO UPDATE SET payload=excluded.payload,changed_revision=excluded.changed_revision
 WHERE workspace_records.payload<>excluded.payload;
END;
CREATE TRIGGER insert_workspace_records AFTER INSERT ON workspaces
BEGIN
 INSERT INTO workspace_records SELECT office_id,collection,record_id,payload,revision FROM workspace_record_source WHERE office_id=NEW.office_id;
END;
