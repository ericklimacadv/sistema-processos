import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../worker/index.ts';
import {digest,hex} from '../worker/security.ts';
import {PILOT_CASE_TITLE,PILOT_DOC_HASH,PILOT_DOC_NAME,PILOT_DOC_CONTENT} from '../src/pilotDocumentFixture.ts';
test('pilot fixed sample: actual document API, tenant isolation, case ACL, quarantine, integrity and restore',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const dir=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(dir).sort())db.exec(readFileSync(new URL(name,dir),'utf8'));
 function prepare(sql:string){let args:any[]=[];const s=db.prepare(sql);return {bind(...params:any[]){args=params;return this},async first(){return s.get(...args)||null},async run(){return s.run(...args)},async all(){return {results:s.all(...args)}}}}
 const objects=new Map<string,Uint8Array>();
 const origin='https://sistema-processos-homologacao.example.workers.dev';
 let verdict='clean';
 const env={DB:{prepare},APP_ORIGIN:origin,MFA_KEY:'a'.repeat(64),REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1',PILOT_FIXED_DOCUMENTS:true,
 DOCUMENTS:{async put(k:string,b:Uint8Array){objects.set(k,new Uint8Array(b))},async delete(k:string){objects.delete(k)},async get(k:string){const b=objects.get(k);return b&&{size:b.length,arrayBuffer:async()=>b.slice().buffer}}},
 SCANNER:{async fetch(_input:string,init:RequestInit){const hash=hex(await crypto.subtle.digest('SHA-256',init.body as Uint8Array<ArrayBuffer>));assert.equal(hash,PILOT_DOC_HASH);return Response.json({verdict,sha256:hash})}}};
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL'),('pn','PN')");
 const tokens:Record<string,string>={};
 let i=0;
 for(const [id,office,admin] of [['erick','el',1],['mayara','el',0],['paulo','pn',0],['erick','pn',1]] as const){
 if(id!=='erick'||office==='el')db.prepare('INSERT INTO users(id,name,email,password_hash,salt,global_admin,totp_secret) VALUES(?,?,?,?,?,?,?)').run(id,id,id+'@example.test','hash','salt',admin,'test-only');
 db.prepare('INSERT INTO memberships VALUES(?,?,?)').run(office,id,'lawyer');
 const t=(++i).toString(16).repeat(64);tokens[id+office]=t;
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(await digest(t),id,office,Date.now()+600000);
 }
 for(const [office,id,title,acl] of [['el','shared',PILOT_CASE_TITLE,'Envolvidos'],['el','priv',PILOT_CASE_TITLE,'Privado'],['el','ordinary','OTHER','Público'],['pn','shared',PILOT_CASE_TITLE,'Público']])
 db.prepare('INSERT INTO legal_cases(office_id,id,title,number,status,access) VALUES(?,?,?,?,?,?)').run(office,id,title,'','Ativo',acl);
 db.exec("INSERT INTO legal_case_members VALUES('el','shared','mayara')");
 const req=(who:string,path:string,body?:object)=>worker.fetch(new Request(origin+'/api/documents'+path,{method:body?'POST':'GET',headers:{Cookie:'sp_session='+tokens[who],Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env as any);
 const upload=(who:string,case_id:string)=>req(who,'/upload',{case_id,confirm:'TESTAR'});
 assert.equal((await req('erickel','/upload',{case_id:'shared',confirm:'TESTAR',content:PILOT_DOC_CONTENT,name:PILOT_DOC_NAME})).status,413); // over strict body cap
 assert.equal((await req('erickel','/upload',{case_id:'shared',confirm:'TESTAR',content:'abc'})).status,422);
 assert.equal((await upload('erickel','ordinary')).status,404);
 assert.equal((await upload('mayarael','priv')).status,404);
 const created=await upload('erickel','shared');assert.equal(created.status,201,await created.clone().text());const doc=await created.json() as {id:string,scan_status:string};assert.equal(doc.scan_status,'clean');
 const dl='/download?id='+doc.id;
 const downloaded=await req('mayarael',dl);assert.equal(downloaded.status,200);assert.equal(Buffer.from(await downloaded.arrayBuffer()).toString('base64'),PILOT_DOC_CONTENT);
 assert.equal((await req('paulopn',dl)).status,404);assert.equal((await req('erickpn',dl)).status,404);
 assert.deepEqual(await (await req('paulopn','')).json(),[]);
 assert.equal((await req('mayarael','/delete?id='+doc.id,{})).status,403);
 db.exec("DELETE FROM legal_case_members WHERE user_id='mayara'");
 assert.equal((await req('mayarael',dl)).status,404);assert.deepEqual(await (await req('mayarael','')).json(),[]);
 assert.equal((await req('erickel','/delete?id='+doc.id,{})).status,200);
 assert.equal((await req('erickel',dl)).status,404);
 assert.equal((await req('erickpn','/restore?id='+doc.id,{confirm:'RESTAURAR'})).status,404);
 assert.equal((await req('erickel','/restore?id='+doc.id,{confirm:'RESTAURAR'})).status,200);
 assert.equal((await req('erickel',dl)).status,200);
 const orig=objects.get('private/el/'+doc.id)!;objects.set('private/el/'+doc.id,new Uint8Array(orig.length));assert.equal((await req('erickel',dl)).status,503);objects.set('private/el/'+doc.id,orig);
 verdict='unknown';const pending=await (await upload('erickel','shared')).json() as {id:string,scan_status:string};assert.equal(pending.scan_status,'pending');assert.equal((await req('erickel','/download?id='+pending.id)).status,423);
 verdict='clean';assert.equal((await req('erickel','/scan?id='+pending.id,{})).status,200);assert.equal((await req('erickel','/download?id='+pending.id)).status,200);
 db.prepare('UPDATE private_documents SET name=? WHERE id=?').run('real.pdf',doc.id);
 assert.equal((await req('erickel',dl)).status,404);assert.equal((await req('erickel','/delete?id='+doc.id,{})).status,404);
 }finally{db.close()}
});
