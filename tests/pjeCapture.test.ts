import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCapture,planCapture,applyPlan,clientSide,addDays} from '../src/pjeCapture.ts';
import {blankCase,blankEntry} from '../src/cases.ts';
import {blankActivity,today} from '../src/records.ts';
import {validateWorkspace} from '../worker/workspace.ts';
import {emptyWorkspace} from '../src/tenants.ts';

const future=(d:number)=>addDays(today,d);
const sample=()=>({
 id:'cap-1',capturadoEm:'2026-12-19T10:00:00Z',tribunal:'TJPB',grau:'1º grau',
 endereco:'https://pje.tjpb.jus.br/pje/Processo/ConsultaProcesso/Detalhe/listProcessoCompletoAdvogado.seam?id=1&ca=segredo',
 numero:'0000001-11.2026.8.15.2001',classe:'PROCEDIMENTO COMUM CÍVEL (7)',assuntos:'Indenização por Dano Moral (10433)',orgao:'5ª Vara Cível da Capital',jurisdicao:'João Pessoa',autuacao:'2026-01-20',valorCausa:'R$ 15.290,42',gratuidade:'SIM',prioridade:'NÃO',segredo:'NÃO',
 ativo:[{nome:'MARIA DA SILVA FICTÍCIA',documento:'000.000.000-00',qualificacao:'AUTOR',advogados:['ADV - OAB PB29052'],nossoAdvogado:true}],
 passivo:[{nome:'EMPRESA FICTÍCIA LTDA',documento:'',qualificacao:'REU',advogados:[],nossoAdvogado:false}],outros:[],
 movimentos:[
  {data:'2026-01-20',hora:'10:00',texto:'DISTRIBUÍDO POR SORTEIO',documentos:[],autor:'sistema'},
  {data:'2026-10-27',hora:'14:15',texto:'JUNTADA DE PETIÇÃO DE APELAÇÃO',documentos:['1 - Apelação'],autor:'PP'},
  {data:'2026-12-05',hora:'00:04',texto:'DISPONIBILIZADO NO DJ ELETRÔNICO EM 04/12/2026',documentos:[],autor:'sistema'}
 ],
 expedientes:[
  {ato:'Ato Ordinatório (27885617)',destinatario:'MARIA DA SILVA FICTÍCIA',expedicao:'2026-12-03',ciencia:'O sistema registrou ciência em 09/12/2026',prazo:'15 dias',limite:future(40),fechado:false},
  {ato:'Ato Ordinatório (27885617)',destinatario:'MARIA DA SILVA FICTÍCIA',expedicao:'2026-12-03',ciencia:'',prazo:'15 dias',limite:future(40),fechado:false},
  {ato:'Expediente (1)',destinatario:'MINISTÉRIO PÚBLICO',expedicao:'2026-10-01',ciencia:'',prazo:'30 dias',limite:future(20),fechado:false},
  {ato:'Expediente (2)',destinatario:'MARIA DA SILVA FICTÍCIA',expedicao:'2026-09-01',ciencia:'',prazo:'5 dias',limite:'2026-09-10',fechado:true}
 ],
 audiencias:[{data:future(30),hora:'09:30',tipo:'CONCILIAÇÃO',sala:'CEJUSC',situacao:'Designada',virtual:true},{data:'2026-01-10',hora:'09:00',tipo:'UNA',sala:'',situacao:'Realizada',virtual:false}],
 avisos:[],campoExtra:'ignorado'
});

test('captura do PJe: valida formato, remove código de acesso do endereço e recusa número inválido',()=>{
 const c=parseCapture(sample())!;
 assert.equal(c.endereco,'https://pje.tjpb.jus.br/');
 assert.equal((c as unknown as Record<string,unknown>).campoExtra,undefined);
 assert.equal(parseCapture({...sample(),numero:'123'}),null);
 assert.equal(parseCapture({...sample(),endereco:'https://exemplo.com/x'})!.endereco,'');
 assert.equal(parseCapture({...sample(),movimentos:[{data:'20/01/2026',texto:'x'}]})!.movimentos.length,0);
 assert.equal(clientSide(c),'ativo');
});

test('captura do PJe: processo novo com histórico principal, prazo 10 dias antes e audiência futura',()=>{
 const c=parseCapture(sample())!;
 const plan=planCapture(c,[],[],[],'Erick Lima',true);
 assert.equal(plan.existing,null);
 assert.equal(plan.record.title,'Maria da Silva Fictícia x Empresa Fictícia Ltda');
 assert.equal(plan.record.claimValue,'15290.42');
 assert.equal(plan.record.link,'https://pje.tjpb.jus.br/');
 const chosen=plan.entries.filter(e=>e.selected).map(e=>e.entry.title);
 assert.deepEqual(chosen,['Distribuído por sorteio','Juntada de petição de apelação (parte contrária)']);
 assert.ok(plan.entries.find(e=>e.entry.title.startsWith('Disponibilizado'))?.selected===false,'publicação no DJ vem desmarcada');
 assert.equal(plan.entries.length,3);
 const prazos=plan.activities.filter(a=>a.activity.kind==='Prazo');
 assert.equal(prazos.length,2,'mesmo ato com dois destinatários vira um prazo; expediente fechado fica fora');
 const ato=prazos.find(p=>p.activity.title.startsWith('Contrarrazões à apelação'))!;
 assert.ok(ato,'a apelação da parte contrária antes do ato sugere contrarrazões');
 assert.equal(ato.activity.date,future(30));
 assert.match(ato.activity.title,/^Contrarrazões à apelação - Final \d{2}\/\d{2}$/);
 assert.equal(ato.selected,true);
 assert.equal(prazos.find(p=>p.activity.title.startsWith('Manifestação sobre expediente'))!.selected,false,'prazo do MP vem desmarcado');
 const aud=plan.activities.filter(a=>a.activity.eventType==='Audiência');
 assert.equal(aud.length,1);assert.equal(aud[0].activity.startTime,'09:30');assert.equal(aud[0].activity.endTime,'10:30');assert.equal(aud[0].activity.modality,'Virtual');
 const result=applyPlan(plan,'',[],[]);
 assert.equal(result.cases.length,1);assert.equal(result.cases[0].entries.length,2);
 assert.equal(result.activities.length,2);
 assert.ok(result.activities.every(a=>a.related===result.cases[0].id));
 const w={...emptyWorkspace(),cases:result.cases,activities:result.activities};
 assert.ok(validateWorkspace(structuredClone(w)),'resultado passa na validação do servidor');
});

test('captura do PJe: sem acesso financeiro o valor da causa vai para observações',()=>{
 const plan=planCapture(parseCapture(sample())!,[],[],[],'Mayara',false);
 assert.equal(plan.record.claimValue,'');assert.match(plan.record.notes,/Valor da causa: R\$ 15\.290,42/);
});

test('captura do PJe: processo existente só recebe novidades e não perde dados',()=>{
 const c=parseCapture(sample())!;
 const existing={...blankCase(),id:'p1',title:'Título do escritório',number:'0000001112026815 2001',court:'Vara digitada',parties:[{name:'Cliente',qualification:'',document:''}],lastMovement:'2026-01-20',
  entries:[{...blankEntry('Histórico'),id:'e1',title:'Distribuído por sorteio',date:'2026-01-20'},{...blankEntry('Honorários'),id:'e2',title:'Honorários',amount:'100'}]};
 const prazo={...blankActivity('Prazo'),id:'a1',related:'p1',title:'Contrarrazões - Final '+future(40).slice(8,10)+'/'+future(40).slice(5,7)};
 const plan=planCapture(c,[existing],[prazo],[],'Erick Lima',true);
 assert.equal(plan.existing?.id,'p1');
 assert.equal(plan.skipped.entries,1);
 assert.equal(plan.skipped.activities,1,'prazo com o mesmo final já agendado não duplica');
 assert.ok(plan.fieldsFilled.some(f=>f.key==='action'));assert.ok(!plan.fieldsFilled.some(f=>f.key==='court'));
 const edited={...existing,notes:'editado depois da captura'};
 const result=applyPlan(plan,'',[edited],[prazo]);
 const after=result.cases[0];
 assert.equal(after.title,'Título do escritório');assert.equal(after.court,'Vara digitada');assert.equal(after.notes,'editado depois da captura');
 assert.equal(after.action,'PROCEDIMENTO COMUM CÍVEL (7)');assert.equal(after.lastMovement,'2026-12-05');
 assert.ok(after.entries.some(e=>e.id==='e2'));assert.equal(after.entries.filter(e=>e.title==='Distribuído por sorteio').length,1);
 // Reaplicar a mesma captura não duplica histórico.
 const again=applyPlan(plan,'',result.cases,result.activities);
 assert.equal(again.cases[0].entries.length,after.entries.length);
 assert.equal(again.activities.length,result.activities.length);
});

test('captura do PJe: sugere a pasta do condomínio',()=>{
 const s=sample();s.ativo[0].nome='CONDOMÍNIO RESIDENCIAL ÁGUA AZUL';
 const plan=planCapture(parseCapture(s)!,[],[],[{id:'f9',name:'Condomínio Água Azul',document:'',number:'',type:''}],'Paulo',true);
 assert.equal(plan.folderSuggestion,'f9');
});
