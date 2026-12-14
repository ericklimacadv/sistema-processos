CREATE TABLE private_documents (
 id TEXT NOT NULL,
 office_id TEXT NOT NULL REFERENCES offices(id),
 case_id TEXT NOT NULL,
 name TEXT NOT NULL,
 size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 524288),
 content TEXT NOT NULL CHECK(length(content)<=699052),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at INTEGER NOT NULL,
 deleted_by TEXT REFERENCES users(id),
 deleted_at INTEGER,
 PRIMARY KEY(office_id,id)
);
CREATE INDEX private_documents_case ON private_documents(office_id,case_id,deleted_at);
CREATE TRIGGER document_audit_create AFTER INSERT ON private_documents BEGIN
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 VALUES(NEW.office_id,NEW.created_by,0,NEW.created_at,'create','Arquivo',NEW.id,NEW.case_id);
END;
CREATE TRIGGER document_audit_delete AFTER UPDATE OF deleted_at ON private_documents
WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL BEGIN
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 VALUES(NEW.office_id,NEW.deleted_by,0,NEW.deleted_at,'delete','Arquivo',NEW.id,NEW.case_id);
END;
CREATE TRIGGER prevent_case_with_documents_delete BEFORE UPDATE OF payload ON workspaces
WHEN EXISTS(SELECT 1 FROM private_documents d WHERE d.office_id=OLD.office_id AND d.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM json_each(NEW.payload,'$.cases') c WHERE json_extract(c.value,'$.id')=d.case_id))
BEGIN SELECT RAISE(ABORT,'case has documents'); END;
