import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {forwardScan,scanRequest} from '../scanner/cloudflare/contract.ts';
const token='e'.repeat(64),bytes=Buffer.from('%PDF-1.4\n%%EOF'),sha=createHash('sha256').update(bytes).digest('hex');
const request=(body=bytes,hash=sha)=>new Request('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':hash,'Authorization':'Bearer untrusted','Cookie':'session=secret'},body});
test('scanner Cloudflare privado valida e limita o corpo antes do contêiner',async()=>{
 let calls=0;
 const port={fetch:async()=>{calls++;return Response.json({sha256:sha,verdict:'clean'})}} as any;
 assert.equal(scanRequest(new Request('https://scanner.internal/scan')),false);
 for(const r of [request(bytes,'0'.repeat(64)),request(Buffer.alloc(524289)),request(Buffer.alloc(0))])assert.equal((await forwardScan(r,port,token)).status,503);
 assert.equal((await forwardScan(request(),port,'wrong')).status,503);
 assert.equal(calls,0);
});
test('scanner Cloudflare não encaminha sessão ou credenciais do usuário e valida resposta',async()=>{
 const port={fetch:async(url:string,init:RequestInit)=>{
  assert.equal(url,'http://container/scan');
  const headers=new Headers(init.headers);
  assert.equal(headers.get('Cookie'),null);assert.equal(headers.get('Authorization'),'Bearer '+token);
  assert.equal(headers.get('X-Content-SHA256'),sha);assert.equal(init.redirect,'error');
  return Response.json({sha256:sha,verdict:'clean',extra:'never forward'});
 }} as any;
 assert.deepEqual(await (await forwardScan(request(),port,token)).json(),{sha256:sha,verdict:'clean'});
 for(const response of [Response.json({sha256:'wrong',verdict:'clean'}),Response.json({sha256:sha,verdict:'unknown'}),Response.json({sha256:sha,verdict:'clean'},{status:503}),new Response('x'.repeat(4097))]){
  assert.equal((await forwardScan(request(),{fetch:async()=>response} as any,token)).status,503);
 }
 assert.equal((await forwardScan(request(),{fetch:async()=>{throw Error('offline')}} as any,token)).status,503);
 assert.deepEqual(await (await forwardScan(request(),{fetch:async()=>Response.json({sha256:sha,verdict:'malicious'})} as any,token)).json(),{sha256:sha,verdict:'malicious'});
});
test('pré-verificação impede exposição pública, cron, múltiplas instâncias e bases de data antiga',async()=>{
 const {validateContainerScanner}=await import('../scripts/check-container-scanner.mjs');
 const {readFileSync}=await import('node:fs');
 const now=new Date('2026-12-13T12:00:00Z');
 const c=JSON.parse(readFileSync(new URL('../scanner/wrangler.container.example.jsonc',import.meta.url),'utf8'));
 c.containers[0].images.base.build_vars.SIGNATURE_DAY='2026-12-13';
 assert.deepEqual(validateContainerScanner(c,now),[]);
 for(const override of [{workers_dev:true},{preview_urls:true},{routes:[{pattern:'example.test'}]},{triggers:{crons:['* * * * *']}},{vars:{SCANNER_TOKEN:'fake'}},{d1_databases:[{}]}])assert.ok(validateContainerScanner({...c,...override},now).length);
 c.containers[0].max_instances=2;assert.ok(validateContainerScanner(c,now).length);
 delete c.containers[0].max_instances;c.containers[0].images.base.build_vars.SIGNATURE_DAY='2026-12-11';assert.ok(validateContainerScanner(c,now).length);
});
test('probe remoto usa somente arquivos sintéticos e exige veredictos corretos',async()=>{
 const {runProbe}=await import('../scanner/cloudflare/probe/worker.ts');
 const port={fetch:async(_url:string,init:RequestInit)=>{
  const b=Buffer.from(init.body as Uint8Array);
  const sha=createHash('sha256').update(b).digest('hex');
  const requested=new Headers(init.headers).get('X-Content-SHA256');
  if(sha!==requested)return new Response(null,{status:503});
  return Response.json({sha256:sha,verdict:b.includes(Buffer.from('EICAR-STANDARD'))?'malicious':'clean'});
 }} as any;
 assert.equal((await runProbe(port)).ok,true);
 assert.equal((await runProbe({fetch:async()=>new Response(null,{status:503})} as any)).ok,false);
});
test('prontidão privada distingue inicialização, assinaturas antigas e credencial inválida',async()=>{
 const {checkReadiness}=await import('../scanner/cloudflare/contract.ts');
 for(const [status,state,expected] of [[200,'ready','ready'],[425,'loading','engine-loading'],[503,'stale','engine-stale'],[401,'unknown','container-auth'],[404,'unknown','container-old-image'],[503,'unknown','engine-unknown']] as const){
  const port={fetch:async(url:string,init:RequestInit)=>{
   assert.equal(url,'http://container/ready');assert.equal(new Headers(init.headers).get('Authorization'),'Bearer '+token);
   return Response.json({state},{status});
  }} as any;
  assert.equal(await checkReadiness(port,token),expected);
 }
 assert.equal(await checkReadiness({fetch:async()=>{throw Error('offline')}} as any,token),'container-port');
});

test('diagnóstico diferencia erro de transporte e resposta HTTP inesperada',async()=>{
 const {checkReadiness}=await import('../scanner/cloudflare/contract.ts');
 assert.equal(await checkReadiness({fetch:async()=>new Response('Bad Gateway',{status:502})} as any,token),'container-port-response');
 assert.equal(await checkReadiness({fetch:async()=>{throw new DOMException('timeout','TimeoutError')}} as any,token),'container-port-timeout');
 assert.equal(await checkReadiness({fetch:async()=>new Response('x'.repeat(513))} as any,token),'container-port-response');
});
test('diagnóstico interno usa comando fixo sem credenciais e não aprova arquivos',async()=>{
 const {diagnoseLocalPort,localhostCheck}=await import('../scanner/cloudflare/contract.ts');
 for(const [code,expected] of [[11,'container-local-listening'],[12,'container-local-unreachable'],[13,'container-local-unexpected'],[1,'container-local-exec-failed']] as const){
 const result=await diagnoseLocalPort({running:true,exec:async(cmd:any,opts:any)=>{
 assert.deepEqual(cmd,localhostCheck);assert.equal(opts.stdout,'ignore');assert.equal(opts.stderr,'ignore');assert.equal(opts.env,undefined);
 assert.ok(!cmd.join(' ').includes('SCANNER_TOKEN'));return {exitCode:Promise.resolve(code)} as any;
 }});
 assert.equal(result,expected);
 }
 assert.equal(await diagnoseLocalPort({running:false,exec:async()=>{throw Error('must not run')}}),'container-not-running');
});
