import {scanPdf} from './documents.ts';
import {hex} from './security.ts';
export async function operationalStatus(env:{DB:D1Database;DOCUMENTS?:R2Bucket;SCANNER?:Fetcher}){
 const now=Date.now();
 const [backups,documents]=await Promise.all([
 env.DB.prepare("SELECT o.id,o.name,b.created_at,b.record_count,(SELECT count(*) FROM workspace_backup_records r WHERE r.backup_id=b.id) actual FROM offices o LEFT JOIN workspace_backups b ON b.id=(SELECT id FROM workspace_backups WHERE office_id=o.id ORDER BY created_at DESC,id DESC LIMIT 1) ORDER BY o.name").all<{id:string;name:string;created_at:number|null;record_count:number|null;actual:number}>(),
 env.DB.prepare("SELECT scan_status,count(*) total FROM private_documents WHERE deleted_at IS NULL GROUP BY scan_status").all<{scan_status:string;total:number}>()
 ]);
 const bytes=new TextEncoder().encode('%PDF-1.4\n% synthetic operational probe\n%%EOF\n');
 const scanner=await scanPdf(env.SCANNER,bytes,hex(await crypto.subtle.digest('SHA-256',bytes)));
 return {checked_at:now,database:'ok',storage:env.DOCUMENTS?'configured':'not_configured',scanner:scanner==='clean'?'responding':'unavailable',documents:documents.results,backups:backups.results.map(b=>({office:b.name,last:b.created_at,status:b.created_at===null?'missing':b.record_count!==b.actual?'inconsistent':now-b.created_at>86400000?'stale':'count_verified'}))};
}
