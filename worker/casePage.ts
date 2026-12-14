import {emptyFilters,type CaseRecord,type CaseFilters} from '../src/cases.ts';
import {restrictedWorkspace} from '../src/permissions.ts';
import {emptyWorkspace} from '../src/tenants.ts';
type Actor={id:string;office_id:string;global_admin:number;financial_access:number;full_view?:number};
const fold=(sql:string)=>{
 for(const [chars,target] of [['áàâãäÁÀÂÃÄ','a'],['éèêëÉÈÊË','e'],['íìîïÍÌÎÏ','i'],['óòôõöÓÒÔÕÖ','o'],['úùûüÚÙÛÜ','u'],['çÇ','c']])for(const c of chars)sql="replace("+sql+",'"+c+"','"+target+"')";
 return 'lower('+sql+')';
};
const digits=(sql:string)=>"replace(replace(replace(replace("+sql+",'.',''),'-',''),'/',''),' ','')";
const normalization=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function parseCasePage(params:URLSearchParams):{filters:CaseFilters;page:number;size:number}|null{
 const f=emptyFilters();
 for(const key of Object.keys(f) as (keyof CaseFilters)[]){const v=params.get(key);if(v===null)continue;if(v.length>400)return null;if(key==='important'){if(!['true','false'].includes(v))return null;f.important=v==='true';}else f[key]=v;}
 if(!['recent','oldest','title'].includes(f.sort))return null;
 const page=Number(params.get('page')??1),size=Number(params.get('size')??30);
 if(!Number.isSafeInteger(page)||page<1||page>100000||![10,30,50,100].includes(size))return null;
 return {filters:f,page,size};
}
export async function queryCasePage(db:D1Database,actor:Actor,f:CaseFilters,page:number,size:number){
 const where=["r.office_id=?","r.collection='cases'","(?=1 OR json_extract(r.payload,'$.access')='Público' OR (json_extract(r.payload,'$.access')='Envolvidos' AND EXISTS(SELECT 1 FROM legal_case_members m WHERE m.office_id=r.office_id AND m.case_id=r.record_id AND m.user_id=?)))"];
 const args:(string|number)[]=[actor.office_id,+(!!actor.global_admin||!!actor.full_view),actor.id];
 const field=(key:string)=>"json_extract(r.payload,'$."+key+"')";
 for(const [filter,key] of [['status','status'],['type','type'],['degree','degree'],['connection','connection'],['folder','folderId']] as const){if(f[filter]&&f[filter]!=='Todos'){where.push(field(key)+'=?');args.push(f[filter]);}}
 if(f.tag){where.push('EXISTS(SELECT 1 FROM legal_case_tags t WHERE t.office_id=r.office_id AND t.case_id=r.record_id AND t.tag_id=?)');args.push(f.tag);}
 if(f.responsible){where.push('instr('+fold(field('responsible'))+',?)>0');args.push(normalization(f.responsible));}
 if(f.important)where.push(field('important')+'=1');
 if(f.from){where.push(field('lastMovement')+'>=?');args.push(f.from);}
 if(f.to){where.push(field('lastMovement')+"<>'' AND "+field('lastMovement')+'<=?');args.push(f.to);}
 const q=normalization(f.query);
 if(q){
 const fields=['title','id','number','action','court','forum','area','responsible','object'].map(k=>"coalesce("+field(k)+",'')");
 fields.push("coalesce(json_extract(folder.payload,'$.name'),'')","coalesce(json_extract(folder.payload,'$.number'),'')","coalesce(json_extract(folder.payload,'$.document'),'')");
 fields.push("coalesce((SELECT group_concat(name||' '||document||' '||qualification,' ') FROM legal_case_parties p WHERE p.office_id=r.office_id AND p.case_id=r.record_id),'')");
 fields.push("coalesce((SELECT group_concat(t.name,' ') FROM legal_case_tags ct JOIN legal_tags t ON t.office_id=ct.office_id AND t.id=ct.tag_id WHERE ct.office_id=r.office_id AND ct.case_id=r.record_id),'')");
 let term='instr('+fold(fields.join("||' '||"))+',?)>0';args.push(q);
 if(/^[\d.\-/\s]+$/.test(q)&&q.replace(/\D/g,'')){
 term+=' OR instr('+digits(field('number'))+',?)>0 OR instr('+digits("coalesce(json_extract(folder.payload,'$.document'),'')")+',?)>0 OR EXISTS(SELECT 1 FROM legal_case_parties p WHERE p.office_id=r.office_id AND p.case_id=r.record_id AND instr('+digits('p.document')+',?)>0)';
 args.push(...Array(3).fill(q.replace(/\D/g,'')));
 }
 where.push('('+term+')');
 }
 const order=f.sort==='title'?fold(field('title'))+' ASC':field('lastMovement')+(f.sort==='oldest'?' ASC':' DESC');
 // Count, page and revision come from a single statement; only selected payloads are returned.
 const sql="WITH matched AS MATERIALIZED (SELECT r.record_id,r.ordinal,r.payload,"+order.replace(/ (ASC|DESC)$/,'')+" sort_key FROM workspace_records r LEFT JOIN workspace_records folder ON folder.office_id=r.office_id AND folder.collection='folders' AND folder.record_id="+field('folderId')+" WHERE "+where.join(' AND ')+"), meta AS (SELECT count(*) total FROM matched), limits AS (SELECT total,max(1,min(?,max(1,(total+?-1)/?))) page FROM meta), selected AS (SELECT payload,ordinal,record_id,sort_key FROM matched ORDER BY sort_key "+(f.sort==='recent'?'DESC':'ASC')+",ordinal,record_id LIMIT ? OFFSET (SELECT (page-1)*? FROM limits)) SELECT limits.total,limits.page,coalesce(w.revision,0) revision,selected.payload FROM limits LEFT JOIN workspaces w ON w.office_id=? LEFT JOIN selected ON 1=1 ORDER BY selected.sort_key "+(f.sort==='recent'?'DESC':'ASC')+",selected.ordinal,selected.record_id";
 const {results}=await db.prepare(sql).bind(...args,page,size,size,size,size,actor.office_id).all<{total:number;page:number;revision:number;payload:string|null}>();
 const meta=results[0],total=meta?.total??0,actual=meta?.page??1;
 let rows=results.filter(r=>r.payload!==null).map(r=>JSON.parse(r.payload!) as CaseRecord);
 if(!actor.financial_access&&!actor.global_admin){const w=emptyWorkspace();w.cases=rows;rows=restrictedWorkspace(w).cases;}
 return {rows,total,page:actual,pages:Math.max(1,Math.ceil(total/size)),first:total?(actual-1)*size+1:0,last:Math.min(actual*size,total),revision:meta?.revision??0};
}
