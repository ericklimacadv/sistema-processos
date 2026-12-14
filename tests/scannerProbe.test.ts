import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {probeScanner,validateScannerTarget} from '../scripts/probe-scanner.mjs';
import {makeServer} from '../scanner/service.mjs';
const config={name:'sistema-processos-scanner-homologacao',main:'bridge.ts',workers_dev:false,preview_urls:false,vars:{SCANNER_ORIGIN:'https://scanner.example.test'}};
const token='d'.repeat(64),confirm='TESTAR-SCANNER-HOMOLOGACAO';
test('probe rejeita origem e configuração inseguras antes de enviar dados',async()=>{
 for(const c of [{...config,workers_dev:true},{...config,preview_urls:true},{...config,vars:{SCANNER_ORIGIN:'http://scanner.example.test'}},{...config,vars:{SCANNER_ORIGIN:'https://scanner.example.test/path'}},{...config,vars:{SCANNER_ORIGIN:'https://system.workers.dev'}},{...config,vars:{...config.vars,SCANNER_TOKEN:token}}])assert.throws(()=>validateScannerTarget(c));
 let calls=0;
 await assert.rejects(probeScanner({config,token,confirm:'NO',fetcher:async()=>{calls++;throw Error()}}));
 assert.equal(calls,0);
});
test('probe executa seis verificações contra serviço real HTTP local com motor simulado',async()=>{
 const server=makeServer({token,scan:async bytes=>bytes.includes(Buffer.from('EICAR-STANDARD'))?'malicious':'clean'});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();
 if(!address||typeof address==='string')throw Error();
 try{
  const fetcher=async(url:string,init:RequestInit)=>{assert.equal(url,'https://scanner.example.test/scan');assert.equal(init.redirect,'error');return fetch('http://127.0.0.1:'+address.port+'/scan',init)};
  const result=await probeScanner({config,token,confirm,fetcher});
  assert.equal(result.approved,true);assert.equal(result.checks.length,6);
 }finally{server.close();await once(server,'close')}
});
test('probe rejeita resposta limpa falsa, indisponibilidade e redirecionamento',async()=>{
 for(const response of [Response.json({verdict:'clean',sha256:'wrong'}),new Response('',{status:503}),new Response('',{status:302}),new Response('x'.repeat(5000),{headers:{'content-type':'application/json'}})]){
  let calls=0;const statuses=[401,401,400,413];
  await assert.rejects(probeScanner({config,token,confirm,fetcher:async()=>calls<4?new Response('',{status:statuses[calls++]}):response}),/PDF fictício limpo/);
 }
});
