const enc=new TextEncoder();
export const hex=(a:ArrayBuffer|Uint8Array)=>Array.from(a instanceof Uint8Array?a:new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
export const random=(n=32)=>hex(crypto.getRandomValues(new Uint8Array(n)));
export const digest=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
export async function passwordHash(password:string,salt:string,iterations=600000){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations},key,256));
}
export function equal(a:string,b:string){let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
export function cookie(req:Request){return req.headers.get('Cookie')?.match(/(?:^|;\s*)sp_session=([a-f0-9]{64})(?:;|$)/)?.[1];}

// OWASP's 32 MiB scrypt configuration; compatible with the deployed Workers runtime.
export async function scryptHash(password:string,salt:string){
 const {scrypt}=await import('node:crypto');
 const key=await new Promise<Uint8Array>((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)));
 return hex(key);
}
export async function verifyPassword(password:string,salt:string,stored:string){
 if(/^v3:[a-f0-9]{64}$/.test(stored))return equal(await scryptHash(password,salt),stored.slice(3));
 if(!/^(?:v2:)?[a-f0-9]{64}$/.test(stored))return false;
 const legacy=(!stored.startsWith('v2:'));
 const hash=await passwordHash(password,salt,legacy?100000:600000);
 return equal(hash,legacy?stored:stored.slice(3));
}
export async function newPasswordHash(password:string,salt:string){return 'v3:'+await scryptHash(password,salt);}
