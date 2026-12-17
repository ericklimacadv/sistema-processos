export type ActivityKind='Tarefa'|'Prazo'|'Evento';
export type Activity={id:string;kind:ActivityKind;title:string;date:string;endDate:string;startTime:string;endTime:string;allDay:boolean;responsible:string;priority:string;related:string;status:string;list:string;board:string;column:string;tag:string;tagIds:string[];place:string;modality:string;notes:string;alert:string;participants:string;eventType:string};
export type Field={name:string;type?:'date'|'email'|'number'|'textarea'|'select';options?:string[];optional?:boolean};
export type RecordItem={id:string;values:string[]};
export type Module={description:string;fields:Field[];rows:RecordItem[]};
export function localDate(d=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export const today=localDate();
export function offsetDate(days:number){const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function blankActivity(kind:ActivityKind):Activity{return {id:'',kind,title:'',date:today,endDate:today,startTime:'09:00',endTime:'10:00',allDay:false,responsible:'Erick Lima',priority:'Normal',related:'',status:'A fazer',list:'Lista de tarefas',board:'Quadro padrão',column:'A fazer',tag:'',tagIds:[],place:'',modality:'Presencial',notes:'',alert:'0',participants:'',eventType:'Outro'}}
export function activityStatus(a:Activity){return a.status==='Concluída'?'Concluída':a.date&&a.date<today?'Atrasada':a.status}
export function validateActivity(a:Activity){if(!a.title.trim()||!a.responsible.trim())return 'Informe o título e o responsável.';if(a.kind!=='Tarefa'&&!a.date)return 'Informe a data.';if(a.kind==='Evento'&&(!a.endDate||a.endDate<a.date||(!a.allDay&&(!a.startTime||!a.endTime||a.endDate+'T'+a.endTime<a.date+'T'+a.startTime))))return 'O término deve ser igual ou posterior ao início.';return ''}
export const initialActivities:Activity[]=[
 {...blankActivity('Evento'),id:'a1',title:'Audiência demonstrativa',eventType:'Audiência',related:'DEMO-001'},
 {...blankActivity('Prazo'),id:'a2',title:'Revisar contestação',related:'DEMO-001',priority:'Alta'},
 {...blankActivity('Evento'),id:'a3',title:'Reunião de acompanhamento',startTime:'16:00',endTime:'17:00',eventType:'Reunião'},
 {...blankActivity('Prazo'),id:'a4',title:'Conferir documentos',date:offsetDate(-1),related:'DEMO-002',priority:'Alta'},
 {...blankActivity('Tarefa'),id:'a5',title:'Preparar minuta',priority:'Alta'},
 {...blankActivity('Tarefa'),id:'a6',title:'Revisar contrato',date:offsetDate(2),status:'Em andamento',column:'Em andamento'},
 {...blankActivity('Tarefa'),id:'a7',title:'Organizar documentos',status:'Concluída',column:'Concluído'},
 {...blankActivity('Tarefa'),id:'a8',title:'Conferir cadastro',date:''}
];
export const select=(name:string,options:string[]):Field=>({name,type:'select',options});
const make=(description:string,fields:Field[],rows:string[][]):Module=>({description,fields,rows:rows.map((values,i)=>({id:String(i+1),values}))});
export const initialModules:Record<string,Module>={
'Processos':make('Carteira judicial e extrajudicial',[{name:'Identificação'},select('Área',['Trabalhista','Cível','Condominial','Empresarial','Família','Previdenciário','Criminal','Outra']),{name:'Cliente'},select('Situação',['Ativo','Suspenso','Encerrado','Arquivado']),{name:'Observações',type:'textarea',optional:true}],[['DEMO-001 · Reclamação trabalhista','Trabalhista','Empresa Alfa (fictícia)','Ativo',''],['DEMO-002 · Cobrança','Cível','Cliente Beta (fictício)','Ativo',''],['DEMO-003 · Consultoria','Empresarial','Empresa Gama (fictícia)','Ativo','']]),
'Clientes':make('Contatos e clientes do escritório',[{name:'Nome'},select('Tipo',['Pessoa física','Pessoa jurídica']),{name:'E-mail',type:'email',optional:true},select('Situação',['Ativo','Inativo']),{name:'Telefone',optional:true},{name:'Observações',type:'textarea',optional:true},{name:'CPF/CNPJ',optional:true}],[['Empresa Alfa (fictícia)','Pessoa jurídica','alfa@example.test','Ativo','','','00.000.000/0001-00'],['Cliente Beta (fictício)','Pessoa física','beta@example.test','Ativo','','','000.000.000-00']]),
'Atendimentos':make('Consultas e relacionamento',[{name:'Assunto'},{name:'Cliente'},select('Etapa',['Agendado','Em análise','Em andamento','Concluído','Cancelado']),{name:'Data',type:'date',optional:true},{name:'Observações',type:'textarea',optional:true}],[['Consulta inicial','Cliente Beta (fictício)','Em análise',today,'']]),
'Publicações':make('Triagem de comunicações judiciais',[{name:'Referência'},{name:'Origem'},select('Situação',['A revisar','Revisada','Arquivada']),{name:'Data',type:'date',optional:true},{name:'Teor',type:'textarea',optional:true}],[['Publicação fictícia 01','Diário de exemplo','A revisar',today,'']]),
'Documentos':make('Cadastro de arquivos e modelos',[{name:'Documento'},select('Categoria',['Modelo','Contrato','Petição','Prova','Outro']),{name:'Processo',optional:true},{name:'Observações',type:'textarea',optional:true}],[['Modelo de procuração','Modelo','',''],['Contrato de exemplo','Contrato','DEMO-003','']]),
'Financeiro':make('Honorários, recebimentos e despesas',[{name:'Descrição'},{name:'Valor (R$)',type:'number'},select('Situação',['A receber','Recebido','A pagar','Pago','Cancelado']),{name:'Vencimento',type:'date',optional:true},{name:'Observações',type:'textarea',optional:true}],[['Honorários fictícios','1500','A receber',today,''],['Despesa fictícia','120','Pago',today,'']]),
'Configurações':make('Preferências locais de demonstração',[{name:'Preferência'},{name:'Valor'}],[['Nome do escritório','Erick Lima Advocacia'],['Fuso horário','America/Fortaleza']])
};
export function dashboard(activities:Activity[],modules:Record<string,Module>){
const active=modules.Processos.rows.filter(r=>r.values[3]==='Ativo'), areas:Record<string,number>={};
active.forEach(r=>areas[r.values[1]]=(areas[r.values[1]]||0)+1);
const counts=['deadline','hearing','task','meeting'].map(kind=>{const records=activities.filter(a=>a.status!=='Concluída'&&(kind==='deadline'?a.kind==='Prazo':kind==='task'?a.kind==='Tarefa':kind==='hearing'?a.kind==='Evento'&&a.eventType==='Audiência':a.kind==='Evento'&&a.eventType!=='Audiência'));return {kind,total:records.length,overdue:records.filter(a=>activityStatus(a)==='Atrasada').length}});
return {active:active.length,activities:counts,areas:Object.entries(areas).map(([area,total])=>({area,total})),agenda:activities.filter(a=>a.status!=='Concluída'&&a.date&&a.date>=today).sort((a,b)=>(a.date+a.startTime).localeCompare(b.date+b.startTime)).slice(0,5).map(a=>({id:a.id,title:a.title,kind:a.kind==='Prazo'?'deadline':a.kind==='Tarefa'?'task':a.eventType==='Audiência'?'hearing':'meeting',due_at:a.date+'T'+(a.startTime||'09:00')+':00-03:00'}))};
}
