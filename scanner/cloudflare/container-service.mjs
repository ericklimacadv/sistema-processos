// Only the Cloudflare private Container port can reach this listener.
import {spawn} from 'node:child_process';
import {makeServer,scannerToken} from './service.mjs';
import {clamdVersion,signaturesFresh,scanClamd} from './clamd.mjs';
const token=scannerToken();
const socket='/run/clamav/clamd.ctl';
const clamd=spawn('/usr/sbin/clamd',['--config-file=/opt/scanner/clamd.conf'],{stdio:'ignore'});
let stopping=false;
const readiness=async()=>{
 const version=await clamdVersion({socket,timeout:1000});
 return !version?'loading':signaturesFresh(version)?'ready':'stale';
};
const service=makeServer({token,readiness,scan:async bytes=>await readiness()==='ready'?scanClamd(bytes,{socket,timeout:4000}):'unknown'});
function stop(code){if(stopping)return;stopping=true;process.exitCode=code;service.close();clamd.kill('SIGTERM');setTimeout(()=>process.exit(code),1000).unref();}
clamd.on('exit',()=>stop(1));clamd.on('error',()=>stop(1));
process.on('SIGTERM',()=>stop(0));process.on('SIGINT',()=>stop(0));
service.listen(8788,'0.0.0.0');
