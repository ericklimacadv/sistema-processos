// Consulta pública ao Diário de Justiça Eletrônico Nacional (DJEN/CNJ), via API Comunica PJe.
// Não exige chave. Integradores relatam bloqueio (403) a IPs fora do Brasil e limite de ~20 consultas/minuto.
export const DJEN_API='https://comunicaapi.pje.jus.br/api/v1/comunicacao';
export const DJEN_PAGE_SIZE=50;
export const DJEN_MAX_PAGES=6;
export const DJEN_MAX_DAYS=31;
export const DJEN_TEXT_LIMIT=6000;
const UFS=['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];

export type DjenQuery={oab:string;uf:string;inicio:string;fim:string};
export type DjenItem={hash:string;data:string;tribunal:string;orgao:string;tipo:string;processo:string;classe:string;texto:string;link:string};
export class DjenError extends Error{status:number;constructor(message:string,status=502){super(message);this.status=status}}

const isDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function parseDjenQuery(params:URLSearchParams):DjenQuery|null{
 const oab=(params.get('oab')||'').replace(/\D/g,'')+((params.get('oab')||'').trim().match(/[A-Za-z]$/)?.[0].toUpperCase()??'');
 const uf=(params.get('uf')||'').trim().toUpperCase(),inicio=params.get('inicio')||'',fim=params.get('fim')||'';
 if(!/^\d{1,7}[A-Z]?$/.test(oab)||!UFS.includes(uf)||!isDate(inicio)||!isDate(fim)||fim<inicio)return null;
 const days=(Date.parse(fim)-Date.parse(inicio))/86400000;
 return days<=DJEN_MAX_DAYS?{oab,uf,inicio,fim}:null;
}

const pick=(o:Record<string,unknown>,...keys:string[])=>{for(const k of keys){const v=o[k];if(typeof v==='string'&&v.trim())return v.trim();if(typeof v==='number')return String(v);}return '';};
export function plainText(html:string){
 return html.replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|div|li|tr)>/gi,'\n').replace(/<[^>]*>/g,'')
  .replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
  .replace(/[ \t]+/g,' ').replace(/\n\s*\n\s*\n+/g,'\n\n').trim();
}
const isoDate=(v:string)=>{const m=v.match(/^(\d{4})-(\d{2})-(\d{2})/)||null;if(m)return m[0];const br=v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);return br?`${br[3]}-${br[2]}-${br[1]}`:'';};
const safeLink=(v:string)=>/^https:\/\/[^\s"'<>]+$/i.test(v)?v:'';
// Tolerante a variações nos nomes de campos já observadas na API.
export function normalizeDjenItem(raw:unknown):DjenItem|null{
 if(!raw||typeof raw!=='object')return null;
 const o=raw as Record<string,unknown>;
 const hash=pick(o,'hash','id','numeroComunicacao');
 const texto=plainText(pick(o,'texto','conteudo','teor'));
 if(!hash||!/^[\w-]{1,128}$/.test(hash))return null;
 return {
  hash,
  data:isoDate(pick(o,'data_disponibilizacao','dataDisponibilizacao','datadisponibilizacao')),
  tribunal:pick(o,'siglaTribunal','sigla_tribunal','tribunal').slice(0,40),
  orgao:pick(o,'nomeOrgao','nome_orgao','orgao').slice(0,300),
  tipo:pick(o,'tipoComunicacao','tipo_comunicacao','tipoDocumento').slice(0,120),
  processo:pick(o,'numeroprocessocommascara','numeroProcessoComMascara','numero_processo','numeroProcesso').slice(0,40),
  classe:pick(o,'nomeClasse','nome_classe').slice(0,200),
  texto:texto.length>DJEN_TEXT_LIMIT?texto.slice(0,DJEN_TEXT_LIMIT)+'…':texto,
  link:safeLink(pick(o,'link'))
 };
}

const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
export async function fetchDjen(q:DjenQuery,fetcher:typeof fetch=fetch,pause=wait):Promise<{items:DjenItem[];truncated:boolean}>{
 const items:DjenItem[]=[],seen=new Set<string>();
 for(let page=1;page<=DJEN_MAX_PAGES;page++){
  const u=new URL(DJEN_API);
  u.search=new URLSearchParams({numeroOab:q.oab,ufOab:q.uf,dataDisponibilizacaoInicio:q.inicio,dataDisponibilizacaoFim:q.fim,pagina:String(page),itensPorPagina:String(DJEN_PAGE_SIZE)}).toString();
  let res:Response;
  try{res=await fetcher(u.toString(),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});}
  catch{throw new DjenError('O DJEN não respondeu. Tente novamente em alguns minutos.',504);}
  if(res.status===403)throw new DjenError('O DJEN recusou a consulta (403). A API do CNJ costuma bloquear acessos de fora do Brasil.',502);
  if(res.status===429)throw new DjenError('Limite de consultas do DJEN atingido. Aguarde um minuto e tente de novo.',429);
  if(!res.ok)throw new DjenError(`O DJEN retornou erro ${res.status}. Tente novamente mais tarde.`,502);
  const body=await res.json().catch(()=>null) as {items?:unknown[];count?:number}|null;
  if(!body||!Array.isArray(body.items))throw new DjenError('Resposta inesperada do DJEN.',502);
  for(const raw of body.items){const item=normalizeDjenItem(raw);if(item&&!seen.has(item.hash)){seen.add(item.hash);items.push(item);}}
  const total=typeof body.count==='number'?body.count:0;
  if(body.items.length<DJEN_PAGE_SIZE||items.length>=total)return {items,truncated:false};
  if(page<DJEN_MAX_PAGES)await pause(500);
 }
 return {items,truncated:true};
}
