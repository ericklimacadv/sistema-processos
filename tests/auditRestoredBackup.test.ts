import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBackup} from '../scripts/offline-backup.mjs';
import {auditRestoredBackup} from '../scripts/audit-restored-backup.mjs';
test('ensaio isolado de recuperação, antes/depois dos dispositivos confiáveis, sem alterar a origem',async()=>{
 for(const old of [true,false]){
  const dir=mkdtempSync(join(tmpdir(),'sp-audit-')),database=join(dir,'source.sqlite'),input=join(dir,'test.spbackup'),password='Senha-ficticia-para-teste-123';
  const db=new DatabaseSync(database);
  try{
   for(const name of readdirSync(new URL('../migrations/',import.meta.url)).sort()){
    if(old&&name.startsWith('0024'))continue;
    db.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
   }
   db.exec("INSERT INTO offices(id,name) VALUES('el','EL fictício'),('pn','PNADV fictício'); INSERT INTO users(id,email,name,password_hash,salt) VALUES('test','test@example.test','Fictício','fake','fake'); INSERT INTO memberships VALUES('el','test','admin'); INSERT INTO sessions VALUES('test-token','test','el',9999999999999);");
   if(!old)db.exec("INSERT INTO trusted_devices VALUES('test-trust','test','test-agent',1,9999999999999)");
   await createBackup({database,output:input,password});
   const before=readFileSync(input);
   const r=auditRestoredBackup({input,password});
   assert.equal(r.offices,2);assert.equal(r.users,1);assert.equal(r.sessions,0);assert.equal(r.trusted,old?null:0);
   assert.equal(db.prepare('SELECT count(*) n FROM sessions').get()?.n,1);
   if(!old)assert.equal(db.prepare('SELECT count(*) n FROM trusted_devices').get()?.n,1);
   assert.deepEqual(readFileSync(input),before);
   assert.throws(()=>auditRestoredBackup({input,password:'wrong-password-12345'}));
   assert.ok(!readdirSync(dir).some(n=>n.startsWith('.auditoria-restauracao-')));
  }finally{db.close();rmSync(dir,{recursive:true,force:true})}
 }
});
