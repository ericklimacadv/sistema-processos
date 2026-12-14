ALTER TABLE private_documents ADD COLUMN scan_status TEXT NOT NULL DEFAULT 'pending' CHECK(scan_status IN ('pending','clean','blocked'));
ALTER TABLE private_documents ADD COLUMN scanned_at INTEGER;
