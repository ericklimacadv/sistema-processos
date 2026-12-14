import test from 'node:test';
import assert from 'node:assert/strict';
import {demoAccounts,allowedOffice,initialWorkspace,updateWorkspace} from '../src/tenants.ts';
import {blankCase} from '../src/cases.ts';
test('Erick administrador e Mayara advogada acessam os dois; Paulo somente PNADV',()=>{
 const [erick,mayara,paulo]=demoAccounts;
 assert.equal(allowedOffice(erick,'el')?.role,'admin');
 assert.equal(allowedOffice(erick,'pnadv')?.role,'admin');
 assert.equal(allowedOffice(mayara,'el')?.role,'lawyer');
 assert.equal(allowedOffice(mayara,'pnadv')?.role,'lawyer');
 assert.equal(allowedOffice(paulo,'el'),undefined);
 assert.deepEqual(paulo.offices.map(o=>o.office_id),['pnadv']);
});
test('PNADV começa sem registros EL; edição isolada e preservada na troca',()=>{
 const initial={el:initialWorkspace('el'),pnadv:initialWorkspace('pnadv')};
 assert.ok(initial.el.cases.length>0);
 assert.equal(initial.pnadv.cases.length,0);
 assert.equal(initial.pnadv.activities.length,0);
 assert.equal(initial.pnadv.modules.Clientes.rows.length,0);
 assert.equal(initial.pnadv.folders.length,0);
 const next=updateWorkspace(initial,'pnadv','cases',[{...blankCase(),id:'pn-1',title:'Teste PN'}]);
 assert.equal(next.el.cases.length,initial.el.cases.length);
 assert.ok(!next.el.cases.some(c=>c.id==='pn-1'));
 assert.equal(next.pnadv.cases[0].title,'Teste PN');
 const next2=updateWorkspace(next,'el','tags',[]);
 assert.ok(next2.pnadv.tags.length>0);
 assert.equal(next2.pnadv.cases[0].id,'pn-1');
});
