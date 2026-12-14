import test from 'node:test';
import assert from 'node:assert/strict';
import {blankCase,emptyParty,initialCases,initialFolders,initialTags,filterCases,emptyFilters,validateCase,caseRows,blankEntry} from '../src/cases.ts';
import {initialActivities,initialModules,dashboard} from '../src/records.ts';
const filter=(patch:Partial<ReturnType<typeof emptyFilters>>)=>filterCases(initialCases,initialFolders,initialTags,{...emptyFilters(),...patch});
test('busca por CNPJ com e sem pontuação, nome e número de pasta',()=>{
 assert.deepEqual(filter({query:'00.000.000/0001-00'}).map(c=>c.id),['DEMO-001']);
 assert.deepEqual(filter({query:'00000000000100'}).map(c=>c.id),['DEMO-001']);
 assert.equal(filter({query:'empresa alfa'}).length,1);
 assert.equal(filter({query:'PASTA-002'}).length,1);
});
test('filtros combinados por pasta, etiqueta, situação, instância e responsável',()=>{
 assert.equal(filter({folder:'f1',tag:'t1',type:'Processo',degree:'1º Grau',status:'Ativo',responsible:'erick',important:true,connection:'Não vinculado'}).length,1);
 assert.equal(filter({folder:'f1',tag:'t2'}).length,0);
 assert.equal(filter({type:'Caso'}).length,1);
 assert.equal(filter({from:'2099-01-01'}).length,0);
});
test('vários clientes, envolvidos e validação de endereço',()=>{
 const c={...blankCase(),title:'Caso teste',parties:[{...emptyParty(),name:'Cliente teste'}]};
 assert.equal(validateCase(c),'');
 assert.notEqual(validateCase({...c,parties:[...c.parties,emptyParty()]}),'');
 assert.notEqual(validateCase({...c,link:'javascript:alert(1)'}),'');
 assert.equal(validateCase({...c,link:'https://example.test'}),'');
});
test('ficha vinculada por ID se mantém ao editar o título e atualiza dashboard',()=>{
 const c={...initialCases[0],title:'Outro nome',entries:[{...blankEntry('Histórico'),id:'h1',title:'Teste'}]};
 assert.equal(initialActivities.filter(a=>a.related===c.id).length,2);
 const cases=[c,...initialCases.slice(1)];
 assert.equal(dashboard(initialActivities,{...initialModules,Processos:{...initialModules.Processos,rows:caseRows(cases)}}).active,3);
 assert.equal(dashboard(initialActivities,{...initialModules,Processos:{...initialModules.Processos,rows:caseRows(cases.map(a=>({...a,status:'Encerrado'})))}}).active,0);
});
