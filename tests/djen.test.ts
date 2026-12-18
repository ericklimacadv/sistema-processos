import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDjenQuery,normalizeDjenItem,fetchDjen,plainText,DjenError,DJEN_PAGE_SIZE} from '../worker/djen.ts';
import {parseOabList,mergeDjen,djenRow,lastDays} from '../src/djen.ts';

const raw=(i:number)=>({id:1000+i,hash:'h'+i,data_disponibilizacao:'2026-12-17',siglaTribunal:'TJPB',nomeOrgao:'1ª Vara Cível de João Pessoa',tipoComunicacao:'Intimação',numeroprocessocommascara:'0800001-00.2026.8.15.2001',nomeClasse:'Procedimento Comum',texto:'<p>Intime-se a parte autora&nbsp;para &quot;emendar&quot;.</p>',link:'https://pje.tjpb.jus.br/x'});

test('valida parâmetros da consulta',()=>{
 assert.deepEqual(parseDjenQuery(new URLSearchParams('oab=29.052&uf=pb&inicio=2026-12-01&fim=2026-12-18')),{oab:'29052',uf:'PB',inicio:'2026-12-01',fim:'2026-12-18'});
 assert.equal(parseDjenQuery(new URLSearchParams('oab=29052&uf=XX&inicio=2026-12-01&fim=2026-12-18')),null);
 assert.equal(parseDjenQuery(new URLSearchParams('oab=29052&uf=PB&inicio=2026-10-01&fim=2026-12-18')),null,'período acima de 31 dias');
 assert.equal(parseDjenQuery(new URLSearchParams('oab=29052&uf=PB&inicio=2026-12-18&fim=2026-12-01')),null);
 assert.equal(parseDjenQuery(new URLSearchParams('oab=29052&uf=PB&inicio=2026-02-30&fim=2026-03-01')),null);
 assert.equal(parseDjenQuery(new URLSearchParams('oab=12345a&uf=SP&inicio=2026-12-01&fim=2026-12-01'))?.oab,'12345A');
});

test('normaliza item e limpa HTML',()=>{
 const item=normalizeDjenItem(raw(1))!;
 assert.equal(item.processo,'0800001-00.2026.8.15.2001');
 assert.equal(item.texto,'Intime-se a parte autora para "emendar".');
 assert.equal(item.data,'2026-12-17');
 assert.equal(normalizeDjenItem({texto:'sem identificador'}),null);
 assert.equal(normalizeDjenItem({...raw(2),link:'javascript:alert(1)'})!.link,'');
 assert.equal(plainText('a<br>b'),'a\nb');
});

test('pagina até esgotar os resultados',async()=>{
 const urls:string[]=[];
 const total=DJEN_PAGE_SIZE+3;
 const fetcher=(async(u:string)=>{urls.push(u);const page=Number(new URL(u).searchParams.get('pagina'));const start=(page-1)*DJEN_PAGE_SIZE;const items=Array.from({length:Math.max(0,Math.min(DJEN_PAGE_SIZE,total-start))},(_,i)=>raw(start+i));return Response.json({status:'success',count:total,items});}) as unknown as typeof fetch;
 const r=await fetchDjen({oab:'29052',uf:'PB',inicio:'2026-12-01',fim:'2026-12-18'},fetcher,async()=>{});
 assert.equal(r.items.length,total);assert.equal(r.truncated,false);assert.equal(urls.length,2);
 assert.match(urls[0],/numeroOab=29052&ufOab=PB/);
});

test('explica bloqueio e limite do DJEN',async()=>{
 const q={oab:'29052',uf:'PB',inicio:'2026-12-01',fim:'2026-12-18'};
 await assert.rejects(fetchDjen(q,(async()=>new Response('',{status:403})) as unknown as typeof fetch),(e:unknown)=>e instanceof DjenError&&/fora do Brasil/.test(e.message));
 await assert.rejects(fetchDjen(q,(async()=>new Response('',{status:429})) as unknown as typeof fetch),(e:unknown)=>e instanceof DjenError&&e.status===429);
});

test('lista de OABs e mesclagem sem duplicar',()=>{
 assert.deepEqual(parseOabList('29052/PB, PB 12.345 ; 29052-PB\nlixo'),[{oab:'29052',uf:'PB'},{oab:'12345',uf:'PB'}]);
 const item=normalizeDjenItem(raw(1))!,oab={oab:'29052',uf:'PB'};
 const row=djenRow(item,oab);
 assert.equal(row.values.length,5);assert.equal(row.values[2],'A revisar');assert.match(row.values[1],/^DJEN · TJPB/);
 const reviewed={...row,values:row.values.map((v,i)=>i===2?'Revisada':v)};
 const r=mergeDjen([reviewed],[{oab,items:[item,normalizeDjenItem(raw(2))!]}]);
 assert.equal(r.added,1);assert.equal(r.rows[0].values[2],'Revisada');
 assert.equal(lastDays(7,'2026-12-18'),'2026-12-11');
});
