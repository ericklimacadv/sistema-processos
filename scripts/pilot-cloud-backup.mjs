// Read-only D1/R2 export into a private, encrypted package. Explicit remote mode only.
// Run on an authorized administrator machine with Wrangler already authenticated.
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, existsSync, statSync, linkSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createBackup, verifyBackup } from './offline-backup.mjs';
import { validatePilot } from './check-pilot-config.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const wrangler=join(root,'node_modules','.bin','wrangler');
const max=64*1024*1024;
const dummy={name:'sp-backup-import-local',compatibility_date:'2026-12-08',d1_databases:[{binding:'DB',database_name:'sp-backup-import-local',database_id:'00000000-0000-0000-0000-000000000000'}]};
const readConfig=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\s*\/\/.*$/gm,''));
const safePart=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
function run(args,cwd){
 const env={...process.env,WRANGLER_SEND_METRICS:'false'};
 delete env.SP_BACKUP_PASSWORD;
 // Never print SQL, contact data, remote output or credentials.
 const result=spawnSync(wrangler,args,{cwd,env,stdio:'ignore',timeout:240000});
 if(result.error||result.status!==0)throw new Error('Falha em etapa Wrangler; confira autenticação, configuração e conectividade no terminal autorizado.');
}
function sqliteFiles(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const p=join(dir,e.name);
  return e.isDirectory()?sqliteFiles(p):e.isFile()&&e.name.endsWith('.sqlite')?[p]:[];
 });
}
export function importDump(sql,tmp,invoke=run){
 if(statSync(sql).size>max)throw new Error('Exportação excede limite experimental de 64 MiB.');
 const dir=join(tmp,'import');mkdirSync(dir,{mode:0o700});
 writeFileSync(join(dir,'wrangler.jsonc'),JSON.stringify(dummy),{mode:0o600});
 // The input is a trusted export from our D1, never an arbitrary attachment.
 invoke(['d1','execute','DB','--local','--file',sql],dir);
 const state=join(dir,'.wrangler','state','v3','d1');
 const candidates=sqliteFiles(state).filter(p=>{
  let db;try{db=new DatabaseSync(p,{readOnly:true});return ['offices','private_documents','sessions'].every(n=>!!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(n));}
  catch{return false}finally{db?.close()}
 });
 if(candidates.length!==1)throw new Error('Não foi possível identificar uma única cópia SQLite de homologação.');
 return candidates[0];
}
export function objectPlan(database){
 const db=new DatabaseSync(database,{readOnly:true});
 try{
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Cópia D1 inconsistente.');
  const docs=db.prepare('SELECT office_id,id,object_key,size,sha256 FROM private_documents WHERE object_key IS NOT NULL ORDER BY office_id,id').all();
  let bytes=0;const seen=new Set();
  for(const d of docs){
   if(!safePart(d.office_id)||!safePart(d.id)||d.object_key!=='private/'+d.office_id+'/'+d.id||seen.has(d.object_key)||!Number.isSafeInteger(d.size)||d.size<1||d.size>524288||! /^[a-f0-9]{64}$/.test(d.sha256??''))throw new Error('Metadados de objeto inválidos.');
   seen.add(d.object_key);bytes+=d.size;
   if(bytes>max/2)throw new Error('Limite experimental de objetos excedido.');
  }
  return docs;
 }finally{db.close()}
}
export async function packageDatabase({database,objectsDir,output,password,fetchObject}){
 if(existsSync(output))throw new Error('O arquivo de saída já existe.');
 if(typeof password!=='string'||password.length<16)throw new Error('Senha de backup deve ter pelo menos 16 caracteres.');
 mkdirSync(objectsDir,{mode:0o700});
 const docs=objectPlan(database);
 for(const row of docs){
  const dest=join(objectsDir,row.object_key);
  mkdirSync(dirname(dest),{recursive:true,mode:0o700});
  await fetchObject(row.object_key,dest);
 }
 const staging=mkdtempSync(join(dirname(output),'.sp-backup-pending-'));
 try{
  const pending=join(staging,'backup.spbackup');
  const result=await createBackup({database,objectsDir,output:pending,password});
  verifyBackup({input:pending,password});
  linkSync(pending,output); // Atomic publication, never replaces an existing file.
  return {...result,verified:true};
 }finally{rmSync(staging,{recursive:true,force:true})}
}
export async function backupPilot({config,expectedDb,output,password,confirm,invoke=run}){
 if(confirm!=='EXPORTAR-HOMOLOGACAO')throw new Error('Confirmação explícita necessária.');
 config=resolve(config);output=resolve(output);
 const c=readConfig(config),errors=validatePilot(c,expectedDb);
 if(errors.length||c.account_id!=='a814dc4c350becdb8afc04afaf5cf32a')throw new Error('Configuração de homologação inválida.');
 if(existsSync(output))throw new Error('O arquivo de saída já existe.');
 if(typeof password!=='string'||password.length<16)throw new Error('Senha de backup deve ter pelo menos 16 caracteres.');
 const tmp=mkdtempSync(join(tmpdir(),'sp-pilot-cloud-backup-'));
 try{
  const sql=join(tmp,'d1.sql');
  // Reads only this verified D1; no migrations, writes, deploy or remote restore.
  invoke(['d1','export',c.d1_databases[0].database_name,'--remote','--skip-confirmation','--output',sql,'--config',config],root);
  const database=importDump(sql,tmp,invoke);
  return await packageDatabase({database,objectsDir:join(tmp,'objects'),output,password,fetchObject:(key,dest)=>invoke(['r2','object','get',c.r2_buckets[0].bucket_name+'/'+key,'--remote','--file',dest,'--config',config],root)});
 }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 process.umask(0o077);
 const [config,output,confirm]=process.argv.slice(2);
 try{
  if(!config||!output)throw new Error('Uso: node scripts/pilot-cloud-backup.mjs CONFIG.jsonc SAIDA.spbackup EXPORTAR-HOMOLOGACAO');
  console.log(await backupPilot({config,expectedDb:process.env.SP_EXPECTED_STAGING_D1,output,password:process.env.SP_BACKUP_PASSWORD,confirm}));
 }catch(e){console.error('Backup não concluído:',e.message);process.exitCode=1;}
}
