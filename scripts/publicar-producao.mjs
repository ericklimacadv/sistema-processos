// Publica a versão desta pasta em PRODUÇÃO (sistema.ericklima.adv.br).
// Exige backup recente e antivírus em dia; preserva variáveis (inclusive
// ACCESS_EMAILS) e segredos da versão ativa; confirma cada etapa remota;
// volta automaticamente à versão anterior se a verificação pós-publicação falhar.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline/promises';
const root=process.cwd(),app='sistema-processos-producao',account='a814dc4c350becdb8afc04afaf5cf32a',origin='https://sistema.ericklima.adv.br';
const accessTeam='https://shy-bonus-5848.cloudflareaccess.com';
const wrangler=join(root,'node_modules/.bin/wrangler'),cfg=join(root,'.publicar-producao-temporario.jsonc');
class Cancelled extends Error{}
// Remove arquivo temporário gerado por execução anterior interrompida (só se for deste script).
const stale=f=>{try{if(fs.existsSync(f)&&JSON.parse(fs.readFileSync(f,'utf8')).name==='sistema-processos-producao')fs.rmSync(f,{force:true});}catch{}};
let stage='pré-verificação',tmp,created=false;
const ask=async q=>{const rl=createInterface({input:process.stdin,output:process.stdout});const a=await rl.question(q);rl.close();return a.trim();};
const isAccessRedirect=(status,location)=>{try{const u=new URL(location);return [301,302,303,307,308].includes(status)&&u.origin===accessTeam&&u.pathname.startsWith('/cdn-cgi/access/login/');}catch{return false;}};
const normalize=v=>{
 const b=v?.resources?.bindings,rt=v?.resources?.script_runtime;assert.ok(Array.isArray(b)&&rt);
 const out={};for(const x of b){assert.ok(!(x.name in out));out[x.name]={type:x.type,text:x.type==='plain_text'?x.text:undefined,id:x.id,bucket:x.bucket_name,service:x.service,environment:x.environment};}
 return {bindings:out,date:rt.compatibility_date,flags:[...(rt.compatibility_flags??[])].sort()};
};
try{
 assert.ok(process.stdin.isTTY&&process.stdout.isTTY,'Execute no Terminal.');
 assert.ok(fs.existsSync(wrangler)&&fs.existsSync(join(root,'dist-release/production.mjs')),'Execute pelo scripts/publicar-producao.sh.');
 stage='backup e antivírus do Mac';
 const backupDir=join(homedir(),'.sistema-processos-producao-backups'),now=Date.now();
 const recent=fs.existsSync(backupDir)&&fs.readdirSync(backupDir).some(f=>/^diario-\d{8}\.spbackup2$/.test(f)&&now-fs.statSync(join(backupDir,f)).mtimeMs<12*3600000);
 assert.ok(recent,'Nenhum backup das últimas 12 horas. Rode antes: bash ~/.sistema-processos-rotinas/executar.sh --agora');
 const scannerDay=fs.readFileSync(join(homedir(),'.sistema-processos-rotinas/antivirus/ultimo-sucesso'),'utf8').trim();
 assert.ok([new Date(now).toISOString().slice(0,10),new Date(now-86400000).toISOString().slice(0,10)].includes(scannerDay),'Antivírus sem atualização recente (último sucesso: '+scannerDay+').');
 console.log('Backup recente e antivírus em dia ('+scannerDay+').');
 stage='configuração';
 const file=JSON.parse(fs.readFileSync(join(root,'deploy/producao/wrangler.jsonc'),'utf8'));
 assert.equal(file.name,app);assert.equal(file.account_id,account);
 const config={...file,main:'dist-release/production.mjs',assets:{...file.assets,directory:'./dist-release/client'},d1_databases:file.d1_databases.map(d=>({...d,migrations_dir:'migrations'}))};
 stale(cfg);assert.ok(!fs.existsSync(cfg),'Remova o arquivo '+cfg+' e tente de novo.');fs.writeFileSync(cfg,JSON.stringify(config,null,2),{mode:0o600,flag:'wx'});created=true;
 tmp=fs.mkdtempSync(join(tmpdir(),'sp-producao-'));
 const out=join(tmp,'output.jsonl'),env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false',WRANGLER_OUTPUT_FILE_PATH:out};
 delete env.WRANGLER_OUTPUT_FILE_DIRECTORY;
 const cli=(args,inherit=false)=>execFileSync(wrangler,[...args,'--config',cfg],{env,cwd:root,encoding:'utf8',stdio:inherit?'inherit':['ignore','pipe','pipe'],timeout:300000,maxBuffer:8*1024*1024});
 const json=args=>JSON.parse(cli(args));
 assert.ok(cli(['whoami']).includes(account),'Conta Cloudflare diferente da esperada.');
 const active=()=>{const v=json(['deployments','status','--name',app,'--json'])?.versions;assert.ok(v?.length===1&&v[0].percentage===100);return v[0].version_id;};
 const view=id=>normalize(json(['versions','view',id,'--name',app,'--json']));
 stage='leitura da versão ativa de produção';
 const old=active(),before=view(old);
 for(const [k,v] of Object.entries(file.vars))assert.equal(before.bindings[k]?.text,v,'Variável '+k+' da produção difere de deploy/producao/wrangler.jsonc; abortado sem alterações.');
 assert.equal(before.bindings.MFA_KEY?.type,'secret_text');assert.equal(before.bindings.SCANNER?.service,file.services[0].service);assert.equal(before.bindings.SCANNER?.environment,file.services[0].environment,'Ambiente do binding SCANNER difere de deploy/producao/wrangler.jsonc.');
 assert.equal(before.bindings.DB?.id,file.d1_databases[0].database_id);assert.equal(before.bindings.DOCUMENTS?.bucket,file.r2_buckets[0].bucket_name);
 console.log('Versão ativa: '+old+'. Variáveis (incluindo os 4 e-mails do Access), banco, bucket, scanner e segredos conferidos.');
 const asset=fs.readdirSync(join(root,'dist-release/client/assets')).find(f=>f.endsWith('.js'));
 const checkAccess=async()=>{for(const path of ['/','/api/me','/assets/'+asset]){const r=await fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(12000)});const ok=isAccessRedirect(r.status,r.headers.get('location'));await r.body?.cancel();assert.ok(ok,'Access não protegeu '+path);}};
 stage='proteção Access (antes)';await checkAccess();
 stage='migrações de produção';
 const list=cli(['d1','migrations','list',file.d1_databases[0].database_name,'--remote']);
 const pending=[...new Set(list.match(/\d{4}_[a-z0-9_]+\.sql/gi)??[])];
 assert.ok(pending.every(m=>['0025_office_full_view.sql','0026_case_finance_only.sql'].includes(m)),'Migrações pendentes inesperadas: '+pending.join(', '));
 if(pending.length){
  console.log('Migrações pendentes na PRODUÇÃO: '+pending.join(', ')+' (somente acrescentam tabela/coluna; não alteram dados).');
  if(await ask('Digite MIGRAR para aplicá-las no banco de produção: ')!=='MIGRAR'){console.log('Cancelado sem alterações.');throw new Cancelled();}
  cli(['d1','migrations','apply',file.d1_databases[0].database_name,'--remote'],true);
  const again=cli(['d1','migrations','list',file.d1_databases[0].database_name,'--remote']);
  assert.ok(!/\d{4}_[a-z0-9_]+\.sql/i.test(again),'Migrações não confirmadas.');
  console.log('Migrações aplicadas. A versão atual continua funcionando normalmente com o banco migrado.');
 }else console.log('Nenhuma migração pendente.');
 if(await ask('Digite PUBLICAR para publicar a nova versão em PRODUÇÃO: ')!=='PUBLICAR'){console.log('Cancelado. Produção continua na versão '+old+'.');throw new Cancelled();}
 stage='upload sem troca de tráfego';
 assert.equal(active(),old);
 // Para o upload, a configuração local espelha exatamente a remota (o --strict recusa qualquer diferença):
 // database_name/migrations_dir só servem aos comandos de migração e não existem no Worker publicado.
 fs.writeFileSync(cfg,JSON.stringify({...config,d1_databases:file.d1_databases.map(d=>({binding:d.binding,database_id:d.database_id}))},null,2),{mode:0o600});
 cli(['versions','upload','--no-bundle','--keep-vars','--strict','--message','RC18 permissoes Paulo/Financeiro']);
 const next=fs.readFileSync(out,'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(e=>e.type==='version-upload'&&e.worker_name===app).at(-1)?.version_id;
 assert.ok(/^[a-f0-9-]{36}$/i.test(next??'')&&next!==old,'Versão enviada não identificada.');
 stage='comparação da versão enviada';
 assert.deepEqual(view(next),before,'A nova versão não preserva exatamente a configuração atual.');
 assert.equal(active(),old);
 stage='publicação';
 try{
  cli(['versions','deploy',next+'@100%','--yes','--message','RC18 permissoes Paulo/Financeiro']);
  assert.equal(active(),next);assert.deepEqual(view(next),before);
  stage='proteção Access (depois)';await checkAccess();
 }catch(e){
  stage='retorno automático à versão anterior';
  if(active()!==old)cli(['versions','deploy',old+'@100%','--yes','--message','Retorno automatico']);
  assert.equal(active(),old);await checkAccess();
  throw Error('Publicação revertida para '+old+'.');
 }
 console.log('\nPRODUÇÃO ATUALIZADA. Versão nova: '+next+' | versão anterior: '+old);
 console.log('Para voltar à versão anterior: npx wrangler versions deploy '+old+'@100% --name '+app);
}catch(e){
 if(e instanceof Cancelled){console.log('Nenhuma alteração adicional feita.');}else{
 const detail=e&&typeof e==='object'?[e.stderr,e.stdout].filter(x=>typeof x==='string'&&x.trim()).join('\n'):'';
 if(detail)console.error('--- saída do wrangler (sem segredos) ---\n'+detail.split('\n').filter(l=>l.trim()&&!/token|secret|password|authorization/i.test(l)).slice(-70).join('\n')+'\n---');
 else if(e instanceof Error)console.error(e.message.split('\n').slice(0,6).join('\n'));
 console.error('INTERROMPIDO na etapa: '+stage+'. Envie um print desta tela.');
 process.exitCode=1;
}}finally{if(created)fs.rmSync(cfg,{force:true});if(tmp)fs.rmSync(tmp,{recursive:true,force:true});}
