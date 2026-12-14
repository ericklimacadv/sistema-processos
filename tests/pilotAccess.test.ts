import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pilotAccess} from '../worker/pilotAccess.ts';
import {fallbackPilotKeys} from '../worker/pilotKeys.ts';
import {pilotSetupPage} from '../worker/pilotSetup.ts';
import pilot from '../worker/pilot.ts';
import {validatePilot} from '../scripts/check-pilot-config.mjs';
const enc=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
const env={ACCESS_TEAM:'https://pilot-test.cloudflareaccess.com',ACCESS_AUD:'a'.repeat(64),ACCESS_EMAILS:'tester@example.test'};
test('piloto exige JWT real assinado, audiência, emissor, validade e email individual',async()=>{
 const now=Date.now(),t=Math.floor(now/1000);
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key',alg:'RS256'};
 const payload={type:'app',iss:env.ACCESS_TEAM,aud:[env.ACCESS_AUD],exp:t+120,iat:t-1,sub:'synthetic',email:'tester@example.test'};
 const sign=async(p=payload,h={alg:'RS256',kid:'test-key'})=>{
  const unsigned=enc(h)+'.'+enc(p);const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(unsigned));return unsigned+'.'+Buffer.from(signature).toString('base64url');
 };
 const fetcher=async(u:unknown)=>{assert.equal(u,env.ACCESS_TEAM+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});};
 const req=(token?:string)=>new Request('https://synthetic.example.test',{headers:token?{'Cf-Access-Jwt-Assertion':token}:{}});
 const valid=await sign();
 const cookie=(token:string,header?:string)=>new Request('https://synthetic.example.test',{headers:{Cookie:'other=value; CF_Authorization='+token,...(header===undefined?{}:{'Cf-Access-Jwt-Assertion':header})}});
 assert.equal(await pilotAccess(cookie(valid),env,fetcher as typeof fetch,now),true);
 assert.equal(await pilotAccess(cookie(valid,'invalid'),env,fetcher as typeof fetch,now),false);
 assert.equal(await pilotAccess(cookie(valid+'; CF_Authorization='+valid),env,fetcher as typeof fetch,now),false);
 assert.equal(await pilotAccess(cookie(await sign({...payload,type:'org'})),env,fetcher as typeof fetch,now),false);
 assert.equal(await pilotAccess(cookie(await sign({...payload,email:'other@example.test'})),env,fetcher as typeof fetch,now),false);
 const reasons:string[]=[];
 assert.equal(await pilotAccess(req(),env,fetcher as typeof fetch,now,r=>reasons.push(r)),false);
 assert.deepEqual(reasons,['missing-or-invalid-token']);
 assert.equal(await pilotAccess(req(valid),env,fetcher as typeof fetch,now),true);
 assert.equal(await pilotAccess(req(),env,fetcher as typeof fetch,now),false);
 for(const p of [{...payload,email:'other@example.test'},{...payload,iss:'https://other.cloudflareaccess.com'},{...payload,aud:['b'.repeat(64)]},{...payload,exp:t},{...payload,iat:t+120}]){
  assert.equal(await pilotAccess(req(await sign(p)),env,fetcher as typeof fetch,now),false);
 }
 const [a,b,c]=valid.split('.');
 assert.equal(await pilotAccess(req(a+'.'+enc({...payload,email:'changed@example.test'})+'.'+c),env,fetcher as typeof fetch,now),false);
 assert.equal(await pilotAccess(req(a+'.'+b+'.'+Buffer.alloc(256).toString('base64url')),env,fetcher as typeof fetch,now),false);
 assert.equal(await pilotAccess(req(await sign(payload,{alg:'none',kid:'test-key'})),env,fetcher as typeof fetch,now),false);
 const origin='https://sistema-processos-homologacao.test-account.workers.dev';
 const runtime={...env,APP_ORIGIN:origin,SYNTHETIC_TEST_ONLY:'1',ASSETS:{fetch:()=>Response.json({assets:true})}};
 assert.equal((await pilot.fetch(new Request(origin+'/api/documents/upload',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':valid}}),runtime as any)).status,503);
 assert.equal((await pilot.fetch(new Request(origin+'/api/documents/upload',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':valid}}),{...runtime,PILOT_SCANNER_DIAGNOSTICS:'1',SCANNER:{fetch:async()=>{throw new Error('must not scan')}}} as any)).status,503);
 assert.equal((await pilot.fetch(new Request(origin+'/api/documents/download',{headers:{'Cf-Access-Jwt-Assertion':valid}}),runtime as any)).status,503);
 assert.equal((await pilot.fetch(new Request(origin+'/'),runtime as any)).status,403);
 const setupReq=new Request(origin+'/inicializar',{headers:{'Cf-Access-Jwt-Assertion':valid}});
 assert.equal((await pilot.fetch(new Request(origin+'/inicializar'),runtime as any)).status,403);
 assert.equal((await pilot.fetch(setupReq,runtime as any)).status,503);
 const ready={...runtime,BOOTSTRAP_SECRET:'x'.repeat(64),MFA_KEY:'a'.repeat(64),DB:{prepare:()=>({first:async()=>null})}};
 assert.equal((await pilot.fetch(setupReq,ready as any)).status,200);
 assert.equal((await pilot.fetch(setupReq,{...ready,DB:{prepare:()=>({first:async()=>({id:1})})}} as any)).status,409);
 assert.equal((await pilot.fetch(new Request(origin+'/',{headers:{'Cf-Access-Jwt-Assertion':valid}}),runtime as any)).status,200);
 assert.equal((await pilot.fetch(new Request(origin+'/',{headers:{'Cf-Access-Jwt-Assertion':valid}}),{...runtime,SYNTHETIC_TEST_ONLY:'0'} as any)).status,503);
});
test('preflight de piloto rejeita deploy público prematuro e produção',()=>{
 const c=JSON.parse(readFileSync(new URL('../wrangler.pilot.example.jsonc',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
 const id='12345678-1234-1234-1234-123456789abc';
 assert.ok(validatePilot(c,id).length);
 c.d1_databases[0].database_id=id;Object.assign(c.vars,env,{APP_ORIGIN:'https://sistema-processos-homologacao.test-account.workers.dev'});
 assert.deepEqual(validatePilot(c,id),[]);
 assert.ok(validatePilot({...c,workers_dev:true},id).length);
 assert.ok(validatePilot({...c,assets:{...c.assets,run_worker_first:false}},id).length);
 assert.ok(validatePilot({...c,main:'worker/index.ts'},id).length);
 assert.ok(validatePilot({...c,name:'sistema-processos'},id).length);
 assert.ok(validatePilot(c,'other').length);
 const service={binding:'SCANNER',service:'sistema-processos-scanner-container-homologacao'};
 assert.ok(validatePilot({...c,services:[service]},id).length);
 const diagnostic={...c,vars:{...c.vars,PILOT_SCANNER_DIAGNOSTICS:'1'},services:[service]};
 assert.deepEqual(validatePilot(diagnostic,id),[]);
 assert.ok(validatePilot({...diagnostic,services:[{...service,service:'wrong'}]},id).length);
 assert.ok(validatePilot({...diagnostic,services:[service,service]},id).length);
});

test('chaves públicas de contingência só valem na equipe e janela de homologação',async()=>{
 const team='https://shy-bonus-5848.cloudflareaccess.com';
 const keys=fallbackPilotKeys(team,Date.parse('2026-12-12T18:40:00Z'));
 assert.equal(keys?.length,2);
 assert.equal(fallbackPilotKeys(team,Date.parse('2026-12-13T18:30:00Z')),undefined);
 assert.equal(fallbackPilotKeys('https://other.cloudflareaccess.com',Date.parse('2026-12-12T18:40:00Z')),undefined);
 for(const key of keys??[])assert.equal((await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])).type,'public');
});

test('inicialização usa nonce, POST same-origin e não insere credenciais',async()=>{const r=pilotSetupPage('test-nonce');assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(r.headers.get('Content-Security-Policy')??'',/script-src 'nonce-test-nonce'/);const html=await r.text();assert.match(html,/fetch\('\/api\/bootstrap'/);assert.match(html,/method:'POST'/);assert.match(html,/name="secret" type="password"/);assert.match(html,/name="password" type="password"/);assert.doesNotMatch(html,/BOOTSTRAP_SECRET|MFA_KEY/);});
