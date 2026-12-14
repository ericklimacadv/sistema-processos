import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {packageDatabase,backupPilot,objectPlan} from '../scripts/pilot-cloud-backup.mjs';
import {restoreBackup} from '../scripts/offline-backup.mjs';
test('exportação empacota objetos de escritórios distintos e restaura sem sessões',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sp-cloud-test-')),database=join(dir,'source.sqlite'),output=join(dir,'backup.spbackup'),password='Senha-ficticia-2026-long';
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
 for(const office of ['el','pn'])insert.run('same',office,'case','objeto.pdf',bytes.length,'','test',1,'private/'+office+'/same',sha,null);
 db.close();
 const keys:string[]=[];
 const args={database,objectsDir:join(dir,'objects'),output,password,fetchObject:async(key:string,dest:string)=>{keys.push(key);writeFileSync(dest,bytes)}};
 assert.deepEqual(await packageDatabase(args),{documents:2,objects:2,verified:true});
 assert.deepEqual(keys,['private/el/same','private/pn/same']);
 await assert.rejects(packageDatabase(args),/já existe/);
 const bad=join(dir,'bad.spbackup');
 await assert.rejects(packageDatabase({...args,objectsDir:join(dir,'badobjects'),output:bad,fetchObject:async(_key,dest)=>writeFileSync(dest,Buffer.from('errado'))}));
 assert.equal(existsSync(bad),false);
 const restored=restoreBackup({input:output,destination:join(dir,'restored'),password});
 const reopened=new DatabaseSync(restored.database);assert.equal(reopened.prepare('SELECT COUNT(*) n FROM sessions').get()?.n,0);assert.equal(reopened.prepare('SELECT COUNT(*) n FROM offices').get()?.n,2);reopened.close();
 const edit=new DatabaseSync(database);edit.prepare('UPDATE private_documents SET object_key=? WHERE office_id=?').run('private/pn/other','el');edit.close();
 assert.throws(()=>objectPlan(database),/Metadados/);
 }finally{try{db.close()}catch{}rmSync(dir,{recursive:true,force:true})}
});
test('recusa confirmação e alvo inválido antes de invocar qualquer CLI',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sp-preflight-'));try{
 const config=join(dir,'wrong.json');writeFileSync(config,'{}');let calls=0;
 const args={config,expectedDb:'invalid',output:join(dir,'out'),password:'Senha-ficticia-2026-long',confirm:'wrong',invoke:()=>{calls++}};
 await assert.rejects(backupPilot(args),/Confirmação/);
 await assert.rejects(backupPilot({...args,confirm:'EXPORTAR-HOMOLOGACAO'}),/Configuração/);
 assert.equal(calls,0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
