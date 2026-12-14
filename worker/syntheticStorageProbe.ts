// Fixed synthetic samples only. No user input, case metadata or customer files.
import {scanPdf} from './documents.ts';
import {hex,random} from './security.ts';
const clean=new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const testSignature=new TextEncoder().encode('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
type Stage='configuration'|'clean'|'malicious'|'integrity'|'storage'|'cleanup'|'complete';
type Result={ok:boolean;stage:Stage;checks:string[];detail?:string};
const transient=new Set(['container-start','container-not-running','container-local-unreachable','container-local-listening','container-local-exec-failed','container-port','container-port-timeout','engine-loading']);
const known=new Set([...transient,'request','worker-token','container-token','container-auth','container-timeout','container-port-response','container-local-unexpected','engine-stale','engine-unknown','container-old-image','scan-response','scan-unknown','worker-binding','worker-exception']);
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
async function diagnoseScan(scanner:Fetcher,bytes:Uint8Array<ArrayBuffer>,hash:string,expected:'clean'|'blocked',pause:(ms:number)=>Promise<void>,retry:boolean){
 const deadline=Date.now()+70000;
 for(let attempt=0;attempt<(retry?8:1);attempt++){
  let detail='resposta-invalida';
  const observed={fetch:async(input:RequestInfo|URL,init?:RequestInit)=>{
   try{
    const response=await scanner.fetch(input,init);
    if(!response.ok){
     const stage=response.headers.get('X-SP-Scanner-Stage')??'';
     detail=response.status===503&&known.has(stage)?stage:'http-'+response.status;

    }
    return response;
   }catch(e){detail=e instanceof TypeError?'falha-comunicacao-tipo':e instanceof Error&&['AbortError','TimeoutError'].includes(e.name)?'tempo-esgotado':'falha-comunicacao';throw e;}
  }} as Fetcher;
  const remaining=deadline-Date.now();
  if(remaining<=0)return 'tempo-esgotado';
  const verdict=await scanPdf(observed,bytes,hash,Math.min(15000,remaining));
  if(verdict===expected)return undefined;
  if(verdict!=='pending')return 'veredito-inesperado';
  if(!retry||!transient.has(detail)||attempt===7||Date.now()+5000>=deadline)return detail;
  await pause(5000);
 }
 return 'tempo-esgotado';
}
export async function syntheticStorageProbe(scanner:Fetcher|undefined,bucket:R2Bucket|undefined,pause=sleep):Promise<Result>{
 const checks:string[]=[];
 const result=(stage:Stage,detail?:string):Result=>({ok:stage==='complete',stage,checks,...(detail?{detail}:{})});
 if(!scanner||!bucket)return result('configuration');
 const hash=hex(await crypto.subtle.digest('SHA-256',clean));
 const cleanFailure=await diagnoseScan(scanner,clean,hash,'clean',pause,true);
 if(cleanFailure)return result('clean',cleanFailure);
 checks.push('clean');
 const maliciousFailure=await diagnoseScan(scanner,testSignature,hex(await crypto.subtle.digest('SHA-256',testSignature)),'blocked',pause,false);
 if(maliciousFailure)return result('malicious',maliciousFailure);
 checks.push('malicious');
 try{
 const wrong=await scanner.fetch('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':'0'.repeat(64)},body:clean,signal:AbortSignal.timeout(30000),redirect:'manual'});
 if(wrong.status!==503||wrong.headers.get('X-SP-Scanner-Stage')!=='request'){await wrong.body?.cancel();return result('integrity');}
 const rejection=await wrong.json() as {verdict?:string};
 if(rejection?.verdict!=='unknown')return result('integrity');
 }catch{return result('integrity','falha-comunicacao');}
 checks.push('integrity');
 // Isolated temporary namespace. Nothing is entered into the document catalog.
 const key='diagnostics/synthetic/'+random(16);
 let stage:Stage='storage';
 try{
 await bucket.put(key,clean,{httpMetadata:{contentType:'application/octet-stream'}});
 const obj=await bucket.get(key);
 if(obj&&obj.size===clean.length&&hex(await crypto.subtle.digest('SHA-256',await obj.arrayBuffer()))===hash){
 checks.push('storage');stage='complete';
 }
 }catch{stage='storage';}
 finally{
 try{await bucket.delete(key);if(await bucket.head(key))stage='cleanup';else checks.push('cleanup');}
 catch{stage='cleanup';}
 }
 return result(stage);
}
