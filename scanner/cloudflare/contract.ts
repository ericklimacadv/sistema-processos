const MAX=524288;
export const scannerStages=['request','worker-token','container-token','container-start','container-timeout','container-port','container-port-timeout','container-port-response','container-local-listening','container-local-unreachable','container-local-unexpected','container-local-exec-failed','container-not-running','engine-loading','engine-stale','engine-unknown','container-old-image','container-auth','scan-response','scan-unknown','worker-binding','worker-exception'] as const;
export type ScannerStage=typeof scannerStages[number];
export const unknown=(stage?:ScannerStage)=>Response.json({verdict:'unknown'},{status:503,headers:{'Cache-Control':'no-store',...(stage?{'X-SP-Scanner-Stage':stage}:{})}});
export async function checkReadiness(port:Fetcher,token:string):Promise<'ready'|ScannerStage>{
 let res:Response;
 try{
 res=await port.fetch('http://container/ready',{method:'GET',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(3500),redirect:'error'});
 }catch(e){return e instanceof Error&&['TimeoutError','AbortError'].includes(e.name)?'container-port-timeout':'container-port';}
 if(res.status===401){await res.body?.cancel();return 'container-auth';}
 if(res.status===404){await res.body?.cancel();return 'container-old-image';}
 if(res.status===425){await res.body?.cancel();return 'engine-loading';}
 try{
 const reader=res.body?.getReader();if(!reader)return 'container-port-response';
 let raw='',size=0;const decoder=new TextDecoder();
 try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>512){void reader.cancel();return 'container-port-response';}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
 const data=JSON.parse(raw) as {state?:string};
 if(res.ok&&data?.state==='ready')return 'ready';
 if(res.status===503&&data?.state==='stale')return 'engine-stale';
 if(res.status===503&&data?.state==='unknown')return 'engine-unknown';
 return 'container-port-response';
 }catch{return 'container-port-response';}
}
// Diagnostic only: the command is static, reads no environment or files,
// sends no credential, returns only an exit code, and cannot scan or unblock files.
export const localhostCheck=['node','-e',`fetch("http://127.0.0.1:8788/ready",{signal:AbortSignal.timeout(1800),redirect:"manual"}).then(async r=>{await r.body?.cancel();process.exit(r.status===401?11:13)},()=>process.exit(12))`];
export async function diagnoseLocalPort(c:Pick<Container,'running'|'exec'>):Promise<ScannerStage>{
 if(!c.running)return 'container-not-running';
 const controller=new AbortController();
 let process:ExecProcess|undefined;
 const work=async():Promise<ScannerStage>=>{
 try{
 process=await c.exec(localhostCheck,{stdout:'ignore',stderr:'ignore',signal:controller.signal});
 if(controller.signal.aborted){process.kill(15);return 'container-local-exec-failed';}
 const code=await process.exitCode;
 return code===11?'container-local-listening':code===12?'container-local-unreachable':code===13?'container-local-unexpected':'container-local-exec-failed';
 }catch{return 'container-local-exec-failed';}
 };
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([work(),new Promise<ScannerStage>(resolve=>{timer=setTimeout(()=>{controller.abort();try{process?.kill(15)}catch{}resolve('container-local-exec-failed')},5000)})]);}finally{if(timer)clearTimeout(timer);}
}
export function scanRequest(request:Request){
 return request.method==='POST'&&new URL(request.url).pathname==='/scan'&&request.headers.get('Content-Type')==='application/octet-stream'&&/^[a-f0-9]{64}$/.test(request.headers.get('X-Content-SHA256')??'');
}
export async function forwardScan(request:Request,port:Fetcher,token:string):Promise<Response>{
 try{
 if(!scanRequest(request)||!/^[a-f0-9]{64}$/.test(token))return unknown();
 const reader=request.body?.getReader();if(!reader)return unknown();
 const data=new Uint8Array(MAX);let n=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;if(n+chunk.value.length>MAX){void reader.cancel();return unknown();}data.set(chunk.value,n);n+=chunk.value.length;}}finally{reader.releaseLock();}
 if(!n)return unknown();
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data.subarray(0,n))),v=>v.toString(16).padStart(2,'0')).join('');
 if(sha!==request.headers.get('X-Content-SHA256'))return unknown();
 const res=await port.fetch('http://container/scan',{method:'POST',headers:{'Authorization':'Bearer '+token,'Content-Type':'application/octet-stream','X-Content-SHA256':sha},body:data.subarray(0,n),redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!res.ok){await res.body?.cancel();return unknown(res.status===401?'container-auth':'scan-response');}
 const r=res.body?.getReader();if(!r)return unknown();
 let raw='',size=0;const decoder=new TextDecoder();
 try{while(true){const chunk=await r.read();if(chunk.done)break;size+=chunk.value.length;if(size>4096){void r.cancel();return unknown();}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{r.releaseLock();}
 const v=JSON.parse(raw);
 if(v?.sha256!==sha||!['clean','malicious'].includes(v?.verdict))return unknown('scan-unknown');
 return Response.json({sha256:sha,verdict:v.verdict},{headers:{'Cache-Control':'no-store'}});
 }catch{return unknown();}
}
