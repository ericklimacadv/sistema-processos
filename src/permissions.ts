import type {Workspace} from './tenants.ts';
import type {CaseEntry} from './cases.ts';
export const financialEntry=(e:CaseEntry)=>['Honorários','Despesas','Valores','Timesheet'].includes(e.kind)||['Pago','Recebido','Faturado','A pagar','A receber'].includes(e.status);
const moneyFields=['amount','corrected','provision','correctedProvision','minutes'] as const;
export function restrictedWorkspace(w:Workspace):Workspace{
 const copy=structuredClone(w);
 copy.modules.Financeiro.rows=[];
 for(const c of copy.cases){c.claimValue='';c.awardValue='';c.entries=c.entries.filter(e=>!financialEntry(e)).map(e=>({...e,amount:'',corrected:'',provision:'',correctedProvision:'',minutes:''}));}
 return copy;
}
export function mergeRestricted(next:Workspace,old:Workspace):Workspace|null{
 if(next.modules.Financeiro.rows.length||next.cases.some(c=>c.claimValue||c.awardValue||c.entries.some(e=>financialEntry(e)||moneyFields.some(k=>e[k]))))return null;
 // A exclusão de fichas é reservada a quem pode verificar seus dados financeiros.
 if(old.cases.some(c=>!next.cases.some(n=>n.id===c.id)))return null;
 next.modules.Financeiro=old.modules.Financeiro;
 for(const c of next.cases){const previous=old.cases.find(x=>x.id===c.id);if(!previous)continue;
 c.claimValue=previous.claimValue;c.awardValue=previous.awardValue;
 if(previous.entries.some(e=>!financialEntry(e)&&moneyFields.some(k=>e[k])&&!c.entries.some(n=>n.id===e.id)))return null;
 if(c.entries.some(e=>previous.entries.some(p=>financialEntry(p)&&p.id===e.id)))return null;
 c.entries=c.entries.map(e=>{const p=previous.entries.find(x=>x.id===e.id);return p?{...e,...Object.fromEntries(moneyFields.map(k=>[k,p[k]]))}:e;});
 c.entries.push(...previous.entries.filter(financialEntry));
 }
 return next;
}
// Perfil financeiro: nos processos, só lançamentos financeiros e valores podem mudar.
const canon=(v:unknown):string=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon((v as Record<string,unknown>)[k])).join(',')+'}':JSON.stringify(v);
const sameExcept=(a:object,b:object,skip:readonly string[])=>{const strip=(o:object)=>Object.fromEntries(Object.entries(o).filter(([k])=>!skip.includes(k)));return canon(strip(a))===canon(strip(b));};
export function financeOnlyCases(next:Workspace,old:Workspace):boolean{
 if(next.cases.length!==old.cases.length)return false;
 for(const c of next.cases){
 const p=old.cases.find(x=>x.id===c.id);if(!p)return false;
 if(!sameExcept(c,p,['claimValue','awardValue','entries']))return false;
 const legal=c.entries.filter(e=>!financialEntry(e)),before=p.entries.filter(e=>!financialEntry(e));
 if(legal.length!==before.length)return false;
 for(const e of legal){const q=before.find(x=>x.id===e.id);if(!q||!sameExcept(e,q,moneyFields))return false;}
 }
 return true;
}
