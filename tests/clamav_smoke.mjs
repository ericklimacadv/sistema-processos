// Integration against a real local Clamd. Uses TCP loopback only for test environments
// that cannot open Unix sockets. Production continues to require a private Unix socket.
import assert from 'node:assert/strict';
import {createConnection} from 'node:net';
import {createHash,randomBytes} from 'node:crypto';
import {scanClamd,clamdVersion,signaturesFresh} from '../scanner/clamd.mjs';
import {makeServer} from '../scanner/service.mjs';
const port=Number(process.env.CLAMD_TEST_PORT||3310);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
const connect=()=>createConnection({host:'127.0.0.1',port});
const version=await clamdVersion({connect,timeout:4000});
assert.ok(signaturesFresh(version),'ClamAV signatures missing, stale or invalid: '+version);
const scan=bytes=>scanClamd(bytes,{connect,timeout:5000});
const clean=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
// EICAR standard harmless antivirus test string; never use real malware.
const eicar=Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
assert.equal(await scan(clean),'clean');
assert.equal(await scan(eicar),'malicious');
const token=randomBytes(32).toString('hex');
const server=makeServer({token,scan:async bytes=>signaturesFresh(await clamdVersion({connect}))?scan(bytes):'unknown'});
await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).on('error',reject));
try{
 const url='http://127.0.0.1:'+server.address().port+'/scan';
 async function request(bytes,auth=token,hash=createHash('sha256').update(bytes).digest('hex')){
  const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/octet-stream','X-Content-SHA256':hash},body:bytes});
  return {status:res.status,data:await res.json()};
 }
 for(const [bytes,verdict] of [[clean,'clean'],[eicar,'malicious']]){
  const result=await request(bytes);assert.equal(result.status,200);assert.equal(result.data.verdict,verdict);
  assert.equal(result.data.sha256,createHash('sha256').update(bytes).digest('hex'));
 }
 assert.equal((await request(clean,'wrong')).status,401);
 assert.equal((await request(clean,token,'0'.repeat(64))).status,400);
 console.log('PASS: ClamAV real '+version+'; PDF limpo, EICAR detectado, HTTP autenticado e integridade.');
}finally{await new Promise(resolve=>server.close(resolve))}
