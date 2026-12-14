import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function validateConfig(c){
 const errors=[];
 if(!c||typeof c!=='object')return ['Configuração inválida.'];
 const placeholder=v=>typeof v!=='string'||!v.trim()||/SUBSTITUIR|PLACEHOLDER|00000000-0000-0000-0000-000000000000/i.test(v);
 if(placeholder(c.name))errors.push('Nome da aplicação inválido.');
 if(c.workers_dev!==false||c.preview_urls!==false)errors.push('Desative workers.dev e URLs de prévia; use somente o domínio autorizado.');
 if(c.main!=='worker/index.ts')errors.push('Entrada Worker incompatível.');
 let origin;try{origin=new URL(c.vars?.APP_ORIGIN)}catch{}
 if(!origin||origin.protocol!=='https:'||origin.origin!==c.vars.APP_ORIGIN||placeholder(c.vars.APP_ORIGIN)||['localhost','127.0.0.1','[::1]'].includes(origin.hostname))errors.push('APP_ORIGIN deve ser a origem HTTPS definitiva.');
 if(c.vars?.REQUIRE_PRIVATE_STORAGE!=='1'||c.vars?.REQUIRE_DOCUMENT_SCAN!=='1')errors.push('Armazenamento privado e verificação de documentos são obrigatórios.');
 if(Object.keys(c.vars??{}).some(k=>/SECRET|TOKEN|PASSWORD|MFA_KEY|API_KEY/i.test(k)))errors.push('Não inclua segredos em vars.');
 const db=c.d1_databases?.find(d=>d.binding==='DB');
 if(!db||placeholder(db.database_id)||!(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(db.database_id))||placeholder(db.database_name)||db.migrations_dir!=='migrations')errors.push('Binding D1 DB não configurado.');
 const r2=c.r2_buckets?.find(d=>d.binding==='DOCUMENTS');
 if(!r2||placeholder(r2.bucket_name))errors.push('Binding R2 DOCUMENTS não configurado.');
 const scanner=c.services?.find(d=>d.binding==='SCANNER');
 if(!scanner||placeholder(scanner.service))errors.push('Binding SCANNER não configurado.');
 if(c.services?.some(s=>s.service===c.name))errors.push('Scanner não pode apontar para o próprio Worker.');
 if(c.assets?.directory!=='./dist-release/client'||!c.assets?.run_worker_first?.includes('/api/*'))errors.push('Assets de produção e precedência da API inválidos.');
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const path=process.argv[2];if(!path){console.error('Uso: node scripts/check-production-config.mjs CONFIG.jsonc');process.exitCode=1;}else{
 try{const c=JSON.parse(readFileSync(path,'utf8').replace(/^\s*\/\/.*$/gm,''));const errors=validateConfig(c);if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Estrutura da configuração aprovada. Não confirma existência, permissões privadas, scanner ou segredos dos serviços remotos.');}catch(e){console.error('Configuração não pôde ser lida: '+e.message);process.exitCode=1;}
 }
}
