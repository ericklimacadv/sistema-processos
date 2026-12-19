import test from 'node:test';
import assert from 'node:assert/strict';
import {parseOabs,oabsFromSettings,syncRange,windows,normalizeItem,mergePublications,withLastSync,lastSyncFromSettings,maskCnj,htmlToText} from '../src/djen.ts';
import {parseDjenQuery,fetchDjen,DJEN_API} from '../worker/djen.ts';
import {validateWorkspace} from '../worker/workspace.ts';
import {emptyWorkspace} from '../src/tenants.ts';

const raw=(id:number,extra:Record<string,unknown>={})=>({id,data_disponibilizacao:'2026-12-18',siglaTribunal:'TJPB',tipoComunicacao:'Intimação',nomeOrgao:'5º Juizado Especial Cível da Capital',texto:'<p>Intime-se a parte autora&nbsp;para <b>contrarrazões</b>.</p><br>Prazo: 10 dias.',numero_processo:'08018300720268150731',numeroprocessocommascara:'0801830-07.2026.8.15.0731',link:'https://pje.tjpb.jus.br/x',tipoDocumento:'Despacho',nomeClasse:'EXECUÇÃO DE TÍTULO EXTRAJUDICIAL',destinatarios:[{nome:'CONDOMINIO VILLA DA PRAIA',polo:'A'}],destinatarioadvogados:[{advogado:{nome:'ADVOGADO TESTE',numero_oab:'1234',uf_oab:'PB'}}],...extra});

test('DJEN: leitura das OABs nas Configurações',()=>{
 assert.deepEqual(parseOabs('12345/PB'),[{numero:'12345',uf:'PB'}]);
 assert.deepEqual(parseOabs('OAB/PB 12.345; pb 00999, 123 XX'),[{numero:'12345',uf:'PB'},{numero:'999',uf:'PB'}]);
 const rows=[{id:'1',values:['Nome do escritório','Erick']},{id:'2',values:['OAB DJEN','12345/PB']},{id:'3',values:['oab djen','12345/PB, 777/DF']}];
 assert.deepEqual(oabsFromSettings(rows),[{numero:'12345',uf:'PB'},{numero:'777',uf:'DF'}]);
 const saved=withLastSync(rows,'2026-12-19');assert.equal(lastSyncFromSettings(saved),'2026-12-19');assert.equal(withLastSync(saved,'2026-12-20').length,saved.length);
});

test('DJEN: período e janelas de consulta',()=>{
 assert.deepEqual(syncRange('', '2026-12-19'),{inicio:'2026-11-19',fim:'2026-12-19'});
 assert.deepEqual(syncRange('2026-12-17','2026-12-19'),{inicio:'2026-12-17',fim:'2026-12-19'});
 assert.deepEqual(syncRange('2025-01-01','2026-12-19').inicio,'2026-06-22');
 const w=windows('2026-10-01','2026-12-19');assert.equal(w[0].inicio,'2026-10-01');assert.equal(w[0].fim,'2026-10-31');assert.equal(w.at(-1)!.fim,'2026-12-19');
 assert.ok(w.every(x=>x.inicio<=x.fim));
});

test('DJEN: normaliza item e grava na aba Publicações sem duplicar',()=>{
 const item=normalizeItem(raw(501))!;
 assert.equal(item.processo,'0801830-07.2026.8.15.0731');
 assert.equal(item.texto,'Intime-se a parte autora para contrarrazões.\n\nPrazo: 10 dias.');
 assert.deepEqual(item.advogados,['ADVOGADO TESTE (OAB/PB 1234)']);
 assert.equal(normalizeItem({id:'abc'}),null);
 assert.equal(normalizeItem(raw(9,{link:'javascript:alert(1)'}))!.link,'');
 const cases=[{number:'0801830-07.2026.8.15.0731',title:'Cond. Villa da Praia x Edson'}];
 const first=mergePublications([],[item,normalizeItem(raw(502,{numero_processo:'00000000000000000000',numeroprocessocommascara:''}))!],cases);
 assert.equal(first.added,2);assert.equal(first.linked,1);
 assert.match(first.rows.find(r=>r.id==='djen-501')!.values[0],/Villa da Praia/);
 assert.equal(first.rows[0].values[2],'A revisar');assert.equal(first.rows[0].values[3],'2026-12-18');
 const again=mergePublications(first.rows,[item],cases);assert.equal(again.added,0);assert.equal(again.rows.length,2);
 // As linhas continuam válidas para o armazenamento do escritório.
 const w=emptyWorkspace();w.modules['Publicações'].rows=again.rows;assert.ok(validateWorkspace(JSON.parse(JSON.stringify(w))));
 assert.equal(maskCnj('08018300720268150731'),'0801830-07.2026.8.15.0731');
 assert.equal(htmlToText('a &amp; b &lt;c&gt;'),'a & b <c>');
});

test('DJEN: validação da consulta no Worker',()=>{
 const u=(q:string)=>new URL('https://x.test/api/djen?'+q);
 assert.deepEqual(parseDjenQuery(u('oab=012345&uf=pb&inicio=2026-12-01&fim=2026-12-19'),'2026-12-19'),{numero:'12345',uf:'PB',inicio:'2026-12-01',fim:'2026-12-19'});
 for(const q of ['oab=&uf=PB&inicio=2026-12-01&fim=2026-12-19','oab=1&uf=XX&inicio=2026-12-01&fim=2026-12-19','oab=1&uf=PB&inicio=2026-12-20&fim=2026-12-19','oab=1&uf=PB&inicio=2026-10-01&fim=2026-12-19','oab=1&uf=PB&inicio=2026-12-01&fim=2026-12-25','oab=1&uf=PB&inicio=2026-02-30&fim=2026-03-01'])
  assert.throws(()=>parseDjenQuery(u(q),'2026-12-19'),q);
});

test('DJEN: paginação, duplicados e bloqueio de acesso',async()=>{
 const calls:string[]=[];
 const pages=[Array.from({length:100},(_,i)=>raw(i+1)),[raw(100),raw(101)]];
 const fake=(async(url:string)=>{calls.push(url);const p=Number(new URL(url).searchParams.get('pagina'));return Response.json({status:'success',count:101,items:pages[p-1]??[]});}) as unknown as typeof fetch;
 const r=await fetchDjen({numero:'12345',uf:'PB',inicio:'2026-12-01',fim:'2026-12-19'},fake);
 assert.equal(r.items.length,101);assert.equal(r.truncated,false);assert.equal(calls.length,2);
 const q=new URL(calls[0]);assert.equal(q.origin+q.pathname,DJEN_API);assert.equal(q.searchParams.get('numeroOab'),'12345');assert.equal(q.searchParams.get('ufOab'),'PB');assert.equal(q.searchParams.get('dataDisponibilizacaoInicio'),'2026-12-01');
 const blocked=(async()=>new Response('Forbidden',{status:403})) as unknown as typeof fetch;
 await assert.rejects(fetchDjen({numero:'1',uf:'PB',inicio:'2026-12-01',fim:'2026-12-01'},blocked),/fora do Brasil/);
 const broken=(async()=>Response.json({nada:true})) as unknown as typeof fetch;
 await assert.rejects(fetchDjen({numero:'1',uf:'PB',inicio:'2026-12-01',fim:'2026-12-01'},broken),/formato inesperado/);
});

import {viewPublication,publishedOn,deadlineTitle,deadlineSchedule,suggestsDeadline,toRow} from '../src/djen.ts';
test('DJEN: leitura da publicação para a tela de tratamento',()=>{
 const item=normalizeItem(raw(700,{destinatarios:[{nome:'CONDOMINIO VILLA DA PRAIA',polo:'A'},{nome:'EDSON CIRNE',polo:'P'}]}))!;
 const v=viewPublication(toRow(item,[]));
 assert.equal(v.number,'0801830-07.2026.8.15.0731');assert.equal(v.tipo,'Intimação');assert.equal(v.tribunal,'TJPB');assert.equal(v.orgao,'5º Juizado Especial Cível da Capital');
 assert.equal(v.label,'Não tratada');assert.equal(v.publicado,'2026-12-21');assert.equal(v.djen,true);
 assert.deepEqual(v.destinatarios,[{nome:'CONDOMINIO VILLA DA PRAIA',polo:'polo ativo'},{nome:'EDSON CIRNE',polo:'polo passivo'}]);
 assert.ok(!v.texto.includes('Publicação DJEN nº'));assert.equal(v.link,'https://pje.tjpb.jus.br/x');
 const manual=viewPublication({id:'1',values:['Publicação fictícia 01','Diário de exemplo','Revisada','2026-12-19','']});
 assert.equal(manual.label,'Tratada');assert.equal(manual.number,'');assert.equal(manual.orgao,'Diário de exemplo');
 assert.equal(publishedOn('2026-12-17'),'2026-12-18');
 assert.equal(deadlineTitle('Contrarrazões ao RI','2027-01-29'),'Contrarrazões ao RI - Final 29/01');
 assert.equal(deadlineSchedule('2027-01-29','2026-12-19'),'2027-01-19');assert.equal(deadlineSchedule('2026-12-22','2026-12-19'),'2026-12-19');
 assert.ok(suggestsDeadline('Intime-se a parte autora para, no prazo de 10 dias, apresentar contrarrazões.'));assert.ok(!suggestsDeadline('Juntada de petição.'));
});
