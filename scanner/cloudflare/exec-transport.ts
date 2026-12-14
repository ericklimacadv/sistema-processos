import {scanRequest,unknown,type ScannerStage} from './contract.ts';
const MAX=524288;
// Constant executable; only private stdin contains credentials and file bytes.
// The existing authenticated HTTP service still performs real ClamAV scanning.
export const scanCommand=['node','-e',String.raw`
(async()=>{
 const {createHash}=require('node:crypto');
 const parts=[];let n=0;
 for await(const part of process.stdin){n+=part.length;if(n>524416)return 30;parts.push(part);}
 if(n<=128)return 30;
 const packet=Buffer.concat(parts),token=packet.subarray(0,64).toString('ascii'),hash=packet.subarray(64,128).toString('ascii'),bytes=packet.subarray(128);
 if(!/^[a-f0-9]{64}$/.test(token)||!/^[a-f0-9]{64}$/.test(hash)||createHash('sha256').update(bytes).digest('hex')!==hash)return 30;
 async function json(res,max){
  let n=0;const parts=[];
  for await(const chunk of res.body){n+=chunk.length;if(n>max)throw Error('size');parts.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
 }
 const auth={Authorization:'Bearer '+token};
 const ready=await fetch('http://127.0.0.1:8788/ready',{headers:auth,redirect:'error',signal:AbortSignal.timeout(2500)});
 if(ready.status===401){await ready.body?.cancel();return 31;}
 if(ready.status===404){await ready.body?.cancel();return 32;}
 if(ready.status===425){await ready.body?.cancel();return 33;}
 const state=await json(ready,512);
 if(ready.status===503&&state?.state==='stale')return 34;
 if(!ready.ok||state?.state!=='ready')return 35;
 const res=await fetch('http://127.0.0.1:8788/scan',{method:'POST',headers:{...auth,'Content-Type':'application/octet-stream','X-Content-SHA256':hash},body:bytes,redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!res.ok){await res.body?.cancel();return res.status===401?31:36;}
 const output=await json(res,4096);
 if(output?.sha256!==hash)return 37;
 return output.verdict==='clean'?21:output.verdict==='malicious'?22:37;
})().then(code=>process.exit(code),()=>process.exit(38));
`];
const stages:Record<number,ScannerStage>={30:'request',31:'container-auth',32:'container-old-image',33:'engine-loading',34:'engine-stale',35:'engine-unknown',36:'scan-response',37:'scan-unknown',38:'container-local-unreachable'};
export async function scanViaExec(req:Request,c:Pick<Container,'exec'>,token:string):Promise<Response>{
 if(!scanRequest(req)||!/^[a-f0-9]{64}$/.test(token))return unknown('request');
 let proc:ExecProcess|undefined,timer:ReturnType<typeof setTimeout>|undefined;
 const controller=new AbortController();
 try{
  const reader=req.body?.getReader();if(!reader)return unknown('request');
  const data=new Uint8Array(MAX);let n=0;
  try{while(true){const part=await reader.read();if(part.done)break;if(n+part.value.length>MAX){void reader.cancel();return unknown('request');}data.set(part.value,n);n+=part.value.length;}}finally{reader.releaseLock();}
  if(!n)return unknown('request');
  const bytes=data.subarray(0,n),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(sha!==req.headers.get('X-Content-SHA256'))return unknown('request');
  const input=new Uint8Array(128+n);input.set(new TextEncoder().encode(token+sha));input.set(bytes,128);
  const stdin=new ReadableStream<Uint8Array>({start(stream){stream.enqueue(input);stream.close();}});
  const work=async()=>{
   proc=await c.exec(scanCommand,{stdin,stdout:'ignore',stderr:'ignore',signal:controller.signal,user:'clamav'});
   if(controller.signal.aborted){proc.kill(15);return -1;}
   return await proc.exitCode;
  };
  const code=await Promise.race([work(),new Promise<number>(resolve=>{timer=setTimeout(()=>{controller.abort();try{proc?.kill(15)}catch{}resolve(-1)},12000)})]);
  if(code!==21&&code!==22)return unknown(stages[code]??'container-local-exec-failed');
  return Response.json({sha256:sha,verdict:code===21?'clean':'malicious'},{headers:{'Cache-Control':'no-store'}});
 }catch{return unknown('container-local-exec-failed');}
 finally{if(timer)clearTimeout(timer);}
}
