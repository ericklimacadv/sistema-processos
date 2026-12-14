import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticStorageProbe} from '../worker/syntheticStorageProbe.ts';
import {hex} from '../worker/security.ts';
function services(mode='ok'){
 const files=new Map<string,Uint8Array>();const calls:string[]=[];
 const scanner={fetch:async(_url:string,init:RequestInit)=>{
 const bytes=init.body as Uint8Array<ArrayBuffer>;const hash=hex(await crypto.subtle.digest('SHA-256',bytes));
 const expected=new Headers(init.headers).get('X-Content-SHA256');
 if(mode==='offline')return Response.json({verdict:'unknown'},{status:503});
 if(hash!==expected)return mode==='wrong-hash'?Response.json({sha256:expected,verdict:'clean'}):Response.json({verdict:'unknown'},{status:503,headers:{'X-SP-Scanner-Stage':mode==='unrelated-failure'?'container-local-exec-failed':'request'}});
 const malicious=new TextDecoder().decode(bytes).includes('EICAR-');
 return Response.json({sha256:hash,verdict:malicious&&mode!=='not-blocked'?'malicious':'clean'});
 }};
 const bucket={
 async put(key:string,bytes:Uint8Array){assert.match(key,/^diagnostics\/synthetic\/[a-f0-9]+$/);assert.ok(!new TextDecoder().decode(bytes).includes('EICAR'));calls.push('put');files.set(key,bytes);},
 async get(key:string){calls.push('get');const bytes=files.get(key)!;return {size:bytes.length,arrayBuffer:async()=>mode==='corrupt'?new Uint8Array(bytes.length).buffer:bytes.buffer};},
 async delete(key:string){calls.push('delete');if(mode!=='no-delete')files.delete(key);},
 async head(key:string){return files.has(key)?{}:null;}
 };
 return {scanner:scanner as unknown as Fetcher,bucket:bucket as unknown as R2Bucket,files,calls};
}
test('diagnóstico utiliza somente amostra fixa e elimina objeto temporário do R2',async()=>{
 const s=services();assert.deepEqual(await syntheticStorageProbe(s.scanner,s.bucket),{ok:true,stage:'complete',checks:['clean','malicious','integrity','storage','cleanup']});
 assert.deepEqual(s.calls,['put','get','delete']);assert.equal(s.files.size,0);
});
test('diagnóstico não escreve no R2 quando scanner falha em qualquer etapa',async()=>{
 for(const [mode,stage] of [['offline','clean'],['not-blocked','malicious'],['wrong-hash','integrity'],['unrelated-failure','integrity']]){
 const s=services(mode);const r=await syntheticStorageProbe(s.scanner,s.bucket);
 assert.equal(r.ok,false);assert.equal(r.stage,stage);assert.deepEqual(s.calls,[]);
 }
});
test('integridade de leitura e remoção são obrigatórias',async()=>{
 for(const [mode,stage] of [['corrupt','storage'],['no-delete','cleanup']]){
 const s=services(mode);const r=await syntheticStorageProbe(s.scanner,s.bucket);assert.equal(r.ok,false);assert.equal(r.stage,stage);assert.ok(s.calls.includes('delete'));
 }
 assert.equal((await syntheticStorageProbe(undefined,undefined)).stage,'configuration');
});
test('aguarda inicialização transitória e valida todas as etapas',async()=>{
 const s=services();let n=0,pauses=0;
 const scanner={fetch:async(...args:Parameters<Fetcher['fetch']>)=>{
  if(++n<=2)return Response.json({verdict:'unknown'},{status:503,headers:{'X-SP-Scanner-Stage':'engine-loading'}});
  return s.scanner.fetch(...args);
 }} as Fetcher;
 const result=await syntheticStorageProbe(scanner,s.bucket,async()=>{pauses++});
 assert.equal(result.ok,true);assert.equal(pauses,2);assert.equal(n,5);assert.equal(s.files.size,0);
});
test('falha transitória tem limite; falha permanente não é repetida',async()=>{
 for(const [stage,expected] of [['engine-loading',8],['worker-token',1],['engine-stale',1]] as const){
  const s=services();let n=0;
  const scanner={fetch:async()=>{n++;return Response.json({verdict:'unknown'},{status:503,headers:{'X-SP-Scanner-Stage':stage}})}} as unknown as Fetcher;
  const result=await syntheticStorageProbe(scanner,s.bucket,async()=>{});
  assert.equal(result.ok,false);assert.equal(result.detail,stage);assert.equal(n,expected);assert.deepEqual(s.calls,[]);
 }
});
test('todas as chamadas internas usam modo manual e não aceitam redirecionamento',async()=>{
 const s=services();let calls=0;
 const scanner={fetch:async(...args:Parameters<Fetcher['fetch']>)=>{
  calls++;assert.equal(args[1]?.redirect,'manual');
  return s.scanner.fetch(...args);
 }} as Fetcher;
 assert.equal((await syntheticStorageProbe(scanner,s.bucket)).ok,true);assert.equal(calls,3);
 const redirected={fetch:async()=>new Response(null,{status:302,headers:{Location:'https://untrusted.invalid'}})} as unknown as Fetcher;
 const t=services();const r=await syntheticStorageProbe(redirected,t.bucket);assert.equal(r.ok,false);assert.equal(r.detail,'http-302');assert.deepEqual(t.calls,[]);
});
