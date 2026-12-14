import {createConnection} from 'node:net';
export const MAX_FILE=524288;
// Clamd INSTREAM protocol: fixed-size binary chunks, zero-length terminator.
export function scanClamd(bytes,{socket='/run/clamav/clamd.ctl',timeout=5000,connect=createConnection}={}){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_FILE)return Promise.resolve('unknown');
 return new Promise(resolve=>{
 let settled=false,reply=Buffer.alloc(0);
 const client=connect(socket);
 const timer=setTimeout(()=>finish('unknown'),timeout);
 function finish(verdict){if(settled)return;settled=true;clearTimeout(timer);client.destroy();resolve(verdict);}
 client.on('error',()=>finish('unknown'));
 client.on('close',()=>finish('unknown'));
 client.on('connect',()=>{
 client.write('zINSTREAM\0');
 const size=Buffer.alloc(4);size.writeUInt32BE(bytes.length);
 client.write(size);client.write(bytes);client.write(Buffer.alloc(4));
 });
 client.on('data',chunk=>{
 if(reply.length+chunk.length>1024)return finish('unknown');
 reply=Buffer.concat([reply,chunk]);
 const end=reply.indexOf(0);if(end<0)return;
 const line=reply.subarray(0,end).toString('utf8');
 if(line==='stream: OK')return finish('clean');
 if(/^stream: [^\r\n]+ FOUND$/.test(line))return finish('malicious');
 finish('unknown');
 });
 });
}

// VERSION reports the signature database timestamp. Reject unknown formats and stale/future dates.
export function signaturesFresh(version,now=Date.now()){
 const match=/^ClamAV [^/]+\/[0-9]+\/(.+)$/.exec(version);
 if(!match)return false;
 const date=Date.parse(match[1]+' UTC');
 return Number.isFinite(date)&&date<=now+300000&&now-date<=48*3600000;
}
export function clamdVersion({socket='/run/clamav/clamd.ctl',timeout=1500,connect=createConnection}={}){
 return new Promise(resolve=>{
 let settled=false,reply=Buffer.alloc(0);const client=connect(socket);
 const timer=setTimeout(()=>finish(''),timeout);
 function finish(value){if(settled)return;settled=true;clearTimeout(timer);client.destroy();resolve(value);}
 client.on('error',()=>finish(''));client.on('close',()=>finish(''));
 client.on('connect',()=>client.write('zVERSION\0'));
 client.on('data',chunk=>{if(reply.length+chunk.length>1024)return finish('');reply=Buffer.concat([reply,chunk]);const end=reply.indexOf(0);if(end>=0)finish(reply.subarray(0,end).toString('utf8'));});
 });
}
