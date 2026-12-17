import {emptyWorkspace,type Workspace} from '../src/tenants.ts';
import {blankCase,blankEntry,validateCase} from '../src/cases.ts';
import {blankActivity,validateActivity} from '../src/records.ts';
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const str=(v:unknown)=>typeof v==='string'&&v.length<=20000;
const arr=(v:unknown):v is unknown[]=>Array.isArray(v)&&v.length<=10000;
function shape(v:unknown,example:Record<string,unknown>):boolean {
 return object(v)&&Object.keys(v).length===Object.keys(example).length&&Object.entries(example).every(([k,x])=>Array.isArray(x)?arr(v[k]):typeof x==='boolean'?typeof v[k]==='boolean':str(v[k]));
}
function unique(v:unknown[]):boolean {return v.every(x=>object(x)&&typeof x.id==='string'&&x.id.length>0)&&new Set(v.map(x=>(x as {id:string}).id)).size===v.length;}
export function validateWorkspace(v:unknown):Workspace|null {
 if(!object(v)||Object.keys(v).length!==5||!arr(v.cases)||!arr(v.activities)||!arr(v.folders)||!arr(v.tags)||!object(v.modules))return null;
 const w=v as unknown as Workspace, base=emptyWorkspace();
 if(![w.cases,w.activities,w.folders,w.tags].every(unique))return null;
 if(!w.folders.every(x=>shape(x,{id:'',name:'',document:'',number:'',type:''}))||!w.tags.every(x=>shape(x,{id:'',name:'',color:''})&&/^#[0-9a-f]{6}$/i.test(x.color)))return null;
 for(const c of w.cases){if(object(c)&&!Object.hasOwn(c,'allowedUsers'))c.allowedUsers=[];}
 if(!w.cases.every(c=>shape(c,blankCase())&&['Público','Privado','Envolvidos'].includes(c.access)&&Array.isArray(c.allowedUsers)&&c.allowedUsers.every(str)&&new Set(c.allowedUsers).size===c.allowedUsers.length&&c.parties.every(p=>shape(p,{name:'',qualification:'',document:''}))&&c.others.every(p=>shape(p,{name:'',qualification:'',document:''}))&&c.tagIds.every(str)&&unique(c.entries)&&c.entries.every(e=>shape(e,blankEntry('Histórico')))&&!validateCase(c)))return null;
 // Compromissos gravados antes das etiquetas da agenda não têm tagIds.
 for(const a of w.activities){if(object(a)&&!Object.hasOwn(a,'tagIds'))(a as {tagIds:string[]}).tagIds=[];}
 if(!w.activities.every(a=>shape(a,blankActivity('Tarefa'))&&a.tagIds.every(x=>str(x)&&x.length>0)&&new Set(a.tagIds).size===a.tagIds.length&&['Tarefa','Prazo','Evento'].includes(a.kind)&&!validateActivity(a)))return null;
 if(Object.keys(w.modules).length!==Object.keys(base.modules).length)return null;
 for(const [key,m] of Object.entries(base.modules)){
 const candidate=w.modules[key];if(!object(candidate)||!arr(candidate.rows)||!unique(candidate.rows)||!candidate.rows.every(r=>object(r)&&arr(r.values)&&r.values.length===m.fields.length&&r.values.every(str)))return null;
 m.rows=candidate.rows.map(r=>({id:r.id,values:r.values}));
 }
 return {...w,modules:base.modules};
}

// Leave room for the request envelope, including Unicode bytes. Check again
// after restricted users' changes have been merged with protected records.
export const MAX_WORKSPACE_BYTES=740000;
export function workspacePayload(w:Workspace):string|null{
 const payload=JSON.stringify(w);
 return new TextEncoder().encode(payload).byteLength<=MAX_WORKSPACE_BYTES?payload:null;
}
