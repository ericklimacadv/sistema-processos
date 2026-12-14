import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateConfig} from '../scripts/check-production-config.mjs';
test('pré-verificação de configuração rejeita placeholders e segredos em arquivo',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.production.example.jsonc',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
 assert.ok(validateConfig(config).length>=4);
 config.vars.APP_ORIGIN='https://homologacao.example.test';
 config.d1_databases[0].database_id='12345678-1234-1234-1234-123456789abc';
 config.r2_buckets[0].bucket_name='homologacao-ficticia';
 config.services[0].service='scanner-ficticio';
 assert.deepEqual(validateConfig(config),[]);
 config.vars.MFA_KEY='not-a-real-secret';assert.ok(validateConfig(config).some(e=>e.includes('segredos')));
 config.assets.run_worker_first=[];assert.ok(validateConfig(config).some(e=>e.includes('Assets')));
});
test('homologação e produção exigem recursos independentes e não aceitam URLs públicas alternativas',async()=>{
 const {validatePair}=await import('../scripts/check-environments.mjs');
 const make=(suffix:string)=>({name:'sp-'+suffix,main:'worker/index.ts',workers_dev:false,preview_urls:false,assets:{directory:'./dist-release/client',run_worker_first:['/api/*']},vars:{APP_ORIGIN:'https://'+suffix+'.example.test',REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1'},d1_databases:[{binding:'DB',database_name:'sp-'+suffix,database_id:'12345678-1234-1234-1234-123456789ab'+(suffix==='stage'?'1':'2'),migrations_dir:'migrations'}],r2_buckets:[{binding:'DOCUMENTS',bucket_name:'sp-'+suffix}],services:[{binding:'SCANNER',service:'scanner-'+suffix}]});
 const stage=make('stage'),prod=make('prod');
 assert.deepEqual(validatePair(stage,prod),[]);
 assert.equal(validatePair(stage,structuredClone(stage)).length,5);
 assert.ok(validateConfig({...stage,preview_urls:true}).some(e=>e.includes('prévia')));
 assert.ok(validateConfig({...stage,services:[{binding:'SCANNER',service:stage.name}]}).some(e=>e.includes('próprio')));
});

test('pré-implantação de homologação exige alvo exato, domínio único e bridge privado',async()=>{
 const {validateStaging,stagingNames}=await import('../scripts/check-staging-deploy.mjs');
 const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
 const app=read('../wrangler.staging.example.jsonc'),bridge=read('../scanner/wrangler.staging.example.jsonc');
 const id='12345678-1234-1234-1234-123456789abc';
 assert.ok(validateStaging(app,bridge,id).length>=3);
 app.d1_databases[0].database_id=id;
 app.vars.APP_ORIGIN='https://homologacao.example.test';
 app.routes[0].pattern='homologacao.example.test';
 bridge.vars.SCANNER_ORIGIN='https://scanner.example.test';
 assert.deepEqual(validateStaging(app,bridge,id),[]);
 assert.ok(validateStaging(app,bridge,'another-db').some(e=>e.includes('alvo')||e.includes('Alvo')));
 assert.ok(validateStaging({...app,name:'sistema-processos'},bridge,id).length);
 assert.ok(validateStaging({...app,routes:[...app.routes,{pattern:'outro.example.test',custom_domain:true}]},bridge,id).length);
 assert.ok(validateStaging(app,{...bridge,routes:[{pattern:'scanner.example.test',custom_domain:true}]},id).length);
 assert.ok(validateStaging(app,{...bridge,vars:{...bridge.vars,SCANNER_TOKEN:'fake'}},id).length);
 assert.equal(app.r2_buckets[0].bucket_name,stagingNames.bucket);
});
