import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleRecords} from '../worker/recordStore.ts';
import {blankCase,filterCases,emptyFilters} from '../src/cases.ts';
import {paginate} from '../src/pagination.ts';
import {visibleWorkspace} from '../src/caseAccess.ts';
for(const count of [5000,10000])test('reconstrução individual e busca de '+count+' fichas fictícias',()=>{
 const start=performance.now();
 const rows=Array.from({length:count},(_,i)=>({collection:'cases',payload:JSON.stringify({...blankCase(),id:'CASE-'+i,title:'Processo fictício '+i,number:'DEMO-'+i,parties:[{name:'Cliente fictício '+i,document:'',qualification:'Autor'}],access:i===0?'Privado':'Público'})}));
 const w=assembleRecords(rows);
 assert.equal(w.cases.length,count);
 const visible=visibleWorkspace(w,{id:'mayara',global_admin:0,financial_access:0});
 assert.equal(visible.cases.length,count-1);
 assert.deepEqual(filterCases(visible.cases,[],[],{...emptyFilters(),query:'DEMO-'+(count-1)}).map(c=>c.id),['CASE-'+(count-1)]);
 assert.equal(paginate(visible.cases,1,100).rows.length,100);
 console.log(count+' fichas: reconstrução, sigilo, busca e paginação em '+Math.round(performance.now()-start)+' ms (memória local)');
});
