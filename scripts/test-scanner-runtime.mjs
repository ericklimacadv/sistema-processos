import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
const date='2026-12-08';
const app=(await build({stdin:{contents:`
import {syntheticStorageProbe} from './worker/syntheticStorageProbe.ts';
import {scanPdf} from './worker/documents.ts';
export default {async fetch(req,env){
 const mode=new URL(req.url).pathname;
 if(mode==='/compat'){
  const modes={};
  for(const redirect of ['error','manual'])try{modes[redirect]=(await env.SCANNER.fetch('https://scanner.internal/scan',{method:'POST',body:'test',redirect})).status}catch(e){modes[redirect]=e.name;}
  return Response.json(modes);
 }
 const probe=await syntheticStorageProbe(mode==='/redirect'?env.REDIRECTOR:env.SCANNER,env.DOCUMENTS);
 const stored=await env.DOCUMENTS.list({prefix:'diagnostics/synthetic/'});
 return Response.json({probe,remaining:stored.objects.length});
}}`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false,external:['node:crypto']})).outputFiles[0].text;
const scanner=`export default {async fetch(req){
 const bytes=await req.arrayBuffer();
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha!==req.headers.get('X-Content-SHA256'))return Response.json({verdict:'unknown'},{status:503,headers:{'X-SP-Scanner-Stage':'request'}});
 return Response.json({sha256:sha,verdict:new TextDecoder().decode(bytes).includes('EICAR-')?'malicious':'clean'});
}}`;
const cfg=(name,contents,env={})=>({config:{name,compatibilityDate:date,env,manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{'index.js':{type:'esm',contents}}}}});
const mf=new Miniflare({workers:[
 cfg('app',app,{SCANNER:{type:'worker',worker:'scanner'},REDIRECTOR:{type:'worker',worker:'redirector'},DOCUMENTS:{type:'r2',name:'synthetic-local-test'}}),
 cfg('scanner',scanner),
 cfg('redirector',`export default {fetch(){return new Response(null,{status:302,headers:{Location:'https://never-follow.invalid'}})}}`)
]});
try{
 const compat=await (await mf.dispatchFetch('http://localhost/compat')).json();
 assert.deepEqual(compat,{error:'TypeError',manual:503});
 const success=await (await mf.dispatchFetch('http://localhost/')).json();
 assert.deepEqual(success,{probe:{ok:true,stage:'complete',checks:['clean','malicious','integrity','storage','cleanup']},remaining:0});
 const redirect=await (await mf.dispatchFetch('http://localhost/redirect')).json();
 assert.equal(redirect.probe.ok,false);assert.equal(redirect.probe.detail,'http-302');assert.equal(redirect.remaining,0);
 console.log('Runtime 2026-12-08: incompatibilidade reproduzida, service binding e R2 local validados; redirect rejeitado.');
}finally{await mf.dispose()}
