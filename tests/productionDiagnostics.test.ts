import test from 'node:test';
import assert from 'node:assert/strict';
import main,{syntheticDiagnosticsEnabled} from '../worker/index.ts';
const origin='https://sistema.ericklima.adv.br',pilot='https://sistema-processos-homologacao.example.workers.dev';
test('diagnóstico exclusivamente nos endereços e flags correspondentes',()=>{
 for(const [url,flag,allowed] of [[origin,'prod',true],[origin,'pilot',false],[pilot,'prod',false],[pilot,'pilot',true],['https://other.example','prod',false],['http://sistema.ericklima.adv.br','prod',false],[origin,'none',false]] as const){
  const env={APP_ORIGIN:url,PRODUCTION_SCANNER_DIAGNOSTICS:flag==='prod'?'1':'0',PILOT_SCANNER_DIAGNOSTICS:flag==='pilot'?'1':'0'};
  assert.equal(syntheticDiagnosticsEnabled(env,new URL(url)),allowed);
 }
 assert.equal(syntheticDiagnosticsEnabled({APP_ORIGIN:pilot,PRODUCTION_SCANNER_DIAGNOSTICS:'1'},new URL(origin)),false);
});
test('diagnóstico exige sessão, administrador, MFA, origem e confirmação exata',async()=>{
 let user:any={id:'u',office_id:'o',global_admin:1,mfa_enabled:1,must_change_password:0};
 const env={APP_ORIGIN:origin,PRODUCTION_SCANNER_DIAGNOSTICS:'1',REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1',MFA_KEY:'a'.repeat(64),DB:{prepare:()=>({bind:()=>({first:async()=>user})})},DOCUMENTS:{},SCANNER:{fetch:()=>{throw Error('scanner não deve ser chamado')}}};
 const req=(body:unknown,orig=origin,session=true)=>new Request(origin+'/api/admin/monitor/synthetic',{method:'POST',headers:{Origin:orig,'Content-Type':'application/json',...(session?{Cookie:'sp_session='+'a'.repeat(64)}:{})},body:JSON.stringify(body)});
 assert.equal((await main.fetch(req({confirm:'TESTAR'},origin,false),env as any)).status,401);
 assert.equal((await main.fetch(req({confirm:'TESTAR'},'https://other.example'),env as any)).status,403);
 for(const override of [{global_admin:0},{mfa_enabled:0},{must_change_password:1}]){
  user={global_admin:1,mfa_enabled:1,must_change_password:0,...override};
  assert.equal((await main.fetch(req({confirm:'TESTAR'}),env as any)).status,403);
 }
 user={global_admin:1,mfa_enabled:1,must_change_password:0};
 assert.equal((await main.fetch(req({confirm:'TESTAR',data:'extra'}),env as any)).status,422);
 assert.equal((await main.fetch(req({confirm:'TESTAR'}),{...env,PRODUCTION_SCANNER_DIAGNOSTICS:'0'} as any)).status,404);
});
