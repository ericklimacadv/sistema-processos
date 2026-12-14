import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
test('revogação atômica: alteração financeira, senha, desativação e remoção de vínculo',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const dir=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(dir).sort())db.exec(readFileSync(new URL(name,dir),'utf8'));
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL'),('pn','PN'); INSERT INTO users(id,email,name,password_hash,salt) VALUES('u','u@example.test','U','hash','salt'),('other','other@example.test','Outro','hash','salt'); INSERT INTO memberships VALUES('el','u','lawyer'),('pn','u','lawyer'),('el','other','lawyer'); INSERT INTO sessions VALUES('other-token','other','el',9999999999999)");
 const login=()=>db.exec("INSERT INTO sessions VALUES('el-token','u','el',9999999999999),('pn-token','u','pn',9999999999999)");
 const count=()=>db.prepare("SELECT count(*) n FROM sessions WHERE user_id='u'").get()?.n;
 for(const sql of ["UPDATE users SET financial_access=1 WHERE id='u'","UPDATE users SET password_hash='new' WHERE id='u'","UPDATE users SET active=0 WHERE id='u'"]){login();db.exec(sql);assert.equal(count(),0)}
 db.exec("UPDATE users SET active=1 WHERE id='u'");assert.equal(count(),0);
 login();db.exec("DELETE FROM memberships WHERE office_id='el' AND user_id='u'");assert.equal(count(),1);
 db.exec("INSERT INTO memberships VALUES('el','u','lawyer')");assert.equal(count(),1);
 assert.equal(db.prepare("SELECT count(*) n FROM sessions WHERE user_id='other'").get()?.n,1);
 }finally{db.close()}
});
