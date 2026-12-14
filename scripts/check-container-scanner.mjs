// Local preflight only. No Cloudflare API calls and no deployment.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export function validateContainerScanner(c,now=new Date()){
 const errors=[],v=c?.containers?.[0],img=v?.images?.base,day=img?.build_vars?.SIGNATURE_DAY;
 if(c?.name!=='sistema-processos-scanner-container-homologacao'||c?.main!=='cloudflare/worker.ts')errors.push('Alvo deve ser o Worker exclusivo de homologação.');
 if(c?.workers_dev!==false||c?.preview_urls!==false||c?.route||c?.routes?.length||c?.env||c?.triggers||c?.services?.length||c?.d1_databases?.length||c?.r2_buckets?.length||c?.vars&&Object.keys(c.vars).length)errors.push('Worker privado, sem rotas, cron agendado, dados ou segredos em configuração.');
 if(c?.containers?.length!==1||v?.class_name!=='ScannerContainer'||v?.scheduling_policy!=='durable_object'||Object.keys(v??{}).some(k=>!['class_name','scheduling_policy','images','observability'].includes(k))||Object.keys(v?.images??{}).length!==1||img?.dockerfile!=='cloudflare/Dockerfile'||img?.build_context!=='.'||Object.keys(img?.build_vars??{}).length!==1)errors.push('Contêiner único, sob demanda, com imagem local exclusiva.');
 if(day!==now.toISOString().slice(0,10))errors.push('SIGNATURE_DAY deve ser a data UTC atual, para evitar cache de bases antigas.');
 const binding=c?.durable_objects?.bindings?.[0],exp=c?.exports?.ScannerContainer;
 if(c?.durable_objects?.bindings?.length!==1||binding?.name!=='SCANNER_CONTAINER'||binding?.class_name!=='ScannerContainer'||binding?.script_name||Object.keys(c?.exports??{}).length!==1||exp?.type!=='durable-object'||exp?.storage!=='sqlite'||c?.migrations?.length)errors.push('Durable Object exclusivo com SQLite e sem migrações conflitantes.');
 if(c?.observability?.enabled!==false||v?.observability?.enabled!==false)errors.push('Logs do Worker e contêiner devem ficar desativados neste teste.');
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const c=JSON.parse(readFileSync(process.argv[2],'utf8'));const e=validateContainerScanner(c);if(e.length)throw Error(e.join('\n'));console.log('Estrutura local aprovada. Não autoriza cobrança, deploy, vinculação ou documentos reais.');}
 catch(e){console.error(e.message);process.exitCode=1;}
}
