// Dedicated private Worker; only a service binding may invoke it.
import {DurableObject} from 'cloudflare:workers';
import {scanRequest,unknown,type ScannerStage} from './contract.ts';
import {scanViaExec} from './exec-transport.ts';
interface Env {SCANNER_CONTAINER:DurableObjectNamespace;SCANNER_TOKEN:string}
const IDLE=60_000;
export class ScannerContainer extends DurableObject<Env>{
 private starting?:Promise<'ready'|ScannerStage>;
 private monitoring?:Promise<void>;
 private active=0;
 async fetch(req:Request){
  if(!scanRequest(req))return unknown('request');
  if(!this.ctx.container)return unknown('worker-binding');
  if(!/^[a-f0-9]{64}$/.test(this.env.SCANNER_TOKEN??''))return unknown('container-token');
  if(this.active>=4)return unknown('scan-response');
  this.active++;
  try{
   this.starting??=this.start().finally(()=>{this.starting=undefined});
   const state=await this.starting;
   if(state!=='ready')return unknown(state);
   return await scanViaExec(req,this.ctx.container,this.env.SCANNER_TOKEN);
  }catch{return unknown('worker-exception');}finally{this.active--;}
 }
 private observeExit(){
  if(this.monitoring)return;
  this.monitoring=this.ctx.container!.monitor().then(()=>{},()=>{}).finally(()=>{this.monitoring=undefined});
  this.ctx.waitUntil(this.monitoring);
 }
 private async start():Promise<'ready'|ScannerStage>{
  const c=this.ctx.container!;
  try{if(!c.running)c.start({image:c.images.base,instance:'standard-1',enableInternet:false,env:{SCANNER_TOKEN:this.env.SCANNER_TOKEN}});this.observeExit();}catch{return 'container-start';}
  try{await c.setInactivityTimeout(IDLE);}catch{return 'container-timeout';}
  return 'ready';
 }
}
export default {async fetch(req:Request,env:Env){
 if(!scanRequest(req))return unknown('request');
 if(!/^[a-f0-9]{64}$/.test(env.SCANNER_TOKEN??''))return unknown('worker-token');
 try{return await env.SCANNER_CONTAINER.get(env.SCANNER_CONTAINER.idFromName('scanner-homologacao')).fetch(req);}catch{return unknown('worker-binding');}
}};
