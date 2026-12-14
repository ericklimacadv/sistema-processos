ALTER TABLE private_documents ADD COLUMN restored_by TEXT REFERENCES users(id);
ALTER TABLE private_documents ADD COLUMN restored_at INTEGER;
CREATE TRIGGER document_audit_restore AFTER UPDATE OF deleted_at ON private_documents
WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 VALUES(NEW.office_id,NEW.restored_by,0,NEW.restored_at,'update','Arquivo restaurado',NEW.id,NEW.case_id);
END;
