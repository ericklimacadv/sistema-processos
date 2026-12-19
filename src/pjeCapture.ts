// Captura de processos do PJe enviada pela extensão do Chrome (pasta extensao-pje/).
// A extensão só lê a tela do PJe. Aqui o sistema valida o que chegou, monta uma
// proposta (processo novo ou atualização, histórico e agenda) e só grava depois
// que a pessoa revisa e confirma na tela de importação.
import {blankCase,blankEntry,uid,type CaseEntry,type CaseRecord,type FolderRecord,type Party} from './cases.ts';
import {blankActivity,today,type Activity} from './records.ts';
import {numberKey} from './caseImportRules.ts';

export const CAPTURE_SOURCE='capturador-pje';
export const SYSTEM_SOURCE='sistema-processos';

export type CaptureParty={nome:string;documento:string;qualificacao:string;advogados:string[];nossoAdvogado:boolean};
export type CaptureMovement={data:string;hora:string;texto:string;documentos:string[];autor:string};
export type CaptureNotice={ato:string;destinatario:string;expedicao:string;ciencia:string;prazo:string;limite:string;fechado:boolean};
export type CaptureHearing={data:string;hora:string;tipo:string;sala:string;situacao:string;virtual:boolean};
export type Capture={
 id:string;capturadoEm:string;tribunal:string;grau:string;endereco:string;numero:string;classe:string;assuntos:string;orgao:string;jurisdicao:string;autuacao:string;valorCausa:string;gratuidade:string;prioridade:string;segredo:string;
 ativo:CaptureParty[];passivo:CaptureParty[];outros:CaptureParty[];movimentos:CaptureMovement[];expedientes:CaptureNotice[];audiencias:CaptureHearing[];avisos:string[];
};

const MAX_TEXT=2000,MAX_LIST=3000;
const isObj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=MAX_TEXT)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,max):'';
const isoDate=(v:unknown)=>{const s=text(v,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'))?s:''};
const time=(v:unknown)=>{const s=text(v,5);return /^([01]\d|2[0-3]):[0-5]\d$/.test(s)?s:''};
const list=<T,>(v:unknown,map:(x:Record<string,unknown>)=>T|null):T[]=>Array.isArray(v)?v.slice(0,MAX_LIST).filter(isObj).map(map).filter((x):x is T=>x!==null):[];
const party=(x:Record<string,unknown>):CaptureParty|null=>{const nome=text(x.nome,300);return nome?{nome,documento:text(x.documento,40),qualificacao:text(x.qualificacao,80),advogados:Array.isArray(x.advogados)?x.advogados.slice(0,30).map(a=>text(a,300)).filter(Boolean):[],nossoAdvogado:x.nossoAdvogado===true}:null};

// Aceita só o formato conhecido; qualquer campo fora do esperado é descartado.
export function parseCapture(v:unknown):Capture|null{
 if(!isObj(v))return null;
 const numero=text(v.numero,40);
 if(!/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(numero))return null;
 const endereco=text(v.endereco,300);
 return {
  id:text(v.id,80)||uid(),capturadoEm:text(v.capturadoEm,40),tribunal:text(v.tribunal,40),grau:text(v.grau,20),
  // Só a origem do PJe: o endereço completo traz um código de acesso da sessão.
  endereco:/^https:\/\/[a-z0-9.-]+\.jus\.br(\/|$)/i.test(endereco)?new URL(endereco).origin+'/':'',
  numero,classe:text(v.classe,300),assuntos:text(v.assuntos,600),orgao:text(v.orgao,300),jurisdicao:text(v.jurisdicao,300),autuacao:isoDate(v.autuacao),valorCausa:text(v.valorCausa,40),gratuidade:text(v.gratuidade,20),prioridade:text(v.prioridade,80),segredo:text(v.segredo,20),
  ativo:list(v.ativo,party),passivo:list(v.passivo,party),outros:list(v.outros,party),
  movimentos:list(v.movimentos,x=>{const data=isoDate(x.data),t=text(x.texto,600);return data&&t?{data,hora:time(x.hora),texto:t,documentos:Array.isArray(x.documentos)?x.documentos.slice(0,20).map(d=>text(d,300)).filter(Boolean):[],autor:text(x.autor,20)}:null}),
  expedientes:list(v.expedientes,x=>{const ato=text(x.ato,300);return ato?{ato,destinatario:text(x.destinatario,300),expedicao:isoDate(x.expedicao),ciencia:text(x.ciencia,200),prazo:text(x.prazo,60),limite:isoDate(x.limite),fechado:x.fechado===true}:null}),
  audiencias:list(v.audiencias,x=>{const data=isoDate(x.data);return data?{data,hora:time(x.hora),tipo:text(x.tipo,200),sala:text(x.sala,300),situacao:text(x.situacao,100),virtual:x.virtual===true}:null}),
  avisos:Array.isArray(v.avisos)?v.avisos.slice(0,20).map(a=>text(a,300)).filter(Boolean):[]
 };
}

export const br=(d:string)=>d?d.split('-').reverse().join('/'):'';
const ddmm=(d:string)=>br(d).slice(0,5);
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// Texto todo em maiúsculas vira frase; texto já com minúsculas (nomes de documentos) é mantido.
const sentence=(s:string)=>{const t=/[a-zà-ú]/.test(s)?s.trim():s.trim().toLowerCase();return t.charAt(0).toUpperCase()+t.slice(1)};
const titleName=(s:string)=>s.toLowerCase().replace(/(^|[\s(/-])([a-zà-ú])/g,(_,a,b)=>a+b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g,w=>w.toLowerCase());
export function addDays(date:string,days:number){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}

// Lado do cliente: o polo em que aparece um advogado do escritório.
export function clientSide(c:Capture):'ativo'|'passivo'|''{
 const a=c.ativo.some(p=>p.nossoAdvogado),p=c.passivo.some(x=>x.nossoAdvogado);
 return a&&!p?'ativo':p&&!a?'passivo':a?'ativo':'';
}
const toParty=(p:CaptureParty):Party=>({name:titleName(p.nome),qualification:sentence(p.qualificacao).replace(/^Reu$/,'Réu'),document:p.documento});
const mainParties=(ps:CaptureParty[])=>ps.filter(p=>!/^representante|^assistente|^curador/i.test(p.qualificacao));

// Movimentações que interessam ao cliente; o resto aparece desmarcado na revisão.
const NOISE=/^(publicad|disponibilizad|expedi[cç][aã]o de|expedid|decorrid|conclus|juntada de (certid|aviso|ar\b|comprovante|documento de comprova|guia)|recebidos os autos|remetidos os autos|confirmada a comunica|certificad|registrad|retificad|alterad|inclu[ií]d|exclu[ií]d|cancelad|desentranh|mandado devolvido|devolvid|classe processual|evolu[ií]da a classe|mudan[cç]a de classe|habilita|documento|outros documentos|petição \(outras\)$)/i;
const MAIN=/(decis|despach|senten|julg|proced|homolog|acordo|audi[eê]ncia|peti[cç]|contesta|recurso|apela|embargo|agravo|contrarraz|impugna|tr[aâ]nsit|arquiv|extin|cita[cç]|citad|penhora|bloqueio|alvar|levantamento|parecer|laudo|cumprimento|distribu|liminar|tutela|deferi|indeferi|concedid|provimento|conhec|suspens|manifesta|ac[oó]rd[aã]o|transa|ato ordinat)/i;
export const isMainMovement=(m:CaptureMovement)=>MAIN.test(m.texto)&&!NOISE.test(m.texto);

export function movementTitle(m:CaptureMovement,side:'ativo'|'passivo'|''){
 let t=sentence(m.texto.replace(/\s+/g,' '));
 const who=m.autor==='PA'||m.autor==='PP'?((m.autor==='PA')===(side!=='passivo')?'cliente':'parte contrária'):'';
 if(who&&/^juntada de (peti|manifesta|contesta|recurso|apela|embargo|contrarraz|impugna)/i.test(m.texto))t+=' ('+(side?who:m.autor==='PA'?'polo ativo':'polo passivo')+')';
 return t.slice(0,300);
}

type FillKey='court'|'forum'|'action'|'distribution'|'link'|'claimValue'|'lastMovement';
// Sugere o que fazer no prazo olhando a última petição da parte contrária antes do ato.
const RESPOSTAS:[RegExp,string][]=[
 [/apela/i,'Contrarrazões à apelação'],[/recurso inominado/i,'Contrarrazões ao recurso inominado'],[/recurso especial/i,'Contrarrazões ao recurso especial'],
 [/recurso ordin/i,'Contrarrazões ao recurso ordinário'],[/agravo interno/i,'Contrarrazões ao agravo interno'],[/agravo/i,'Contraminuta ao agravo'],
 [/embargos (à|a) execu/i,'Impugnação aos embargos à execução'],[/embargos de declara/i,'Contrarrazões aos embargos de declaração'],
 [/impugna[cç][aã]o ao cumprimento/i,'Resposta à impugnação ao cumprimento de sentença'],[/contesta/i,'Réplica à contestação']
];
export function suggestTask(e:CaptureNotice,c:Capture,side:'ativo'|'passivo'|''):string{
 const ato=e.ato.replace(/\s*\(\d+\)\s*$/,'');
 const fallback='Manifestação sobre '+ato.toLowerCase()+(e.expedicao?' de '+br(e.expedicao):'');
 if(!side||!e.expedicao)return fallback;
 const contraria=side==='ativo'?'PP':'PA';
 const ultima=[...c.movimentos].filter(m=>m.data<=e.expedicao&&/^juntada de/i.test(m.texto)).sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora))[0];
 if(!ultima||ultima.autor!==contraria)return fallback;
 const hit=RESPOSTAS.find(([r])=>r.test(ultima.texto+' '+ultima.documentos.join(' ')));
 return hit?hit[1]:fallback;
}

export type PlannedEntry={key:string;entry:CaseEntry;selected:boolean;main:boolean};
export type PlannedActivity={key:string;activity:Activity;selected:boolean;reason:string};
export type CapturePlan={
 capture:Capture;existing:CaseRecord|null;record:CaseRecord;fieldsFilled:{key:FillKey;label:string}[];entries:PlannedEntry[];activities:PlannedActivity[];folderSuggestion:string;skipped:{entries:number;activities:number};
};

function suggestFolder(c:Capture,folders:FolderRecord[],side:'ativo'|'passivo'|''){
 const ours=side==='passivo'?c.passivo:c.ativo;
 const name=norm(mainParties(ours)[0]?.nome||'');
 if(!name)return '';
 const words=name.replace(/\b(condominio|residencial|edificio|ed|cond|res|do|da|de|parque|jardim)\b/g,' ').split(' ').filter(w=>w.length>2);
 const hit=folders.find(f=>{const n=norm(f.name);return n===name||(words.length>0&&words.every(w=>n.includes(w)))});
 return hit?.id||'';
}

export function planCapture(c:Capture,cases:CaseRecord[],activities:Activity[],folders:FolderRecord[],responsible:string,canSeeValues:boolean):CapturePlan{
 const side=clientSide(c),key=numberKey(c.numero);
 const existing=cases.find(x=>numberKey(x.number)===key)||null;
 const ours=mainParties(side==='passivo'?c.passivo:c.ativo),theirs=mainParties(side==='passivo'?c.ativo:c.passivo);
 const lastMovement=c.movimentos.reduce((m,x)=>x.data>m?x.data:m,'');
 const degree=/2/.test(c.grau)?'2º Grau':'1º Grau';
 const area=/^TRT/i.test(c.tribunal)?'Trabalhista':/condomin/i.test(c.assuntos+' '+c.classe)?'Condominial':'Cível';
 const value=c.valorCausa.replace(/[^\d,]/g,'').replace(',','.');
 const notes=['Capturado do PJe ('+[c.tribunal,c.grau].filter(Boolean).join(' ')+') em '+br(today)+'.',c.assuntos&&'Assuntos: '+c.assuntos,c.valorCausa&&!canSeeValues&&'Valor da causa: '+c.valorCausa,c.gratuidade&&'Justiça gratuita: '+c.gratuidade,c.prioridade&&!/^n[aã]o$/i.test(c.prioridade)&&'Prioridade: '+c.prioridade,c.segredo&&/^sim/i.test(c.segredo)&&'Segredo de justiça: sim'].filter(Boolean).join('\n');
 let record:CaseRecord;const fieldsFilled:{key:FillKey;label:string}[]=[];
 if(existing){
  record=structuredClone(existing);
  const fill=(key:FillKey,v:string,label:string)=>{if(v&&!record[key]){record[key]=v;fieldsFilled.push({key,label})}};
  fill('court',c.orgao,'Vara/órgão');fill('forum',c.jurisdicao,'Foro');fill('action',c.classe,'Ação');fill('distribution',c.autuacao,'Distribuição');fill('link',c.endereco,'Link do tribunal');
  if(canSeeValues&&value)fill('claimValue',value,'Valor da causa');
  if(lastMovement&&lastMovement>record.lastMovement){record.lastMovement=lastMovement;fieldsFilled.push({key:'lastMovement',label:'Última movimentação'})}
 }else{
  const clientNames=ours.map(p=>titleName(p.nome)),otherNames=theirs.map(p=>titleName(p.nome));
  const shortList=(n:string[])=>n.length>1?n[0]+' e outros':n[0]||'';
  record={...blankCase(),id:uid(),
   title:[shortList(clientNames),shortList(otherNames)].filter(Boolean).join(' x ').slice(0,200)||c.numero,
   number:c.numero,parties:ours.length?ours.map(toParty):[{name:'A definir',qualification:'',document:''}],
   others:[...theirs.map(toParty),...mainParties(c.outros).map(toParty)],
   area,degree,court:c.orgao,forum:c.jurisdicao,action:c.classe,link:c.endereco,distribution:c.autuacao,claimValue:canSeeValues?value:'',
   notes,responsible,lastMovement,created:today,connection:'Não vinculado'};
 }
 const have=new Set((existing?.entries||[]).map(e=>e.date+'|'+norm(e.title)));
 const seen=new Set<string>();let skippedEntries=0;
 const entries:PlannedEntry[]=[];
 for(const m of [...c.movimentos].sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora))){
  const title=movementTitle(m,side),k=m.data+'|'+norm(title);
  if(have.has(k)||seen.has(k)){skippedEntries++;continue}
  seen.add(k);
  const main=isMainMovement(m);
  entries.push({key:k,main,selected:main,entry:{...blankEntry('Histórico'),id:uid(),title,date:m.data,status:'Concluído',notes:m.documentos.length?'Documentos: '+m.documentos.join('; '):''}});
 }
 const related=record.id;
 const mine=activities.filter(a=>a.related===related);
 const planned:PlannedActivity[]=[];let skippedActivities=0;
 const deadlineKeys=new Set<string>();
 const clientNames=new Set(ours.map(p=>norm(p.nome)));
 for(const e of c.expedientes){
  if(e.fechado||!e.limite||e.limite<today)continue;
  const k='prazo|'+norm(e.ato)+'|'+e.limite;
  if(deadlineKeys.has(k))continue;deadlineKeys.add(k);
  const final='Final '+ddmm(e.limite);
  if(mine.some(a=>a.kind==='Prazo'&&a.title.includes(final))){skippedActivities++;continue}
  const date=addDays(e.limite,-10)<today?today:addDays(e.limite,-10);
  const forClient=!clientNames.size||clientNames.has(norm(e.destinatario))||c.expedientes.some(x=>x.ato===e.ato&&x.limite===e.limite&&clientNames.has(norm(x.destinatario)));
  planned.push({key:k,selected:forClient,reason:forClient?'':'Destinatário não é o cliente',activity:{...blankActivity('Prazo'),id:uid(),
   title:(suggestTask(e,c,side)+' - '+final).slice(0,300),
   date,endDate:date,related,responsible,priority:'Alta',status:'A fazer',
   notes:['Prazo final real: '+br(e.limite)+'.',e.prazo&&'Prazo: '+e.prazo,e.destinatario&&'Destinatário: '+titleName(e.destinatario),e.ciencia,'Capturado do PJe em '+br(today)+'. Confira o ato antes de concluir.'].filter(Boolean).join('\n')}});
 }
 for(const h of c.audiencias){
  if(h.data<today||/cancel|redesign|n[aã]o realizada|realizada/i.test(h.situacao)&&!/designada|marcada/i.test(h.situacao))continue;
  const k='aud|'+h.data+'|'+h.hora;
  if(mine.some(a=>a.kind==='Evento'&&a.eventType==='Audiência'&&a.date===h.data)){skippedActivities++;continue}
  const start=h.hora||'09:00',[hh,mm]=start.split(':').map(Number),end=String(Math.min(23,hh+1)).padStart(2,'0')+':'+String(mm).padStart(2,'0');
  planned.push({key:k,selected:true,reason:'',activity:{...blankActivity('Evento'),id:uid(),eventType:'Audiência',
   title:('Audiência'+(h.tipo?' de '+h.tipo.toLowerCase():'')+' - '+(record.title||c.numero)).slice(0,300),
   date:h.data,endDate:h.data,startTime:start,endTime:end,related,responsible,priority:'Alta',status:'A fazer',
   place:h.sala||c.orgao,modality:h.virtual?'Virtual':'Presencial',
   notes:[h.situacao&&'Situação no PJe: '+h.situacao,'Processo '+c.numero,'Capturado do PJe em '+br(today)+'.'].filter(Boolean).join('\n')}});
 }
 return {capture:c,existing,record,fieldsFilled,entries,activities:planned,folderSuggestion:existing?existing.folderId:suggestFolder(c,folders,side),skipped:{entries:skippedEntries,activities:skippedActivities}};
}

// Resultado final, só com o que ficou marcado na revisão.
export function applyPlan(plan:CapturePlan,folderId:string,cases:CaseRecord[],activities:Activity[]):{cases:CaseRecord[];activities:Activity[]}{
 const added=plan.entries.filter(e=>e.selected).map(e=>e.entry);
 let nextCases:CaseRecord[];
 if(plan.existing){
  // Parte da ficha atual (não da cópia da revisão) e só completa campos vazios.
  nextCases=cases.map(c=>{
   if(c.id!==plan.record.id)return c;
   const next=structuredClone(c);
   for(const {key} of plan.fieldsFilled){const v=plan.record[key];if(key==='lastMovement'?v>next.lastMovement:!next[key])next[key]=v;}
   const have=new Set(next.entries.map(e=>e.date+'|'+norm(e.title)));
   next.entries=[...next.entries,...added.filter(e=>!have.has(e.date+'|'+norm(e.title)))];
   return next;
  });
 }else nextCases=[...cases,{...structuredClone(plan.record),folderId,entries:added}];
 const ids=new Set(activities.map(a=>a.id));
 const nextActivities=[...activities,...plan.activities.filter(a=>a.selected&&!ids.has(a.activity.id)).map(a=>a.activity)];
 return {cases:nextCases,activities:nextActivities};
}
