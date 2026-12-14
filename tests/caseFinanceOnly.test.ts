import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {emptyWorkspace} from '../src/tenants.ts';
import {blankCase,blankEntry} from '../src/cases.ts';
import {newPasswordHash} from '../worker/security.ts';
import worker from '../worker/index.ts';

test('perfil financeiro: vê processos e lança valores, sem criar, excluir ou alterar dados jurídicos',async()=>{
 const db=new DatabaseSync(':memory:');
 const prepare=(sql:string)=>{const s=db.prepare(sql);let args:any[]=[];return {bind(...p:any[]){args=p;return this},async first(){return s.get(...args)||null},async run(){return s.run(...args)},async all(){return {results:s.all(...args)}},execute(){return s.columns().length?{results:s.all(...args)}:(s.run(...args),{results:[]})}}};
 const DB={prepare,async batch(stmts:ReturnType<typeof prepare>[]){db.exec('BEGIN');try{const r=stmts.map(s=>s.execute());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,APP_ORIGIN:'http://localhost:5173'};
 const call=async(path:string,token='',body?:object)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:body?'POST':'GET',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',Cookie:token},body:body?JSON.stringify(body):undefined}),env as any);
 const migrations=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(migrations).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 db.exec('PRAGMA foreign_keys=ON');
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL fictício')");
 for(const [id,admin] of [['erick',1],['fin',0]] as const){
  db.prepare('INSERT INTO users(id,email,name,password_hash,salt,global_admin,financial_access) VALUES(?,?,?,?,?,?,1)').run(id,id+'@example.test',id,await newPasswordHash('Senha-ficticia-'+id,'sal-'+id),'sal-'+id,admin);
  db.prepare('INSERT INTO memberships VALUES(?,?,?)').run('el',id,admin?'admin':'lawyer');
 }
 const login=async(id:string)=>{const r=await call('login','',{email:id+'@example.test',password:'Senha-ficticia-'+id});assert.equal(r.status,200);return r.headers.get('Set-Cookie')!.split(';')[0]};
 const erick=await login('erick');
 const base=(id:string)=>({...blankCase(),id,title:'Processo '+id,number:id,responsible:'Responsável fictício',parties:[{name:'Cliente fictício',qualification:'Autor',document:''}]});
 const w=emptyWorkspace();
 w.cases=[{...base('A'),entries:[{...blankEntry('Histórico'),id:'h1',title:'Andamento fictício'},{...blankEntry('Honorários'),id:'f1',title:'Honorário fictício',amount:'100'}]},base('B')];
 assert.equal((await call('workspace',erick,{office_id:'el',revision:0,workspace:w})).status,200);
 // Validação na central: exige acesso financeiro; só administrador geral concede.
 assert.equal((await call('admin/user',erick,{id:'fin',name:'fin',email:'fin@example.test',active:true,financial_access:false,offices:['el'],cases_finance_only:true})).status,400);
 assert.equal((await call('admin/user',erick,{id:'fin',name:'fin',email:'fin@example.test',active:true,financial_access:true,offices:['el'],cases_finance_only:true})).status,200);
 const fin=await login('fin');
 const load=async()=>await (await call('workspace',fin)).json() as any;
 const send=async(changes:any[])=>{const l=await load();return (await call('workspace/changes',fin,{office_id:'el',revision:l.revision,changes})).status};
 let l=await load();
 assert.equal(l.workspace.cases.length,2,'vê os processos');
 const A=()=>structuredClone(l.workspace.cases.find((c:any)=>c.id==='A'));
 // Permitido: novo lançamento financeiro, edição de honorário, valor da causa.
 let a=A();a.entries.push({...blankEntry('Despesas'),id:'f2',title:'Custas fictícias',amount:'50'});
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),200);
 l=await load();a=A();a.entries=a.entries.map((e:any)=>e.id==='f1'?{...e,amount:'150'}:e);a.claimValue='1000';
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),200);
 l=await load();a=A();a.entries=a.entries.filter((e:any)=>e.id!=='f2');
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),200,'remove lançamento financeiro');
 // Bloqueado: dados jurídicos, andamentos, criação e exclusão de processos.
 l=await load();a=A();a.title='Título alterado';
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),403);
 a=A();a.entries=a.entries.map((e:any)=>e.id==='h1'?{...e,notes:'alterado'}:e);
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),403);
 a=A();a.entries=a.entries.filter((e:any)=>e.id!=='h1');
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),403);
 a=A();a.entries.push({...blankEntry('Histórico'),id:'h2',title:'Novo andamento'});
 assert.equal(await send([{collection:'cases',id:'A',operation:'upsert',record:a}]),403);
 assert.equal(await send([{collection:'cases',id:'C',operation:'upsert',record:base('C')}]),403);
 assert.equal(await send([{collection:'cases',id:'B',operation:'delete'}]),403);
 // Final: andamento intacto, honorário editado, valor da causa gravado.
 l=await (await call('workspace',erick)).json();
 const final=l.workspace.cases.find((c:any)=>c.id==='A');
 assert.equal(l.workspace.cases.length,2);assert.equal(final.title,'Processo A');assert.equal(final.claimValue,'1000');
 assert.deepEqual(final.entries.map((e:any)=>e.id+':'+e.amount).sort(),['f1:150','h1:']);
 // Retirar o perfil restaura o comportamento anterior.
 assert.equal((await call('admin/user',erick,{id:'fin',name:'fin',email:'fin@example.test',active:true,financial_access:true,offices:['el']})).status,200);
 assert.equal(db.prepare('SELECT cases_finance_only v FROM users WHERE id=?').get('fin')?.v,0);
 db.close();
});
