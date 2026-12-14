import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {queryCasePage} from '../worker/casePage.ts';
import {blankCase,emptyFilters} from '../src/cases.ts';
test('gravação individual em SQLite de 10.000 fichas, reabertura, backup e conflito',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sp-scale-')),file=join(dir,'scale.sqlite');
 let db=new DatabaseSync(file);
 try{
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL'),('pn','PN'); INSERT INTO users(id,email,name,password_hash,salt) VALUES('admin','admin@example.test','Admin','hash','salt'); INSERT INTO workspaces(office_id) VALUES('el'),('pn')");
 const start=performance.now();
 for(let batch=0;batch<20;batch++){
 const changes=Array.from({length:500},(_,j)=>{const i=batch*500+j,id='CASE-'+i;return {collection:'cases',id,operation:'upsert',record:{...blankCase(),id,title:'Fictício '+i,parties:[{name:'Cliente fictício '+i,qualification:'Autor',document:''}]}}});
 db.prepare('INSERT INTO workspace_commits(id,office_id,expected_revision,actor,changed_at,changes) VALUES(?,?,?,?,?,?)').run('commit-'+batch,'el',batch,'admin',Date.now(),JSON.stringify(changes));
 if(batch===9)assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='el'").get()?.n,5000);
 }
 assert.equal(db.prepare("SELECT count(*) n FROM legal_cases WHERE office_id='el'").get()?.n,10000);
 const adapter={prepare(sql:string){const stmt=db.prepare(sql);return {bind(...args:any[]){return {async all(){return {results:stmt.all(...args)}}}}}}};
 const actor={id:'admin',office_id:'el',global_admin:1,financial_access:1};
 const queryStart=performance.now();const last=await queryCasePage(adapter as any,actor,emptyFilters(),100,100);
 assert.equal(last.total,10000);assert.equal(last.rows.length,100);assert.equal(last.page,100);assert.equal(last.last,10000);
 const exact=await queryCasePage(adapter as any,actor,{...emptyFilters(),query:'CASE-9999'},1,30);assert.equal(exact.total,1);assert.equal(exact.rows[0].id,'CASE-9999');
 const none=await queryCasePage(adapter as any,actor,{...emptyFilters(),query:"' OR 1=1 --"},1,30);assert.equal(none.total,0);
 console.log('Consulta SQL paginada de 10.000 fichas: '+Math.round(performance.now()-queryStart)+' ms (3 consultas locais)');
 
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='pn'").get()?.n,0);
 assert.equal(db.prepare("SELECT payload FROM workspaces WHERE office_id='el'").get()?.payload,'{}');
 assert.throws(()=>db.prepare('INSERT INTO workspace_commits(id,office_id,expected_revision,actor,changed_at,changes) VALUES(?,?,?,?,?,?)').run('stale','el',0,'admin',Date.now(),'[]'),/revision conflict/);
 db.prepare("INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind) VALUES('b','el',20,'{}','admin',0,'manual')").run();
 assert.equal(db.prepare("SELECT record_count FROM workspace_backups WHERE id='b'").get()?.record_count,10000);
 db.close();db=new DatabaseSync(file);
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='el'").get()?.n,10000);
 // Remove the whole portfolio using bounded commits; restore must reinsert >740KB in one atomic database operation.
 for(let batch=0;batch<20;batch++){
 const changes=Array.from({length:500},(_,j)=>({collection:'cases',id:'CASE-'+(batch*500+j),operation:'delete'}));
 db.prepare('INSERT INTO workspace_commits(id,office_id,expected_revision,actor,changed_at,changes) VALUES(?,?,?,?,?,?)').run('delete-'+batch,'el',20+batch,'admin',Date.now(),JSON.stringify(changes));
 }
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='el'").get()?.n,0);
 const restore=(id:string,office:string,source:string,revision:number)=>db.prepare('INSERT INTO workspace_restore_commits VALUES(?,?,?,?,?,?)').run(id,office,source,revision,'admin',Date.now());
 assert.throws(()=>restore('wrong-office','pn','b',0),/backup incomplete/);
 assert.throws(()=>restore('stale-restore','el','b',39),/revision conflict/);
 const rs=performance.now();restore('before-large-restore','el','b',40);
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='el'").get()?.n,10000);
 assert.equal(db.prepare("SELECT count(*) n FROM legal_cases WHERE office_id='el'").get()?.n,10000);
 assert.equal(db.prepare("SELECT record_count FROM workspace_backups WHERE id='before-large-restore'").get()?.record_count,0);
 assert.equal(db.prepare("SELECT revision FROM workspaces WHERE office_id='el'").get()?.revision,41);
 assert.equal(db.prepare("SELECT count(*) n FROM record_audit WHERE office_id='el' AND revision=41 AND operation='create' AND record_type='Processo'").get()?.n,10000);
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='pn'").get()?.n,0);
 db.prepare("DELETE FROM workspace_backup_records WHERE backup_id='b' AND record_id='CASE-0'").run();
 assert.throws(()=>restore('incomplete','el','b',41),/backup incomplete/);
 assert.equal(db.prepare("SELECT revision FROM workspaces WHERE office_id='el'").get()?.revision,41);
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_records WHERE office_id='el'").get()?.n,10000);
 assert.equal(db.prepare("SELECT count(*) n FROM workspace_backups WHERE id='incomplete'").get()?.n,0);
 console.log('Restauração atômica de 10.000 fichas: '+Math.round(performance.now()-rs)+' ms (SQLite local)');
 assert.equal(db.prepare('PRAGMA integrity_check').get()?.integrity_check,'ok');
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('10.000 fichas gravadas em 20 lotes, backup e reabertura em '+Math.round(performance.now()-start)+' ms (SQLite local)');
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
test('migração 0019 preserva carteira e backup criados antes da transição',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const dir=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(dir).sort().filter(n=>n<'0019'))db.exec(readFileSync(new URL(name,dir),'utf8'));
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL'); INSERT INTO users(id,email,name,password_hash,salt) VALUES('u','u@example.test','U','hash','salt'); INSERT INTO workspaces(office_id) VALUES('el')");
 const record={...blankCase(),id:'legacy',title:'Fictício anterior',parties:[{name:'Cliente fictício',qualification:'Autor',document:''}]};
 db.prepare("UPDATE workspaces SET payload=?,revision=1,updated_by='u' WHERE office_id='el'").run(JSON.stringify({cases:[record],folders:[],tags:[],activities:[],modules:{}}));
 db.exec("INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind) SELECT 'b',office_id,revision,payload,'u',0,'manual' FROM workspaces");
 db.exec(readFileSync(new URL('0019_individual_commits.sql',dir),'utf8'));
 assert.equal(db.prepare("SELECT payload FROM workspaces WHERE office_id='el'").get()?.payload,'{}');
 assert.equal(JSON.parse(String(db.prepare("SELECT payload FROM workspace_records WHERE record_id='legacy'").get()?.payload)).title,record.title);
 assert.equal(JSON.parse(String(db.prepare("SELECT payload FROM workspace_backup_records WHERE record_id='legacy'").get()?.payload)).title,record.title);
 assert.equal(db.prepare("SELECT revision FROM workspaces WHERE office_id='el'").get()?.revision,1);
 }finally{db.close()}
});
