CREATE TABLE record_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 office_id TEXT NOT NULL REFERENCES offices(id),
 user_id TEXT NOT NULL REFERENCES users(id),
 revision INTEGER NOT NULL,
 changed_at INTEGER NOT NULL,
 operation TEXT NOT NULL CHECK(operation IN ('create','update','delete')),
 record_type TEXT NOT NULL,
 record_id TEXT NOT NULL,
 parent_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX record_audit_office_id ON record_audit(office_id,id DESC);
CREATE TRIGGER record_audit_update AFTER UPDATE ON workspaces
WHEN NEW.revision > OLD.revision
BEGIN
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT 'Processo' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,json_remove(j.value,'$.entries') AS data FROM json_each(OLD.payload,'$.cases') j), after AS (SELECT 'Processo' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,json_remove(j.value,'$.entries') AS data FROM json_each(NEW.payload,'$.cases') j)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT 'Pasta' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(OLD.payload,'$.folders') j), after AS (SELECT 'Pasta' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(NEW.payload,'$.folders') j)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT 'Etiqueta' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(OLD.payload,'$.tags') j), after AS (SELECT 'Etiqueta' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(NEW.payload,'$.tags') j)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT 'Atividade' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(OLD.payload,'$.activities') j), after AS (SELECT 'Atividade' AS typ,json_extract(j.value,'$.id') AS rid,'' AS parent,j.value AS data FROM json_each(NEW.payload,'$.activities') j)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT 'Registro do processo' AS typ,json_extract(e.value,'$.id') AS rid,json_extract(c.value,'$.id') AS parent,e.value AS data FROM json_each(OLD.payload,'$.cases') c JOIN json_each(c.value,'$.entries') e), after AS (SELECT 'Registro do processo' AS typ,json_extract(e.value,'$.id') AS rid,json_extract(c.value,'$.id') AS parent,e.value AS data FROM json_each(NEW.payload,'$.cases') c JOIN json_each(c.value,'$.entries') e)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
 INSERT INTO record_audit(office_id,user_id,revision,changed_at,operation,record_type,record_id,parent_id)
 SELECT NEW.office_id,NEW.updated_by,NEW.revision,NEW.updated_at,operation,typ,rid,parent FROM (
 WITH before AS (SELECT m.key AS typ,json_extract(r.value,'$.id') AS rid,'' AS parent,r.value AS data FROM json_each(OLD.payload,'$.modules') m JOIN json_each(m.value,'$.rows') r), after AS (SELECT m.key AS typ,json_extract(r.value,'$.id') AS rid,'' AS parent,r.value AS data FROM json_each(NEW.payload,'$.modules') m JOIN json_each(m.value,'$.rows') r)
 SELECT CASE WHEN b.rid IS NULL THEN 'create' ELSE 'update' END AS operation,a.typ,a.rid,a.parent
 FROM after a LEFT JOIN before b ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent
 WHERE b.rid IS NULL OR a.data<>b.data
 UNION ALL
 SELECT 'delete',b.typ,b.rid,b.parent FROM before b LEFT JOIN after a ON a.typ=b.typ AND a.rid=b.rid AND a.parent=b.parent WHERE a.rid IS NULL
 );
END;
