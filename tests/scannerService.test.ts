import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,createConnection} from 'node:net';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {scanClamd} from '../scanner/clamd.mjs';
import {makeServer} from '../scanner/service.mjs';

test('protocolo Clamd INSTREAM local: resposta limpa, maliciosa e erro',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sp-scan-')),socket=join(dir,'clamd.sock');
 let reply='stream: OK';
 const server=createServer(client=>{let data=Buffer.alloc(0);client.on('data',chunk=>{
 data=Buffer.concat([data,chunk]);if(data.length<17)return;
 assert.equal(data.subarray(0,10).toString(),'zINSTREAM\0');assert.equal(data.readUInt32BE(10),3);
 if(data.length<21)return;assert.equal(data.subarray(14,17).toString(),'PDF');assert.equal(data.readUInt32BE(17),0);
 client.end(reply+'\0');
 });});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const connect=()=>createConnection({host:'127.0.0.1',port:server.address().port});
 try{assert.equal(await scanClamd(Buffer.from('PDF'),{socket,connect}),'clean');
 reply='stream: Test-Signature FOUND';assert.equal(await scanClamd(Buffer.from('PDF'),{socket,connect}),'malicious');
 reply='stream: database unavailable ERROR';assert.equal(await scanClamd(Buffer.from('PDF'),{socket,connect}),'unknown');
 }finally{server.close();await once(server,'close');rmSync(dir,{recursive:true,force:true});}
});
test('scanner HTTP exige token, hash correto, limite e rejeita resultado inconclusivo',async()=>{
 const token='a'.repeat(64),body=Buffer.from('PDF'),hash=createHash('sha256').update(body).digest('hex');let verdict='clean',calls=0;
 const server=makeServer({token,scan:async()=>{calls++;return verdict;}});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/scan';
 const call=(changes={},data=body)=>fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','X-Content-SHA256':hash,...changes},body:data});
 try{
 assert.equal((await call({Authorization:'Bearer wrong'})).status,401);
 assert.equal((await call({'X-Content-SHA256':'b'.repeat(64)})).status,400);
 assert.equal((await call({},Buffer.alloc(524289))).status,413);assert.equal(calls,0);
 assert.deepEqual(await (await call()).json(),{sha256:hash,verdict:'clean'});
 verdict='malicious';assert.equal((await (await call()).json()).verdict,'malicious');
 verdict='unexpected';assert.equal((await (await call()).json()).verdict,'unknown');
 }finally{server.close();await once(server,'close');}
});
test('bridge privado valida configuração, tamanho e encaminha token sem seguir redirecionamentos',async()=>{
 const {default:bridge}=await import('../scanner/bridge.ts');
 const original=globalThis.fetch;let calls=0;
 const hash='a'.repeat(64),token='b'.repeat(64);
 const input=(body:Uint8Array)=>new Request('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':hash},body});
 const env={SCANNER_ORIGIN:'https://gateway.example.test',SCANNER_TOKEN:token};
 globalThis.fetch=async(url,init)=>{calls++;assert.equal(url,'https://gateway.example.test/scan');assert.equal(init?.redirect,'error');assert.equal((init?.headers as any).Authorization,'Bearer '+token);return Response.json({sha256:hash,verdict:'clean'});};
 try{
 assert.equal((await bridge.fetch(input(new Uint8Array([1])),{...env,SCANNER_ORIGIN:'http://gateway.example.test'})).status,503);
 assert.equal((await bridge.fetch(input(new Uint8Array(524289)),env)).status,503);
 assert.equal(calls,0);
 assert.equal((await bridge.fetch(input(new Uint8Array([1])),env)).status,200);assert.equal(calls,1);
 }finally{globalThis.fetch=original;}
});
test('assinaturas antivírus antigas, futuras ou desconhecidas não são aceitas',async()=>{
 const {signaturesFresh}=await import('../scanner/clamd.mjs');
 const now=Date.parse('2026-12-09T12:00:00Z');
 assert.equal(signaturesFresh('ClamAV 1.4.3/12345/Wed Dec  9 10:00:00 2026',now),true);
 assert.equal(signaturesFresh('ClamAV 1.4.3/12345/Sun Dec  6 10:00:00 2026',now),false);
 assert.equal(signaturesFresh('ClamAV 1.4.3/12345/Thu Dec 10 10:00:00 2026',now),false);
 assert.equal(signaturesFresh('UNKNOWN',now),false);
});

test('scanner accepts private systemd credential file and rejects conflicting or invalid sources',async()=>{
 const {scannerToken}=await import('../scanner/service.mjs');
 const {writeFileSync}=await import('node:fs');
 const dir=mkdtempSync(join(tmpdir(),'sp-credential-'));
 try{
  const token='c'.repeat(64);
  writeFileSync(join(dir,'scanner-token'),token+'\n',{mode:0o600});
  assert.equal(scannerToken({CREDENTIALS_DIRECTORY:dir}),token);
  assert.equal(scannerToken({SCANNER_TOKEN:token}),token);
  assert.throws(()=>scannerToken({CREDENTIALS_DIRECTORY:dir,SCANNER_TOKEN:token}));
  assert.throws(()=>scannerToken({SCANNER_TOKEN:'invalid'}));
  assert.throws(()=>scannerToken({}));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('prontidão do serviço não expõe estado a chamadas sem token',async()=>{
 const token='a'.repeat(64);let state='loading';
 const server=makeServer({token,readiness:async()=>state});server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/ready';
 const call=()=>fetch(url,{headers:{Authorization:'Bearer '+token}});
 try{assert.equal((await fetch(url)).status,401);assert.equal((await call()).status,425);
 state='stale';assert.equal((await call()).status,503);
 state='ready';assert.equal((await call()).status,200);
 }finally{server.close();await once(server,'close');}
});
