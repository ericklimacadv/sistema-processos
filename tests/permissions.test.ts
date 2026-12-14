import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace} from '../src/tenants.ts';
import {blankCase,blankEntry} from '../src/cases.ts';
import {restrictedWorkspace,mergeRestricted} from '../src/permissions.ts';
const fixture=()=>{const w=emptyWorkspace();w.cases.push({...blankCase(),id:'c1',claimValue:'1000',awardValue:'900',entries:[{...blankEntry('Honorários'),id:'secret',amount:'200'},{...blankEntry('Histórico'),id:'history',status:'Pago',amount:'300'}]});return w;};
test('projeção financeira não revela valores nem registros de pagamento',()=>{const w=fixture(),r=restrictedWorkspace(w);assert.equal(r.cases[0].claimValue,'');assert.equal(r.cases[0].awardValue,'');assert.equal(r.cases[0].entries.length,0);assert.equal(w.cases[0].entries.length,2)});
test('Mayara não consegue excluir ficha ou inserir pagamento por requisição adulterada',()=>{const w=fixture();let r=restrictedWorkspace(w);r.cases=[];assert.equal(mergeRestricted(r,w),null);r=restrictedWorkspace(w);r.cases[0].entries.push({...blankEntry('Histórico'),id:'malicious',status:'Pago'});assert.equal(mergeRestricted(r,w),null)});
test('Mayara não consegue sobrescrever registros ocultos usando o mesmo identificador',()=>{const w=fixture(),r=restrictedWorkspace(w);r.cases[0].entries.push({...blankEntry('Histórico'),id:'secret'});assert.equal(mergeRestricted(r,w),null)});
