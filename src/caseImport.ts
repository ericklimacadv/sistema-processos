import {blankCase,areas,statuses,degrees,uid,validateCase,type CaseRecord} from './cases.ts';
export const IMPORT_LIMIT=500;
export const IMPORT_HEADERS=['titulo','numero','cliente','cpf_cnpj','qualificacao','area','situacao','instancia','vara','foro','acao','observacoes'];
export const numberKey=(n:string)=>n.trim().toLowerCase().replace(/[.\-\s/]/g,'');
export type ImportIssue={line:number;message:string};
export function parseCaseImport(text:string,existing:CaseRecord[],responsible:string):{cases:CaseRecord[];issues:ImportIssue[]}{
 const issues:ImportIssue[]=[], cases:CaseRecord[]=[];
 if(new TextEncoder().encode(text).byteLength>650000)return {cases,issues:[{line:1,message:'Arquivo excede 650 KB.'}]};
 text=text.replace(/^\uFEFF/,'');
 const delimiter=text.split(/\r?\n/,1)[0].includes(';')?';':',';
 const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
 const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
 if(closed&&c!==delimiter&&c!=='\r'&&c!=='\n')return {cases,issues:[{line:rows.length+1,message:'Texto inesperado após aspas.'}]};
 if(c==='"'){if(field)return {cases,issues:[{line:rows.length+1,message:'Aspas fora do início do campo.'}]};quoted=true;continue;}
 if(c===delimiter){row.push(field);field='';closed=false;continue;}
 if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';closed=false;continue;}
 field+=c;
 }
 if(quoted)return {cases,issues:[{line:rows.length+1,message:'Aspas não fechadas.'}]};
 if(field||row.length){row.push(field);rows.push(row);}
 const head=rows.shift()?.map(v=>v.trim().toLowerCase())??[];
 if(head.length!==IMPORT_HEADERS.length||head.some((v,i)=>v!==IMPORT_HEADERS[i]))return {cases,issues:[{line:1,message:'Cabeçalho inválido. Use o modelo CSV disponível.'}]};
 const numbers=new Set(existing.map(c=>numberKey(c.number)).filter(Boolean));
 if(rows.filter(r=>r.some(v=>v.trim())).length>IMPORT_LIMIT)return {cases,issues:[{line:1,message:'Máximo de 500 registros por arquivo.'}]};
 rows.forEach((r,i)=>{
 if(!r.some(v=>v.trim()))return;
 const line=i+2;
 if(r.length!==head.length){issues.push({line,message:'Quantidade de colunas inválida.'});return;}
 const [title,number,client,document,qualification,area,status,degree,court,forum,action,notes]=r.map(v=>v.trim());
 const key=numberKey(number);
 if(!key||!title||!client){issues.push({line,message:'Título, número e cliente são obrigatórios.'});return;}
 if(numbers.has(key)){issues.push({line,message:'Número de processo duplicado.'});return;}
 if((area&&!areas.includes(area))||(status&&!statuses.includes(status))||(degree&&!degrees.includes(degree))||r.some(v=>v.length>20000)){issues.push({line,message:'Área, situação, instância ou tamanho de campo inválido.'});return;}
 const record={...blankCase(),id:uid(),title,number,parties:[{name:client,document,qualification}],area:area||'Cível',status:status||'Ativo',degree:degree||'1º Grau',court,forum,action,notes,responsible};
 const err=validateCase(record);if(err){issues.push({line,message:err});return;}
 numbers.add(key);cases.push(record);
 });
 if(!cases.length&&!issues.length)issues.push({line:1,message:'Nenhum registro encontrado.'});
 return {cases,issues};
}
