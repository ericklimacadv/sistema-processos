import {useMemo,useState} from 'react';
import type {CaseRecord,FolderRecord} from './cases';
import type {Activity} from './records';
import {applyPlan,br,planCapture,type Capture} from './pjeCapture';

type Props={capture:Capture;officeName:string;cases:CaseRecord[];activities:Activity[];folders:FolderRecord[];responsible:string;canSeeValues:boolean;canCreate:boolean;
 onSave:(apply:(cases:CaseRecord[],activities:Activity[])=>{cases:CaseRecord[];activities:Activity[]})=>void;onDiscard:()=>void;onLater:()=>void;onSwitchOffice?:()=>void};

// Revisão da captura do PJe: nada é gravado antes da confirmação.
export default function PjeCaptureReview({capture,officeName,cases,activities,folders,responsible,canSeeValues,canCreate,onSave,onDiscard,onLater,onSwitchOffice}:Props){
 const initial=useMemo(()=>planCapture(capture,cases,activities,folders,responsible,canSeeValues),[capture]);// eslint-disable-line react-hooks/exhaustive-deps
 const [plan,setPlan]=useState(initial),[folderId,setFolderId]=useState(initial.folderSuggestion),[showAll,setShowAll]=useState(false),[confirmed,setConfirmed]=useState(false);
 const toggleEntry=(key:string)=>setPlan(p=>({...p,entries:p.entries.map(e=>e.key===key?{...e,selected:!e.selected}:e)}));
 const editEntry=(key:string,title:string)=>setPlan(p=>({...p,entries:p.entries.map(e=>e.key===key?{...e,entry:{...e.entry,title}}:e)}));
 const toggleActivity=(key:string)=>setPlan(p=>({...p,activities:p.activities.map(a=>a.key===key?{...a,selected:!a.selected}:a)}));
 const editActivity=(key:string,field:'title'|'date',value:string)=>setPlan(p=>({...p,activities:p.activities.map(a=>a.key===key?{...a,activity:{...a.activity,[field]:value,...(field==='date'?{endDate:value}:{})}}:a)}));
 const setTitle=(title:string)=>setPlan(p=>({...p,record:{...p.record,title}}));
 const entries=showAll?plan.entries:plan.entries.filter(e=>e.main||e.selected);
 const chosenEntries=plan.entries.filter(e=>e.selected).length,chosenActs=plan.activities.filter(a=>a.selected).length;
 const blocked=!canCreate;
 const nothing=plan.existing&&!chosenEntries&&!chosenActs&&!plan.fieldsFilled.length;
 const invalid=!plan.record.title.trim()||plan.activities.some(a=>a.selected&&(!a.activity.title.trim()||!a.activity.date));
 return <div className="modal-bg"><section className="modal pje-capture" role="dialog" aria-modal="true" aria-label="Importar processo do PJe">
  <div className="modal-head"><div><p className="eyebrow">CAPTURA DO PJE · {[capture.tribunal,capture.grau].filter(Boolean).join(' ')}</p><h2>{plan.existing?'Atualizar processo':'Cadastrar processo'}</h2></div><button onClick={onLater}>Fechar</button></div>
  <p className="pje-office">Escritório: <strong>{officeName}</strong>{onSwitchOffice&&<> · <button className="link-btn" onClick={onSwitchOffice}>trocar escritório</button></>}</p>
  {capture.avisos.length>0&&<div className="demo-badge" role="status">{capture.avisos.map((a,i)=><div key={i}>{a}</div>)}</div>}
  {blocked&&<p className="error" role="alert">Seu perfil não permite cadastrar ou alterar dados de processos neste escritório.</p>}
  <div className="pje-summary">
   <div><small>Número</small><strong>{capture.numero}</strong></div>
   <div><small>Classe</small><span>{capture.classe||'—'}</span></div>
   <div><small>Órgão</small><span>{capture.orgao||'—'}</span></div>
   <div><small>Autuação</small><span>{br(capture.autuacao)||'—'}</span></div>
  </div>
  {plan.existing?<p>Processo já cadastrado: <strong>{plan.existing.title}</strong>. Nada existente será apagado ou substituído; só entram os itens marcados abaixo{plan.fieldsFilled.length?<> e os campos vazios: {plan.fieldsFilled.map(f=>f.label).join(', ')}</>:null}.</p>
  :<div className="form-grid">
   <label className="full">Título<input value={plan.record.title} onChange={e=>setTitle(e.target.value)}/></label>
   <label>Clientes<span className="pje-muted">{plan.record.parties.map(p=>p.name+(p.qualification?' ('+p.qualification+')':'')).join('; ')}</span></label>
   <label>Envolvidos<span className="pje-muted">{plan.record.others.map(p=>p.name+(p.qualification?' ('+p.qualification+')':'')).join('; ')||'—'}</span></label>
   <label>Pasta<select value={folderId} onChange={e=>setFolderId(e.target.value)}><option value="">Sem pasta</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
   <label>Área · Instância<span className="pje-muted">{plan.record.area} · {plan.record.degree}</span></label>
  </div>}
  <h3 className="pje-section">Histórico <small>{chosenEntries} de {plan.entries.length} marcados{plan.skipped.entries?' · '+plan.skipped.entries+' já existiam':''}</small></h3>
  <p className="pje-muted">Marcamos os atos principais. Edite o texto para deixar no resumo que vai para o cliente.</p>
  <div className="pje-list">{entries.length?entries.map(e=><div className="pje-item" key={e.key}><input type="checkbox" aria-label="Incluir no histórico" checked={e.selected} onChange={()=>toggleEntry(e.key)}/><span className="pje-date">{br(e.entry.date)}</span><input className="pje-text" value={e.entry.title} disabled={!e.selected} onChange={ev=>editEntry(e.key,ev.target.value)}/></div>):<p className="pje-muted">Nenhuma movimentação nova.</p>}</div>
  {plan.entries.some(e=>!e.main&&!e.selected)&&<button className="link-btn" onClick={()=>setShowAll(!showAll)}>{showAll?'Mostrar só os atos principais':'Mostrar todas as movimentações ('+plan.entries.length+')'}</button>}
  <h3 className="pje-section">Agenda <small>{chosenActs} de {plan.activities.length} marcados{plan.skipped.activities?' · '+plan.skipped.activities+' já agendados':''}</small></h3>
  <p className="pje-muted">Prazos entram 10 dias antes do fim, com o prazo final real no título. Ajuste o que fazer antes de confirmar.</p>
  <div className="pje-list">{plan.activities.length?plan.activities.map(a=><div className="pje-item" key={a.key}><input type="checkbox" aria-label="Incluir na agenda" checked={a.selected} onChange={()=>toggleActivity(a.key)}/><span className="type-pill">{a.activity.kind==='Prazo'?'Prazo':'Audiência'}</span><input type="date" className="pje-date-input" value={a.activity.date} disabled={!a.selected} onChange={ev=>editActivity(a.key,'date',ev.target.value)}/>{a.activity.kind==='Evento'&&<span className="pje-muted">{a.activity.startTime}</span>}<input className="pje-text" value={a.activity.title} disabled={!a.selected} onChange={ev=>editActivity(a.key,'title',ev.target.value)}/>{a.reason&&<small className="pje-muted">{a.reason}</small>}</div>):<p className="pje-muted">Nenhum prazo aberto ou audiência futura encontrados.</p>}</div>
  <label className="checkbox-label"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Conferi os dados e confirmo a gravação neste escritório.</label>
  <div className="modal-actions"><button className="secondary-btn" onClick={()=>{if(confirm('Descartar esta captura? Nada será gravado.'))onDiscard()}}>Descartar captura</button><button className="primary" disabled={!confirmed||blocked||!!nothing||invalid} onClick={()=>onSave((c,a)=>applyPlan(plan,folderId,c,a))}>{plan.existing?'Atualizar processo':'Cadastrar processo'}</button></div>
 </section></div>;
}
