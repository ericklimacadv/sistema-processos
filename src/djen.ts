import type {RecordItem} from './records';
export type DjenItem={hash:string;data:string;tribunal:string;orgao:string;tipo:string;processo:string;classe:string;texto:string;link:string};
export type DjenOab={oab:string;uf:string};
export const DEFAULT_OABS='29052/PB';

// "29052/PB, 12345/PB" → [{oab:'29052',uf:'PB'},…]
export function parseOabList(text:string):DjenOab[]{
 const out:DjenOab[]=[];
 for(const part of text.split(/[,;\n]+/)){
  const m=part.trim().toUpperCase().match(/^(?:OAB\s*\/?\s*)?([A-Z]{2})?\s*[-/ ]?\s*([\d.]{1,9}[A-Z]?)\s*(?:[-/ ]\s*([A-Z]{2}))?$/);
  if(!m)continue;
  const uf=m[3]||m[1],oab=m[2].replace(/\./g,'');
  if(uf&&/^\d{1,7}[A-Z]?$/.test(oab)&&!out.some(o=>o.oab===oab&&o.uf===uf))out.push({oab,uf});
 }
 return out;
}

export const djenRowId=(hash:string)=>'djen-'+hash;
// Colunas do módulo Publicações: Referência, Origem, Situação, Data, Teor.
export function djenRow(item:DjenItem,oab:DjenOab):RecordItem{
 const ref=[item.processo||'Sem número',item.tipo].filter(Boolean).join(' · ');
 const origem=['DJEN',item.tribunal,item.orgao].filter(Boolean).join(' · ');
 const teor=[item.texto,'',item.classe&&'Classe: '+item.classe,item.link&&'Link: '+item.link,`OAB consultada: ${oab.oab}/${oab.uf}`,'Identificador DJEN: '+item.hash].filter((v,i)=>v||i===1).join('\n').trim();
 return {id:djenRowId(item.hash),values:[ref,origem,'A revisar',item.data,teor]};
}

// Acrescenta apenas publicações ainda não importadas; preserva as já revisadas/arquivadas.
export function mergeDjen(rows:RecordItem[],batches:{oab:DjenOab;items:DjenItem[]}[]):{rows:RecordItem[];added:number}{
 const ids=new Set(rows.map(r=>r.id)),next=[...rows];
 for(const {oab,items} of batches)for(const item of items){const row=djenRow(item,oab);if(ids.has(row.id))continue;ids.add(row.id);next.push(row);}
 return {rows:next,added:next.length-rows.length};
}

export function lastDays(days:number,todayIso:string){const d=new Date(todayIso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-days);return d.toISOString().slice(0,10);}
