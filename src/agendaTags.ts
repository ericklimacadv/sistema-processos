import type {Tag} from './cases.ts';
// Etiquetas da agenda ficam na mesma coleção "tags" dos processos, separadas pelo
// prefixo do identificador. Assim não é preciso alterar banco, backups ou índices.
export const AGENDA_TAG_PREFIX='agenda-';
export const isAgendaTag=(t:{id:string})=>t.id.startsWith(AGENDA_TAG_PREFIX);
export const agendaTagColors=['#2e7d32','#43a047','#00897b','#0277bd','#1565c0','#3949ab','#6a1b9a','#ad1457','#b71c1c','#e53935','#ef6c00','#f9a825','#6d4c41','#546e7a','#212121'];
export const suggestedAgendaTags:Tag[]=[
 {id:'agenda-concluida',name:'Concluída',color:'#2e7d32'},
 {id:'agenda-aguardando-correcao',name:'Aguardando correção',color:'#ef6c00'},
 {id:'agenda-fatal',name:'Fatal',color:'#b71c1c'},
 {id:'agenda-urgente',name:'Urgente',color:'#e53935'},
 {id:'agenda-presencial',name:'Presencial',color:'#1565c0'},
 {id:'agenda-online',name:'Online',color:'#6a1b9a'},
 {id:'agenda-aguardando-cliente',name:'Aguardando cliente',color:'#f9a825'},
 {id:'agenda-protocolado',name:'Protocolado',color:'#00897b'},
 {id:'agenda-em-revisao',name:'Em revisão',color:'#546e7a'}
];
export function newAgendaTagId(){return AGENDA_TAG_PREFIX+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2))}
// Texto branco ou escuro conforme a luminosidade da cor de fundo.
export function tagTextColor(hex:string){
 const m=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);if(!m)return '#ffffff';
 const [r,g,b]=m.slice(1).map(v=>{const c=parseInt(v,16)/255;return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4});
 const l=0.2126*r+0.7152*g+0.0722*b;
 return (l+0.05)/0.05>1.05/(l+0.05)?'#1f1a14':'#ffffff';
}
// Junta as etiquetas de processo existentes com a nova lista de etiquetas da agenda.
export function mergeAgendaTags(all:Tag[],agenda:Tag[]):Tag[]{return [...all.filter(t=>!isAgendaTag(t)),...agenda.filter(isAgendaTag)]}
export function mergeProcessTags(all:Tag[],processTags:Tag[]):Tag[]{return [...processTags.filter(t=>!isAgendaTag(t)),...all.filter(isAgendaTag)]}
