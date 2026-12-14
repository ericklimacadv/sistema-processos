-- Restore from backup rows without serializing the entire difference as one parameter.
CREATE TABLE workspace_restore_commits(
 id TEXT PRIMARY KEY,office_id TEXT NOT NULL REFERENCES offices(id),
 source_id TEXT NOT NULL REFERENCES workspace_backups(id),
 expected_revision INTEGER NOT NULL,actor TEXT NOT NULL REFERENCES users(id),changed_at INTEGER NOT NULL
);
CREATE TRIGGER apply_workspace_restore AFTER INSERT ON workspace_restore_commits
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspaces WHERE office_id=NEW.office_id AND revision=NEW.expected_revision)
 THEN RAISE(ABORT,'revision conflict') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspace_backups b WHERE b.id=NEW.source_id AND b.office_id=NEW.office_id
 AND b.record_count=(SELECT count(*) FROM workspace_backup_records WHERE backup_id=b.id))
 THEN RAISE(ABORT,'backup incomplete') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM workspace_backup_records r JOIN json_each(r.payload,'$.allowedUsers') j
 WHERE r.backup_id=NEW.source_id AND r.collection='cases' AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.office_id=NEW.office_id AND m.user_id=j.value))
 THEN RAISE(ABORT,'backup permissions outdated') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM private_documents d WHERE d.office_id=NEW.office_id AND d.deleted_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM workspace_backup_records r WHERE r.backup_id=NEW.source_id AND r.collection='cases' AND r.record_id=d.case_id))
 THEN RAISE(ABORT,'case has documents') END;
 INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind)
 VALUES(NEW.id,NEW.office_id,NEW.expected_revision,'{}',NEW.actor,NEW.changed_at,'before_restore');
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.actor,NEW.expected_revision+1,NEW.changed_at,operation,
 CASE collection WHEN 'cases' THEN 'Processo' WHEN 'folders' THEN 'Pasta' WHEN 'tags' THEN 'Etiqueta' WHEN 'activities' THEN 'Atividade' ELSE substr(collection,8) END,
 record_id,'' FROM (
 SELECT CASE WHEN old.record_id IS NULL THEN 'create' ELSE 'update' END operation,b.collection,b.record_id
 FROM workspace_backup_records b LEFT JOIN workspace_records old ON old.office_id=NEW.office_id AND old.collection=b.collection AND old.record_id=b.record_id
 WHERE b.backup_id=NEW.source_id AND (old.record_id IS NULL OR old.payload<>b.payload)
 UNION ALL
 SELECT 'delete',old.collection,old.record_id FROM workspace_records old LEFT JOIN workspace_backup_records b
 ON b.backup_id=NEW.source_id AND b.collection=old.collection AND b.record_id=old.record_id
 WHERE old.office_id=NEW.office_id AND b.record_id IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.actor,NEW.expected_revision+1,NEW.changed_at,operation,'Registro do processo',rid,parent FROM (
 WITH old_entries AS MATERIALIZED (
 SELECT r.record_id parent,json_extract(e.value,'$.id') rid,e.value data
 FROM workspace_records r JOIN json_each(r.payload,'$.entries') e WHERE r.office_id=NEW.office_id AND r.collection='cases'
 ), new_entries AS MATERIALIZED (
 SELECT r.record_id parent,json_extract(e.value,'$.id') rid,e.value data
 FROM workspace_backup_records r JOIN json_each(r.payload,'$.entries') e WHERE r.backup_id=NEW.source_id AND r.collection='cases'
 )
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END operation,a.rid,a.parent FROM new_entries a LEFT JOIN old_entries b ON a.parent=b.parent AND a.rid=b.rid WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL SELECT 'delete',b.rid,b.parent FROM old_entries b LEFT JOIN new_entries a ON a.parent=b.parent AND a.rid=b.rid WHERE a.rid IS NULL
 );
 DELETE FROM workspace_records WHERE office_id=NEW.office_id AND NOT EXISTS(
 SELECT 1 FROM workspace_backup_records b WHERE b.backup_id=NEW.source_id AND b.collection=workspace_records.collection AND b.record_id=workspace_records.record_id);
 INSERT INTO workspace_records(office_id,collection,record_id,payload,changed_revision,ordinal)
 SELECT NEW.office_id,collection,record_id,payload,NEW.expected_revision+1,ordinal
 FROM workspace_backup_records WHERE backup_id=NEW.source_id
 ON CONFLICT(office_id,collection,record_id) DO UPDATE SET payload=excluded.payload,ordinal=excluded.ordinal,
 changed_revision=CASE WHEN workspace_records.payload<>excluded.payload THEN excluded.changed_revision ELSE workspace_records.changed_revision END
 WHERE workspace_records.payload<>excluded.payload OR workspace_records.ordinal<>excluded.ordinal;
 UPDATE workspaces SET revision=revision+1,updated_by=NEW.actor,updated_at=NEW.changed_at WHERE office_id=NEW.office_id;
 DELETE FROM workspace_restore_commits WHERE id=NEW.id;
END;
