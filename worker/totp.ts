import {equal} from './security.ts';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const enc=new TextEncoder();
function base32(bytes:Uint8Array){let out='',bits=0,n=0;for(const b of bytes){n=(n<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=alphabet[(n>>bits)&31]}}if(bits)out+=alphabet[(n<<(5-bits))&31];return out;}
function decode(s:string){let bits=0,n=0;const out:number[]=[];for(const c of s){const v=alphabet.indexOf(c);if(v<0)throw Error('Chave inválida');n=(n<<5)|v;bits+=5;if(bits>=8){bits-=8;out.push((n>>bits)&255)}}return new Uint8Array(out);}
export function generateSecret(){return base32(crypto.getRandomValues(new Uint8Array(20)));}
export async function totp(secret:string,step:number){
 const key=await crypto.subtle.importKey('raw',decode(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const data=new ArrayBuffer(8);new DataView(data).setBigUint64(0,BigInt(step));
 const h=new Uint8Array(await crypto.subtle.sign('HMAC',key,data)),o=h[h.length-1]&15;
 return String((new DataView(h.buffer).getUint32(o)&0x7fffffff)%1000000).padStart(6,'0');
}
export async function validStep(secret:string,code:unknown,last:number,now=Date.now()){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const t=Math.floor(now/30000);for(const step of [t,t-1,t+1])if(step>last&&equal(await totp(secret,step),code))return step;return null;
}
async function aes(key:string){if(!/^[0-9a-f]{64}$/i.test(key))throw Error('MFA_KEY inválida ou ausente');return crypto.subtle.importKey('raw',new Uint8Array(key.match(/../g)!.map(x=>parseInt(x,16))),{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function seal(secret:string,key:string,user:string){const iv=crypto.getRandomValues(new Uint8Array(12));const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(user)},await aes(key),enc.encode(secret)));return btoa(String.fromCharCode(...iv,...data));}
export async function unseal(value:string,key:string,user:string){const b=Uint8Array.from(atob(value),c=>c.charCodeAt(0));return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:enc.encode(user)},await aes(key),b.slice(12)));}
