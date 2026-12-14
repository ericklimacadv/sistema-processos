import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace} from '../src/tenants.ts';
import {blankCase,emptyFilters,filterCases} from '../src/cases.ts';
import {MAX_WORKSPACE_BYTES,workspacePayload,validateWorkspace} from '../worker/workspace.ts';
import {visibleWorkspace} from '../src/caseAccess.ts';
test('volume de 2.000 processos fictícios: filtros, confidencialidade e capacidade segura',()=>{
 const w=emptyWorkspace();
 for(let i=0;i<2000;i++)w.cases.push({...blankCase(),id:'case-'+i,title:'Processo fictício '+i,number:'DEMO-'+i,parties:[{name:'Cliente fictício '+i,document:'',qualification:'Autor'}],access:i%10===0?'Privado':'Público'});
 const t=performance.now();
 assert.ok(validateWorkspace(w));assert.equal(filterCases(w.cases,w.folders,w.tags,{...emptyFilters(),query:'DEMO-1999'}).length,1);
 assert.equal(visibleWorkspace(w,{id:'mayara',global_admin:0,financial_access:0}).cases.length,1800);
 const bytes=new TextEncoder().encode(JSON.stringify(w)).byteLength;
 assert.ok(bytes>MAX_WORKSPACE_BYTES);assert.equal(workspacePayload(w),null);
 w.cases=w.cases.slice(0,500);assert.ok(workspacePayload(w));
 console.log('Capacidade: 2000 fichas = '+bytes+' bytes; validação, filtro e sigilo em '+Math.round(performance.now()-t)+' ms; 500 fichas = '+new TextEncoder().encode(JSON.stringify(w)).byteLength+' bytes.');
});
test('limite considera bytes UTF-8 e impede gravação excessiva após junção',()=>{
 const w=emptyWorkspace();for(let i=0;i<40;i++)w.cases.push({...blankCase(),id:'case-'+i,title:'Fictício',notes:'á'.repeat(10000),parties:[{name:'Cliente fictício',document:'',qualification:'Autor'}]});
 assert.ok(JSON.stringify(w).length<MAX_WORKSPACE_BYTES);assert.equal(workspacePayload(w),null);
});
