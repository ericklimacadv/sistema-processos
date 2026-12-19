// Consulta pública do DJEN (API Comunica do PJe/CNJ), sem credenciais.
import {UFS,DJEN_MAX_DAYS,validIso,daysBetween,normalizeItem,type DjenItem} from '../src/djen.ts';
export const DJEN_API='https://comunicaapi.pje.jus.br/api/v1/comunicacao';
const PAGE_SIZE=100,MAX_PAGES=10;
export class DjenError extends Error{status:number;constructor(message:string,status=502){super(message);this.status=status}}
export type DjenQuery={numero:string;uf:string;inicio:string;fim:string};
export function parseDjenQuery(url:URL,today:string):DjenQuery{
 const numero=(url.searchParams.get('oab')||'').toUpperCase().replace(/[^0-9A-Z]/g,'').replace(/^0+/,''),uf=(url.searchParams.get('uf')||'').toUpperCase();
 const inicio=url.searchParams.get('inicio')||'',fim=url.searchParams.get('fim')||'';
 if(!/^\d{1,7}[A-Z]?$/.test(numero)||!UFS.includes(uf))throw new DjenError('Informe número e UF da OAB válidos.',400);
 if(!validIso(inicio)||!validIso(fim)||inicio>fim)throw new DjenError('Informe um período válido.',400);
 if(daysBetween(inicio,fim)>=DJEN_MAX_DAYS)throw new DjenError('Consulte no máximo '+DJEN_MAX_DAYS+' dias por vez.',400);
 if(fim>today||daysBetween(inicio,today)>366)throw new DjenError('Período fora do intervalo permitido.',400);
 return {numero,uf,inicio,fim};
}
export async function fetchDjen(q:DjenQuery,fetcher:typeof fetch=fetch):Promise<{items:DjenItem[];total:number;truncated:boolean}>{
 const items:DjenItem[]=[];let total=0;
 for(let page=1;page<=MAX_PAGES;page++){
  const u=new URL(DJEN_API);
  for(const [k,v] of Object.entries({numeroOab:q.numero,ufOab:q.uf,dataDisponibilizacaoInicio:q.inicio,dataDisponibilizacaoFim:q.fim,pagina:String(page),itensPorPagina:String(PAGE_SIZE)}))u.searchParams.set(k,v);
  let res:Response;
  try{res=await fetcher(u.toString(),{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});}
  catch(e){const name=(e as Error)?.name||'';throw new DjenError(name==='TimeoutError'||name==='AbortError'?'O DJEN não respondeu em 20 segundos (tempo esgotado).':'Não foi possível conectar ao DJEN ('+(String((e as Error)?.message||name||'erro de rede').slice(0,120))+').',504);}
  if(res.status===403)throw new DjenError('O DJEN recusou a consulta feita pelo servidor do sistema (o CNJ bloqueia acessos de fora do Brasil).',502);
  if(res.status===429)throw new DjenError('O DJEN limitou as consultas. Tente novamente em alguns minutos.',503);
  if(!res.ok)throw new DjenError('O DJEN respondeu com erro ('+res.status+').',502);
  let data:unknown;try{data=await res.json();}catch{throw new DjenError('Resposta do DJEN em formato inesperado.',502);}
  const d=data as {items?:unknown;count?:unknown};
  if(!d||!Array.isArray(d.items))throw new DjenError('Resposta do DJEN em formato inesperado.',502);
  total=typeof d.count==='number'?d.count:Math.max(total,items.length+d.items.length);
  for(const raw of d.items){const item=normalizeItem(raw);if(item&&!items.some(x=>x.id===item.id))items.push(item);}
  if(d.items.length<PAGE_SIZE||page*PAGE_SIZE>=total)return {items,total,truncated:false};
 }
 return {items,total,truncated:true};
}
