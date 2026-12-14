import type {Workspace} from './tenants.ts';
export type Change={collection:string;id:string;operation:'upsert'|'delete';record?:unknown};
type Row={id:string};
function collections(w:Workspace):Map<string,Row[]>{
 return new Map([['cases',w.cases],['folders',w.folders],['tags',w.tags],['activities',w.activities],...Object.entries(w.modules).map(([key,m])=>['module:'+key,m.rows] as [string,Row[]])]);
}
export function diffWorkspace(before:Workspace,after:Workspace):Change[]{
 const old=collections(before),changes:Change[]=[];
 for(const [collection,rows] of collections(after)){
 const previous=new Map((old.get(collection)??[]).map(r=>[r.id,r]));
 const current=new Set(rows.map(r=>r.id));
 for(const record of rows)if(!previous.has(record.id)||JSON.stringify(previous.get(record.id))!==JSON.stringify(record))changes.push({collection,id:record.id,operation:'upsert',record});
 for(const id of previous.keys())if(!current.has(id))changes.push({collection,id,operation:'delete'});
 }
 return changes;
}
export function applyWorkspaceChanges(base:Workspace,input:unknown):Workspace|null{
 if(!Array.isArray(input)||input.length>1000)return null;
 const next=structuredClone(base),groups=collections(next),seen=new Set<string>();
 for(const c of input){
 if(!c||typeof c!=='object'||Array.isArray(c)||typeof c.collection!=='string'||typeof c.id!=='string'||!c.id||c.id.length>20000||!groups.has(c.collection))return null;
 const key=JSON.stringify([c.collection,c.id]);if(seen.has(key))return null;seen.add(key);
 const rows=groups.get(c.collection)!,index=rows.findIndex(r=>r.id===c.id);
 if(c.operation==='delete'){if(Object.keys(c).length!==3||index<0)return null;rows.splice(index,1);}
 else if(c.operation==='upsert'){if(Object.keys(c).length!==4||!c.record||typeof c.record!=='object'||Array.isArray(c.record)||c.record.id!==c.id)return null;if(index<0)rows.push(c.record);else rows[index]=c.record;}
 else return null;
 }
 return next;
}
