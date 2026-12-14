-- Derived tables only; snapshots remain authoritative.
CREATE TABLE legal_contacts (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, name TEXT NOT NULL,
 person_type TEXT NOT NULL, email TEXT NOT NULL, status TEXT NOT NULL, phone TEXT NOT NULL,
 notes TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY(office_id,id)
);
CREATE TABLE legal_case_parties (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, side TEXT NOT NULL CHECK(side IN ('client','other')),
 ordinal INTEGER NOT NULL, name TEXT NOT NULL, qualification TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY(office_id,case_id,side,ordinal),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id) ON DELETE CASCADE
);
CREATE TABLE legal_finance (
 office_id TEXT NOT NULL REFERENCES offices(id), id TEXT NOT NULL, description TEXT NOT NULL,
 amount_text TEXT NOT NULL, status TEXT NOT NULL, due_date TEXT NOT NULL, notes TEXT NOT NULL,
 PRIMARY KEY(office_id,id)
);
CREATE TABLE legal_case_entries (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL,
 title TEXT NOT NULL, entry_date TEXT NOT NULL, notes TEXT NOT NULL, status TEXT NOT NULL,
 financial INTEGER NOT NULL CHECK(financial IN (0,1)),
 PRIMARY KEY(office_id,case_id,id),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id) ON DELETE CASCADE
);
CREATE TABLE legal_case_entry_values (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, entry_id TEXT NOT NULL,
 amount_text TEXT NOT NULL, corrected TEXT NOT NULL, provision TEXT NOT NULL,
 corrected_provision TEXT NOT NULL, minutes TEXT NOT NULL,
 PRIMARY KEY(office_id,case_id,entry_id),
 FOREIGN KEY(office_id,case_id,entry_id) REFERENCES legal_case_entries(office_id,case_id,id) ON DELETE CASCADE
);
CREATE TABLE legal_case_values (
 office_id TEXT NOT NULL, case_id TEXT NOT NULL, claim_value TEXT NOT NULL, award_value TEXT NOT NULL,
 PRIMARY KEY(office_id,case_id),
 FOREIGN KEY(office_id,case_id) REFERENCES legal_cases(office_id,id) ON DELETE CASCADE
);
CREATE INDEX legal_contacts_document ON legal_contacts(office_id,document);
CREATE INDEX legal_parties_document ON legal_case_parties(office_id,document);
CREATE INDEX legal_entries_case_date ON legal_case_entries(office_id,case_id,entry_date);
CREATE INDEX legal_finance_due ON legal_finance(office_id,due_date,status);
DROP TRIGGER project_legal_records;
CREATE TRIGGER project_legal_records AFTER UPDATE OF payload ON workspaces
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
 INSERT INTO legal_folders SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.document') FROM json_each(NEW.payload,'$.folders');
 INSERT INTO legal_tags SELECT NEW.office_id,json_extract(value,'$.id'),json_extract(value,'$.name') FROM json_each(NEW.payload,'$.tags');
 INSERT INTO legal_cases SELECT NEW.office_id,json_extract(c.value,'$.id'),f.id,json_extract(c.value,'$.title'),json_extract(c.value,'$.number'),json_extract(c.value,'$.status'),json_extract(c.value,'$.access')
 FROM json_each(NEW.payload,'$.cases') c LEFT JOIN legal_folders f ON f.office_id=NEW.office_id AND f.id=json_extract(c.value,'$.folderId');
 INSERT INTO legal_case_tags SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),t.id
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.tagIds') j JOIN legal_tags t ON t.office_id=NEW.office_id AND t.id=j.value;
 INSERT INTO legal_case_members SELECT DISTINCT NEW.office_id,json_extract(c.value,'$.id'),j.value FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.allowedUsers') j;
 INSERT INTO legal_activities SELECT NEW.office_id,json_extract(a.value,'$.id'),c.id,json_extract(a.value,'$.kind'),json_extract(a.value,'$.title'),json_extract(a.value,'$.date')
 FROM json_each(NEW.payload,'$.activities') a LEFT JOIN legal_cases c ON c.office_id=NEW.office_id AND c.id=json_extract(a.value,'$.related');
 DELETE FROM legal_contacts WHERE office_id=NEW.office_id;
 DELETE FROM legal_finance WHERE office_id=NEW.office_id;
 INSERT INTO legal_contacts SELECT NEW.office_id,json_extract(j.value,'$.id'),COALESCE(json_extract(j.value,'$.values[0]'),''),COALESCE(json_extract(j.value,'$.values[1]'),''),COALESCE(json_extract(j.value,'$.values[2]'),''),COALESCE(json_extract(j.value,'$.values[3]'),''),COALESCE(json_extract(j.value,'$.values[4]'),''),COALESCE(json_extract(j.value,'$.values[5]'),''),COALESCE(json_extract(j.value,'$.values[6]'),'')
 FROM json_each(NEW.payload,'$.modules.Clientes.rows') j;
 INSERT INTO legal_finance SELECT NEW.office_id,json_extract(j.value,'$.id'),COALESCE(json_extract(j.value,'$.values[0]'),''),COALESCE(json_extract(j.value,'$.values[1]'),''),COALESCE(json_extract(j.value,'$.values[2]'),''),COALESCE(json_extract(j.value,'$.values[3]'),''),COALESCE(json_extract(j.value,'$.values[4]'),'')
 FROM json_each(NEW.payload,'$.modules.Financeiro.rows') j;
 INSERT INTO legal_case_parties SELECT NEW.office_id,json_extract(c.value,'$.id'),'client',p.key,json_extract(p.value,'$.name'),json_extract(p.value,'$.qualification'),json_extract(p.value,'$.document')
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.parties') p;
 INSERT INTO legal_case_parties SELECT NEW.office_id,json_extract(c.value,'$.id'),'other',p.key,json_extract(p.value,'$.name'),json_extract(p.value,'$.qualification'),json_extract(p.value,'$.document')
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.others') p;
 INSERT INTO legal_case_entries SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(e.value,'$.id'),json_extract(e.value,'$.kind'),json_extract(e.value,'$.title'),json_extract(e.value,'$.date'),json_extract(e.value,'$.notes'),json_extract(e.value,'$.status'),
 CASE WHEN json_extract(e.value,'$.kind') IN ('Honorários','Despesas','Valores','Timesheet') OR json_extract(e.value,'$.status') IN ('Pago','Recebido','Faturado','A pagar','A receber') THEN 1 ELSE 0 END
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.entries') e;
 INSERT INTO legal_case_entry_values SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(e.value,'$.id'),json_extract(e.value,'$.amount'),json_extract(e.value,'$.corrected'),json_extract(e.value,'$.provision'),json_extract(e.value,'$.correctedProvision'),json_extract(e.value,'$.minutes')
 FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.entries') e;
 INSERT INTO legal_case_values SELECT NEW.office_id,json_extract(c.value,'$.id'),json_extract(c.value,'$.claimValue'),json_extract(c.value,'$.awardValue') FROM json_each(NEW.payload,'$.cases') c;
END;
UPDATE workspaces SET payload=payload;
