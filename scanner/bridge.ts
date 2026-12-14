// Private service binding only. The origin must be an authenticated HTTPS gateway.
interface Env {SCANNER_ORIGIN:string;SCANNER_TOKEN:string}
export default {async fetch(request:Request,env:Env):Promise<Response>{
 const fail=()=>Response.json({verdict:'unknown'},{status:503});
 if(request.method!=='POST'||new URL(request.url).pathname!=='/scan')return new Response(null,{status:404});
 try{
 const origin=new URL(env.SCANNER_ORIGIN);
 if(origin.protocol!=='https:'||origin.origin!==env.SCANNER_ORIGIN||!/^[a-f0-9]{64}$/i.test(env.SCANNER_TOKEN))return fail();
 const digest=request.headers.get('X-Content-SHA256');
 if(!digest||!/^[a-f0-9]{64}$/.test(digest)||request.headers.get('Content-Type')!=='application/octet-stream')return fail();
 const reader=request.body?.getReader();if(!reader)return fail();
 const bytes=new Uint8Array(524288);let length=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;if(length+chunk.value.length>bytes.length){void reader.cancel();return fail();}bytes.set(chunk.value,length);length+=chunk.value.length;}}finally{reader.releaseLock();}
 if(!length)return fail();
 return await fetch(origin.origin+'/scan',{method:'POST',redirect:'error',headers:{'Authorization':'Bearer '+env.SCANNER_TOKEN,'Content-Type':'application/octet-stream','X-Content-SHA256':digest},body:bytes.subarray(0,length),signal:AbortSignal.timeout(7000)});
 }catch{return fail();}
}};
