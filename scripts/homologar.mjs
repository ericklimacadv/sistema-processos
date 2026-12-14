// Publica a versão atual (dist-pilot) SOMENTE no ambiente de homologação.
// Preserva bindings, variáveis e segredos da versão ativa; aplica migrações
// pendentes apenas no D1 de homologação após confirmação; nunca toca produção.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {account,app,db,activeVersion,configFromActive,verifyCandidate} from './integrate-scanner-config.mjs';
const root=process.cwd(),wrangler=join(root,'node_modules/.bin/wrangler');
const temp=mkdtempSync(join(tmpdir(),'sp-homologar-')),cfg=join(root,'.homologar-temporario.jsonc'),out=join(temp,'output.jsonl');
const env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false',WRANGLER_OUTPUT_FILE_PATH:out};
delete env.WRANGLER_OUTPUT_FILE_DIRECTORY;
class Cancelled extends Error{}
// Remove arquivo temporário gerado por execução anterior interrompida (só se for deste script).
const stale=f=>{try{if(fs.existsSync(f)&&JSON.parse(fs.readFileSync(f,'utf8')).name==='sistema-processos-homologacao')fs.rmSync(f,{force:true});}catch{}};
let stage='pré-verificação',created=false;
const cli=(args,inherit=false)=>execFileSync(wrangler,args,{env,cwd:root,encoding:'utf8',stdio:inherit?'inherit':['ignore','pipe','pipe'],maxBuffer:8*1024*1024,timeout:300000});
const json=args=>JSON.parse(cli(args));
const status=()=>activeVersion(json(['deployments','status','--name',app,'--json','--config',cfg]));
const version=id=>json(['versions','view',id,'--name',app,'--json','--config',cfg]);
const ask=async q=>{const rl=createInterface({input:process.stdin,output:process.stdout});const a=await rl.question(q);rl.close();return a.trim();};
try{
 stale(cfg);
 if(!existsSync(wrangler)||!existsSync(join(root,'dist-pilot/worker.mjs'))||existsSync(cfg))throw Error('Execute pelo scripts/homologar.sh.');
 writeFileSync(cfg,JSON.stringify({name:app,account_id:account}),{mode:0o600,flag:'wx'});created=true;
 if(!cli(['whoami','--config',cfg]).includes(account))throw Error('Conta Cloudflare diferente da esperada.');
 stage='leitura da versão ativa de homologação';
 const oldId=status(),previous=version(oldId),config=configFromActive(previous);
 if(!previous.resources?.bindings?.some(b=>b.name==='SCANNER'&&b.type==='service'))throw Error('Homologação sem scanner; abortado.');
 writeFileSync(cfg,JSON.stringify({...config,d1_databases:[{binding:'DB',database_name:app,database_id:db,migrations_dir:'migrations'}]},null,2),{mode:0o600});
 console.log('Alvo conferido: '+app+' (banco '+db+'). Produção não é acessada por este script.');
 stage='migrações de homologação';
 const pending=cli(['d1','migrations','list',app,'--remote','--config',cfg]);
 console.log(pending);
 if(/\d{4}_[a-z0-9_]+\.sql/i.test(pending)){
  if(await ask('Digite APLICAR para aplicar as migrações listadas acima SOMENTE no banco de homologação: ')!=='APLICAR'){console.log('Cancelado sem alterações.');throw new Cancelled();}
  cli(['d1','migrations','apply',app,'--remote','--config',cfg],true);
 }else console.log('Nenhuma migração pendente.');
 if(await ask('Digite HOMOLOGAR para publicar a versão compilada na homologação: ')!=='HOMOLOGAR'){console.log('Cancelado. Migrações aditivas aplicadas não afetam a versão atual.');throw new Cancelled();}
 stage='upload da versão sem troca de tráfego';
 if(status()!==oldId)throw Error('Versão ativa mudou durante a execução.');
 cli(['versions','upload','--config',cfg,'--no-bundle','--keep-vars','--strict','--message','Homologacao RC18']);
 const newId=readFileSync(out,'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(e=>e.type==='version-upload'&&e.worker_name===app).at(-1)?.version_id;
 if(!/^[a-f0-9-]{36}$/i.test(newId??'')||newId===oldId)throw Error('Versão enviada não identificada.');
 stage='validação da versão enviada';
 verifyCandidate(previous,version(newId));
 stage='ativação da versão';
 cli(['versions','deploy',newId+'@100%','--config',cfg,'--yes','--message','Homologacao RC18']);
 if(status()!==newId)throw Error('Ativação não confirmada.');
 console.log('HOMOLOGAÇÃO ATUALIZADA. Versão nova: '+newId);
 console.log('Para voltar à versão anterior: npx wrangler versions deploy '+oldId+'@100% --name '+app);
}catch(e){
 if(e instanceof Cancelled){console.log('Cancelado. Nenhuma alteração adicional feita.');}else{
 console.error('INTERROMPIDO na etapa: '+stage+'. '+(e instanceof Error&&e.message.length<200?e.message:'')+' Não repita sem conferir. Envie somente esta mensagem.');
 process.exitCode=1;
}}finally{if(created)rmSync(cfg,{force:true});rmSync(temp,{recursive:true,force:true});}
