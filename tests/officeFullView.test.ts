import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {emptyWorkspace} from '../src/tenants.ts';
import {blankCase} from '../src/cases.ts';
import {newPasswordHash} from '../worker/security.ts';
import worker from '../worker/index.ts';

test('visão integral por escritório: vê privados do escritório concedido, sem alterar sigilo nem outros escritórios',async()=>{
 const db=new DatabaseSync(':memory:');
 const prepare=(sql:string)=>{const s=db.prepare(sql);let args:any[]=[];return {bind(...p:any[]){args=p;return this},async first(){return s.get(...args)||null},async run(){return s.run(...args)},async all(){return {results:s.all(...args)}},execute(){return s.columns().length?{results:s.all(...args)}:(s.run(...args),{results:[]})}}};
 const DB={prepare,async batch(stmts:ReturnType<typeof prepare>[]){db.exec('BEGIN');try{const r=stmts.map(s=>s.execute());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,APP_ORIGIN:'http://localhost:5173'};
 const call=async(path:string,token='',body?:object)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:body?'POST':'GET',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',Cookie:token},body:body?JSON.stringify(body):undefined}),env as any);
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 db.exec('PRAGMA foreign_keys=ON');
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL fictício'),('pn','PNADV fictício')");
 const people=[['erick',1,1,['el','pn']],['paulo',0,1,['pn']],['mayara',0,0,['el','pn']]] as const;
 for(const [id,admin,financial,offices] of people){
  db.prepare('INSERT INTO users(id,email,name,password_hash,salt,global_admin,financial_access) VALUES(?,?,?,?,?,?,?)').run(id,id+'@example.test',id,await newPasswordHash('Senha-ficticia-'+id,'sal-'+id),'sal-'+id,admin,financial);
  for(const o of offices)db.prepare('INSERT INTO memberships VALUES(?,?,?)').run(o,id,admin?'admin':'lawyer');
 }
 const login=async(id:string)=>{const r=await call('login','',{email:id+'@example.test',password:'Senha-ficticia-'+id});assert.equal(r.status,200);return r.headers.get('Set-Cookie')!.split(';')[0]};
 const toPn=async(token:string)=>{const r=await call('switch-office',token,{office_id:'pn'});assert.equal(r.status,200);return r.headers.get('Set-Cookie')!.split(';')[0]};
 const erick=await toPn(await login('erick'));
 const w=emptyWorkspace();
 const base=()=>({...blankCase(),responsible:'Responsável fictício',parties:[{name:'Cliente fictício',qualification:'Autor',document:''}]});
 w.cases=[{...base(),id:'pn-pub',title:'Público fictício',number:'PN-1',access:'Público'},{...base(),id:'pn-priv',title:'Privado fictício',number:'PN-2',access:'Privado'},{...base(),id:'pn-env',title:'Envolvidos fictício',number:'PN-3',access:'Envolvidos',allowedUsers:['mayara']}];
 assert.equal((await call('workspace',erick,{office_id:'pn',revision:0,workspace:w})).status,200);
 const up=await call('documents/upload',erick,{case_id:'pn-priv',name:'ficticio.pdf',content:btoa('%PDF-1.4\n%%EOF')});assert.equal(up.status,201);
 const doc=(await up.json() as any).id;
 const ids=async(token:string)=>((await (await call('workspace',token)).json() as any).workspace.cases.map((c:any)=>c.id).sort());
 let paulo=await login('paulo');
 assert.deepEqual(await ids(paulo),['pn-pub']);
 assert.equal((await call('documents/download?id='+doc,paulo)).status,404);
 // Concessão inválida: escritório não autorizado ao usuário.
 assert.equal((await call('admin/user',erick,{id:'paulo',name:'paulo',email:'paulo@example.test',active:true,financial_access:true,offices:['pn'],full_view:['el']})).status,400);
 assert.equal((await call('admin/user',paulo,{id:'paulo',name:'paulo',email:'paulo@example.test',active:true,financial_access:true,offices:['pn'],full_view:['pn']})).status,403);
 assert.equal((await call('admin/user',erick,{id:'paulo',name:'paulo',email:'paulo@example.test',active:true,financial_access:true,offices:['pn'],full_view:['pn']})).status,200);
 assert.equal((await call('workspace',paulo)).status,401,'sessões revogadas ao alterar permissões');
 paulo=await login('paulo');
 assert.deepEqual(await ids(paulo),['pn-env','pn-priv','pn-pub']);
 assert.equal(((await (await call('cases/page?size=10',paulo)).json()) as any).total,3);
 assert.equal((await call('documents/download?id='+doc,paulo)).status,200);
 assert.equal((await call('documents/delete?id='+doc,paulo,{})).status,403,'exclusão de anexos continua exclusiva do administrador geral');
 const state=await (await call('admin/state',erick)).json() as any;
 assert.deepEqual(state.full_view.map((f:any)=>f.office_id+':'+f.user_id),['pn:paulo']);
 // Não pode alterar classificação de sigilo.
 const loaded=await (await call('workspace',paulo)).json() as any;
 const priv=loaded.workspace.cases.find((c:any)=>c.id==='pn-priv');
 assert.equal((await call('workspace/changes',paulo,{office_id:'pn',revision:loaded.revision,changes:[{collection:'cases',id:'pn-priv',operation:'upsert',record:{...priv,access:'Público'}}]})).status,403);
 // Pode editar dados do processo privado sem mudar o sigilo.
 assert.equal((await call('workspace/changes',paulo,{office_id:'pn',revision:loaded.revision,changes:[{collection:'cases',id:'pn-priv',operation:'upsert',record:{...priv,title:'Privado editado'}}]})).status,200);
 // Mayara (sem visão integral) continua restrita.
 const mayara=await toPn(await login('mayara'));
 assert.deepEqual(await ids(mayara),['pn-env','pn-pub']);
 assert.equal((await call('documents/download?id='+doc,mayara)).status,404);
 // Revogação: editar sem full_view remove a visão integral.
 assert.equal((await call('admin/user',erick,{id:'paulo',name:'paulo',email:'paulo@example.test',active:true,financial_access:true,offices:['pn']})).status,200);
 paulo=await login('paulo');
 assert.deepEqual(await ids(paulo),['pn-pub']);
 assert.equal(db.prepare('SELECT count(*) n FROM office_full_view').get()?.n,0);
 db.close();
});
