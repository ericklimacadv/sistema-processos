// Local-only probe, remote service binding. No upload path or real documents.
interface Env {SCANNER:Fetcher;PROBE_NONCE:string}
const clean=new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const eicar=new TextEncoder().encode('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
async function sha(b:Uint8Array<ArrayBuffer>){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function runProbe(scanner:Fetcher){
 const send=async(b:Uint8Array<ArrayBuffer>,hash?:string)=>scanner.fetch('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':hash??await sha(b)},body:b});
 try{
  const good=await send(clean);if(!good.ok){const detail=good.headers.get('X-SP-Scanner-Stage');await good.body?.cancel();return {ok:false,stage:'ready',detail};}
  const g=await good.json() as any;if(g.verdict!=='clean'||g.sha256!==await sha(clean))return {ok:false,stage:'clean'};
  const bad=await send(eicar);if(!bad.ok)return {ok:false,stage:'malicious'};
  const b=await bad.json() as any;if(b.verdict!=='malicious'||b.sha256!==await sha(eicar))return {ok:false,stage:'malicious'};
  const wrong=await send(clean,'0'.repeat(64));if(wrong.ok)return {ok:false,stage:'integrity'};await wrong.body?.cancel();
  return {ok:true,checks:['PDF limpo','EICAR bloqueado','hash divergente rejeitado']};
 }catch{return {ok:false,stage:'unavailable'};}
}
export default {async fetch(req:Request,env:Env){
 if(req.method!=='GET'||new URL(req.url).pathname!=='/run'||!env.PROBE_NONCE||req.headers.get('X-SP-Probe')!==env.PROBE_NONCE)return new Response(null,{status:404});
 const r=await runProbe(env.SCANNER);return Response.json(r,{status:r.ok?200:503,headers:{'Cache-Control':'no-store'}});
}};
