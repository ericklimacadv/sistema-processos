import type {Workspace} from './tenants.ts';
import type {CaseRecord} from './cases.ts';
// full_view: visão integral dos processos do escritório da sessão (sem administrar sigilo).
export type CaseActor={id:string;global_admin:number;financial_access:number;full_view?:number};
export function canSeeCase(c:CaseRecord,actor:CaseActor){return !!actor.global_admin||!!actor.full_view||c.access==='Público'||(c.access==='Envolvidos'&&(c.allowedUsers??[]).includes(actor.id));}
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const digits=(s:string)=>s.replace(/\D/g,'');
function scope(w:Workspace,actor:CaseActor){
 const hidden=w.cases.filter(c=>!canSeeCase(c,actor)),shown=w.cases.filter(c=>canSeeCase(c,actor));
 const ids=new Set(hidden.map(c=>c.id));
 const folderIds=new Set(hidden.map(c=>c.folderId).filter(id=>id&&!shown.some(c=>c.folderId===id)));
 const folders=w.folders.filter(f=>folderIds.has(f.id));
 const refs=hidden.flatMap(c=>[c.id,c.title,c.number]).concat(folders.flatMap(f=>[f.id,f.number])).map(norm).filter(Boolean);
 const linked=(v:string)=>refs.some(ref=>norm(v)===ref||(ref.length>=5&&norm(v).includes(ref)));
 const parties=(cases:CaseRecord[])=>cases.flatMap(c=>[...c.parties,...c.others]);
 const privateParties=parties(hidden).concat(folders.map(f=>({name:f.name,document:f.document,qualification:''})));
 const publicParties=parties(shown).concat(w.folders.filter(f=>!folderIds.has(f.id)).map(f=>({name:f.name,document:f.document,qualification:''})));
 const matches=(v:string,p:{name:string;document:string})=>(!!norm(p.name)&&norm(v)===norm(p.name))||(digits(p.document).length>=11&&digits(v)===digits(p.document));
 const privateIdentity=(v:string)=>privateParties.some(p=>matches(v,p))&&!publicParties.some(p=>matches(v,p));
 const activity=(a:Workspace['activities'][number])=>[a.related,a.title,a.notes].some(linked)||privateIdentity(a.related);
 const row=(r:{values:string[]})=>r.values.some(v=>linked(v)||privateIdentity(v));
 return {hidden,ids,folderIds,folders,activity,row};
}
export function visibleWorkspace(w:Workspace,actor:CaseActor):Workspace{
 if(actor.global_admin||actor.full_view)return structuredClone(w);
 const copy=structuredClone(w),s=scope(copy,actor);
 copy.cases=copy.cases.filter(c=>!s.ids.has(c.id));
 copy.folders=copy.folders.filter(f=>!s.folderIds.has(f.id));
 copy.activities=copy.activities.filter(a=>!s.activity(a));
 for(const m of Object.values(copy.modules))m.rows=m.rows.filter(r=>!s.row(r));
 return copy;
}
export function mergeCaseAccess(next:Workspace,old:Workspace,actor:CaseActor):Workspace|null{
 if(actor.global_admin)return next;
 const s=scope(old,actor);
 if(next.cases.some(c=>s.ids.has(c.id)||s.folderIds.has(c.folderId))||next.folders.some(f=>s.folderIds.has(f.id)))return null;
 for(const c of next.cases){
 const previous=old.cases.find(p=>p.id===c.id);
 if(previous){if(c.access!==previous.access||JSON.stringify(c.allowedUsers??[])!==JSON.stringify(previous.allowedUsers??[]))return null;}
 else if(c.access!=='Público'||(c.allowedUsers??[]).length)return null;
 }
 const hiddenActivities=old.activities.filter(s.activity);
 if(next.activities.some(a=>s.activity(a)||hiddenActivities.some(b=>b.id===a.id)))return null;
 for(const [name,m] of Object.entries(old.modules)){
 const hiddenRows=m.rows.filter(s.row);
 if(next.modules[name].rows.some(r=>hiddenRows.some(h=>h.id===r.id)||s.row(r)))return null;
 next.modules[name].rows.push(...hiddenRows);
 }
 next.cases.push(...s.hidden);next.folders.push(...s.folders);next.activities.push(...hiddenActivities);
 return next;
}
