import {createServer} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {MAX_FILE,scanClamd,clamdVersion,signaturesFresh} from './clamd.mjs';
// Prefer systemd's private credential file; no token in process arguments or logs.
export function scannerToken(env=process.env){
 const dir=env.CREDENTIALS_DIRECTORY;
 if(dir&&env.SCANNER_TOKEN)throw new Error('Configure apenas uma fonte de credencial.');
 const token=dir?readFileSync(join(dir,'scanner-token'),'utf8').trim():env.SCANNER_TOKEN;
 if(!/^[a-f0-9]{64}$/i.test(token??''))throw new Error('Credencial do scanner ausente ou inválida.');
 return token;
}
export function makeServer({token,scan=scanClamd,maxConcurrent=4,readiness}){
 if(!/^[a-f0-9]{64}$/i.test(token??''))throw new Error('Configure SCANNER_TOKEN com 32 bytes aleatórios em hexadecimal.');
 let active=0;
 return createServer({requestTimeout:7000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
 const send=(status,data)=>{if(!res.destroyed){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Connection':'close'});res.end(JSON.stringify(data));}};
 const auth=Buffer.from(req.headers.authorization??''),expected=Buffer.from('Bearer '+token);
 if(req.method==='GET'&&req.url==='/ready'&&typeof readiness==='function'){
  if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return send(401,{error:'unauthorized'});
  try{const state=await readiness();return send(state==='ready'?200:state==='loading'?425:503,{state:['ready','loading','stale'].includes(state)?state:'unknown'});}catch{return send(503,{state:'unknown'});}
 }
 if(req.method!=='POST'||req.url!=='/scan')return send(404,{error:'not found'});
 if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return send(401,{error:'unauthorized'});
 const hash=req.headers['x-content-sha256'];
 if(typeof hash!=='string'||!(/^[a-f0-9]{64}$/).test(hash)||req.headers['content-type']!=='application/octet-stream')return send(400,{error:'invalid request'});
 const declared=Number(req.headers['content-length']);if(Number.isFinite(declared)&&(declared<=0||declared>MAX_FILE))return send(413,{error:'size'});
 if(active>=maxConcurrent)return send(503,{error:'busy'});
 active++;
 const deadline=setTimeout(()=>req.destroy(),6500);
 try{
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>MAX_FILE){send(413,{error:'size'});return;}chunks.push(chunk);}
 const bytes=Buffer.concat(chunks);
 if(!size||createHash('sha256').update(bytes).digest('hex')!==hash)return send(400,{error:'integrity'});
 const verdict=await scan(bytes);
 return send(200,{sha256:hash,verdict:['clean','malicious'].includes(verdict)?verdict:'unknown'});
 }catch{return send(503,{error:'unavailable'});}finally{clearTimeout(deadline);active--;}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const socket=process.env.CLAMD_SOCKET||'/run/clamav/clamd.ctl';
 const service=makeServer({token:scannerToken(),scan:async bytes=>signaturesFresh(await clamdVersion({socket}))?scanClamd(bytes,{socket,timeout:4000}):'unknown'});
 service.listen(Number(process.env.PORT||8788),'127.0.0.1',()=>console.log('Scanner local pronto.'));
}
