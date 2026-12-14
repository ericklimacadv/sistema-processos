// Fail-closed local preflight: no deploy, no remote discovery, no secrets printed.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {validateConfig} from './check-production-config.mjs';
export const stagingNames={app:'sistema-processos-homologacao',bucket:'sistema-processos-homologacao-documentos',scanner:'sistema-processos-scanner-homologacao'};
export function validateStaging(app,bridge,expectedDb){
 const errors=validateConfig(app);
 if(!app||!bridge||typeof app!=='object'||typeof bridge!=='object')return [...errors,'Configuração do bridge ausente.'];
 const actualDb=app.d1_databases?.find(d=>d.binding==='DB');
 if(app.name!==stagingNames.app||actualDb?.database_name!==stagingNames.app||!expectedDb||actualDb?.database_id!==expectedDb)errors.push('Alvo D1/Worker não corresponde ao banco de homologação previamente verificado.');
 if(app.r2_buckets?.length!==1||app.r2_buckets[0].bucket_name!==stagingNames.bucket)errors.push('Bucket deve ser o próprio da homologação.');
 if(app.services?.length!==1||app.services[0].service!==stagingNames.scanner||bridge.name!==stagingNames.scanner)errors.push('Scanner deve ser exclusivo da homologação.');
 if(app.d1_databases?.length!==1||app.env||bridge.env)errors.push('Não misture ambientes ou bancos na mesma configuração.');
 let host;try{host=new URL(app.vars.APP_ORIGIN).hostname;}catch{}
 const routes=app.routes;
 if(app.route||!host||host.endsWith('.workers.dev')||!routes||routes.length!==1||routes[0].pattern!==host||routes[0].custom_domain!==true||routes[0].previews_enabled===true||routes[0].enabled===false)errors.push('Configure um único domínio personalizado HTTPS, sem rotas de prévia.');
 if(bridge.main!=='bridge.ts'||bridge.workers_dev!==false||bridge.preview_urls!==false||bridge.route||bridge.routes?.length)errors.push('Bridge deve ser privado, sem URL ou rota pública.');
 let url;try{url=new URL(bridge.vars.SCANNER_ORIGIN);}catch{}
 if(!url||url.protocol!=='https:'||url.origin!==bridge.vars.SCANNER_ORIGIN||/SUBSTITUIR|PLACEHOLDER|localhost|127\.0\.0\.1/i.test(url.hostname)||url.hostname===host)errors.push('Origem HTTPS exclusiva do gateway ainda não configurada.');
 if(Object.keys(bridge.vars??{}).some(k=>/SECRET|TOKEN|PASSWORD|MFA_KEY|API_KEY/i.test(k)))errors.push('Não inclua segredos do bridge em vars.');
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const read=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\s*\/\/.*$/gm,''));
  const errors=validateStaging(read(process.argv[2]),read(process.argv[3]),process.env.SP_EXPECTED_STAGING_D1);
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
  else console.log('Pré-verificação estrutural aprovada. Ainda exige verificação de Cloudflare Access, bucket privado, TLS, credenciais e homologação real.');
 }catch{console.error('Uso: SP_EXPECTED_STAGING_D1=<id-verificado> node scripts/check-staging-deploy.mjs APP.jsonc BRIDGE.jsonc');process.exitCode=1;}
}
