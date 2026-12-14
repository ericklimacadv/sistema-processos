// Structural checks for the separate synthetic-data pilot. No deploy or remote verification.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {stagingNames} from './check-staging-deploy.mjs';
export function validatePilot(c,expectedDb){
 const e=[],v=c?.vars??{};
 if(c?.name!==stagingNames.app||c?.main!=='worker/pilot.ts'||v.SYNTHETIC_TEST_ONLY!=='1')e.push('Entrada exclusiva de homologação fictícia obrigatória.');
 const db=c?.d1_databases?.[0];
 if(c?.d1_databases?.length!==1||db?.binding!=='DB'||db?.database_name!==stagingNames.app||db?.database_id!==expectedDb||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(expectedDb??'')||db?.migrations_dir!=='migrations')e.push('Banco D1 deve ser o alvo de homologação verificado.');
 if(c?.r2_buckets?.length!==1||c.r2_buckets[0]?.binding!=='DOCUMENTS'||c.r2_buckets[0]?.bucket_name!==stagingNames.bucket)e.push('Bucket exclusivo obrigatório.');
 if(c?.workers_dev!==false||c?.preview_urls!==false||c?.route||c?.routes?.length||c?.env||c?.access?.dev)e.push('A implantação inicial deve ser privada, sem previews, rotas, bridge ou simulação de acesso.');
 const services=Array.isArray(c?.services)?c.services:[];
 if(c?.services!==undefined&&!Array.isArray(c.services))e.push('Bindings de serviço inválidos.');
 if(v.PILOT_SCANNER_DIAGNOSTICS==='1'){
 if(services.length!==1||services[0]?.binding!=='SCANNER'||services[0]?.service!=='sistema-processos-scanner-container-homologacao'||Object.keys(services[0]??{}).some(k=>!['binding','service'].includes(k)))e.push('Diagnóstico exige exclusivamente o scanner privado de homologação.');
 }else if(services.length||v.PILOT_SCANNER_DIAGNOSTICS!==undefined&&v.PILOT_SCANNER_DIAGNOSTICS!=='0')e.push('Binding de scanner não permitido sem diagnóstico explícito.');
 if(c?.assets?.run_worker_first!==true||c?.assets?.binding!=='ASSETS'||c?.assets?.directory!=='./dist-pilot/client'||c?.assets?.not_found_handling!=='single-page-application')e.push('Todos os assets devem passar pelo controle de acesso.');
 if(!/^https:\/\/sistema-processos-homologacao\.[a-z0-9-]+\.workers\.dev$/.test(v.APP_ORIGIN??'')||!/^[a-f0-9]{64}$/i.test(v.ACCESS_AUD??'')||!/^https:\/\/[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/.test(v.ACCESS_TEAM??''))e.push('Origem, equipe e AUD reais do Cloudflare Access obrigatórios.');
 if(typeof v.ACCESS_EMAILS!=='string'||v.ACCESS_EMAILS.split(',').some(s=>!/^\S+@[^@\s]+\.\S+$/.test(s.trim())||s.includes('*')))e.push('Informe emails individuais autorizados.');
 if(v.REQUIRE_PRIVATE_STORAGE!=='1'||v.REQUIRE_DOCUMENT_SCAN!=='1'||Object.keys(v).some(k=>/SECRET|TOKEN|PASSWORD|MFA_KEY|API_KEY/i.test(k)))e.push('Proteções obrigatórias; segredos fora de vars.');
 return e;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const c=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\s*\/\/.*$/gm,''));const errors=validatePilot(c,process.env.SP_EXPECTED_STAGING_D1);if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Estrutura aprovada para implantação inicial privada. Access, emails, segredos e autorização devem ser verificados remotamente antes de habilitar workers.dev.');}catch{console.error('Uso: SP_EXPECTED_STAGING_D1=<id> node scripts/check-pilot-config.mjs CONFIG.jsonc');process.exitCode=1;}
}
