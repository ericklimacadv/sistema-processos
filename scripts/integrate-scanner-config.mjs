import assert from 'node:assert/strict';
export const account='a814dc4c350becdb8afc04afaf5cf32a',app='sistema-processos-homologacao',scanner='sistema-processos-scanner-container-homologacao',db='c5baa823-74cb-454a-b869-29376f60e700',bucket='sistema-processos-homologacao-documentos';
const knownVars=['APP_ORIGIN','SYNTHETIC_TEST_ONLY','REQUIRE_PRIVATE_STORAGE','REQUIRE_DOCUMENT_SCAN','ACCESS_TEAM','ACCESS_AUD','ACCESS_EMAILS','PILOT_SCANNER_DIAGNOSTICS'];
const invalid=()=>{throw Error('A configuração remota não corresponde ao ambiente conhecido; implantação interrompida.');};
const check=(ok)=>{if(!ok)invalid();};
export function activeVersion(deployment){const v=deployment?.versions;check(Array.isArray(v)&&v.length===1&&v[0].percentage===100&&/^[a-f0-9-]{36}$/i.test(v[0].version_id));return v[0].version_id}
export function normalize(version){
 const list=version?.resources?.bindings,rt=version?.resources?.script_runtime;
 check(Array.isArray(list)&&typeof rt?.compatibility_date==='string'&&Array.isArray(rt.compatibility_flags??[]));
 const bindings={},vars={},secrets=[];
 for(const b of list){
  check(typeof b.name==='string'&&!(b.name in bindings));
  if(b.type==='plain_text'){check(knownVars.includes(b.name)&&typeof b.text==='string');vars[b.name]=b.text;bindings[b.name]={type:b.type,text:b.text};}
  else if(b.type==='secret_text'){secrets.push(b.name);bindings[b.name]={type:b.type};}
  else if(b.type==='assets'){check(b.name==='ASSETS');bindings[b.name]={type:b.type};}
  else if(b.type==='d1'){check(b.name==='DB'&&b.id===db&&!b.internalEnv);bindings[b.name]={type:b.type,id:b.id};}
  else if(b.type==='r2_bucket'){check(b.name==='DOCUMENTS'&&b.bucket_name===bucket&&!b.jurisdiction);bindings[b.name]={type:b.type,bucket_name:b.bucket_name};}
  else if(b.type==='service'){check(b.name==='SCANNER'&&b.service===scanner&&(!b.environment||b.environment==='production')&&!b.entrypoint&&!b.cross_account_grant);bindings[b.name]={type:b.type,service:b.service};}
  else invalid();
 }
 check(bindings.DB&&bindings.DOCUMENTS&&secrets.includes('MFA_KEY'));
 check(vars.APP_ORIGIN==='https://sistema-processos-homologacao.sistema-barone.workers.dev'&&vars.SYNTHETIC_TEST_ONLY==='1'&&vars.REQUIRE_PRIVATE_STORAGE==='1'&&vars.REQUIRE_DOCUMENT_SCAN==='1');
 check(/^https:\/\/[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/.test(vars.ACCESS_TEAM)&&/^[a-f0-9]{64}$/i.test(vars.ACCESS_AUD)&&typeof vars.ACCESS_EMAILS==='string'&&vars.ACCESS_EMAILS.split(',').every(e=>/^\S+@[^@\s]+\.\S+$/.test(e.trim())&&!e.includes('*')));
 check(vars.PILOT_SCANNER_DIAGNOSTICS===undefined||['0','1'].includes(vars.PILOT_SCANNER_DIAGNOSTICS));
 return {bindings,vars,secrets:secrets.sort(),date:rt.compatibility_date,flags:[...(rt.compatibility_flags??[])].sort()};
}
export function configFromActive(version){
 const v=normalize(version);
 return {name:app,account_id:account,main:'dist-pilot/worker.mjs',workers_dev:false,preview_urls:false,compatibility_date:v.date,compatibility_flags:v.flags,assets:{directory:'./dist-pilot/client',binding:'ASSETS',run_worker_first:true,not_found_handling:'single-page-application'},d1_databases:[{binding:'DB',database_name:app,database_id:db}],r2_buckets:[{binding:'DOCUMENTS',bucket_name:bucket}],services:[{binding:'SCANNER',service:scanner}],vars:{...v.vars,PILOT_SCANNER_DIAGNOSTICS:'1'}};
}
export function verifyCandidate(previous,candidate){
 const before=normalize(previous),after=normalize(candidate);
 const expected={...before.bindings,SCANNER:{type:'service',service:scanner},PILOT_SCANNER_DIAGNOSTICS:{type:'plain_text',text:'1'}};
 try{assert.deepEqual(after.bindings,expected);assert.deepEqual(after.secrets,before.secrets);assert.equal(after.date,before.date);assert.deepEqual(after.flags,before.flags);}catch{invalid();}
}
