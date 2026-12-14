// Exclusivamente para base local vazia de homologação.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {demoAccounts,EL,PN} from '../src/tenants.ts';
import {newPasswordHash,random} from '../worker/security.ts';
const q=v=>"'"+String(v).replaceAll("'","''")+"'";
const sql=[];
for(const o of [EL,PN])sql.push('INSERT INTO offices(id,name) VALUES('+[o.office_id,o.office_name].map(q).join(',')+');');
for(const a of demoAccounts){
 const salt=random(16);
 sql.push('INSERT INTO users(id,email,name,password_hash,salt,global_admin,financial_access) VALUES('+[a.id,a.email,a.name,await newPasswordHash(a.password,salt),salt,a.id==='erick'?1:0,a.id==='mayara'?0:1].map(q).join(',')+');');
 for(const o of a.offices)sql.push('INSERT INTO memberships VALUES('+[o.office_id,a.id,o.role].map(q).join(',')+');');
}
const dir=mkdtempSync(join(tmpdir(),'sp-local-')),file=join(dir,'seed.sql');
try{
 writeFileSync(file,sql.join('\n'),{mode:0o600});
 const r=spawnSync('node_modules/.bin/wrangler',['d1','execute','DB','--local','--file',file],{stdio:'inherit'});
 process.exitCode=r.status??1;
}finally{rmSync(dir,{recursive:true,force:true});}
