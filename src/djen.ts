// Integração com o DJEN (Diário de Justiça Eletrônico Nacional, CNJ).
// Funções puras usadas pela tela de Publicações e pelo Worker.
import type {RecordItem} from './records';

export const UFS=['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];
export const DJEN_MAX_DAYS=31;
export const OAB_PREFERENCE='OAB DJEN';
export const LAST_SYNC_PREFERENCE='DJEN última busca';
export const LAST_SYNC_ID='djen-ultima-busca';

export type Oab={numero:string;uf:string};
// Forma reduzida que o Worker devolve para a tela, já sem HTML.
export type DjenItem={id:string;data:string;tribunal:string;tipo:string;orgao:string;processo:string;classe:string;documento:string;texto:string;link:string;destinatarios:string[];advogados:string[]};

const ISO=/^\d{4}-\d{2}-\d{2}$/;
export const validIso=(d:string)=>ISO.test(d)&&!Number.isNaN(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
export function addDays(d:string,days:number){const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10)}
export const daysBetween=(a:string,b:string)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);

// Aceita "12345/PB", "12345 PB", "PB 12345", "OAB/PB 12.345", vários separados por vírgula ou ponto e vírgula.
export function parseOabs(text:string):Oab[]{
 const out:Oab[]=[];
 for(const part of text.toUpperCase().split(/[,;\n]+/)){
  const uf=part.match(/\b([A-Z]{2})\b/g)?.find(x=>UFS.includes(x));
  const numero=part.replace(/OAB/g,'').replace(/\b[A-Z]{2}\b/g,'').replace(/[^0-9A-Z]/g,'').replace(/^0+/,'');
  if(uf&&/^\d{1,7}[A-Z]?$/.test(numero)&&!out.some(o=>o.numero===numero&&o.uf===uf))out.push({numero,uf});
 }
 return out;
}
export const oabsFromSettings=(rows:RecordItem[])=>parseOabs(rows.filter(r=>r.values[0]?.trim().toLowerCase()===OAB_PREFERENCE.toLowerCase()).map(r=>r.values[1]||'').join(','));
export const lastSyncFromSettings=(rows:RecordItem[])=>{const v=rows.find(r=>r.id===LAST_SYNC_ID)?.values[1]||'';return validIso(v)?v:''};
export function withLastSync(rows:RecordItem[],date:string):RecordItem[]{
 const item={id:LAST_SYNC_ID,values:[LAST_SYNC_PREFERENCE,date]};
 return rows.some(r=>r.id===LAST_SYNC_ID)?rows.map(r=>r.id===LAST_SYNC_ID?item:r):[...rows,item];
}

// Intervalo a consultar: desde a última busca (inclusive, para pegar publicações
// do mesmo dia que entraram depois) até hoje; na primeira vez, os últimos 30 dias.
export function syncRange(last:string,today:string){
 const start=last&&last<=today?last:addDays(today,-30);
 return {inicio:start<addDays(today,-180)?addDays(today,-180):start,fim:today};
}
// Divide em janelas de até DJEN_MAX_DAYS dias (limite aceito pelo Worker).
export function windows(inicio:string,fim:string){
 const out:{inicio:string;fim:string}[]=[];
 for(let a=inicio;a<=fim;a=addDays(a,DJEN_MAX_DAYS)){const b=addDays(a,DJEN_MAX_DAYS-1);out.push({inicio:a,fim:b<fim?b:fim});}
 return out;
}

export const digits=(s:string)=>s.replace(/\D/g,'');
export function maskCnj(n:string){const d=digits(n);return d.length===20?`${d.slice(0,7)}-${d.slice(7,9)}.${d.slice(9,13)}.${d.slice(13,14)}.${d.slice(14,16)}.${d.slice(16)}`:n.trim()}

// Converte o HTML do teor em texto legível.
export function htmlToText(html:string){
 return html.replace(/<\s*br\s*\/?>/gi,'\n').replace(/<\/(p|div|li|tr|h\d)>/gi,'\n').replace(/<[^>]*>/g,'')
  .replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)>0x10ffff?32:Number(n))).replace(/&amp;/g,'&')
  .replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
const s=(v:unknown,max=500)=>typeof v==='string'?v.trim().slice(0,max):typeof v==='number'?String(v):'';
// Normaliza um item da API Comunica do PJe (campos conforme respostas observadas).
export function normalizeItem(raw:unknown):DjenItem|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 const id=s(r.id,40);if(!/^\d{1,20}$/.test(id))return null;
 const data=s(r.data_disponibilizacao||r.datadisponibilizacao,30);
 const iso=/^\d{4}-\d{2}-\d{2}/.test(data)?data.slice(0,10):/^\d{2}\/\d{2}\/\d{4}/.test(data)?`${data.slice(6,10)}-${data.slice(3,5)}-${data.slice(0,2)}`:'';
 const list=(v:unknown)=>Array.isArray(v)?v.slice(0,30):[];
 const destinatarios=list(r.destinatarios).map(d=>{const x=d as Record<string,unknown>;const nome=s(x?.nome,200);const polo=s(x?.polo,5);return nome?(polo?`${nome} (${polo==='A'?'polo ativo':polo==='P'?'polo passivo':polo})`:nome):''}).filter(Boolean);
 const advogados=list(r.destinatarioadvogados).map(d=>{const x=(d as Record<string,unknown>)?.advogado??d;const a=x as Record<string,unknown>;const nome=s(a?.nome,200);const oab=s(a?.numero_oab,20),uf=s(a?.uf_oab,2);return nome?(oab?`${nome} (OAB/${uf} ${oab})`:nome):''}).filter(Boolean);
 const link=s(r.link,500);
 return {id,data:validIso(iso)?iso:'',tribunal:s(r.siglaTribunal,20),tipo:s(r.tipoComunicacao,80)||'Comunicação',orgao:s(r.nomeOrgao,200),
  processo:maskCnj(s(r.numeroprocessocommascara,40)||s(r.numero_processo,40)),classe:s(r.nomeClasse,200),documento:s(r.tipoDocumento,100),
  texto:htmlToText(s(r.texto,60000)).slice(0,15000),link:/^https:\/\//i.test(link)?link:'',destinatarios,advogados};
}

export type CaseRef={number:string;courtNumber?:string;title:string};
export function findCase(processo:string,cases:CaseRef[]){
 const key=digits(processo);if(key.length<15)return undefined;
 return cases.find(c=>digits(c.number)===key||digits(c.courtNumber||'')===key);
}
export const rowId=(item:DjenItem)=>'djen-'+item.id;
// Linha no formato da aba Publicações: Referência, Origem, Situação, Data, Teor.
export function toRow(item:DjenItem,cases:CaseRef[]):RecordItem{
 const linked=findCase(item.processo,cases);
 const ref=[item.processo||'Sem número',item.tipo,linked?linked.title:'processo não cadastrado'].join(' · ');
 const origem=['DJEN',item.tribunal,item.orgao].filter(Boolean).join(' · ');
 const extra=[
  `— Publicação DJEN nº ${item.id}${item.data?' · disponibilizada em '+item.data.split('-').reverse().join('/'):''}`,
  item.classe&&'Classe: '+item.classe, item.documento&&'Documento: '+item.documento,
  item.destinatarios.length?'Destinatários: '+item.destinatarios.join('; '):'',
  item.advogados.length?'Advogados: '+item.advogados.join('; '):'',
  item.link&&'Link: '+item.link,
  linked?'Processo no sistema: '+linked.title:'Processo ainda não cadastrado no sistema.'
 ].filter(Boolean).join('\n');
 return {id:rowId(item),values:[ref.slice(0,500),origem.slice(0,500),'A revisar',item.data,(item.texto+'\n\n'+extra).trim().slice(0,19000)]};
}
// Acrescenta só as publicações novas (a chave é o número da comunicação no DJEN).
export function mergePublications(rows:RecordItem[],items:DjenItem[],cases:CaseRef[]){
 const ids=new Set(rows.map(r=>r.id));const added:RecordItem[]=[];
 for(const item of items){const row=toRow(item,cases);if(!ids.has(row.id)){ids.add(row.id);added.push(row);}}
 added.sort((a,b)=>b.values[3].localeCompare(a.values[3]));
 return {rows:[...added,...rows],added:added.length,linked:added.filter(r=>!r.values[0].endsWith('processo não cadastrado')).length};
}

// ---------- Tela de Publicações (tratamento) ----------
// Situações gravadas (mantidas por compatibilidade) e rótulos exibidos.
export const STATUS_LABEL:Record<string,string>={'A revisar':'Não tratada','Revisada':'Tratada','Arquivada':'Descartada'};
export const STATUS_VALUE={pending:'A revisar',done:'Revisada',discarded:'Arquivada'} as const;
const CNJ=/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;
// Publicação no DJEN: o 1º dia útil seguinte à disponibilização (sem feriados).
export function publishedOn(d:string){if(!validIso(d))return '';let x=addDays(d,1);while([0,6].includes(new Date(x+'T12:00:00Z').getUTCDay()))x=addDays(x,1);return x}
export const br=(d:string)=>validIso(d)?d.split('-').reverse().join('/'):d;
export type PublicationView={id:string;number:string;tipo:string;tribunal:string;orgao:string;data:string;publicado:string;status:string;label:string;teor:string;texto:string;destinatarios:{nome:string;polo:string}[];djen:boolean;link:string};
export function viewPublication(r:RecordItem):PublicationView{
 const [ref='',origem='',status='',data='',teor='']=r.values;
 const number=ref.match(CNJ)?.[0]||teor.match(CNJ)?.[0]||'';
 const djen=r.id.startsWith('djen-')||origem.startsWith('DJEN');
 const o=origem.split(' · ');const parts=ref.split(' · ');
 const line=(label:string)=>teor.split('\n').find(l=>l.startsWith(label))?.slice(label.length).trim()||'';
 const destinatarios=line('Destinatários:').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(.*?)\s*\((polo ativo|polo passivo|[^)]*)\)$/);return m?{nome:m[1],polo:m[2]}:{nome:x,polo:''}});
 const cut=teor.indexOf('\n\n— Publicação DJEN');
 return {id:r.id,number,tipo:djen?parts[1]||'Comunicação':'',tribunal:djen?o[1]||'':'',orgao:djen?o.slice(2).join(' · '):origem,data,publicado:djen?publishedOn(data):'',status,label:STATUS_LABEL[status]||status,teor,texto:cut>=0?teor.slice(0,cut):teor,destinatarios,djen,link:line('Link:')};
}
// Indício simples de prazo no texto (sugestão, não substitui a leitura).
export const suggestsDeadline=(t:string)=>/\bprazo\b|\bno prazo de\b|\bdias?\b.{0,40}\b(manifest|contrarraz|recurso|impugna|emenda|cumpr|pagamento|apresent)|intime-se.{0,80}para/i.test(t);
// Título do prazo no padrão do escritório: "<o que fazer> - Final DD/MM".
export const deadlineTitle=(what:string,final:string)=>`${what.trim()} - Final ${br(final).slice(0,5)}`;
// Agenda o prazo 10 dias antes do final, sem ficar no passado.
export function deadlineSchedule(final:string,today:string){const d=addDays(final,-10);return d<today?(final<today?final:today):d}
