// NOT a production entrypoint. Real document operations are intentionally disabled.
import main from './index.ts';
import {pilotSetupPage} from './pilotSetup.ts';
import {pilotAccess} from './pilotAccess.ts';
type Env=Parameters<typeof main.fetch>[1]&{ASSETS:Fetcher;ACCESS_TEAM:string;ACCESS_AUD:string;ACCESS_EMAILS:string;SYNTHETIC_TEST_ONLY:string;PILOT_SCANNER_DIAGNOSTICS?:string};
const refuse=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const denyScanner={fetch:async()=>Response.json({verdict:'unknown'},{status:503})} as unknown as Fetcher;
export default {async fetch(req:Request,env:Env){
 const url=new URL(req.url);
 if(env.SYNTHETIC_TEST_ONLY!=='1'||url.origin!==env.APP_ORIGIN||url.protocol!=='https:'||!/^sistema-processos-homologacao\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname))return refuse('Homologação indisponível.',503);
 if(!await pilotAccess(req,env,undefined,Date.now(),reason=>console.warn('pilot-access-denied',reason)))return refuse('Acesso de homologação não autorizado.',403);
 if(url.pathname==='/inicializar'&&req.method==='GET'){
 if(!env.BOOTSTRAP_SECRET||env.BOOTSTRAP_SECRET.length<32||!env.MFA_KEY||!/^[a-f0-9]{64}$/i.test(env.MFA_KEY))return refuse('Inicialização indisponível. Verifique os segredos de homologação.',503);
 if(await env.DB.prepare('SELECT id FROM bootstrap_guard WHERE id=1').first()||await env.DB.prepare('SELECT id FROM users LIMIT 1').first())return refuse('Instalação já inicializada. Volte ao login.',409);
 return pilotSetupPage();
 }
 if(url.pathname.startsWith('/api/documents')&&(env.PILOT_SCANNER_DIAGNOSTICS!=='1'||!env.SCANNER||!env.DOCUMENTS))return refuse('Teste de documentos indisponível. Não envie dados ou arquivos reais.',503);
 if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return main.fetch(req,{...env,SCANNER:env.PILOT_SCANNER_DIAGNOSTICS==='1'&&env.SCANNER?env.SCANNER:denyScanner,PILOT_FIXED_DOCUMENTS:true,PILOT_SCANNER_DIAGNOSTICS:env.PILOT_SCANNER_DIAGNOSTICS==='1'&&env.SCANNER?'1':'0'});
 return env.ASSETS.fetch(req);
}};
