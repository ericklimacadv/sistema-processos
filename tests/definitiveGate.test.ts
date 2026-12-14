import test from 'node:test';
import assert from 'node:assert/strict';
import prod,{PRODUCTION_ORIGIN as origin} from '../worker/production.ts';
import {readFileSync} from 'node:fs';
const inaccessible=()=>{throw Error('Não deve acessar recursos antes da autorização')};
const env={APP_ORIGIN:origin,PRODUCTION_READY:'1',DB:{prepare:inaccessible},ASSETS:{fetch:inaccessible},DOCUMENTS:{},SCANNER:{},REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1',MFA_KEY:'a'.repeat(64),ACCESS_TEAM:'https://production-test.cloudflareaccess.com',ACCESS_AUD:'a'.repeat(64),ACCESS_EMAILS:'tester@example.test'};
test('produção rejeita domínio alternativo e implantação ainda fechada',async()=>{
 for(const url of ['https://sistema-processos-homologacao.exemplo.workers.dev','http://sistema.ericklima.adv.br','https://ericklima.adv.br'])assert.equal((await prod.fetch(new Request(url),env as any)).status,503);
 assert.equal((await prod.fetch(new Request(origin),{...env,PRODUCTION_READY:'0'} as any)).status,503);
});
test('produção exige recursos configurados e JWT para API e assets',async()=>{
 for(const path of ['/','/index.html','/assets/main.js','/api/bootstrap','/api/documents/download'])assert.equal((await prod.fetch(new Request(origin+path),env as any)).status,403);
 assert.equal((await prod.fetch(new Request(origin),{...env,SCANNER:undefined} as any)).status,503);
 assert.equal((await prod.fetch(new Request(origin,{headers:{'Cf-Access-Jwt-Assertion':'forged.token.signature'}}),env as any)).status,403);
});
test('template isolado e sem publicação, URLs alternativas ou documentos reais',()=>{
 const c=JSON.parse(readFileSync(new URL('../wrangler.definitive.example.jsonc',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
 assert.equal(c.main,'worker/production.ts');assert.equal(c.name,'sistema-processos-producao');
 assert.equal(c.assets.binding,'ASSETS');assert.equal(c.assets.run_worker_first,true);
 assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.routes,undefined);
 assert.equal(c.vars.PRODUCTION_READY,'0');assert.equal(c.vars.ENABLE_REAL_DOCUMENTS,'0');
 assert.equal(c.vars.APP_ORIGIN,origin);
 assert.equal(c.d1_databases[0].database_id,'SUBSTITUIR');
 assert.ok([c.d1_databases[0].database_name,c.r2_buckets[0].bucket_name,c.services[0].service].every((v:string)=>v.includes('producao')&&!v.includes('homologacao')));
});
test('produção autoriza assets com JWT assinado, mas mantém anexos bloqueados',async(t)=>{
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'production-test',alg:'RS256'};
 t.mock.method(globalThis,'fetch',async(input:unknown)=>{
  assert.equal(input,env.ACCESS_TEAM+'/cdn-cgi/access/certs');
  return Response.json({keys:[jwk]});
 });
 const now=Math.floor(Date.now()/1000);
 const enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const token=async(email:string,aud=env.ACCESS_AUD)=>{
  const unsigned=enc({alg:'RS256',kid:jwk.kid})+'.'+enc({type:'app',iss:env.ACCESS_TEAM,aud:[aud],exp:now+120,iat:now-1,sub:'synthetic',email});
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(unsigned));
  return unsigned+'.'+Buffer.from(sig).toString('base64url');
 };
 const req=(path:string,jwt:string)=>new Request(origin+path,{headers:{'Cf-Access-Jwt-Assertion':jwt}});
 const ready={...env,ASSETS:{fetch:()=>new Response('arquivo sintético')}};
 const valid=await token('tester@example.test');
 assert.equal((await prod.fetch(req('/',valid),ready as any)).status,200);
 assert.equal((await prod.fetch(req('/api/documents/download',valid),ready as any)).status,503);
 const released={...ready,ENABLE_REAL_DOCUMENTS:'1'};
 assert.equal((await prod.fetch(req('/api/documents/download',valid),released as any)).status,401);
 assert.equal((await prod.fetch(new Request(origin+'/api/documents/download'),released as any)).status,403);
 assert.equal((await prod.fetch(req('/api/documents/download',await token('other@example.test')),released as any)).status,403);
 assert.equal((await prod.fetch(req('/',await token('other@example.test')),ready as any)).status,403);
 assert.equal((await prod.fetch(req('/',await token('tester@example.test','b'.repeat(64))),ready as any)).status,403);
});
