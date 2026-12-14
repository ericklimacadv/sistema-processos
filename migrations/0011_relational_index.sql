-- Transactional relational projection; original workspace remains authoritative during transition.
CREATE TABLE legal_folders (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, name TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY(office_id,id)
);
CREATE TABLE legal_tags (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, name TEXT NOT NULL,
 PRIMARY KEY(office_id,id)
);
CREATE TABLE legal_cases (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, folder_id TEXT, title TEXT NOT NULL,
 number TEXT NOT NULL, status TEXT NOT NULL, access TEXT NOT NULL,
 PRIMARY KEY(office_id,id),
 FOREIGN KEY(office_id,folder_id) REFERENCES legal_folders(office_id,id)
);
CREATE TABLE legal_case_tags (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, tag_id TEXT NOT NULL,
 PRIMARY KEY(office_id,case_id,tag_id),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id) ON DELETE CASCADE,
 FOREIGN KEY(office_id,tag_id) REFERENCES legal_tags(office_id,id)
);
CREATE TABLE legal_case_members (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, user_id TEXT NOT NULL,
 PRIMARY KEY(office_id,case_id,user_id),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id) ON DELETE CASCADE
);
CREATE TABLE legal_activities (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, case_id TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, due_date TEXT NOT NULL,
 PRIMARY KEY(office_id,id),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id)
);
CREATE INDEX legal_cases_folder ON legal_cases(office_id,folder_id);
CREATE INDEX legal_activities_case ON legal_activities(office_id,case_id);
CREATE INDEX legal_case_members_user ON legal_case_members(office_id,user_id,case_id);
CREATE TRIGGER project_legal_records AFTER UPDATE OF payload ON workspaces
BEGIN
 DELETE FROM legal_activities WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_tags WHERE office_id=NEW.office_id;
 DELETE FROM legal_case_members WHERE office_id=NEW.office_id;
 DELETE FROM legal_cases WHERE office_id=NEW.office_id;
 DELETE FROM legal_folders WHERE office_id=NEW.office_id;
 DELETE FROM legal_tags WHERE office_id=NEW.office_id;
 INSERT INTO legal_folders SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.document') FROM json_each(NEW.payload,'$.folders');
 INSERT INTO legal_tags SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name') FROM json_each(NEW.payload,'$.tags');
 INSERT INTO legal_cases SELECT NEW.office_id,json_extract(c.value,'$.id'),f.id,json_extract(c.value,'$.title'),json_extract(c.value,'$.number'),json_extract(c.value,'$.status'),json_extract(c.value,'$.access')
 FROM json_each(NEW.payload,'$.cases') c LEFT JOIN legal_folders f ON f.office_id=NEW.office_id AND f.id=json_extract(c.value,'$.folderId');
 INSERT INTO legal_case_tags SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),t.id
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.tagIds') j JOIN legal_tags t ON t.office_id=NEW.office_id AND t.id=j.value;
 INSERT INTO legal_case_members SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),j.value FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.allowedUsers') j;
 INSERT INTO legal_activities SELECT NEW.office_id,json_extract(a.value,'$.id'),c.id,json_extract(a.value,'$.kind'),json_extract(a.value,'$.title'),json_extract(a.value,'$.date')
 FROM json_each(NEW.payload,'$.activities') a LEFT JOIN legal_cases c ON c.office_id=NEW.office_id AND c.id=json_extract(a.value,'$.related');
END;
-- Backfill existing snapshots without changing revision or audit.
UPDATE workspaces SET payload=payload;
