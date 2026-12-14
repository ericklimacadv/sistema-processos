-- Record commits replace the snapshot as the write source.
DROP TRIGGER project_legal_records;
DROP TRIGGER sync_workspace_records;
DROP TRIGGER record_audit_update;
DROP TRIGGER prevent_case_with_documents_delete;
DROP TRIGGER backup_before_restore;
CREATE TRIGGER project_legal_records AFTER UPDATE OF revision ON workspaces
WHEN NEW.revision>OLD.revision

BEGIN
 DELETE FROM legal_activities WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_tags WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_members WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_entry_values WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_entries WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_values WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_parties WHERE office_id=NEW.office_id;
 DELETE FROM legal_cases WHERE office_id=NEW.office_id;
 DELETE FROM legal_folders WHERE office_id=NEW.office_id;
 DELETE FROM legal_tags WHERE office_id=NEW.office_id;
 INSERT INTO legal_folders SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.document') FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='folders');
 INSERT INTO legal_tags SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name') FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='tags');
 INSERT INTO legal_cases SELECT NEW.office_id,json_extract(c.value,'$.id'),f.id,json_extract(c.value,'$.title'),json_extract(c.value,'$.number'),json_extract(c.value,'$.status'),json_extract(c.value,'$.access')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c LEFT JOIN legal_folders f ON f.office_id=NEW.office_id AND f.id=json_extract(c.value,'$.folderId');
 INSERT INTO legal_case_tags SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),t.id
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.tagIds') j JOIN legal_tags t ON t.office_id=NEW.office_id AND t.id=j.value;
 INSERT INTO legal_case_members SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),j.value FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.allowedUsers') j;
 INSERT INTO legal_activities SELECT NEW.office_id,json_extract(a.value,'$.id'),c.id,json_extract(a.value,'$.kind'),json_extract(a.value,'$.title'),json_extract(a.value,'$.date')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='activities') a LEFT JOIN legal_cases c ON c.office_id=NEW.office_id AND c.id=json_extract(a.value,'$.related');
 DELETE FROM legal_contacts WHERE office_id=NEW.office_id;
 DELETE FROM legal_finance WHERE office_id=NEW.office_id;
 INSERT INTO legal_contacts SELECT NEW.office_id,json_extract(j.value,'$.id'),COALESCE(json_extract(j.value,'$.values[0]'),''),COALESCE(json_extract(j.value,'$.values[1]'),''),COALESCE(json_extract(j.value,'$.values[2]'),''),COALESCE(json_extract(j.value,'$.values[3]'),''),COALESCE(json_extract(j.value,'$.values[4]'),''),COALESCE(json_extract(j.value,'$.values[5]'),''),COALESCE(json_extract(j.value,'$.values[6]'),'')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='module:Clientes') j;
 INSERT INTO legal_finance SELECT NEW.office_id,json_extract(j.value,'$.id'),COALESCE(json_extract(j.value,'$.values[0]'),''),COALESCE(json_extract(j.value,'$.values[1]'),''),COALESCE(json_extract(j.value,'$.values[2]'),''),COALESCE(json_extract(j.value,'$.values[3]'),''),COALESCE(json_extract(j.value,'$.values[4]'),'')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='module:Financeiro') j;
 INSERT INTO legal_case_parties SELECT NEW.office_id,json_extract(c.value,'$.id'),'client',p.key,json_extract(p.value,'$.name'),json_extract(p.value,'$.qualification'),json_extract(p.value,'$.document')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.parties') p;
 INSERT INTO legal_case_parties SELECT NEW.office_id,json_extract(c.value,'$.id'),'other',p.key,json_extract(p.value,'$.name'),json_extract(p.value,'$.qualification'),json_extract(p.value,'$.document')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.others') p;
 INSERT INTO legal_case_entries SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(e.value,'$.id'),json_extract(e.value,'$.kind'),json_extract(e.value,'$.title'),json_extract(e.value,'$.date'),json_extract(e.value,'$.notes'),json_extract(e.value,'$.status'),
 CASE WHEN json_extract(e.value,'$.kind') IN ('Honorários','Despesas','Valores','Timesheet') OR json_extract(e.value,'$.status') IN ('Pago','Recebido','Faturado','A pagar','A receber') THEN 1 ELSE 0 END
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.entries') e;
 INSERT INTO legal_case_entry_values SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(e.value,'$.id'),json_extract(e.value,'$.amount'),json_extract(e.value,'$.corrected'),json_extract(e.value,'$.provision'),json_extract(e.value,'$.correctedProvision'),json_extract(e.value,'$.minutes')
 FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c JOIN json_each(c.value,'$.entries') e;
 INSERT INTO legal_case_values SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(c.value,'$.claimValue'),json_extract(c.value,'$.awardValue') FROM (SELECT payload value FROM workspace_records WHERE office_id=NEW.office_id AND collection='cases') c;
END;

CREATE TABLE workspace_commits(
 id TEXT PRIMARY KEY,office_id TEXT NOT NULL REFERENCES offices(id),
 expected_revision INTEGER NOT NULL,actor TEXT NOT NULL REFERENCES users(id),
 changed_at INTEGER NOT NULL,restore_id TEXT,changes TEXT NOT NULL CHECK(json_valid(changes))
);
CREATE TRIGGER apply_workspace_commit AFTER INSERT ON workspace_commits
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspaces WHERE office_id=NEW.office_id AND revision=NEW.expected_revision)
 THEN RAISE(ABORT,'revision conflict') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.changes) c JOIN private_documents d
 ON d.office_id=NEW.office_id AND d.case_id=json_extract(c.value,'$.id')
 WHERE json_extract(c.value,'$.collection')='cases' AND json_extract(c.value,'$.operation')='delete' AND d.deleted_at IS NULL)
 THEN RAISE(ABORT,'case has documents') END;
 INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind)
 SELECT NEW.restore_id,NEW.office_id,NEW.expected_revision,'{}',NEW.actor,NEW.changed_at,'before_restore' WHERE NEW.restore_id IS NOT NULL;
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.actor,NEW.expected_revision+1,NEW.changed_at,
 CASE WHEN json_extract(c.value,'$.operation')='delete' THEN 'delete'
 WHEN r.record_id IS NULL THEN 'create' ELSE 'update' END,
 CASE json_extract(c.value,'$.collection') WHEN 'cases' THEN 'Processo' WHEN 'folders' THEN 'Pasta' WHEN 'tags' THEN 'Etiqueta' WHEN 'activities' THEN 'Atividade' ELSE substr(json_extract(c.value,'$.collection'),8) END,
 json_extract(c.value,'$.id'),''
 FROM json_each(NEW.changes) c LEFT JOIN workspace_records r ON r.office_id=NEW.office_id AND r.collection=json_extract(c.value,'$.collection') AND r.record_id=json_extract(c.value,'$.id');
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.actor,NEW.expected_revision+1,NEW.changed_at,operation,'Registro do processo',rid,parent FROM (
 WITH old_entries AS MATERIALIZED (
 SELECT json_extract(c.value,'$.id') parent,json_extract(e.value,'$.id') rid,e.value data
 FROM json_each(NEW.changes) c CROSS JOIN workspace_records r ON r.office_id=NEW.office_id AND r.collection='cases' AND r.record_id=json_extract(c.value,'$.id') JOIN json_each(r.payload,'$.entries') e WHERE json_extract(c.value,'$.collection')='cases'
 ), new_entries AS MATERIALIZED (
 SELECT json_extract(c.value,'$.id') parent,json_extract(e.value,'$.id') rid,e.value data
 FROM json_each(NEW.changes) c JOIN json_each(c.value,'$.record.entries') e WHERE json_extract(c.value,'$.collection')='cases'
 )
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END operation,a.rid,a.parent FROM new_entries a LEFT JOIN old_entries b ON a.parent=b.parent AND a.rid=b.rid WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL SELECT 'delete',b.rid,b.parent FROM old_entries b LEFT JOIN new_entries a ON a.parent=b.parent AND a.rid=b.rid WHERE a.rid IS NULL
 );
 DELETE FROM workspace_records WHERE office_id=NEW.office_id AND (collection,record_id) IN (SELECT json_extract(c.value,'$.collection'),json_extract(c.value,'$.id') FROM json_each(NEW.changes) c WHERE json_extract(c.value,'$.operation')='delete');
 INSERT INTO workspace_records(office_id,collection,record_id,payload,changed_revision,ordinal)
 SELECT NEW.office_id,json_extract(c.value,'$.collection'),json_extract(c.value,'$.id'),json(json_extract(c.value,'$.record')),NEW.expected_revision+1,
 COALESCE((SELECT ordinal FROM workspace_records r WHERE r.office_id=NEW.office_id AND r.collection=json_extract(c.value,'$.collection') AND r.record_id=json_extract(c.value,'$.id')),
 (SELECT COALESCE(MAX(ordinal),-1)+1 FROM workspace_records r WHERE r.office_id=NEW.office_id AND r.collection=json_extract(c.value,'$.collection'))+CAST(c.key AS INTEGER))
 FROM json_each(NEW.changes) c WHERE json_extract(c.value,'$.operation')='upsert'
 ON CONFLICT(office_id,collection,record_id) DO UPDATE SET payload=excluded.payload,changed_revision=excluded.changed_revision;
 UPDATE workspaces SET revision=revision+1,updated_by=NEW.actor,updated_at=NEW.changed_at WHERE office_id=NEW.office_id;
 DELETE FROM workspace_commits WHERE id=NEW.id;
END;
-- New backups copy live records rather than the superseded snapshot.
DROP TRIGGER backup_record_copy;
CREATE TRIGGER backup_record_copy AFTER INSERT ON workspace_backups
BEGIN
 INSERT INTO workspace_backup_records SELECT NEW.id,collection,record_id,ordinal,payload FROM workspace_records WHERE office_id=NEW.office_id;
 UPDATE workspace_backups SET record_count=(SELECT count(*) FROM workspace_backup_records WHERE backup_id=NEW.id) WHERE id=NEW.id;
END;

UPDATE workspaces SET payload='{}';
