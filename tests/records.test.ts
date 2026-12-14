import test from 'node:test';
import assert from 'node:assert/strict';
import {blankActivity,validateActivity,activityStatus,initialActivities,initialModules,dashboard,offsetDate} from '../src/records.ts';
test('validação de prazo e evento; tarefa sem data é permitida',()=>{
 const task={...blankActivity('Tarefa'),title:'Teste',date:''};
 assert.equal(validateActivity(task),'');
 assert.notEqual(validateActivity({...task,kind:'Prazo'}),'');
 const event={...blankActivity('Evento'),title:'Teste',startTime:'12:00',endTime:'11:00'};
 assert.notEqual(validateActivity(event),'');
 assert.equal(validateActivity({...event,endTime:'13:00'}),'');
});
test('conclusão e reabertura atualizam indicadores',()=>{
 const a={...blankActivity('Prazo'),id:'x',title:'Teste',date:offsetDate(-1)};
 assert.equal(activityStatus(a),'Atrasada');
 const before=dashboard([...initialActivities,a],initialModules);
 const after=dashboard([...initialActivities,{...a,status:'Concluída'}],initialModules);
 assert.equal(before.activities[0].total,after.activities[0].total+1);
 assert.equal(before.activities[0].overdue,after.activities[0].overdue+1);
});
test('edição e exclusão de processo recalculam a carteira',()=>{
 const b=dashboard(initialActivities,initialModules);
 const copy={...initialModules,Processos:{...initialModules.Processos,rows:initialModules.Processos.rows.slice(1)}};
 assert.equal(dashboard(initialActivities,copy).active,b.active-1);
});
