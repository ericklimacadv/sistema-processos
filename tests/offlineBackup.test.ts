import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createBackup,restoreBackup,verifyBackup} from '../scripts/offline-backup.mjs';
test('backup independente: banco e PDFs legados/R2, criptografia e recuperação sem sobrescrever',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sp-backup-test-')),database=join(dir,'source.sqlite'),objectsDir=join(dir,'objects'),output=join(dir,'ficticio.spbackup'),password='Senha-ficticia-2026-long';
 const db=new DatabaseSync(database);
 try{
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 for(const office of ['el','pn'])db.prepare('INSERT INTO offices(id,name) VALUES(?,?)').run(office,office);
 db.prepare('INSERT INTO users(id,email,name,password_hash,salt) VALUES(?,?,?,?,?)').run('test','test@example.test','Fictício','fake','fake');
 db.prepare('INSERT INTO memberships VALUES(?,?,?)').run('el','test','admin');
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run('fake-token','test','el',Date.now()+10000);
 const bytes=Buffer.from('%PDF-1.4\nFICTICIO\n%%EOF'),sha=createHash('sha256').update(bytes).digest('hex');
 const insert=db.prepare('INSERT INTO private_documents(id,office_id,case_id,name,size,content,created_by,created_at,object_key,sha256,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 insert.run('same','el','case','legado.pdf',bytes.length,bytes.toString('base64'),'test',1,null,sha,null);
 insert.run('same','pn','case','objeto.pdf',bytes.length,'','test',1,'private/pn/same',sha,2);
 mkdirSync(join(objectsDir,'private/pn'),{recursive:true});writeFileSync(join(objectsDir,'private/pn/same'),bytes);
 assert.deepEqual(await createBackup({database,objectsDir,output,password}),{documents:2,objects:1});
 assert.deepEqual(verifyBackup({input:output,password}),{verified:true});
 assert.ok(!readFileSync(output).includes(Buffer.from('FICTICIO')));
 assert.throws(()=>restoreBackup({input:output,destination:join(dir,'wrong'),password:'Senha-incorreta-12345'}));
 const corrupt=join(dir,'corrupt.spbackup'),blob=readFileSync(output);blob[blob.length-20]^=1;writeFileSync(corrupt,blob);
 assert.throws(()=>verifyBackup({input:corrupt,password}));
 assert.throws(()=>restoreBackup({input:corrupt,destination:join(dir,'bad'),password}));
 rmSync(objectsDir,{recursive:true});
 await assert.rejects(createBackup({database,objectsDir,output:join(dir,'missing.spbackup'),password}));
 db.close();rmSync(database);
 const destination=join(dir,'recovered');
 const restored=restoreBackup({input:output,destination,password});assert.deepEqual(readFileSync(join(restored.objectsDir,'private/pn/same')),bytes);
 const reopened=new DatabaseSync(restored.database);assert.equal(reopened.prepare('SELECT COUNT(*) n FROM private_documents').get()?.n,2);assert.equal(reopened.prepare('SELECT COUNT(*) n FROM sessions').get()?.n,0);assert.equal(reopened.prepare('SELECT deleted_at FROM private_documents WHERE office_id=?').get('pn')?.deleted_at,2);reopened.close();
 assert.throws(()=>restoreBackup({input:output,destination,password}));
 }finally{try{db.close()}catch{}rmSync(dir,{recursive:true,force:true})}
});
