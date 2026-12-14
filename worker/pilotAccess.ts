import {fallbackPilotKeys} from './pilotKeys.ts';
// Additional fail-closed gate for the synthetic-data pilot only.
// Static Assets routing does not propagate ctx.access; validate the signed assertion.
type Settings={ACCESS_TEAM:string;ACCESS_AUD:string;ACCESS_EMAILS:string};
const decode=(s:string)=>{if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error('encoding');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))};
const json=(s:string)=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(s)));
let cache:{issuer:string;until:number;keys:JsonWebKey[]}|undefined;
type AccessKey=JsonWebKey&{kid?:string};
// Prefer the edge-provided assertion; the browser's application cookie is a
// fallback only if the header is absent. Both undergo the same signature checks.
export async function pilotAccess(request:Request,env:Settings,fetcher:typeof fetch=(input,init)=>globalThis.fetch(input,init),now=Date.now(),diagnose?:(reason:string)=>void,allowPilotFallback=true){
 const deny=(reason:string)=>{diagnose?.(reason);return false};
 let stage='config';
 try{
 const issuer=env.ACCESS_TEAM;
 if(!/^https:\/\/[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/.test(issuer)||!/^[a-f0-9]{64}$/i.test(env.ACCESS_AUD))return deny('config');
 if(typeof env.ACCESS_EMAILS!=='string')return deny('allowlist-config');
 const allow=env.ACCESS_EMAILS.split(',').map(e=>e.trim().toLowerCase());
 if(!allow.length||allow.some(e=>!/^\S+@[^@\s]+\.\S+$/.test(e)||e.includes('*')))return deny('allowlist-config');
 stage='token-read';
 const header=request.headers.get('Cf-Access-Jwt-Assertion');
 const cookies=(request.headers.get('Cookie')??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('CF_Authorization='));
 const token=header??(cookies.length===1?cookies[0].slice('CF_Authorization='.length):null);
 if(!token||token.length>16384)return deny('missing-or-invalid-token');
 const parts=token.split('.');if(parts.length!==3)return deny('token-format');
 stage='token-decode';
 const [head,body,sig]=parts,h=json(head),p=json(body);
 if(h.alg!=='RS256'||typeof h.kid!=='string'||h.kid.length>256||h.crit!==undefined)return deny('token-header');
 if(p.iss!==issuer)return deny('issuer');
 if(p.type!=='app'||!Array.isArray(p.aud)||!p.aud.includes(env.ACCESS_AUD))return deny('application-audience');
 if(typeof p.email!=='string'||!allow.includes(p.email.toLowerCase())||typeof p.sub!=='string'||!p.sub)return deny('identity');
 const t=Math.floor(now/1000);
 if(!Number.isSafeInteger(p.exp)||p.exp<=t||!Number.isSafeInteger(p.iat)||p.iat>t+30||(p.nbf!==undefined&&(!Number.isSafeInteger(p.nbf)||p.nbf>t)))return deny('validity');
 stage='jwks-fetch';
 let keys=cache?.issuer===issuer&&cache.until>now?cache.keys:undefined;
 if(!keys){
 let r:Response|undefined;
 try{r=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'manual',signal:AbortSignal.timeout(5000)});}
 catch{keys=allowPilotFallback?fallbackPilotKeys(issuer,now):undefined;if(!keys)return deny('jwks-network');}
 if(r){
 if(!r.ok)return deny('jwks-http');
 stage='jwks-read';
 const raw=await r.text();if(raw.length>65536)return deny('jwks-size');
 const data=JSON.parse(raw);if(!Array.isArray(data.keys)||data.keys.length>30)return deny('jwks-format');
 keys=data.keys as AccessKey[];cache={issuer,until:now+300000,keys};
 }
 if(!keys)return deny('jwks-unavailable');
 }
 stage='jwks-find';
 const key=(keys as AccessKey[]).find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 if(!key)return deny('jwks-key');
 stage='key-import';
 const publicKey=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 stage='signature-verify';
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',publicKey,decode(sig),new TextEncoder().encode(head+'.'+body))||deny('signature');
 }catch{return deny('validation-error:'+stage)}
}
