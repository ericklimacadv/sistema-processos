import {useMemo,useState} from 'react';
import {Search,Plus,Pencil,Trash2,X,Check,Ban,ArrowLeft,ChevronRight,FileText,CalendarPlus,ListChecks,Clock,History,FolderPlus,ExternalLink} from 'lucide-react';
import {blankActivity,localDate,type Activity,type Module,type RecordItem} from './records';
import {blankCase,blankEntry,emptyParty,type CaseRecord} from './cases';
import {viewPublication,findCase,br,suggestsDeadline,deadlineTitle,deadlineSchedule,STATUS_VALUE,type PublicationView} from './djen';

type Props={module:Module;onRows:(rows:RecordItem[])=>void;cases:CaseRecord[];setCases:(c:CaseRecord[])=>void;activities:Activity[];setActivities:(a:Activity[])=>void;responsible:string;canEditCases:boolean;onOpenCase:(id:string)=>void;onNewCase:(draft:CaseRecord)=>void};
type Treat={kind:'Prazo'|'Tarefa'|'Evento'|'Histórico';title:string;date:string;final:string;startTime:string;eventType:string;notes:string};
const FILTERS=[['A revisar','Não tratadas'],['Revisada','Tratadas'],['Arquivada','Descartadas'],['','Todas']] as const;
const statusClass=(s:string)=>s==='Revisada'?'pub-badge done':s==='Arquivada'?'pub-badge discarded':'pub-badge pending';

// Tela de Publicações no estilo de caixa de entrada: cada publicação é tratada e fica ligada ao processo.
export default function Publications({module,onRows,cases,setCases,activities,setActivities,responsible,canEditCases,onOpenCase,onNewCase}:Props){
 const today=localDate();
 const [query,setQuery]=useState(''),[status,setStatus]=useState<string>('A revisar'),[court,setCourt]=useState(''),[openId,setOpenId]=useState(''),[draft,setDraft]=useState<RecordItem|null>(null),[removing,setRemoving]=useState<RecordItem|null>(null),[treat,setTreat]=useState<Treat|null>(null),[notice,setNotice]=useState('');
 const views=useMemo(()=>module.rows.map(r=>({row:r,v:viewPublication(r)})),[module.rows]);
 const courts=[...new Set(views.map(x=>x.v.tribunal).filter(Boolean))].sort();
 const q=query.toLocaleLowerCase('pt-BR');
 const shown=views.filter(({row,v})=>(!status||v.status===status)&&(!court||v.tribunal===court)&&(!q||row.values.join(' ').toLocaleLowerCase('pt-BR').includes(q))).sort((a,b)=>b.v.data.localeCompare(a.v.data));
 const count=(s:string,day?:string)=>views.filter(x=>x.v.status===s&&(!day||x.v.data===day)).length;
 const setStatusOf=(id:string,value:string)=>onRows(module.rows.map(r=>r.id===id?{...r,values:r.values.map((x,i)=>i===2?value:x)}:r));
 const linkedCase=(v:PublicationView)=>findCase(v.number,cases) as CaseRecord|undefined;
 const open=views.find(x=>x.row.id===openId);

 function newCaseFrom(v:PublicationView){
  const c=blankCase();
  const ativo=v.destinatarios.filter(d=>d.polo==='polo ativo').map(d=>d.nome),passivo=v.destinatarios.filter(d=>d.polo==='polo passivo').map(d=>d.nome);
  onNewCase({...c,number:v.number,court:v.orgao,title:ativo.length||passivo.length?`${ativo[0]||'?'} x ${passivo[0]||'?'}`:v.number,
   area:/^TRT/i.test(v.tribunal)?'Trabalhista':c.area,parties:[emptyParty()],others:v.destinatarios.map(d=>({name:d.nome,qualification:d.polo,document:''})),
   notes:`Cadastrado a partir da publicação ${v.djen?'do DJEN ':''}de ${br(v.data)}${v.tribunal?' ('+v.tribunal+')':''}.`,responsible});
 }
 function startTreat(kind:Treat['kind'],v:PublicationView){
  const summary=v.texto.replace(/\s+/g,' ').slice(0,280);
  setTreat({kind,title:kind==='Histórico'?`${v.tipo||'Publicação'} de ${br(v.data)}: ${summary.slice(0,160)}`:kind==='Evento'?'Audiência':'',date:kind==='Tarefa'?'':today,final:'',startTime:'09:00',eventType:'Audiência',notes:`Publicação ${v.djen?'DJEN ':''}de ${br(v.data)}${v.number?' · processo '+v.number:''}\n${summary}`});
 }
 function saveTreat(e:React.FormEvent,v:PublicationView){
  e.preventDefault();if(!treat)return;const c=linkedCase(v);
  if(treat.kind==='Histórico'){
   if(!c)return;
   setCases(cases.map(x=>x.id===c.id?{...x,entries:[{...blankEntry('Histórico'),id:crypto.randomUUID(),title:treat.title.trim(),date:v.data||today,notes:treat.notes}, ...x.entries]}:x));
  }else{
   const base=blankActivity(treat.kind);
   const title=treat.kind==='Prazo'&&treat.final?deadlineTitle(treat.title,treat.final):treat.title.trim();
   const date=treat.kind==='Prazo'&&treat.final?deadlineSchedule(treat.final,today):treat.date;
   const a:Activity={...base,id:crypto.randomUUID(),title,date,endDate:date||base.endDate,related:c?.id||'',responsible,notes:treat.notes,priority:treat.kind==='Prazo'?'Alta':base.priority,
    ...(treat.kind==='Evento'?{eventType:treat.eventType,startTime:treat.startTime,endTime:treat.startTime>'22:59'?treat.startTime:String(Number(treat.startTime.slice(0,2))+1).padStart(2,'0')+treat.startTime.slice(2)}:{})};
   setActivities([...activities,a]);
  }
  setNotice(`${treat.kind==='Histórico'?'Histórico incluído no processo':treat.kind+' incluíd'+(treat.kind==='Evento'?'o':'a')+(treat.kind==='Tarefa'?' nas Tarefas':' na Agenda')}${c&&treat.kind!=='Histórico'?', vinculad'+(treat.kind==='Evento'?'o':'a')+' ao processo':''}. Marque a publicação como tratada quando terminar.`);
  setTreat(null);
 }

 const form=draft&&<div className="modal-bg"><section className="modal" role="dialog" aria-modal="true" aria-label="Formulário de registro"><div className="modal-head"><h2>{draft.id?'Editar':'Nova'} publicação</h2><button aria-label="Fechar" onClick={()=>setDraft(null)}><X/></button></div><form onSubmit={e=>{e.preventDefault();const item={...draft,id:draft.id||crypto.randomUUID()};onRows(draft.id?module.rows.map(r=>r.id===item.id?item:r):[...module.rows,item]);setDraft(null)}}><div className="form-grid">{module.fields.map((f,i)=>{const set=(value:string)=>setDraft({...draft,values:draft.values.map((x,j)=>j===i?value:x)});return <label key={f.name} className={f.type==='textarea'?'full':''}>{f.name}{!f.optional?' *':''}{f.type==='select'?<select value={draft.values[i]} onChange={e=>set(e.target.value)} required={!f.optional}>{f.options?.map(o=><option key={o} value={o}>{f.name==='Situação'?(o==='A revisar'?'Não tratada':o==='Revisada'?'Tratada':'Descartada'):o}</option>)}</select>:f.type==='textarea'?<textarea value={draft.values[i]} onChange={e=>set(e.target.value)}/>:<input type={f.type||'text'} required={!f.optional} value={draft.values[i]} onChange={e=>set(e.target.value)}/>}</label>})}</div><div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setDraft(null)}>Cancelar</button><button className="primary">Salvar</button></div></form></section></div>;
 const confirm=removing&&<div className="modal-bg"><section className="modal small" role="alertdialog" aria-modal="true"><h2>Excluir publicação?</h2><p>{removing.values[0]}</p><p className="fine">Para só tirar da lista, prefira “Descartar”.</p><div className="modal-actions"><button className="secondary-btn" onClick={()=>setRemoving(null)}>Cancelar</button><button className="delete-btn" onClick={()=>{onRows(module.rows.filter(r=>r.id!==removing.id));setRemoving(null);setOpenId('')}}>Excluir</button></div></section></div>;

 if(open){
  const {row,v}=open,c=linkedCase(v),hint=suggestsDeadline(v.texto);
  return <><div className="heading"><div><button className="back-link" onClick={()=>{setOpenId('');setTreat(null);setNotice('')}}><ArrowLeft size={16}/> Voltar às publicações</button><p className="eyebrow">PUBLICAÇÃO</p><h1>{v.tipo||'Publicação'} {v.number&&<small className="pub-number">{v.number}</small>}</h1><p><span className={statusClass(v.status)}>{v.label}</span></p></div>
   <div className="pub-head-actions">{v.status!==STATUS_VALUE.discarded&&<button className="secondary-btn pub-discard" onClick={()=>{setStatusOf(row.id,STATUS_VALUE.discarded);setOpenId('')}}><Ban size={15}/> Descartar</button>}{v.status!==STATUS_VALUE.done?<button className="primary" onClick={()=>{setStatusOf(row.id,STATUS_VALUE.done);setOpenId('')}}><Check size={16}/> Concluir tratamento</button>:<button className="secondary-btn" onClick={()=>setStatusOf(row.id,STATUS_VALUE.pending)}>Reabrir</button>}</div></div>
   <div className="pub-detail">
    <article className="panel pub-text">
     <dl className="pub-meta"><div><dt>Diário</dt><dd>{v.djen?'DJEN':'Manual'}{v.tribunal?' · '+v.tribunal:''}</dd></div><div><dt>Órgão</dt><dd>{v.orgao||'—'}</dd></div><div><dt>Divulgado em</dt><dd>{br(v.data)||'—'}</dd></div>{v.publicado&&<div><dt>Publicado em</dt><dd>{br(v.publicado)}</dd></div>}</dl>
     <div className="pub-teor">{v.teor||'Sem teor.'}</div>
     <div className="actions" style={{marginTop:14}}><button onClick={()=>setDraft({id:row.id,values:[...row.values]})}><Pencil size={15}/> Editar</button><button className="danger" onClick={()=>setRemoving(row)}><Trash2 size={15}/> Excluir</button>{v.link&&<a className="pub-link" href={v.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> Abrir no tribunal</a>}</div>
    </article>
    <aside className="pub-side">
     <article className="panel"><h2 className="pub-side-title">Processo</h2>
      {c?<><button className="case-open" onClick={()=>onOpenCase(c.id)}>{c.title}<ChevronRight size={14}/></button>
       <dl className="pub-case"><div><dt>Processo</dt><dd>{c.number||'—'}</dd></div><div><dt>Cliente</dt><dd>{c.parties.map(p=>p.name).filter(Boolean).join(', ')||'—'}</dd></div><div><dt>Situação</dt><dd>{c.status} · {c.degree}</dd></div><div><dt>Responsável</dt><dd>{c.responsible}</dd></div>{c.action&&<div><dt>Ação</dt><dd>{c.action}</dd></div>}{c.court&&<div><dt>Órgão</dt><dd>{c.court}</dd></div>}</dl>
       <p className="fine">{activities.filter(a=>a.related===c.id&&a.status!=='Concluída').length} atividade(s) pendente(s) neste processo.</p></>
      :<><p className="fine" style={{marginTop:0}}>{v.number?`O processo ${v.number} ainda não está cadastrado.`:'Publicação sem número de processo.'}</p>{v.number&&canEditCases&&<button className="primary" onClick={()=>newCaseFrom(v)}><FolderPlus size={16}/> Cadastrar processo</button>}</>}
     </article>
     <article className="panel"><h2 className="pub-side-title">Tratamentos</h2>
      {hint&&<p className="pub-hint">O texto parece conter um prazo. Confira e, se for o caso, adicione o prazo.</p>}
      <div className="pub-treat-buttons">
       <button className="secondary-btn" onClick={()=>startTreat('Prazo',v)}><Clock size={15}/> Adicionar prazo</button>
       <button className="secondary-btn" onClick={()=>startTreat('Tarefa',v)}><ListChecks size={15}/> Adicionar tarefa</button>
       <button className="secondary-btn" onClick={()=>startTreat('Evento',v)}><CalendarPlus size={15}/> Adicionar evento</button>
       <button className="secondary-btn" disabled={!c||!canEditCases} title={!c?'Cadastre o processo primeiro':undefined} onClick={()=>startTreat('Histórico',v)}><History size={15}/> Adicionar histórico</button>
      </div>
      {notice&&<p className="fine" role="status">{notice}</p>}
      {treat&&<form className="pub-treat-form" onSubmit={e=>saveTreat(e,v)}>
       <label>{treat.kind==='Prazo'?'O que fazer *':treat.kind==='Histórico'?'Resumo do ato *':'Título *'}<input required value={treat.title} onChange={e=>setTreat({...treat,title:e.target.value})} placeholder={treat.kind==='Prazo'?'Ex.: Contrarrazões ao Recurso Inominado':''}/></label>
       {treat.kind==='Prazo'&&<label>Prazo final *<input type="date" required value={treat.final} onChange={e=>setTreat({...treat,final:e.target.value})}/></label>}
       {treat.kind==='Prazo'&&treat.final&&<p className="fine">Vai para a Agenda em {br(deadlineSchedule(treat.final,today))} como “{deadlineTitle(treat.title||'…',treat.final)}”.</p>}
       {(treat.kind==='Tarefa'||treat.kind==='Evento')&&<label>Data{treat.kind==='Evento'?' *':''}<input type="date" required={treat.kind==='Evento'} value={treat.date} onChange={e=>setTreat({...treat,date:e.target.value})}/></label>}
       {treat.kind==='Evento'&&<><label>Horário<input type="time" value={treat.startTime} onChange={e=>setTreat({...treat,startTime:e.target.value})}/></label><label>Tipo<select value={treat.eventType} onChange={e=>setTreat({...treat,eventType:e.target.value})}>{['Audiência','Reunião','Perícia','Sessão de julgamento','Outro'].map(o=><option key={o}>{o}</option>)}</select></label></>}
       <label>Observações<textarea value={treat.notes} onChange={e=>setTreat({...treat,notes:e.target.value})}/></label>
       {!c&&treat.kind!=='Histórico'&&<p className="fine">Sem processo cadastrado: o compromisso fica sem vínculo.</p>}
       <div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setTreat(null)}>Cancelar</button><button className="primary">Salvar</button></div>
      </form>}
     </article>
    </aside>
   </div>{form}{confirm}</>;
 }

 return <><div className="heading"><div><p className="eyebrow">GESTÃO JURÍDICA</p><h1>Publicações</h1><p>{module.description}</p></div><button className="primary" onClick={()=>setDraft({id:'',values:module.fields.map(f=>f.options?.[0]||'')})}><Plus size={18}/> Novo registro</button></div>
  <div className="pub-counters">
   <button className={status==='A revisar'?'active':''} onClick={()=>setStatus('A revisar')}><strong>{count('A revisar',today)}</strong><span>Não tratadas de hoje</span></button>
   <button className={status==='A revisar'?'active':''} onClick={()=>setStatus('A revisar')}><strong className="pending">{count('A revisar')}</strong><span>Não tratadas</span></button>
   <button className={status==='Revisada'?'active':''} onClick={()=>setStatus('Revisada')}><strong className="done">{count('Revisada')}</strong><span>Tratadas</span></button>
   <button className={status==='Arquivada'?'active':''} onClick={()=>setStatus('Arquivada')}><strong className="discarded">{count('Arquivada')}</strong><span>Descartadas</span></button>
  </div>
  <article className="panel">
   <div className="pub-filters"><label className="search"><Search size={18}/><input aria-label="Pesquisar publicações" placeholder="Digite o processo ou termo pesquisado" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <select aria-label="Situação" value={status} onChange={e=>setStatus(e.target.value)}>{FILTERS.map(([v,l])=><option key={l} value={v}>{l}</option>)}</select>
    {courts.length>0&&<select aria-label="Tribunal" value={court} onChange={e=>setCourt(e.target.value)}><option value="">Todos os tribunais</option>{courts.map(c=><option key={c}>{c}</option>)}</select>}
   </div>
   <p className="fine">Mostrando {shown.length} publicação(ões)</p>
   <div className="pub-list">{shown.map(({row,v})=>{const c=linkedCase(v);return <div className="pub-item" key={row.id}>
    <div className="pub-date"><strong>{br(v.data)||'—'}</strong>{v.publicado&&<small>Publicado em {br(v.publicado)}</small>}</div>
    <div className="pub-main">
     <div className="pub-line"><FileText size={15}/><b>{v.number||row.values[0]}</b>{v.tipo&&<span className="fine">· {v.tipo}</span>}</div>
     {c?<button className="case-open" onClick={()=>onOpenCase(c.id)}>{c.title}<ChevronRight size={14}/></button>:v.number?<span className="pub-unlinked">Processo não cadastrado{canEditCases&&<> · <button className="pub-inline" onClick={()=>newCaseFrom(v)}>Cadastrar processo</button></>}</span>:null}
     <small className="pub-court">{[v.djen?'DJEN':'',v.tribunal,v.orgao].filter(Boolean).join(' · ')}</small>
     <p className="pub-preview">{v.texto.replace(/\s+/g,' ').slice(0,240)||'—'}</p>
    </div>
    <div className="pub-side-col"><span className={statusClass(v.status)}>{v.label}</span>
     <div className="actions">
      {v.status!==STATUS_VALUE.done&&<button title="Concluir tratamento" onClick={()=>setStatusOf(row.id,STATUS_VALUE.done)}><Check size={15}/> Concluir</button>}
      {v.status===STATUS_VALUE.pending&&<button title="Descartar" onClick={()=>setStatusOf(row.id,STATUS_VALUE.discarded)}><Ban size={15}/> Descartar</button>}
      {v.status!==STATUS_VALUE.pending&&<button title="Voltar para não tratada" onClick={()=>setStatusOf(row.id,STATUS_VALUE.pending)}>Reabrir</button>}
     </div>
     <button className="primary pub-open" onClick={()=>{setOpenId(row.id);setTreat(null);setNotice('')}}>Tratar publicação</button>
    </div>
   </div>})}{!shown.length&&<div className="empty">Nenhuma publicação encontrada.</div>}</div>
  </article>{form}{confirm}</>;
}
