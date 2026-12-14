import {today} from './records.ts';
export type FolderRecord={id:string;name:string;document:string;number:string;type:string};
export type Tag={id:string;name:string;color:string};
export type Party={name:string;qualification:string;document:string};
export type EntryKind='Histórico'|'Documentos'|'Atendimentos'|'Honorários'|'Despesas'|'Timesheet'|'Recursos e desdobramentos'|'Valores'|'Apensos';
export type CaseEntry={id:string;kind:EntryKind;title:string;date:string;notes:string;amount:string;status:string;minutes:string;corrected:string;provision:string;correctedProvision:string};
export type CaseRecord={id:string;folderId:string;title:string;parties:Party[];others:Party[];tagIds:string[];type:string;area:string;status:string;degree:string;number:string;courtNumber:string;court:string;forum:string;action:string;link:string;object:string;claimValue:string;distribution:string;awardValue:string;notes:string;responsible:string;access:string;allowedUsers?:string[];important:boolean;connection:string;lastMovement:string;created:string;entries:CaseEntry[]};
export const colors=['#f0dfbc','#d6e8f5','#d4ecdf','#f5d7d2','#e7dcf7','#d5eeed'];
export const statuses=['Ativo','Suspenso','Encerrado','Arquivado'];
export const degrees=['1º Grau','2º Grau','Superior','Supremo'];
export const areas=['Trabalhista','Cível','Condominial','Empresarial','Família','Previdenciário','Criminal','Outra'];
export const connectionOptions=['Não vinculado','Vinculado','Com falha de conexão'];
export const emptyParty=():Party=>({name:'',qualification:'',document:''});
export const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export const blankCase=():CaseRecord=>({id:'',folderId:'',title:'',parties:[emptyParty()],others:[],tagIds:[],type:'Processo',area:'Cível',status:'Ativo',degree:'1º Grau',number:'',courtNumber:'',court:'',forum:'',action:'',link:'',object:'',claimValue:'',distribution:'',awardValue:'',notes:'',responsible:'Erick Lima',access:'Público',allowedUsers:[],important:false,connection:'Não vinculado',lastMovement:'',created:today,entries:[]});
export const initialFolders:FolderRecord[]=[{id:'f1',name:'Empresa Alfa (fictícia)',document:'00.000.000/0001-00',number:'PASTA-001',type:'Pessoa jurídica'},{id:'f2',name:'Cliente Beta (fictício)',document:'000.000.000-00',number:'PASTA-002',type:'Pessoa física'},{id:'f3',name:'Empresa Gama (fictícia)',document:'00.000.000/0002-00',number:'PASTA-003',type:'Pessoa jurídica'}];
export const initialTags:Tag[]=[{id:'t1',name:'Trabalhista',color:colors[0]},{id:'t2',name:'Cível',color:colors[1]},{id:'t3',name:'Pessoa jurídica',color:colors[3]},{id:'t4',name:'Pessoa física',color:colors[2]}];
export const initialCases:CaseRecord[]=[
 {...blankCase(),id:'DEMO-001',folderId:'f1',title:'Reclamação trabalhista demonstrativa',parties:[{name:'Empresa Alfa (fictícia)',qualification:'Reclamada',document:initialFolders[0].document}],others:[{name:'Parte demonstrativa A',qualification:'Reclamante',document:''}],tagIds:['t1','t3'],area:'Trabalhista',action:'Reclamação trabalhista',court:'Vara do Trabalho',forum:'Foro demonstrativo',lastMovement:today,object:'Exemplo fictício de defesa trabalhista.',claimValue:'15000',important:true},
 {...blankCase(),id:'DEMO-002',folderId:'f2',title:'Cobrança demonstrativa',parties:[{name:'Cliente Beta (fictício)',qualification:'Autor',document:initialFolders[1].document}],tagIds:['t2','t4'],action:'Ação de cobrança',court:'Vara Cível',forum:'Foro demonstrativo',lastMovement:today,claimValue:'5000'},
 {...blankCase(),id:'DEMO-003',folderId:'f3',title:'Consultoria contratual demonstrativa',parties:[{name:'Empresa Gama (fictícia)',qualification:'Contratante',document:initialFolders[2].document}],tagIds:['t3'],type:'Caso',area:'Empresarial',action:'Consultoria',lastMovement:today}
];
export const emptyFilters=()=>({query:'',status:'Todos',folder:'',tag:'',type:'Todos',degree:'Todos',connection:'Todos',responsible:'',important:false,from:'',to:'',sort:'recent'});
export type CaseFilters=ReturnType<typeof emptyFilters>;
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const digits=(s:string)=>s.replace(/\D/g,'');
export function filterCases(cases:CaseRecord[],folders:FolderRecord[],tags:Tag[],f:CaseFilters){
 const q=norm(f.query), numeric=/^[\d.\-/\s]+$/.test(q)&&digits(q).length>0;
 return cases.filter(c=>{
  const folder=folders.find(x=>x.id===c.folderId),docs=[c.number,folder?.document||'',...c.parties.concat(c.others).map(p=>p.document)];
  const text=[c.title,c.id,c.number,c.action,c.court,c.forum,c.area,c.responsible,c.object,folder?.name||'',folder?.number||'',folder?.document||'',...c.parties.concat(c.others).flatMap(p=>[p.name,p.document,p.qualification]),...tags.filter(t=>c.tagIds.includes(t.id)).map(t=>t.name)].join(' ');
  return (!q||norm(text).includes(q)||(numeric&&docs.some(d=>digits(d).includes(digits(q)))))&&(f.status==='Todos'||c.status===f.status)&&(!f.folder||c.folderId===f.folder)&&(!f.tag||c.tagIds.includes(f.tag))&&(f.type==='Todos'||c.type===f.type)&&(f.degree==='Todos'||c.degree===f.degree)&&(f.connection==='Todos'||c.connection===f.connection)&&(!f.responsible||norm(c.responsible).includes(norm(f.responsible)))&&(!f.important||c.important)&&(!f.from||(!!c.lastMovement&&c.lastMovement>=f.from))&&(!f.to||(!!c.lastMovement&&c.lastMovement<=f.to));
 }).sort((a,b)=>f.sort==='title'?a.title.localeCompare(b.title,'pt-BR'):f.sort==='oldest'?a.lastMovement.localeCompare(b.lastMovement):b.lastMovement.localeCompare(a.lastMovement));
}
export function validateCase(c:CaseRecord){if(!c.title.trim()||!c.responsible.trim()||!c.parties.length||c.parties.some(p=>!p.name.trim()))return 'Informe o título, todos os clientes e o responsável.';if(c.others.some(p=>!p.name.trim()))return 'Preencha ou remova os envolvidos em branco.';if(c.link&&!/^https?:\/\//i.test(c.link))return 'Use um endereço de tribunal iniciado por http:// ou https://.';return ''}
export const caseRows=(cases:CaseRecord[])=>cases.map(c=>({id:c.id,values:[c.title,c.area,c.parties.map(p=>p.name).join(', '),c.status,c.notes]}));
export const blankEntry=(kind:EntryKind):CaseEntry=>({id:'',kind,title:'',date:today,notes:'',amount:'',status:'Pendente',minutes:'',corrected:'',provision:'',correctedProvision:''});
