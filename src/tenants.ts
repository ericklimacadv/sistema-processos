import {initialCases,initialFolders,initialTags,type CaseRecord,type FolderRecord,type Tag} from './cases.ts';
import {suggestedAgendaTags} from './agendaTags.ts';
import {initialActivities,initialModules,type Activity,type Module} from './records.ts';
export type Office={office_id:string;office_name:string;role:string};
export type Account={id:string;name:string;email:string;password:string;offices:Office[]};
export const EL={office_id:'el',office_name:'Erick Lima Advocacia',role:'admin'};
export const PN={office_id:'pnadv',office_name:'Paulo Nascimento Advocacia Integrada',role:'admin'};
export const demoAccounts:Account[]=[
 {id:'erick',name:'Erick Lima',email:'teste@exemplo.com',password:'Teste123',offices:[EL,PN]},
 {id:'mayara',name:'Mayara | EL',email:'mayara@example.test',password:'MayaraTeste123',offices:[{...EL,role:'lawyer'},{...PN,role:'lawyer'}]},
 {id:'paulo',name:'Paulo Nascimento | PNADV',email:'paulo@example.test',password:'PauloTeste123',offices:[{...PN,role:'lawyer'}]}
];
export function allowedOffice(account:Account,officeId:string){return account.offices.find(o=>o.office_id===officeId);}
export type Workspace={activities:Activity[];modules:Record<string,Module>;cases:CaseRecord[];folders:FolderRecord[];tags:Tag[]};
export function initialWorkspace(officeId:string):Workspace{
 if(officeId==='el')return structuredClone({activities:initialActivities,modules:initialModules,cases:initialCases,folders:initialFolders,tags:[...initialTags,...suggestedAgendaTags]});
 const modules:Record<string,Module>=Object.fromEntries(Object.entries(initialModules).map(([key,m])=>[key,{...structuredClone(m),rows:[]}]));
 if(modules.Configurações)modules.Configurações.rows=[{id:'pn-name',values:['Nome do escritório','Paulo Nascimento Advocacia Integrada']},{id:'pn-zone',values:['Fuso horário','America/Fortaleza']}];
 return {activities:[],modules,cases:[],folders:[],tags:[...structuredClone(initialTags.map(t=>({...t,id:'pn-'+t.id}))),...structuredClone(suggestedAgendaTags)]};
}
export function updateWorkspace<K extends keyof Workspace>(store:Record<string,Workspace>,officeId:string,key:K,update:Workspace[K]|((prev:Workspace[K])=>Workspace[K])):Record<string,Workspace>{
 const current=store[officeId]??initialWorkspace(officeId);
 return {...store,[officeId]:{...current,[key]:typeof update==='function'?(update as (p:Workspace[K])=>Workspace[K])(current[key]):update}};
}
export function emptyWorkspace():Workspace {
 return {activities:[],cases:[],folders:[],tags:[],modules:Object.fromEntries(Object.entries(initialModules).map(([key,m])=>[key,{...structuredClone(m),rows:[]}]))};
}
