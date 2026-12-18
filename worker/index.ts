import {PILOT_CASE_TITLE,PILOT_DOC_NAME,PILOT_DOC_HASH,PILOT_DOC_SIZE,PILOT_DOC_CONTENT} from '../src/pilotDocumentFixture.ts';
import {operationalStatus} from './monitor.ts';
import {syntheticStorageProbe} from './syntheticStorageProbe.ts';
import {parseCasePage,queryCasePage} from './casePage.ts';
import {numberKey,IMPORT_LIMIT} from '../src/caseImportRules.ts';
import {readRecords,readBackupRecords} from './recordStore.ts';
import {applyWorkspaceChanges,diffWorkspace} from '../src/workspacePatch.ts';
import {MAX_FILE,pdfValid,safeFilename,riskyPdf,scanPdf} from './documents.ts';
import {visibleWorkspace,mergeCaseAccess} from '../src/caseAccess.ts';
import {generateSecret,seal,unseal,validStep} from './totp.ts';
import {restrictedWorkspace,mergeRestricted,financeOnlyCases} from '../src/permissions.ts';
import {dashboard} from '../src/records.ts';
import {parseDjenQuery,fetchDjen,DjenError} from './djen.ts';
import {caseRows} from '../src/cases.ts';
import {emptyWorkspace} from '../src/tenants.ts';
import {validateWorkspace} from './workspace.ts';
import {cookie,digest,equal,newPasswordHash,verifyPassword,random,hex} from './security.ts';
interface Env {DB:D1Database;DOCUMENTS?:R2Bucket;SCANNER?:Fetcher;REQUIRE_DOCUMENT_SCAN?:string;REQUIRE_PRIVATE_STORAGE?:string;APP_ORIGIN:string;BOOTSTRAP_SECRET?:string;MFA_KEY?:string;PILOT_SCANNER_DIAGNOSTICS?:string;PRODUCTION_SCANNER_DIAGNOSTICS?:string;PILOT_FIXED_DOCUMENTS?:boolean}
export function syntheticDiagnosticsEnabled(env:Pick<Env,'APP_ORIGIN'|'PILOT_SCANNER_DIAGNOSTICS'|'PRODUCTION_SCANNER_DIAGNOSTICS'>,url:URL){
 return url.protocol==='https:'&&url.origin===env.APP_ORIGIN&&(
  (env.PILOT_SCANNER_DIAGNOSTICS==='1'&&/^sistema-processos-homologacao\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname))||
  (env.PRODUCTION_SCANNER_DIAGNOSTICS==='1'&&url.origin==='https://sistema.ericklima.adv.br'));
}
type User={id:string;name:string;email:string;office_id:string;office_name:string;role:string;global_admin:number;financial_access:number;mfa_enabled:number;must_change_password:number;full_view:number;cases_finance_only:number};
const response=(data:unknown,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",...headers}});
const fail=(message:string,status=400)=>response({error:message},status);
const TRUST_SECONDS=30*24*60*60;
const trustCookie=(token:string,max=TRUST_SECONDS)=>`__Host-sp_trusted=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${max}`;
const trustToken=(req:Request)=>req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-sp_trusted=([a-f0-9]{64})(?:;|$)/)?.[1];
const sessionCookie=(token:string,secure:boolean,max=86400)=>`sp_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${max}${secure?'; Secure':''}`;
async function identity(req:Request,env:Env):Promise<User|null>{
 const token=cookie(req);if(!token)return null;
 return env.DB.prepare('SELECT u.id,u.name,u.email,m.office_id,o.name office_name,m.role,u.global_admin,u.financial_access,u.cases_finance_only,u.must_change_password,(u.totp_secret IS NOT NULL) mfa_enabled,EXISTS(SELECT 1 FROM office_full_view f WHERE f.office_id=s.office_id AND f.user_id=s.user_id) full_view FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.office_id=s.office_id JOIN offices o ON o.id=m.office_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').bind(await digest(token),Date.now()).first<User>();
}
class RequestError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status}}
async function body(req:Request,max=16000){
 if((req.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/json')throw new RequestError('JSON obrigatório.',415);
 if(Number(req.headers.get('Content-Length'))>max)throw new RequestError('Requisição muito grande.',413);
 const reader=req.body?.getReader();if(!reader)throw new RequestError('JSON obrigatório.');
 const chunks:Uint8Array[]=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new RequestError('Requisição muito grande.',413)}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 let b:unknown;try{b=JSON.parse(new TextDecoder().decode(bytes))}catch{throw new RequestError('JSON inválido.')}
 if(!b||typeof b!=='object'||Array.isArray(b))throw new RequestError('Objeto JSON obrigatório.');
 return b as Record<string,unknown>;
}
const val=(x:unknown,max=200)=>typeof x==='string'&&x.trim().length>0&&x.length<=max?x.trim():'';
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const url=new URL(req.url),path=url.pathname,method=req.method,secure=url.protocol==='https:';
 try{
 if(!secure&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))return fail('HTTPS obrigatório.',403);
 if(url.origin!==env.APP_ORIGIN)return fail('Endereço do sistema não autorizado.',403);
 // A public HTTPS instance must not silently fall back to local/demo storage or unscanned files.
 if(secure&&(!env.DOCUMENTS||!env.SCANNER||env.REQUIRE_PRIVATE_STORAGE!=='1'||env.REQUIRE_DOCUMENT_SCAN!=='1'||!env.MFA_KEY||! /^[a-f0-9]{64}$/i.test(env.MFA_KEY)))return fail('Ambiente de produção não configurado.',503);
 if(method!=='GET'&&method!=='HEAD'&&req.headers.get('Origin')!==env.APP_ORIGIN)return fail('Origem não autorizada.',403);
 if(path==='/api/bootstrap'&&method==='POST'){
 const b=await body(req);if(secure&&(!env.BOOTSTRAP_SECRET||env.BOOTSTRAP_SECRET.length<32))return fail('Inicialização indisponível.',503);if(!env.BOOTSTRAP_SECRET||typeof b.secret!=='string'||!equal(await digest(b.secret),await digest(env.BOOTSTRAP_SECRET)))return fail('Não autorizado.',403);
 const name=val(b.name),office=val(b.office),email=val(b.email).toLowerCase(),password=b.password;
 if(!name||!office||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128)return fail('Informe dados válidos e senha de 12 a 128 caracteres.');
 if(await env.DB.prepare('SELECT id FROM bootstrap_guard WHERE id=1').first()||await env.DB.prepare('SELECT id FROM users LIMIT 1').first())return fail('Instalação já inicializada.',409);
 const uid=random(16),oid=random(16),salt=random(16);
 await env.DB.batch([env.DB.prepare('INSERT INTO bootstrap_guard VALUES(1)'),env.DB.prepare('INSERT INTO offices(id,name) VALUES(?,?)').bind(oid,office),env.DB.prepare('INSERT INTO users(id,email,name,password_hash,salt,global_admin,financial_access) VALUES(?,?,?,?,?,CASE WHEN NOT EXISTS(SELECT 1 FROM users) THEN 1 ELSE 0 END,1)').bind(uid,email,name,await newPasswordHash(password,salt),salt),env.DB.prepare('INSERT INTO memberships VALUES(?,?,?)').bind(oid,uid,'admin')]);
 return response({ok:true},201);
 }
 if(path==='/api/login'&&method==='POST'){
 const b=await body(req),email=val(b.email).toLowerCase(),password=b.password;
 if(!email||typeof password!=='string'||password.length>128)return fail('Credenciais inválidas.',401);
 const now=Date.now(),key=await digest(req.headers.get('CF-Connecting-IP')||'local');
 const limit=await env.DB.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(key,now,now-900000,now-900000).first<{attempts:number}>();
 if((limit?.attempts||0)>10)return fail('Muitas tentativas. Aguarde 15 minutos.',429);
 const accountKey=await digest('login-account:'+email);
 const accountLimit=await env.DB.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(accountKey,now,now-900000,now-900000).first<{attempts:number}>();
 if((accountLimit?.attempts||0)>12)return fail('Muitas tentativas. Aguarde 15 minutos.',429);
 const u=await env.DB.prepare('SELECT u.id,u.password_hash,u.salt,u.totp_secret,u.totp_last,u.recovery_hashes,u.must_change_password,m.office_id FROM users u JOIN memberships m ON m.user_id=u.id WHERE u.email=? AND u.active=1 ORDER BY m.office_id LIMIT 1').bind(email).first<{id:string;password_hash:string;salt:string;office_id:string;totp_secret:string|null;totp_last:number;recovery_hashes:string;must_change_password:number}>();
 const verified=await verifyPassword(password,u?.salt||'dummy-salt',u?.password_hash||'v3:'+('0'.repeat(64)));
 if(!u||!verified)return fail('Credenciais inválidas.',401);
 let trustedHash:string|null=null,agentHash:string|null=null,remember=false;
 if(u.totp_secret){
 if(!env.MFA_KEY)return fail('Autenticação adicional indisponível.',503);
 const existing=secure&&!u.must_change_password&&!b.code?trustToken(req):undefined;
 if(existing){
  agentHash=await digest(req.headers.get('User-Agent')||'');
  const hash=await digest(existing);
  if(await env.DB.prepare('SELECT 1 FROM trusted_devices WHERE token_hash=? AND user_id=? AND agent_hash=? AND expires_at>?').bind(hash,u.id,agentHash,now).first())trustedHash=hash;
 }
 if(trustedHash){/* Password and previously verified browser grant. */}
 else if(typeof b.code==='string'&&/^[a-f0-9]{32}$/i.test(b.code)){
 const h=await digest(b.code.toLowerCase()),hashes=JSON.parse(u.recovery_hashes) as string[];
 if(!hashes.includes(h))return fail('Código inválido ou já utilizado.',401);
 const used=await env.DB.prepare('UPDATE users SET recovery_hashes=? WHERE id=? AND recovery_hashes=? AND password_hash=? AND totp_secret=? AND active=1 RETURNING id').bind(JSON.stringify(hashes.filter(x=>x!==h)),u.id,u.recovery_hashes,u.password_hash,u.totp_secret).first();
 if(!used)return fail('Código inválido ou já utilizado.',401);
 await env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(u.id,'recovery_used',now).run();
 }else{

 if(!env.MFA_KEY)return fail('Autenticação adicional indisponível.',503);
 if(!b.code)return response({mfa_required:true});
 const step=await validStep(await unseal(u.totp_secret,env.MFA_KEY,u.id),b.code,u.totp_last,now);
 if(step===null)return fail('Código inválido ou já utilizado.',401);
 const used=await env.DB.prepare('UPDATE users SET totp_last=? WHERE id=? AND totp_last<? AND totp_secret=? AND password_hash=? AND active=1 RETURNING id').bind(step,u.id,step,u.totp_secret,u.password_hash).first();
 if(!used)return fail('Código inválido ou já utilizado.',401);
 remember=secure&&!u.must_change_password&&b.trust_device===true;
 }
 }
 const token=random();
 if(!u.password_hash.startsWith('v3:')){const updated=await newPasswordHash(password,u.salt);const changed=await env.DB.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=? RETURNING id').bind(updated,u.id,u.password_hash).first();if(!changed)return fail('Credenciais inválidas.',401);u.password_hash=updated;}
 const sessionHash=await digest(token);
 const base='INSERT INTO sessions SELECT ?,u.id,m.office_id,? FROM users u JOIN memberships m ON m.user_id=u.id WHERE u.id=? AND m.office_id=? AND u.active=1 AND u.password_hash=? AND u.totp_secret IS ?';
 const args=[sessionHash,now+86400000,u.id,u.office_id,u.password_hash,u.totp_secret];
 const inserted=await (trustedHash?env.DB.prepare(base+' AND u.must_change_password=0 AND EXISTS(SELECT 1 FROM trusted_devices t WHERE t.token_hash=? AND t.user_id=u.id AND t.agent_hash=? AND t.expires_at>?) RETURNING token_hash').bind(...args,trustedHash,agentHash,Date.now()):env.DB.prepare(base+' RETURNING token_hash').bind(...args)).first();
 if(!inserted)return fail('Credenciais inválidas.',401);
 await env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(u.id,trustedHash?'trusted_login':'login',now).run();
 const result=response({ok:true},200,{'Set-Cookie':sessionCookie(token,secure)});
 if(remember){
  const grant=random(),hash=await digest(grant),ua=await digest(req.headers.get('User-Agent')||'');
  const saved=await env.DB.prepare('INSERT INTO trusted_devices SELECT ?,u.id,?,?,? FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND s.token_hash=? AND s.expires_at>? AND u.active=1 AND u.must_change_password=0 AND u.password_hash=? AND u.totp_secret=? RETURNING token_hash').bind(hash,ua,now,now+TRUST_SECONDS*1000,u.id,sessionHash,Date.now(),u.password_hash,u.totp_secret).first();
  if(saved){result.headers.append('Set-Cookie',trustCookie(grant));await env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(u.id,'trusted_device_added',now).run();}
 }
 return result;
 }
 if(path==='/api/recover'&&method==='POST'){
 const b=await body(req),email=val(b.email).toLowerCase(),code=b.code,password=b.new_password;
 if(typeof code!=='string'||!/^[a-f0-9]{32}$/i.test(code)||typeof password!=='string'||password.length<12||password.length>128)return fail('Dados de recuperação inválidos.',400);
 const now=Date.now(),key=await digest('recover:'+ (req.headers.get('CF-Connecting-IP')||'local'));
 const limit=await env.DB.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(key,now,now-900000,now-900000).first<{attempts:number}>();
 if((limit?.attempts||0)>10)return fail('Muitas tentativas.',429);
 const u=await env.DB.prepare('SELECT id,recovery_hashes,password_hash FROM users WHERE email=? AND active=1 AND totp_secret IS NOT NULL').bind(email).first<{id:string;recovery_hashes:string;password_hash:string}>();
 const h=await digest(code.toLowerCase()),hashes=u?JSON.parse(u.recovery_hashes) as string[]:[];
 if(!u||!hashes.includes(h))return fail('Dados de recuperação inválidos.',401);
 const salt=random(16),hash=await newPasswordHash(password,salt);
 const changed=await env.DB.prepare('UPDATE users SET password_hash=?,salt=?,recovery_hashes=?,totp_pending=NULL,totp_pending_until=NULL WHERE id=? AND recovery_hashes=? AND password_hash=? AND active=1 RETURNING id').bind(hash,salt,JSON.stringify(hashes.filter(x=>x!==h)),u.id,u.recovery_hashes,u.password_hash).first();
 if(!changed)return fail('Dados de recuperação inválidos.',401);
 await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id),env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(u.id,'password_recovered',now)]);
 return response({ok:true},200,{'Set-Cookie':sessionCookie('',secure,0)});
 }
 const user=await identity(req,env);if(!user)return fail('Sessão não autenticada.',401);
 if(user.must_change_password&&!["/api/me","/api/offices","/api/logout","/api/switch-office","/api/security","/api/security/password","/api/security/revoke"].includes(path))return fail("Altere a senha provisória antes de continuar.",403);
 // HTTPS deployments require enrollment before reading or modifying office records.
 if(secure&&!user.mfa_enabled&&!['/api/me','/api/offices','/api/switch-office','/api/logout','/api/security','/api/security/mfa/start','/api/security/mfa/confirm','/api/security/password','/api/security/revoke'].includes(path))return fail('Ative a autenticação em dois fatores na Segurança da conta.',403);
 if(path==='/api/security'&&method==='GET'){
 const a=await env.DB.prepare('SELECT totp_secret FROM users WHERE id=?').bind(user.id).first<{totp_secret:string|null}>();
 const sessions=await env.DB.prepare('SELECT count(*) num FROM sessions WHERE user_id=? AND expires_at>?').bind(user.id,Date.now()).first<{num:number}>();
 const devices=await env.DB.prepare('SELECT count(*) num FROM trusted_devices WHERE user_id=? AND expires_at>?').bind(user.id,Date.now()).first<{num:number}>();
 const history=await env.DB.prepare('SELECT event,created_at FROM account_audit WHERE user_id=? ORDER BY id DESC LIMIT 30').bind(user.id).all();
 return response({mfa_enabled:!!a?.totp_secret,must_change_password:!!user.must_change_password,active_sessions:sessions?.num??0,trusted_devices:devices?.num??0,history:history.results});
 }
 if(path.startsWith('/api/security/')&&method==='POST'){
 const b=await body(req),a=await env.DB.prepare('SELECT password_hash,salt,totp_secret,totp_pending,totp_pending_until,totp_last FROM users WHERE id=? AND active=1').bind(user.id).first<{password_hash:string;salt:string;totp_secret:string|null;totp_pending:string|null;totp_pending_until:number;totp_last:number}>();
 if(!a)return fail('Sessão inválida.',401);
 const now=Date.now(),key=await digest('security:'+user.id);
 const limit=await env.DB.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(key,now,now-900000,now-900000).first<{attempts:number}>();
 if((limit?.attempts||0)>10)return fail('Muitas tentativas.',429);
 if(typeof b.password!=='string'||b.password.length>128||!await verifyPassword(b.password,a.salt,a.password_hash))return fail('Senha inválida.',401);
 if(path==='/api/security/mfa/start'){
 if(a.totp_secret)return fail('Segundo fator já ativado.',409);
 if(!env.MFA_KEY)return fail('Chave de segurança não configurada.',503);
 const secret=generateSecret();
 await env.DB.prepare('UPDATE users SET totp_pending=?,totp_pending_until=? WHERE id=? AND totp_secret IS NULL AND password_hash=?').bind(await seal(secret,env.MFA_KEY,user.id),now+300000,user.id,a.password_hash).run();
 return response({secret});
 }
 if(path==='/api/security/mfa/confirm'){
 if(a.totp_secret||!a.totp_pending||a.totp_pending_until<now||!env.MFA_KEY)return fail('Configuração expirada ou indisponível.',409);
 const step=await validStep(await unseal(a.totp_pending,env.MFA_KEY,user.id),b.code,-1,now);
 if(step===null)return fail('Código inválido.',401);
 const codes=Array.from({length:8},()=>random(16)),hashes=JSON.stringify(await Promise.all(codes.map(digest)));
 const changed=await env.DB.prepare('UPDATE users SET recovery_hashes=?,totp_secret=totp_pending,totp_pending=NULL,totp_pending_until=NULL,totp_last=? WHERE id=? AND totp_pending=? AND totp_pending_until>? AND totp_secret IS NULL AND password_hash=? RETURNING id').bind(hashes,step,user.id,a.totp_pending,now,a.password_hash).first();
 if(!changed)return fail('Configuração alterada.',409);
 await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(user.id,'mfa_enabled',now)]);
 return response({ok:true,recovery_codes:codes},200,{'Set-Cookie':sessionCookie('',secure,0)});
 }
 if(path==='/api/security/password'||path==='/api/security/revoke'){
 if(a.totp_secret){
 if(!env.MFA_KEY)return fail('Segundo fator indisponível.',503);
 const step=await validStep(await unseal(a.totp_secret,env.MFA_KEY,user.id),b.code,a.totp_last,now);
 if(step===null)return fail('Segundo fator inválido ou reutilizado.',401);
 if(!await env.DB.prepare('UPDATE users SET totp_last=? WHERE id=? AND totp_last<? AND totp_secret=? AND password_hash=? RETURNING id').bind(step,user.id,step,a.totp_secret,a.password_hash).first())return fail('Segundo fator inválido.',401);
 }
 if(path.endsWith('/password')){
 if(typeof b.new_password!=='string'||b.new_password.length<8||b.new_password.length>128||b.new_password===b.password)return fail('Use uma nova senha de 8 a 128 caracteres.');
 const salt=random(16),hash=await newPasswordHash(b.new_password,salt);
 if(!await env.DB.prepare('UPDATE users SET must_change_password=0,salt=?,password_hash=?,totp_pending=NULL,totp_pending_until=NULL WHERE id=? AND password_hash=? RETURNING id').bind(salt,hash,user.id,a.password_hash).first())return fail('Credenciais alteradas.',409);
 }
 await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM trusted_devices WHERE user_id=?').bind(user.id),env.DB.prepare('INSERT INTO account_audit(user_id,event,created_at) VALUES(?,?,?)').bind(user.id,path.endsWith('/password')?'password_changed':'sessions_revoked',now)]);
 const result=response({ok:true},200,{'Set-Cookie':sessionCookie('',secure,0)});
 if(secure)result.headers.append('Set-Cookie',trustCookie('',0));
 return result;
 }
 return fail('Rota não encontrada.',404);
 }
 if(path==='/api/me'&&method==='GET')return response({...user,mfa_required:!!user.must_change_password||(secure&&!user.mfa_enabled)});
 if(path==='/api/offices'&&method==='GET'){
 const memberships=await env.DB.prepare('SELECT m.office_id,o.name office_name,m.role FROM memberships m JOIN offices o ON o.id=m.office_id WHERE m.user_id=? ORDER BY o.name').bind(user.id).all();
 return response(memberships.results);
 }
 if(path==='/api/switch-office'&&method==='POST'){
 const b=await body(req),id=val(b.office_id);
 if(!id)return fail('Informe o escritório.');
 const member=await env.DB.prepare('SELECT role FROM memberships WHERE user_id=? AND office_id=?').bind(user.id,id).first();
 if(!member)return fail('Escritório não autorizado.',403);
 const old=await digest(cookie(req)!);const token=random();
 const moved=await env.DB.prepare('UPDATE sessions SET token_hash=?,office_id=? WHERE token_hash=? AND user_id=? AND expires_at>? AND EXISTS(SELECT 1 FROM memberships WHERE user_id=? AND office_id=?) RETURNING expires_at').bind(await digest(token),id,old,user.id,Date.now(),user.id,id).first<{expires_at:number}>();
 if(!moved)return fail('Sessão ou acesso não autorizado.',403);
 return response({ok:true},200,{'Set-Cookie':sessionCookie(token,secure,Math.max(1,Math.ceil((moved.expires_at-Date.now())/1000)))});
 }

 if(path==='/api/logout'&&method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(cookie(req)!)).run();return response({ok:true},200,{'Set-Cookie':sessionCookie('',secure,0)});}
 if(path.startsWith('/api/documents')){
 // Every read/write checks current case ACL in the same SQL statement.
 if(env.PILOT_FIXED_DOCUMENTS&&(!env.DOCUMENTS||!env.SCANNER||env.REQUIRE_DOCUMENT_SCAN!=='1'||env.REQUIRE_PRIVATE_STORAGE!=='1'))return fail('Teste de anexos indisponível.',503);
 const acl="EXISTS(SELECT 1 FROM legal_cases c WHERE c.office_id=d.office_id AND c.id=d.case_id "+(env.PILOT_FIXED_DOCUMENTS?"AND c.title='"+PILOT_CASE_TITLE+"' ":"")+"AND (?=1 OR c.access='Público' OR (c.access='Envolvidos' AND EXISTS(SELECT 1 FROM legal_case_members a WHERE a.office_id=c.office_id AND a.case_id=c.id AND a.user_id=?))))";
 const documentAcl=acl+(env.PILOT_FIXED_DOCUMENTS?" AND d.name='"+PILOT_DOC_NAME+"' AND d.sha256='"+PILOT_DOC_HASH+"' AND d.size="+PILOT_DOC_SIZE:'');
 const session="EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.office_id=s.office_id WHERE s.token_hash=? AND s.office_id=d.office_id AND u.active=1 AND s.expires_at>?)";
 const auth=[+(!!user.global_admin||!!user.full_view),user.id,await digest(cookie(req)!),Date.now()];
 if(path==='/api/documents/trash'&&method==='GET'){
 if(!user.global_admin)return fail('Acesso reservado ao administrador geral.',403);
 const rows=await env.DB.prepare('SELECT d.id,d.case_id,d.name,d.size,d.created_at,d.deleted_at FROM private_documents d WHERE d.office_id=? AND d.deleted_at IS NOT NULL AND '+documentAcl+' AND '+session+' ORDER BY d.deleted_at DESC LIMIT 200').bind(user.office_id,...auth).all();
 return response(rows.results);
 }
 if(path==='/api/documents'&&method==='GET'){
 const rows=await env.DB.prepare('SELECT d.id,d.case_id,d.name,d.size,d.created_at,d.scan_status FROM private_documents d WHERE d.office_id=? AND d.deleted_at IS NULL AND '+documentAcl+' AND '+session+' ORDER BY d.created_at DESC LIMIT 200').bind(user.office_id,...auth).all();
 return response(rows.results);
 }
 if(path==='/api/documents/upload'&&method==='POST'){
 const b=await body(req,env.PILOT_FIXED_DOCUMENTS?512:705000);
 if(env.PILOT_FIXED_DOCUMENTS&&(b.confirm!=='TESTAR'||Object.keys(b).sort().join(',')!=='case_id,confirm'))return fail('Somente a amostra fixa de homologação é permitida.',422);
 const name=safeFilename(env.PILOT_FIXED_DOCUMENTS?PILOT_DOC_NAME:b.name),file=pdfValid(env.PILOT_FIXED_DOCUMENTS?PILOT_DOC_CONTENT:b.content),caseId=val(b.case_id);
 if(!name||!file||!caseId)return fail('Selecione um PDF válido de até 512 KiB e um processo.',422);
 if(riskyPdf(file.content))return fail('PDF contém recursos ativos não permitidos.',422);
 const id=random(16);
 const permitted=await env.DB.prepare('SELECT 1 FROM (SELECT ? office_id,? case_id) d WHERE '+acl+' AND '+session).bind(user.office_id,caseId,...auth).first();
 if(!permitted)return fail('Processo não encontrado ou acesso não autorizado.',404);
 const bytes=Uint8Array.from(atob(file.content),c=>c.charCodeAt(0));
 const hash=hex(await crypto.subtle.digest('SHA-256',bytes));
 const scan=await scanPdf(env.SCANNER,bytes,hash);
 if(scan==='blocked')return fail('Arquivo rejeitado pela verificação de segurança.',422);
 if(env.REQUIRE_PRIVATE_STORAGE==='1'&&!env.DOCUMENTS)return fail('Armazenamento privado indisponível.',503);
 const key=env.DOCUMENTS?'private/'+user.office_id+'/'+id:null;
 if(key)await env.DOCUMENTS!.put(key,bytes,{httpMetadata:{contentType:'application/octet-stream'}});
 // Recheck authorization after storage; never expose an object without a committed metadata row.
 const row=await env.DB.prepare('INSERT INTO private_documents(id,office_id,case_id,name,size,content,created_by,created_at,object_key,sha256,scan_status,scanned_at) SELECT d.id,d.office_id,d.case_id,?,?,?,?,?,?,?,?,? FROM (SELECT ? id,? office_id,? case_id) d WHERE '+acl+' AND '+session+' RETURNING id').bind(name,file.size,key?'':file.content,user.id,Date.now(),key,hash,scan,scan==='clean'?Date.now():null,id,user.office_id,caseId,...auth.slice(0,3),Date.now()).first();
 if(!row&&key)await env.DOCUMENTS!.delete(key);
 return row?response({...row,scan_status:scan},201):fail('Processo não encontrado ou acesso não autorizado.',404);
 }
 const id=val(url.searchParams.get('id'));
 if(!id)return fail('Arquivo não encontrado.',404);
 if(path==='/api/documents/scan'&&method==='POST'){
 if(!user.global_admin)return fail('Acesso reservado ao administrador geral.',403);
 const row=await env.DB.prepare('SELECT d.content,d.object_key,d.sha256,d.size,d.scan_status FROM private_documents d WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NULL AND '+documentAcl+' AND '+session).bind(user.office_id,id,...auth).first<{content:string;object_key:string|null;sha256:string|null;size:number;scan_status:string}>();
 if(!row)return fail('Arquivo não encontrado.',404);
 let bytes:Uint8Array<ArrayBuffer>;
 if(row.object_key){if(!env.DOCUMENTS||row.object_key!=='private/'+user.office_id+'/'+id)return fail('Arquivo indisponível.',503);const obj=await env.DOCUMENTS.get(row.object_key);if(!obj||obj.size>MAX_FILE)return fail('Arquivo indisponível.',503);bytes=new Uint8Array(await obj.arrayBuffer());}
 else bytes=Uint8Array.from(atob(row.content),c=>c.charCodeAt(0));
 const hash=hex(await crypto.subtle.digest('SHA-256',bytes));
 if(bytes.length!==row.size||(row.sha256&&row.sha256!==hash))return fail('Falha de integridade.',503);
 let raw='';for(const byte of bytes)raw+=String.fromCharCode(byte);
 const verdict=!pdfValid(btoa(raw))||riskyPdf(btoa(raw))?'blocked':await scanPdf(env.SCANNER,bytes,hash);
 const status=row.scan_status==='blocked'?'blocked':verdict;
 const updated=await env.DB.prepare('UPDATE private_documents AS d SET scan_status=?,scanned_at=?,sha256=? WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NULL AND (d.scan_status=? OR ?=?) AND '+documentAcl+' AND '+session+' RETURNING id').bind(status,status==='pending'?null:Date.now(),hash,user.office_id,id,row.scan_status,status,'blocked',...auth.slice(0,3),Date.now()).first();
 return updated?response({scan_status:status}):fail('Arquivo não encontrado.',404);
 }
 if(path==='/api/documents/restore'&&method==='POST'){
 if(!user.global_admin)return fail('Acesso reservado ao administrador geral.',403);
 const b=await body(req);if(b.confirm!=='RESTAURAR')return fail('Confirme a restauração.',422);
 const row=await env.DB.prepare('SELECT d.content,d.object_key,d.sha256,d.size,d.deleted_at FROM private_documents d WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NOT NULL AND '+documentAcl+' AND '+session).bind(user.office_id,id,...auth).first<{content:string;object_key:string|null;sha256:string|null;size:number;deleted_at:number}>();
 if(!row)return fail('Arquivo ou processo não encontrado.',404);
 let bytes:Uint8Array<ArrayBuffer>;
 if(row.object_key){
 if(!env.DOCUMENTS||row.object_key!=='private/'+user.office_id+'/'+id)return fail('Arquivo temporariamente indisponível.',503);
 const object=await env.DOCUMENTS.get(row.object_key);if(!object||object.size>MAX_FILE)return fail('Arquivo temporariamente indisponível.',503);
 bytes=new Uint8Array(await object.arrayBuffer());
 }else bytes=Uint8Array.from(atob(row.content),c=>c.charCodeAt(0));
 if(bytes.length!==row.size||(row.sha256&&hex(await crypto.subtle.digest('SHA-256',bytes))!==row.sha256))return fail('Falha de integridade do arquivo.',503);
 const restored=await env.DB.prepare('UPDATE private_documents AS d SET deleted_at=NULL,deleted_by=NULL,restored_by=?,restored_at=? WHERE d.office_id=? AND d.id=? AND d.deleted_at=? AND '+documentAcl+' AND '+session+' RETURNING id').bind(user.id,Date.now(),user.office_id,id,row.deleted_at,...auth.slice(0,3),Date.now()).first();
 return restored?response({ok:true}):fail('Arquivo alterado ou acesso encerrado.',409);
 }
 if(path==='/api/documents/download'&&method==='GET'){
 const row=await env.DB.prepare('SELECT d.name,d.content,d.object_key,d.sha256,d.size,d.scan_status FROM private_documents d WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NULL AND '+documentAcl+' AND '+session).bind(user.office_id,id,...auth).first<{name:string;content:string;object_key:string|null;sha256:string|null;size:number;scan_status:string}>();
 if(!row)return fail('Arquivo não encontrado.',404);
 if(row.scan_status==='blocked'||(env.REQUIRE_DOCUMENT_SCAN==='1'&&row.scan_status!=='clean'))return fail('Arquivo em quarentena.',423);
 let bytes:Uint8Array<ArrayBuffer>;
 if(row.object_key){
 if(!env.DOCUMENTS||row.object_key!=='private/'+user.office_id+'/'+id)return fail('Arquivo temporariamente indisponível.',503);
 const object=await env.DOCUMENTS.get(row.object_key);
 if(!object||object.size>MAX_FILE)return fail('Arquivo temporariamente indisponível.',503);
 bytes=new Uint8Array(await object.arrayBuffer());
 }else bytes=Uint8Array.from(atob(row.content),c=>c.charCodeAt(0));
 if(bytes.length!==row.size||(row.sha256&&hex(await crypto.subtle.digest('SHA-256',bytes))!==row.sha256))return fail('Falha de integridade do arquivo.',503);
 // Recheck ACL after asynchronous storage access.
 if(!await env.DB.prepare('SELECT 1 FROM private_documents d WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NULL AND d.scan_status!=? AND (?=0 OR d.scan_status=?) AND '+documentAcl+' AND '+session).bind(user.office_id,id,'blocked',+(env.REQUIRE_DOCUMENT_SCAN==='1'),'clean',...auth.slice(0,3),Date.now()).first())return fail('Arquivo não encontrado.',404);
 return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(row.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }
 if(path==='/api/documents/delete'&&method==='POST'){
 if(!user.global_admin)return fail('Exclusão reservada ao administrador geral.',403);
 const deleted=await env.DB.prepare('UPDATE private_documents AS d SET deleted_at=?,deleted_by=? WHERE d.office_id=? AND d.id=? AND d.deleted_at IS NULL AND '+documentAcl+' AND '+session+' RETURNING id').bind(Date.now(),user.id,user.office_id,id,...auth).first();
 return deleted?response({ok:true}):fail('Arquivo não encontrado.',404);
 }
 return fail('Operação não encontrada.',404);
 }
 if(path.startsWith('/api/admin/')){
 const diagnosticEnabled=syntheticDiagnosticsEnabled(env,url);
 if(!user.global_admin)return fail('Acesso reservado ao administrador geral.',403);
 if(path==='/api/admin/monitor'&&method==='GET'){
 const status=await operationalStatus(env);const current=await identity(req,env);if(!current?.global_admin||current.must_change_password||(secure&&!current.mfa_enabled))return fail('Acesso encerrado.',403);return response({...status,synthetic_probe_available:diagnosticEnabled});
 }
 if(path==='/api/admin/monitor/synthetic'&&method==='POST'){
 if(!diagnosticEnabled)return fail('Diagnóstico indisponível.',404);
 const b=await body(req,512);if(b.confirm!=='TESTAR'||Object.keys(b).length!==1)return fail('Confirme o diagnóstico sintético.',422);
 const result=await syntheticStorageProbe(env.SCANNER,env.DOCUMENTS);const current=await identity(req,env);if(!current?.global_admin||!current.mfa_enabled||current.must_change_password)return fail('Acesso encerrado.',403);return response(result);
 }
 if(path.startsWith('/api/admin/backups')){
 const office=user.office_id;
 const guard="EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.office_id=s.office_id WHERE s.token_hash=? AND s.office_id=? AND u.active=1 AND u.global_admin=1 AND s.expires_at>?)";
 const auth=[await digest(cookie(req)!),office,Date.now()];
 if(path==='/api/admin/backups'&&method==='GET'){
 const rows=await env.DB.prepare('SELECT id,revision,created_at,kind FROM workspace_backups WHERE office_id=? AND '+guard+' ORDER BY created_at DESC LIMIT 100').bind(office,...auth).all();
 const current=await env.DB.prepare('SELECT revision FROM workspaces WHERE office_id=?').bind(office).first<{revision:number}>();
 return response({revision:current?.revision??0,rows:rows.results});
 }
 if(path==='/api/admin/backups/create'&&method==='POST'){
 const id=random(16);
 const row=await env.DB.prepare("INSERT INTO workspace_backups(id,office_id,revision,payload,created_by,created_at,kind) SELECT ?,office_id,revision,'{}',?,?,'manual' FROM workspaces WHERE office_id=? AND revision>0 AND "+guard+" RETURNING id").bind(id,user.id,Date.now(),office,...auth).first();
 return row?response(row,201):fail('Nenhum registro salvo ou sessão inválida.',409);
 }
 if(path==='/api/admin/backups/restore'&&method==='POST'){
 const b=await body(req);
 if(b.confirm!=='RESTAURAR'||!Number.isSafeInteger(b.revision)||!val(b.id))return fail('Confirmação ou revisão inválida.',422);
 const workspace=await readBackupRecords(env.DB,office,b.id as string);
 if(!workspace)return fail('Backup não encontrado.',404);
 
 const members=await env.DB.prepare('SELECT user_id FROM memberships WHERE office_id=?').bind(office).all<{user_id:string}>();
 if(workspace.cases.some(c=>(c.allowedUsers??[]).some(id=>!members.results.some(m=>m.user_id===id))))return fail('Backup contém permissões desatualizadas.',409);
 const row=await env.DB.prepare('INSERT INTO workspace_restore_commits(id,office_id,source_id,expected_revision,actor,changed_at) SELECT ?,office_id,?,revision,?,? FROM workspaces WHERE office_id=? AND revision=? AND '+guard+' RETURNING expected_revision+1 AS revision').bind(random(16),b.id,user.id,Date.now(),office,b.revision,...auth).first<{revision:number}>();
 return row?response(row):fail('Revisão desatualizada ou sessão inválida.',409);
 }
 return fail('Rota não encontrada.',404);
 }
 if(path==='/api/admin/audit'&&method==='GET'){
 const office=new URL(req.url).searchParams.get('office_id')||user.office_id;
 const membership=await env.DB.prepare('SELECT 1 FROM memberships WHERE office_id=? AND user_id=?').bind(office,user.id).first();
 if(!membership)return fail('Escritório não autorizado.',403);
 const rows=await env.DB.prepare('SELECT a.id,a.revision,a.changed_at,a.operation,a.record_type,a.record_id,a.parent_id,u.name actor FROM record_audit a JOIN users u ON u.id=a.user_id WHERE a.office_id=? ORDER BY a.id DESC LIMIT 100').bind(office).all();
 return response(rows.results);
 }
 if(path==='/api/admin/state'&&method==='GET'){
 const [users,offices,memberships,fullView]=await env.DB.batch([env.DB.prepare('SELECT id,name,email,active,global_admin,financial_access,cases_finance_only FROM users ORDER BY name'),env.DB.prepare('SELECT id,name FROM offices ORDER BY name'),env.DB.prepare('SELECT office_id,user_id,role FROM memberships'),env.DB.prepare('SELECT office_id,user_id FROM office_full_view')]);
 return response({users:users.results,offices:offices.results,memberships:memberships.results,full_view:fullView.results});
 }
 if(path==='/api/admin/office'&&method==='POST'){
 const b=await body(req),name=val(b.name),id=val(b.id);
 if(!name)return fail('Informe o nome.');
 if(id){await env.DB.prepare('UPDATE offices SET name=? WHERE id=?').bind(name,id).run();}
 else{const oid=random(16);await env.DB.batch([env.DB.prepare('INSERT INTO offices(id,name) VALUES(?,?)').bind(oid,name),env.DB.prepare('INSERT INTO memberships VALUES(?,?,?)').bind(oid,user.id,'admin')]);}
 return response({ok:true});
 }
 if(path==='/api/admin/user/reset'&&method==='POST'){
 const b=await body(req),target=val(b.id);
 if(!target||b.confirm!=='RECUPERAR'||target===user.id||typeof b.password!=='string'||b.password.length>128)return fail('Confirmação inválida.',422);
 const now=Date.now(),key=await digest('admin-reset:'+user.id);
 const limit=await env.DB.prepare('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(key,now,now-900000,now-900000).first<{attempts:number}>();
 if((limit?.attempts||0)>5)return fail('Muitas tentativas.',429);
 const a=await env.DB.prepare('SELECT password_hash,salt,totp_secret,totp_last FROM users WHERE id=? AND active=1 AND global_admin=1').bind(user.id).first<{password_hash:string;salt:string;totp_secret:string|null;totp_last:number}>();
 if(!a?.totp_secret||!env.MFA_KEY||!await verifyPassword(b.password,a.salt,a.password_hash))return fail('Reautenticação administrativa inválida.',401);
 const step=await validStep(await unseal(a.totp_secret,env.MFA_KEY,user.id),b.code,a.totp_last,now);
 if(step===null)return fail('Segundo fator inválido ou reutilizado.',401);
 const member=await env.DB.prepare('SELECT id FROM users WHERE id=? AND active=1 AND global_admin=0').bind(target).first();
 if(!member)return fail('Conta não disponível para recuperação.',404);
 const used=await env.DB.prepare('UPDATE users SET totp_last=? WHERE id=? AND totp_last<? AND password_hash=? AND totp_secret=? AND active=1 AND global_admin=1 RETURNING id').bind(step,user.id,step,a.password_hash,a.totp_secret).first();
 if(!used)return fail('Segundo fator inválido ou reutilizado.',401);
 const temporary=random(24),salt=random(16),hash=await newPasswordHash(temporary,salt);
 const reset=await env.DB.prepare('INSERT INTO account_reset_requests(id,actor_id,target_id,password_hash,salt,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.office_id=s.office_id WHERE s.token_hash=? AND u.id=? AND s.office_id=? AND s.expires_at>? AND u.active=1 AND u.global_admin=1 AND u.password_hash=? AND u.totp_secret=? AND u.totp_last=?) RETURNING id').bind(random(16),user.id,target,hash,salt,Date.now(),await digest(cookie(req)!),user.id,user.office_id,Date.now(),a.password_hash,a.totp_secret,step).first();
 return reset?response({temporary_password:temporary}):fail('Sessão ou autorização alterada.',409);
 }
 if(path==='/api/admin/user'&&method==='POST'){
 const b=await body(req),id=val(b.id),name=val(b.name),email=val(b.email).toLowerCase();
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||typeof b.active!=='boolean'||typeof b.financial_access!=='boolean'||!Array.isArray(b.offices)||!b.offices.length||b.offices.some(x=>typeof x!=='string'))return fail('Dados inválidos.');
 const ids=[...new Set(b.offices as string[])];
 if(b.full_view!==undefined&&(!Array.isArray(b.full_view)||b.full_view.some(x=>typeof x!=='string'||!ids.includes(x))))return fail('Visão integral só pode ser concedida em escritório autorizado.');
 const fullView=[...new Set((b.full_view??[]) as string[])];
 if(b.cases_finance_only!==undefined&&typeof b.cases_finance_only!=='boolean')return fail('Dados inválidos.');
 const financeOnly=b.cases_finance_only===true;
 if(financeOnly&&!b.financial_access)return fail('O perfil somente financeiro exige acesso financeiro.');
 const target=id?await env.DB.prepare('SELECT global_admin FROM users WHERE id=?').bind(id).first<{global_admin:number}>():null;
 if(id&&!target)return fail('Usuário inexistente.',404);
 if(target?.global_admin)return fail('Administrador geral protegido.',403);
 const all=await env.DB.prepare('SELECT id FROM offices').all<{id:string}>();
 if(ids.some(x=>!all.results.some(o=>o.id===x)))return fail('Escritório inválido.');
 const uid=id||random(16),salt=random(16),password=b.password;
 if(!id&&(typeof password!=='string'||password.length<8||password.length>128))return fail('Senha provisória de 8 a 128 caracteres.');
 const statements=id?[env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(uid),env.DB.prepare('DELETE FROM office_full_view WHERE user_id=?').bind(uid),env.DB.prepare('DELETE FROM memberships WHERE user_id=?').bind(uid),env.DB.prepare('UPDATE users SET name=?,email=?,active=?,financial_access=?,cases_finance_only=? WHERE id=? AND global_admin=0').bind(name,email,+b.active,+b.financial_access,+financeOnly,uid)]:[env.DB.prepare('INSERT INTO users(id,name,email,salt,password_hash,active,financial_access,cases_finance_only) VALUES(?,?,?,?,?,?,?,?)').bind(uid,name,email,salt,await newPasswordHash(password as string,salt),+b.active,+b.financial_access,+financeOnly)];
 for(const oid of ids)statements.push(env.DB.prepare('INSERT INTO memberships VALUES(?,?,?)').bind(oid,uid,'lawyer'));
 for(const oid of fullView)statements.push(env.DB.prepare('INSERT INTO office_full_view(office_id,user_id,granted_by,granted_at) VALUES(?,?,?,?)').bind(oid,uid,user.id,Date.now()));
 await env.DB.batch(statements);return response({ok:true});
 }
 return fail('Rota não encontrada.',404);
 }
 if(path==='/api/case-members'&&method==='GET'){
 if(!user.global_admin)return fail('Acesso restrito.',403);
 const members=await env.DB.prepare('SELECT u.id,u.name FROM users u JOIN memberships m ON u.id=m.user_id WHERE m.office_id=? AND u.active=1 ORDER BY u.name').bind(user.office_id).all();
 return response(members.results);
 }
 if(path==='/api/cases/page'&&method==='GET'){
 const options=parseCasePage(url.searchParams);if(!options)return fail('Filtros ou paginação inválidos.',422);
 return response(await queryCasePage(env.DB,user,options.filters,options.page,options.size));
 }
 if(path==='/api/publications/djen'&&method==='GET'){
 const q=parseDjenQuery(url.searchParams);if(!q)return fail('Informe OAB, UF e um período de até 31 dias.',422);
 try{return response({source:'DJEN',query:q,...await fetchDjen(q)});}
 catch(e){if(e instanceof DjenError)return fail(e.message,e.status);throw e;}
 }
 if(path==='/api/workspace'&&method==='GET'){
 const row=await readRecords(env.DB,user.office_id);
 const w=visibleWorkspace(row.workspace,user);return response({office_id:user.office_id,revision:row.revision,workspace:user.financial_access||user.global_admin?w:restrictedWorkspace(w)});
 }
 if((path==='/api/workspace'||path==='/api/workspace/changes'||path==='/api/workspace/import')&&method==='POST'){
 const b=await body(req,750000);
 if(!b||b.office_id!==user.office_id)return fail('Escritório não autorizado.',403);
 if(!Number.isSafeInteger(b.revision)||Number(b.revision)<0)return fail('Cadastro inválido.',422);
 const old=await readRecords(env.DB,user.office_id);
 if(old.revision!==b.revision)return fail('Revisão desatualizada.',409);
 const previous=old.workspace;
 const importing=path.endsWith('/import');
 if(importing&&!user.global_admin)return fail('Importação reservada ao administrador geral.',403);
 if(importing&&(!Array.isArray(b.changes)||!b.changes.length||b.changes.length>IMPORT_LIMIT||b.changes.some(c=>!c||c.collection!=='cases'||c.operation!=='upsert'||previous.cases.some((p:{id:string})=>p.id===c.id))))return fail('Lote de importação inválido.',422);
 const patch=path.endsWith('/changes')||importing;
 const visible=patch?visibleWorkspace(previous,user):null;
 const candidate=patch?applyWorkspaceChanges(user.financial_access||user.global_admin?visible!:restrictedWorkspace(visible!),b.changes):b.workspace;
 let workspace=validateWorkspace(candidate);if(!workspace)return fail('Cadastro inválido.',422);
 if(importing){const existing=new Set(previous.cases.map((c:{number:string})=>numberKey(c.number)).filter(Boolean));for(const c of workspace.cases.filter(c=>!previous.cases.some((p:{id:string})=>p.id===c.id))){const key=numberKey(c.number);if(!key||existing.has(key)||c.access!=='Público'||(c.allowedUsers??[]).length||c.entries.length||c.claimValue||c.awardValue)return fail('Número duplicado ou registro de importação inválido.',422);existing.add(key);}}
 if(user.global_admin){
 const members=await env.DB.prepare('SELECT user_id FROM memberships WHERE office_id=?').bind(user.office_id).all<{user_id:string}>();
 if(workspace.cases.some(c=>(c.allowedUsers??[]).some(id=>!members.results.some(m=>m.user_id===id))))return fail('Usuário não pertence ao escritório.',422);
 }else{
 if(!user.financial_access){workspace=mergeRestricted(workspace,visibleWorkspace(previous,user));if(!workspace)return fail('Operação financeira ou exclusão de processo não autorizada.',403);}
 workspace=mergeCaseAccess(workspace,previous,user);if(!workspace)return fail('Acesso ao processo não autorizado.',403);
 if(user.cases_finance_only&&!financeOnlyCases(workspace,previous))return fail('Perfil financeiro: nos processos, só é permitido lançar ou alterar valores financeiros.',403);
 }
 const changes=JSON.stringify(diffWorkspace(previous,workspace));
 if(new TextEncoder().encode(changes).byteLength>740000)return fail('Alterações excedem o limite de uma transação.',413);
 await env.DB.prepare('INSERT OR IGNORE INTO workspaces(office_id) VALUES(?)').bind(user.office_id).run();
 const changed=await env.DB.prepare('INSERT INTO workspace_commits(id,office_id,expected_revision,actor,changed_at,changes) SELECT ?,office_id,revision,?,?,? FROM workspaces WHERE office_id=? AND revision=? AND EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.office_id=s.office_id WHERE s.token_hash=? AND s.office_id=? AND s.expires_at>? AND u.active=1) RETURNING expected_revision+1 AS revision').bind(random(16),user.id,Date.now(),changes,user.office_id,b.revision,await digest(cookie(req)!),user.office_id,Date.now()).first<{revision:number}>();
 return changed?response({revision:changed.revision}):fail('Registro alterado ou sessão encerrada. Recarregue antes de editar.',409);
 }
 if(path==='/api/audit'&&method==='GET'){
 if(!user.global_admin)return fail('Acesso reservado à administração geral.',403);
 const rows=await env.DB.prepare('SELECT revision,user_id,changed_at FROM workspace_audit WHERE office_id=? ORDER BY revision DESC LIMIT 100').bind(user.office_id).all();
 return response(rows.results);
 }
 if(path==='/api/reports/summary'&&method==='GET'){
 const {workspace}=await readRecords(env.DB,user.office_id,'reports');const w=visibleWorkspace(workspace,user);return response({active:w.cases.filter(c=>c.status==='Ativo').length,pending:w.activities.filter(a=>a.status!=='Concluída').length,completed:w.activities.filter(a=>a.status==='Concluída').length,clients:w.modules.Clientes.rows.length});
 }
 if(path==='/api/dashboard'&&method==='GET'){
 const id=user.office_id,now=new Date().toISOString();
 const saved=await readRecords(env.DB,id,'dashboard');
 if(saved.revision>0){const w=visibleWorkspace(saved.workspace,user);return response(dashboard(w.activities,{...w.modules,Processos:{...w.modules.Processos,rows:caseRows(w.cases)}}));}
 const [cases,activities,areas,agenda]=await env.DB.batch([
 env.DB.prepare("SELECT count(*) total FROM cases WHERE office_id=? AND status='active'").bind(id),
 env.DB.prepare("SELECT kind,count(*) total,sum(CASE WHEN due_at<? THEN 1 ELSE 0 END) overdue FROM activities WHERE office_id=? AND done=0 GROUP BY kind").bind(now,id),
 env.DB.prepare("SELECT area,count(*) total FROM cases WHERE office_id=? AND status='active' GROUP BY area ORDER BY total DESC").bind(id),
 env.DB.prepare("SELECT id,title,kind,due_at FROM activities WHERE office_id=? AND done=0 ORDER BY due_at LIMIT 8").bind(id)]);
 return response({active:(cases.results[0] as {total?:number}|undefined)?.total||0,activities:activities.results,areas:areas.results,agenda:agenda.results});
 }
 return fail('Rota não encontrada.',404);
 }catch(e){if(e instanceof RequestError)return fail(e.message,e.status);if(e instanceof Error&&e.message.includes('reset not authorized'))return fail('Recuperação não autorizada.',403);if(e instanceof Error&&e.message.includes('backup permissions outdated'))return fail('Backup contém permissões desatualizadas.',409);if(e instanceof Error&&(e.message.includes('backup incomplete')||e.message.includes('Incomplete backup')))return fail('Backup incompleto.',409);if(e instanceof Error&&e.message.includes('case has documents'))return fail('Exclua os anexos antes de excluir o processo.',409);console.error('API error',e instanceof Error?e.name:'unknown');return fail('Não foi possível concluir a operação.',500);}
}};
