import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir,homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {account,app,activeVersion,configFromActive,verifyCandidate} from './integrate-scanner-config.mjs';
const wrangler=join(homedir(),'Downloads/Backup-Seguro-Sistema-Processos/node_modules/.bin/wrangler');
const root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'sp-integrate-')),cfg=join(root,'.integrar-temporario.jsonc'),out=join(temp,'output.jsonl');
const env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false',WRANGLER_OUTPUT_FILE_PATH:out};
delete env.WRANGLER_OUTPUT_FILE_DIRECTORY;
let stage='pré-verificação',createdConfig=false;
function cli(args){return execFileSync(wrangler,args,{env,cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:8*1024*1024,timeout:240000});}
const json=(args)=>JSON.parse(cli(args));
const status=()=>activeVersion(json(['deployments','status','--name',app,'--json','--config',cfg]));
const version=id=>json(['versions','view',id,'--name',app,'--json','--config',cfg]);
try{
 if(!existsSync(wrangler)||!existsSync(join(root,'dist-pilot/worker.mjs'))||existsSync(cfg))throw Error();
 // Only a minimal local config for the read-only remote calls.
 writeFileSync(cfg,JSON.stringify({name:app,account_id:account}),{mode:0o600,flag:'wx'});createdConfig=true;
 if(!cli(['whoami','--config',cfg]).includes(account))throw Error();
 const oldId=status(),previous=version(oldId),config=configFromActive(previous);
 console.log('Configuração remota verificada: ambiente de homologação, banco e bucket exclusivos. Variáveis e credenciais serão preservadas.');
 writeFileSync(cfg,JSON.stringify(config,null,2),{mode:0o600});
 console.log('Apenas o diagnóstico sintético será ativado. Nenhum anexo real, migração ou alteração de rotas/Access.');
 const rl=createInterface({input:process.stdin,output:process.stdout});
 const answer=await rl.question('Digite INTEGRAR para publicar a atualização controlada: ');rl.close();
 if(answer!=='INTEGRAR'){console.log('Cancelado sem alterações remotas.');process.exitCode=0;}
 else{
  stage='upload da versão sem troca de tráfego';
  if(status()!==oldId)throw Error();
  cli(['versions','upload','--config',cfg,'--no-bundle','--keep-vars','--strict','--message','Diagnóstico sintético de anexos']);
  stage='validação da versão enviada';
  const entries=readFileSync(out,'utf8').trim().split('\n').map(JSON.parse).filter(e=>e.type==='version-upload'&&e.worker_name===app);
  const newId=entries.at(-1)?.version_id;
  if(!/^[a-f0-9-]{36}$/i.test(newId??'')||newId===oldId)throw Error();
  verifyCandidate(previous,version(newId));
  if(status()!==oldId)throw Error();
  console.log('Versão enviada e conferida. Bindings, variáveis e nomes dos segredos preservados.');
  stage='ativação da versão';
  cli(['versions','deploy',newId+'@100%','--config',cfg,'--yes','--message','Diagnóstico sintético de anexos']);
  if(status()!==newId)throw Error();
  console.log('INTEGRAÇÃO DE HOMOLOGAÇÃO PUBLICADA. Versão anterior: '+oldId);
  console.log('Entre como administrador com MFA, abra Monitoramento operacional e execute Testar antivírus e R2. Ainda não liberar anexos.');
 }
}catch{
 console.error('INTERROMPIDO: '+stage+'. Não repita a implantação. Envie somente esta mensagem. Se a falha foi na ativação, a versão ativa precisa ser conferida.');
 process.exitCode=1;
}finally{if(createdConfig)rmSync(cfg,{force:true});rmSync(temp,{recursive:true,force:true});}
