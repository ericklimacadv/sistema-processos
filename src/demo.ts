// Exclusivamente para a compilação de demonstração offline. Não usar em produção.
import {demoAccounts,allowedOffice,type Account,type Workspace} from './tenants';
import type {AuditRow} from './Audit';
const logs:Record<string,AuditRow[]>={};
let sequence=0;
export function demoAudit(office:string,actor:string,before:Workspace,after:Workspace){
 const flatten=(w:Workspace)=>[...w.cases.flatMap(({entries,...c})=>[{type:'Processo',id:c.id,parent:'',data:c},...entries.map(e=>({type:'Registro do processo',id:e.id,parent:c.id,data:e}))]),...w.folders.map(r=>({type:'Pasta',id:r.id,parent:'',data:r})),...w.tags.map(r=>({type:'Etiqueta',id:r.id,parent:'',data:r})),...w.activities.map(r=>({type:'Atividade',id:r.id,parent:'',data:r})),...Object.entries(w.modules).flatMap(([type,m])=>m.rows.map(r=>({type,id:r.id,parent:'',data:r})))];
 const key=(r:ReturnType<typeof flatten>[number])=>JSON.stringify([r.type,r.id,r.parent]);
 const a=new Map(flatten(before).map(r=>[key(r),r])),b=new Map(flatten(after).map(r=>[key(r),r]));
 const log=(r:ReturnType<typeof flatten>[number],operation:AuditRow['operation'])=>{const id=++sequence;(logs[office]??=[]).unshift({id,revision:id,changed_at:Date.now(),operation,record_type:r.type,record_id:r.id,parent_id:r.parent,actor})};
 for(const [k,r] of b){if(!a.has(k))log(r,'create');else if(JSON.stringify(a.get(k)!.data)!==JSON.stringify(r.data))log(r,'update')}
 for(const [k,r] of a)if(!b.has(k))log(r,'delete');
 }
const accounts=structuredClone(demoAccounts).map(a=>({...a,active:1,global_admin:a.id==='erick'?1:0,financial_access:a.id==='mayara'?0:1}));
const offices=accounts[0].offices.map(o=>({id:o.office_id,name:o.office_name}));
let account:typeof accounts[number]|null=null;
let officeId='';
export const isDemo=import.meta.env.MODE==='demo';
export async function demoApi<T>(path:string,body?:object):Promise<T>{
 const reject=(msg:string)=>{throw Object.assign(new Error(msg),{status:401})};
 if(path==='login'){const b=body as {email:string;password:string};const found=accounts.find(a=>a.active&&a.email===b.email?.trim().toLowerCase()&&a.password===b.password);if(!found)reject('E-mail ou senha de teste incorretos.');account=found!;officeId=account.offices[0].office_id;return {ok:true} as T;}
 if(!account)reject('Sessão não autenticada.');
 if(path==='logout'){account=null;officeId='';return {ok:true} as T;}
 if(path==='case-members'&&account!.global_admin)return accounts.filter(a=>a.active&&a.offices.some(o=>o.office_id===officeId)).map(a=>({id:a.id,name:a.name})) as T;
 if(path==='offices')return account!.offices as T;
 if(path==='switch-office'){const id=(body as {office_id:string}).office_id;if(!allowedOffice(account!,id))throw Object.assign(new Error('Escritório não autorizado.'),{status:403});officeId=id;return {ok:true} as T;}
 if(path==='me')return {global_admin:account!.global_admin,financial_access:account!.financial_access,id:account!.id,name:account!.name,email:account!.email,...allowedOffice(account!,officeId)!} as T;
 if(path.startsWith('admin/')){
 if(!account!.global_admin)throw new Error('Acesso reservado ao administrador geral.');
 if(path.startsWith('admin/audit?')){const id=new URLSearchParams(path.split('?')[1]).get('office_id')||officeId;if(!allowedOffice(account!,id))throw new Error('Escritório não autorizado.');return (logs[id]??[]).slice(0,100) as T;}
 if(path==='admin/state')return {users:accounts.map(({password,offices,...a})=>a),offices,memberships:accounts.flatMap(a=>a.offices.map(o=>({office_id:o.office_id,user_id:a.id,role:o.role})))} as T;
 const b=body as any;
 if(path==='admin/office'){if(!b.name?.trim())throw new Error('Informe o nome.');const o=offices.find(o=>o.id===b.id);if(o){o.name=b.name;for(const a of accounts)for(const m of a.offices)if(m.office_id===o.id)m.office_name=o.name;}else{const id=crypto.randomUUID();offices.push({id,name:b.name});account!.offices.push({office_id:id,office_name:b.name,role:'admin'});}return {ok:true} as T;}
 if(path==='admin/user'){const a=accounts.find(a=>a.id===b.id);if(a?.global_admin)throw new Error('Administrador protegido.');if(!b.name||!b.email||!b.offices.length||(!a&&(typeof b.password!=='string'||b.password.length<8||b.password.length>128)))throw new Error('Confira os dados.');if(accounts.some(x=>x.id!==b.id&&x.email===b.email))throw new Error('E-mail já cadastrado.');const fields={name:b.name,email:b.email,active:+b.active,financial_access:+b.financial_access,offices:offices.filter(o=>b.offices.includes(o.id)).map(o=>({office_id:o.id,office_name:o.name,role:'lawyer'}))};if(a)Object.assign(a,fields);else accounts.push({id:crypto.randomUUID(),password:b.password,global_admin:0,...fields});return {ok:true} as T;}
 }
 throw new Error('Módulo não conectado nesta demonstração.');
}
