import {useEffect,useRef,useState} from 'react';
import {RefreshCw,Plus,X} from 'lucide-react';
import {localDate,type Module,type RecordItem} from './records';
import {fetchDjen} from '../worker/djen';
import {OAB_PREFERENCE,UFS,oabsFromSettings,lastSyncFromSettings,withLastSync,syncRange,windows,mergePublications,parseOabs,type DjenItem,type CaseRef} from './djen';

type Props={api:<T>(path:string)=>Promise<T>;demo:boolean;ready:boolean;settings:RecordItem[];cases:CaseRef[];onModules:(f:(prev:Record<string,Module>)=>Record<string,Module>)=>void};
const setRows=(m:Record<string,Module>,page:string,rows:RecordItem[])=>({...m,[page]:{...m[page],rows}});

// Busca no DJEN (CNJ) as publicações das OABs do escritório e grava na aba Publicações.
export default function DjenPanel({api,demo,ready,settings,cases,onModules}:Props){
 const oabs=oabsFromSettings(settings),last=lastSyncFromSettings(settings);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[adding,setAdding]=useState(false),[numero,setNumero]=useState(''),[uf,setUf]=useState('PB');
 const auto=useRef(false);
 const today=localDate();
 async function sync(){
  if(busy||!oabs.length)return;
  setBusy(true);setError('');setStatus('Consultando o DJEN…');
  const {inicio,fim}=syncRange(last,today);const found:DjenItem[]=[];let truncated=false,viaBrowser=false;
  try{
   for(const o of oabs)for(const w of windows(inicio,fim)){
    setStatus(`Consultando o DJEN: OAB/${o.uf} ${o.numero}, ${w.inicio.split('-').reverse().join('/')} a ${w.fim.split('-').reverse().join('/')}…`);
    let r:{items:DjenItem[];truncated:boolean};
    try{r=await api<{items:DjenItem[];truncated:boolean}>(`djen?oab=${encodeURIComponent(o.numero)}&uf=${o.uf}&inicio=${w.inicio}&fim=${w.fim}`);}
    catch(serverError){
     // O CNJ pode recusar o servidor (fora do Brasil). Tenta direto deste navegador, que está no escritório.
     const st=(serverError as {status?:number}).status;if(st!==502&&st!==504)throw serverError;
     try{r=await fetchDjen({numero:o.numero,uf:o.uf,inicio:w.inicio,fim:w.fim});viaBrowser=true;}
     catch(browserError){throw new Error(`Servidor: ${(serverError as Error).message} Navegador: ${(browserError as Error).message==='Failed to fetch'||(browserError as Error).message?.includes('fetch')?'consulta direta bloqueada pelo navegador ou pelo DJEN.':(browserError as Error).message}`);}
    }
    found.push(...r.items);truncated||=r.truncated;
   }
   let summary:{added:number;linked:number}|null=null;
   onModules(m=>{const r=mergePublications(m['Publicações'].rows,found,cases);summary={added:r.added,linked:r.linked};return setRows(setRows(m,'Publicações',r.rows),'Configurações',withLastSync(m['Configurações'].rows,today));});
   const done=summary as {added:number;linked:number}|null;
   if(!done)throw new Error('O sistema estava salvando outra alteração. Clique em “Buscar no DJEN” novamente.');
   setStatus((done.added?`${done.added} publicação(ões) nova(s) do DJEN, ${done.linked} vinculada(s) a processos cadastrados.`:`Nenhuma publicação nova no DJEN (${inicio.split('-').reverse().join('/')} a ${fim.split('-').reverse().join('/')}).`)+(viaBrowser?' (consulta feita direto do navegador)':'')+(truncated?' Atenção: período com muitas publicações; algumas podem não ter vindo. Faça a busca novamente.':''));
  }catch(e){setStatus('');setError((e as Error).message||'Falha ao consultar o DJEN.');}
  finally{setBusy(false);}
 }
 // Busca automática uma vez por dia, ao abrir a aba.
 useEffect(()=>{if(!demo&&ready&&!auto.current&&oabs.length&&last!==today){auto.current=true;void sync();}},[ready,demo,oabs.length,last,today]);
 function addOab(e:React.FormEvent){
  e.preventDefault();const parsed=parseOabs(numero+'/'+uf);if(!parsed.length){setError('Informe um número de OAB válido.');return;}
  const value=parsed[0].numero+'/'+parsed[0].uf;
  if(!oabs.some(o=>o.numero===parsed[0].numero&&o.uf===parsed[0].uf))onModules(m=>setRows(m,'Configurações',[...m['Configurações'].rows,{id:crypto.randomUUID(),values:[OAB_PREFERENCE,value]}]));
  setNumero('');setAdding(false);setError('');
 }
 return <article className="panel" style={{marginBottom:16}}>
  <div style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'center',justifyContent:'space-between'}}>
   <div><h2 style={{margin:0,fontSize:16}}>Publicações do DJEN</h2>
    <p className="fine" style={{margin:'4px 0 0'}}>{oabs.length?<>OAB monitorada: {oabs.map(o=>`${o.numero}/${o.uf}`).join(', ')}{last?` · última busca em ${last.split('-').reverse().join('/')}`:''}</>:'Cadastre a OAB do escritório para buscar as publicações do Diário de Justiça Eletrônico Nacional.'}</p></div>
   <div style={{display:'flex',gap:8}}>
    <button type="button" className="secondary-btn" onClick={()=>setAdding(!adding)}><Plus size={15}/> OAB</button>
    <button type="button" className="primary" disabled={busy||demo||!oabs.length} onClick={()=>void sync()}><RefreshCw size={16}/> {busy?'Buscando…':'Buscar no DJEN'}</button>
   </div>
  </div>
  {adding&&<form onSubmit={addOab} style={{display:'flex',gap:8,marginTop:12,flexWrap:'wrap',alignItems:'center'}}>
   <input aria-label="Número da OAB" placeholder="Número da OAB" value={numero} onChange={e=>setNumero(e.target.value)} required style={{maxWidth:180}}/>
   <select aria-label="UF da OAB" value={uf} onChange={e=>setUf(e.target.value)}>{UFS.map(x=><option key={x}>{x}</option>)}</select>
   <button className="primary">Adicionar</button><button type="button" aria-label="Cancelar" className="secondary-btn" onClick={()=>setAdding(false)}><X size={15}/></button>
   <span className="fine">Para remover, apague a linha “{OAB_PREFERENCE}” em Configurações.</span>
  </form>}
  {demo&&<p className="fine">A consulta ao DJEN não está disponível na demonstração.</p>}
  {status&&<p className="fine" role="status">{status}</p>}
  {error&&<p className="fine" role="alert" style={{color:'#a33'}}>{error}</p>}
 </article>;
}
