import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../worker/index.ts';
import {digest,newPasswordHash} from '../worker/security.ts';
import {generateSecret,seal,totp} from '../worker/totp.ts';
test('HTTPS: trusted device is opt-in, account/browser bound, finite, revocable, password still required',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
 const dir=new URL('../migrations/',import.meta.url);
 for(const name of readdirSync(dir).sort())db.exec(readFileSync(new URL(name,dir),'utf8'));
 function prepare(sql:string){let args:any[]=[];const s=db.prepare(sql);return {bind(...params:any[]){args=params;return this},async first(){return s.get(...args)||null},async run(){return s.run(...args)},async all(){return {results:s.all(...args)}},execute(){return s.columns().length?{results:s.all(...args)}:s.run(...args)}}}
 const DB={prepare,async batch(stmts:ReturnType<typeof prepare>[]){db.exec('BEGIN');try{const r=stmts.map(s=>s.execute());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,APP_ORIGIN:'https://homologacao.example.test',MFA_KEY:'a'.repeat(64),DOCUMENTS:{},SCANNER:{},REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1'};
 const password='Senha-Exclusiva-Teste-123',secret=generateSecret(),step=Math.floor(Date.now()/30000),hash=await newPasswordHash(password,'test-salt');
 db.exec("INSERT INTO offices(id,name) VALUES('el','EL')");
 for(const id of ['erick','other']){
 db.prepare('INSERT INTO users(id,email,name,password_hash,salt,totp_secret) VALUES(?,?,?,?,?,?)').run(id,id+'@example.test',id,hash,'test-salt',await seal(secret,env.MFA_KEY,id));
 db.prepare('INSERT INTO memberships VALUES(?,?,?)').run('el',id,'lawyer');
 }
 let i=0;
 async function login(extra:object={},cookie='',ua='Browser A',email='erick@example.test',pass=password){
 return worker.fetch(new Request(env.APP_ORIGIN+'/api/login',{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',Cookie:cookie,'User-Agent':ua,'CF-Connecting-IP':'192.0.2.'+(++i)},body:JSON.stringify({email,password:pass,...extra})}),env as any);
 }
 const code=await totp(secret,step);
 const needs=await login({trust_device:true});assert.deepEqual(await needs.json(),{mfa_required:true});assert.equal(needs.headers.getSetCookie().length,0);
 const plain=await login({code});assert.equal(plain.status,200);assert.equal(plain.headers.getSetCookie().length,1);
 assert.deepEqual(await (await login()).json(),{mfa_required:true});
 db.prepare('UPDATE users SET totp_last=-1 WHERE id=?').run('erick'); // only fixture: emulate fresh TOTP window
 const enrolled=await login({code,trust_device:true});assert.equal(enrolled.status,200);
 const cookies=enrolled.headers.getSetCookie();assert.equal(cookies.length,2);
 const grant=cookies.find(c=>c.startsWith('__Host-sp_trusted='))!;
 assert.match(grant,/HttpOnly; Secure; SameSite=Strict; Max-Age=2592000/);
 const trust=grant.split(';')[0],raw=trust.split('=')[1];
 assert.equal(db.prepare('SELECT token_hash FROM trusted_devices').get()?.token_hash,await digest(raw));
 const known=await login({},trust);assert.equal(known.status,200);assert.deepEqual(await known.json(),{ok:true});assert.equal(known.headers.getSetCookie().length,1);
 assert.deepEqual(await (await login({},trust,'Browser B')).json(),{mfa_required:true});
 assert.deepEqual(await (await login({},trust,'Browser A','other@example.test')).json(),{mfa_required:true});
 assert.equal((await login({},trust,'Browser A','erick@example.test','wrong')).status,401);
 db.exec('UPDATE trusted_devices SET expires_at=0');
 assert.deepEqual(await (await login({},trust)).json(),{mfa_required:true});
 db.exec('UPDATE trusted_devices SET expires_at=9999999999999; UPDATE users SET global_admin=1 WHERE id=\'erick\'');
 assert.equal(db.prepare('SELECT count(*) n FROM trusted_devices').get()?.n,0);
 assert.deepEqual(await (await login({},trust)).json(),{mfa_required:true});
 }finally{db.close()}
});
