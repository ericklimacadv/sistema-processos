// Entry point exclusively for the future private production application.
import main from './index.ts';
import {pilotAccess} from './pilotAccess.ts';
export const PRODUCTION_ORIGIN='https://sistema.ericklima.adv.br';
type Env=Parameters<typeof main.fetch>[1]&{
 ASSETS:Fetcher; ACCESS_TEAM:string; ACCESS_AUD:string; ACCESS_EMAILS:string;
 PRODUCTION_READY?:string; ENABLE_REAL_DOCUMENTS?:string;
};
const refuse=(error:string,status:number)=>Response.json({error},{status,headers:{
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'
}});
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const url=new URL(req.url);
 if(url.origin!==PRODUCTION_ORIGIN||env.APP_ORIGIN!==PRODUCTION_ORIGIN||env.PRODUCTION_READY!=='1')return refuse('Produção indisponível.',503);
 if(!env.DB||!env.ASSETS||!env.DOCUMENTS||!env.SCANNER||env.REQUIRE_PRIVATE_STORAGE!=='1'||env.REQUIRE_DOCUMENT_SCAN!=='1'||! /^[a-f0-9]{64}$/i.test(env.MFA_KEY??''))return refuse('Produção indisponível.',503);
 if(!await pilotAccess(req,env,undefined,Date.now(),undefined,false))return refuse('Acesso não autorizado.',403);
 if(url.pathname.startsWith('/api/documents')&&env.ENABLE_REAL_DOCUMENTS!=='1')return refuse('Documentos ainda não liberados.',503);
 if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return main.fetch(req,{...env,PILOT_FIXED_DOCUMENTS:false,PILOT_SCANNER_DIAGNOSTICS:'0',PRODUCTION_SCANNER_DIAGNOSTICS:'1'});
 if(req.method!=='GET'&&req.method!=='HEAD')return refuse('Método não permitido.',405);
 return env.ASSETS.fetch(req);
}};
