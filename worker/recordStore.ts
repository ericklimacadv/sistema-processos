import {emptyWorkspace,type Workspace} from '../src/tenants.ts';
import {validateWorkspace} from './workspace.ts';
type Row={revision:number;collection:string|null;payload:string|null};
// One SELECT obtains a consistent revision and its individual records.
export async function readRecords(db:D1Database,office:string,scope:'full'|'dashboard'|'reports'='full'):Promise<{revision:number;workspace:Workspace}>{
 const subset=scope==='dashboard'?" AND r.collection IN ('cases','folders','activities')":scope==='reports'?" AND r.collection IN ('cases','folders','activities','module:Clientes')":"";
 const {results}=await db.prepare('SELECT w.revision,r.collection,r.payload FROM workspaces w LEFT JOIN workspace_records r ON r.office_id=w.office_id'+subset+' WHERE w.office_id=? ORDER BY r.collection,r.ordinal,r.record_id').bind(office).all<Row>();
 return {revision:results[0]?.revision??0,workspace:assembleRecords(results)};
}
export function assembleRecords(results:Pick<Row,'collection'|'payload'>[]):Workspace{
 const workspace=emptyWorkspace();
 for(const row of results){
 if(row.collection===null)continue;
 const record=JSON.parse(row.payload!);
 if(row.collection==='cases')workspace.cases.push(record);
 else if(row.collection==='folders')workspace.folders.push(record);
 else if(row.collection==='tags')workspace.tags.push(record);
 else if(row.collection==='activities')workspace.activities.push(record);
 else if(row.collection.startsWith('module:')&&Object.hasOwn(workspace.modules,row.collection.slice(7)))workspace.modules[row.collection.slice(7)].rows.push(record);
 else throw new Error('Unrecognized record collection');
 }
 const valid=validateWorkspace(workspace);if(!valid)throw new Error('Invalid record storage');
 return valid;
}

export async function readBackupRecords(db:D1Database,office:string,id:string):Promise<Workspace|null>{
 const {results}=await db.prepare('SELECT b.record_count,r.collection,r.payload FROM workspace_backups b LEFT JOIN workspace_backup_records r ON r.backup_id=b.id WHERE b.office_id=? AND b.id=? ORDER BY r.collection,r.ordinal,r.record_id').bind(office,id).all<{record_count:number;collection:string|null;payload:string|null}>();
 if(!results.length)return null;
 if(results.filter(r=>r.collection!==null).length!==results[0].record_count)throw new Error('Incomplete backup');
 return assembleRecords(results);
}
