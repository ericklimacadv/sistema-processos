import test from 'node:test';
import assert from 'node:assert/strict';
import {totp,validStep,generateSecret,seal,unseal} from '../worker/totp.ts';
test('TOTP: vetor conhecido e formato de seis dígitos',async()=>{
 const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
 assert.equal(await totp(secret,1),'287082');
 assert.match(generateSecret(),/^[A-Z2-7]{32}$/);
});
test('TOTP: rejeita código expirado ou reutilizado',async()=>{
 const s=generateSecret(),now=3000000,step=Math.floor(now/30000);
 assert.equal(await validStep(s,await totp(s,step),step-1,now),step);
 assert.equal(await validStep(s,await totp(s,step),step,now),null);
 assert.equal(await validStep(s,await totp(s,step-3),-1,now),null);
 assert.equal(await validStep(s,'invalid',-1,now),null);
});
test('TOTP: segredo cifrado vinculado à conta e protegido contra adulteração',async()=>{
 const key='a'.repeat(64),secret=generateSecret(),cipher=await seal(secret,key,'user-a');
 assert.notEqual(cipher,secret);assert.equal(await unseal(cipher,key,'user-a'),secret);
 await assert.rejects(unseal(cipher,key,'user-b'));
 await assert.rejects(unseal(cipher,'b'.repeat(64),'user-a'));
 const b=Uint8Array.from(atob(cipher),c=>c.charCodeAt(0));b[15]^=1;
 await assert.rejects(unseal(btoa(String.fromCharCode(...b)),key,'user-a'));
});
