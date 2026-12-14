import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {initialWorkspace} from '../src/tenants.ts';
test('migração relacional preserva dados legados, isola IDs iguais e sincroniza vínculos',()=>{
 const db=new DatabaseSync(':memory:');
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort().filter(n=>n<'0011'))db.exec(readFileSync(new URL(name,migrations),'utf8'));
 const data=initialWorkspace('el');
 data.cases[0].access='Envolvidos';data.cases[0].allowedUsers=['advogado-teste'];
 for(const office of ['el','pn']){
 db.prepare('INSERT INTO offices(id,name) VALUES(?,?)').run(office,office);
 db.prepare('INSERT INTO workspaces(office_id,revision,payload) VALUES(?,1,?)').run(office,JSON.stringify(data));
 }
 db.exec(readFileSync(new URL('0011_relational_index.sql',migrations),'utf8'));
 assert.equal(db.prepare('SELECT COUNT(*) n FROM legal_cases').get()?.n,6);
 assert.equal(db.prepare('SELECT case_id FROM legal_activities WHERE office_id=? AND id=?').get('el','a1')?.case_id,'DEMO-001');
 assert.equal(db.prepare('SELECT user_id FROM legal_case_members WHERE office_id=? AND case_id=?').get('el','DEMO-001')?.user_id,'advogado-teste');
 assert.equal(db.prepare('SELECT revision FROM workspaces WHERE office_id=?').get('el')?.revision,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM record_audit').get()?.n,0);
 data.cases=data.cases.filter(c=>c.id!=='DEMO-001');
 db.prepare('UPDATE workspaces SET payload=? WHERE office_id=?').run(JSON.stringify(data),'el');
 assert.equal(db.prepare('SELECT case_id FROM legal_activities WHERE office_id=? AND id=?').get('el','a1')?.case_id,null);
 assert.equal(db.prepare('SELECT case_id FROM legal_activities WHERE office_id=? AND id=?').get('pn','a1')?.case_id,'DEMO-001');
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.exec(readFileSync(new URL('0012_contacts_finance_history.sql',migrations),'utf8'));
 assert.equal(db.prepare('SELECT COUNT(*) n FROM legal_contacts WHERE office_id=?').get('pn')?.n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM legal_finance WHERE office_id=?').get('pn')?.n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM legal_case_parties WHERE office_id=? AND case_id=?').get('pn','DEMO-001')?.n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM legal_case_parties WHERE office_id=? AND case_id=?').get('el','DEMO-001')?.n,0);
 assert.equal(db.prepare('SELECT revision FROM workspaces WHERE office_id=?').get('pn')?.revision,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM record_audit').get()?.n,0);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
});
