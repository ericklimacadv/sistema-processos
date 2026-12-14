import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordHash,random,digest,equal,cookie} from '../worker/security.ts';
test('tokens aleatórios e hash',async()=>{const a=random(),b=random();assert.equal(a.length,64);assert.notEqual(a,b);assert.equal((await digest(a)).length,64)});
test('senha com salt e comparação',async()=>{const a=await passwordHash('senha-ficticia-123','salt-a');assert.equal(a,await passwordHash('senha-ficticia-123','salt-a'));assert.notEqual(a,await passwordHash('senha-ficticia-123','salt-b'));assert.ok(equal(a,a));assert.ok(!equal(a,a+'0'))});
test('cookie valida somente token esperado',()=>{const a=random();assert.equal(cookie(new Request('http://localhost',{headers:{Cookie:'x=1; sp_session='+a}})),a);assert.equal(cookie(new Request('http://localhost',{headers:{Cookie:'sp_session=invalid'}})),undefined)});
import {verifyPassword,newPasswordHash} from '../worker/security.ts';
test('hash versionado mantém compatibilidade com senhas anteriores',async()=>{
 const p='senha-ficticia-123',s='salt-test',legacy=await passwordHash(p,s,100000);
 assert.ok(await verifyPassword(p,s,legacy));
 assert.ok(!(await verifyPassword('errada',s,legacy)));
 const current=await newPasswordHash(p,s);
 assert.ok(current.startsWith('v3:'));
 assert.ok(await verifyPassword(p,s,'v2:'+await passwordHash(p,s)));
 assert.ok(await verifyPassword(p,s,current));
 assert.ok(!(await verifyPassword('errada',s,current)));
});

test('scrypt: vetor de compatibilidade Cloudflare e senha errada', async()=>{const p='diagnostico-ficticio-2026',s='0'.repeat(32),h='v3:f9b4468b4398db0c825f66133458b8df61a411e53e0da4f907e7eccee08eeae2';assert.equal(await newPasswordHash(p,s),h);assert.ok(await verifyPassword(p,s,h));assert.equal(await verifyPassword('wrong',s,h),false);assert.equal(await verifyPassword(p,s,'v999:'+h.slice(3)),false)});
