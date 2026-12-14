import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeServer} from '../scanner/service.mjs';
import {scanCommand,scanViaExec} from '../scanner/cloudflare/exec-transport.ts';
const token='a'.repeat(64),data=Buffer.from('%PDF-1.4\n%%EOF'),sha=createHash('sha256').update(data).digest('hex');
const request=(bytes=data,hash=sha)=>new Request('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':hash,Cookie:'private-session'},body:bytes});
test('exec rejects invalid and oversized input without executing a command',async()=>{
 let calls=0;const c={exec:async()=>{calls++;throw Error('unexpected')}} as any;
 for(const req of [request(data,'0'.repeat(64)),request(Buffer.alloc(0)),request(Buffer.alloc(524289))])assert.equal((await scanViaExec(req,c,token)).status,503);
 assert.equal((await scanViaExec(request(),c,'invalid')).status,503);assert.equal(calls,0);
});
test('exec protocol passes private stdin to a real child process and authenticates the actual HTTP service',async()=>{
 let verdict='clean',state='ready',calls=0;
 const server=makeServer({token,readiness:async()=>state,scan:async(bytes:Buffer)=>{calls++;assert.deepEqual(bytes,data);return verdict}});
 server.listen(8788,'127.0.0.1');await once(server,'listening');
 const c={exec:async(cmd:string[],opts:any)=>{
  assert.deepEqual(cmd,scanCommand);assert.ok(!cmd.join(' ').includes(token));assert.ok(!cmd.join(' ').includes('private-session'));
  assert.equal(opts.stdout,'ignore');assert.equal(opts.stderr,'ignore');assert.equal(opts.user,'clamav');
  const child=spawn(cmd[0],cmd.slice(1),{stdio:['pipe','ignore','ignore']});
  const exitCode=new Promise<number>(resolve=>child.once('exit',n=>resolve(n??-1)));
  const packet=Buffer.from(await new Response(opts.stdin).arrayBuffer());
  assert.equal(packet.subarray(0,64).toString(),token);assert.equal(packet.subarray(64,128).toString(),sha);
  assert.deepEqual(packet.subarray(128),data);
  child.stdin.end(packet);
  return {exitCode,kill:()=>child.kill()};
 }} as any;
 try{
  for(const [s,expected] of [['loading','engine-loading'],['stale','engine-stale'],['unknown','engine-unknown']]){
   state=s;const r=await scanViaExec(request(),c,token);assert.equal(r.status,503);assert.equal(r.headers.get('X-SP-Scanner-Stage'),expected);
  }
  assert.equal(calls,0);state='ready';
  assert.deepEqual(await (await scanViaExec(request(),c,token)).json(),{sha256:sha,verdict:'clean'});
  verdict='malicious';assert.deepEqual(await (await scanViaExec(request(),c,token)).json(),{sha256:sha,verdict:'malicious'});
  verdict='unknown';assert.equal((await scanViaExec(request(),c,token)).status,503);assert.equal(calls,3);
 }finally{server.close();await once(server,'close');}
});
test('exec platform failure or unknown exit code always fails closed',async()=>{
 for(const code of [0,1,30,31,32,33,34,35,36,37,38,255]){
  const c={exec:async()=>({exitCode:Promise.resolve(code)})} as any;
  assert.equal((await scanViaExec(request(),c,token)).status,503);
 }
 assert.equal((await scanViaExec(request(),{exec:async()=>{throw Error('platform unavailable')}} as any,token)).status,503);
});
