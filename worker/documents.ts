export const MAX_FILE=524288;
export function pdfValid(content:unknown):{size:number;content:string}|null{
 if(typeof content!=='string'||content.length>4*Math.ceil(MAX_FILE/3)||!(/^[A-Za-z0-9+/]+={0,2}$/).test(content))return null;
 try{const decoded=atob(content);if(decoded.length>MAX_FILE||!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)/.test(decoded)||! /%%EOF[\x09\x0a\x0c\x0d\x20]*$/.test(decoded)||btoa(decoded)!==content)return null;return {size:decoded.length,content}}catch{return null}
}
export function safeFilename(name:unknown){return typeof name==='string'&&name.length<=180&&/^[^/\\\x00-\x1f\x7f]+\.pdf$/i.test(name)&&name.trim()===name&&!/[\u202a-\u202e\u2066-\u2069\u200b-\u200f]/.test(name)?name:''}

// Conservative PDF policy, not an antivirus or complete PDF parser.
export function riskyPdf(content:string):boolean{
 const raw=atob(content);
 const names=raw.replace(/#([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
 return /\/(?:JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|RichMedia|XFA|Encrypt|OpenAction|AA|SubmitForm|ImportData|GoToR|GoToE)(?=[\s\x00()<>{}\[\]/%]|$)/i.test(names);
}
export type ScanStatus='pending'|'clean'|'blocked';
export async function scanPdf(scanner:Fetcher|undefined,bytes:Uint8Array<ArrayBuffer>,sha256:string,timeoutMs=30000):Promise<ScanStatus>{
 if(!scanner)return 'pending';
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 const work=async():Promise<ScanStatus>=>{try{
 const result=await scanner.fetch('https://scanner.internal/scan',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':sha256},body:bytes,signal:controller.signal,redirect:'manual'});
 // Legacy Cloudflare compatibility dates support manual, not error. Never follow redirects.
 if(!result.ok){void result.body?.cancel().catch(()=>{});return 'pending';}
 const reader=result.body?.getReader();if(!reader)return 'pending';
 let size=0;const decoder=new TextDecoder();let raw='';
 try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>4096){void reader.cancel();return 'pending';}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
 const data=JSON.parse(raw) as {sha256?:string;verdict?:string};
 if(data.sha256!==sha256)return 'pending';
 return data.verdict==='clean'?'clean':data.verdict==='malicious'?'blocked':'pending';
 }catch{return 'pending'}};
 try{return await Promise.race([work(),new Promise<ScanStatus>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve('pending')},timeoutMs)})]);}finally{if(timer)clearTimeout(timer);}
}
