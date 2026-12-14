ALTER TABLE private_documents ADD COLUMN object_key TEXT;
ALTER TABLE private_documents ADD COLUMN sha256 TEXT;
CREATE UNIQUE INDEX documents_object_key ON private_documents(object_key) WHERE object_key IS NOT NULL;
