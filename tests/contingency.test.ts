import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateRecovery} from '../scripts/admin-contingency.mjs';
import {verifyPassword} from '../worker/security.ts';

test('contingência administrativa: pacote local, revogação, auditoria e rejeição de repetição',async()=>{
 const root=mkdtempSync(join(tmpdir(),'sp-contingencia-'));
 const db=new DatabaseSync(':memory:');
 try{
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 db.exec("INSERT INTO offices(id,name) VALUES('el','Fictício'); INSERT INTO users(id,email,name,password_hash,salt,global_admin,totp_secret,recovery_hashes) VALUES('admin','admin@example.test','Admin','old','salt',1,'old-factor','[\"old\"]'),('ordinary','ordinary@example.test','Ordinary','old','salt',0,NULL,'[]');");
 db.prepare('INSERT INTO memberships VALUES(?,?,?)').run('el','admin','admin');
 const columns=db.prepare('PRAGMA table_info(sessions)').all().map(r=>r.name);
 assert.ok(columns.includes('token_hash'));
 db.prepare('INSERT INTO sessions(token_hash,user_id,office_id,expires_at) VALUES(?,?,?,?)').run('old-token','admin','el',Date.now()+10000);
 const dir=generateRecovery('admin','INC-TEST-001',join(root,'recovery'));
 const sql=readFileSync(join(dir,'recovery.sql'),'utf8'),password=readFileSync(join(dir,'temporary-password.txt'),'utf8').trim();
 assert.equal(statSync(join(dir,'temporary-password.txt')).mode&0o777,0o600);
 assert.ok(!sql.includes(password));
 assert.throws(()=>db.exec(sql.replace("'admin'","'ordinary'")));
 assert.equal(db.prepare("SELECT password_hash FROM users WHERE id='ordinary'").get()?.password_hash,'old');
 db.exec(sql);
 const user=db.prepare("SELECT * FROM users WHERE id='admin'").get() as any;
 assert.equal(user.must_change_password,1);assert.equal(user.totp_secret,null);assert.equal(user.recovery_hashes,'[]');
 assert.ok(await verifyPassword(password,user.salt,user.password_hash));
 assert.equal(db.prepare('SELECT count(*) n FROM sessions').get()?.n,0);
 assert.equal(db.prepare('SELECT count(*) n FROM admin_contingency_audit').get()?.n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM admin_contingency_requests').get()?.n,0);
 assert.throws(()=>db.exec(sql));
 assert.throws(()=>generateRecovery("admin';--",'INC-TEST-002',join(root,'invalid')));
 }finally{db.close();rmSync(root,{recursive:true,force:true});}
});
