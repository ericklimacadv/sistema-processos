ALTER TABLE users ADD COLUMN global_admin INTEGER NOT NULL DEFAULT 0 CHECK(global_admin IN (0,1));
ALTER TABLE users ADD COLUMN financial_access INTEGER NOT NULL DEFAULT 0 CHECK(financial_access IN (0,1));
