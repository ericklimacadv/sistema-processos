import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,initialWorkspace} from '../src/tenants.ts';
import {blankActivity} from '../src/records.ts';
import {validateWorkspace} from '../worker/workspace.ts';
import {isAgendaTag,mergeAgendaTags,mergeProcessTags,suggestedAgendaTags,tagTextColor} from '../src/agendaTags.ts';
import {diffWorkspace} from '../src/workspacePatch.ts';

test('compromissos antigos sem etiquetas continuam válidos e recebem lista vazia',()=>{
 const w=emptyWorkspace();const legacy:Record<string,unknown>={...blankActivity('Prazo'),id:'old',title:'Prazo antigo'};delete legacy.tagIds;
 w.activities.push(legacy as never);
 const valid=validateWorkspace(JSON.parse(JSON.stringify(w)));
 assert.ok(valid);assert.deepEqual(valid!.activities[0].tagIds,[]);
});
test('etiquetas da agenda são aceitas e validadas',()=>{
 const w=emptyWorkspace();w.tags.push(...suggestedAgendaTags);
 w.activities.push({...blankActivity('Evento'),id:'aud',title:'Audiência',eventType:'Audiência',tagIds:['agenda-presencial','agenda-urgente']});
 assert.ok(validateWorkspace(structuredClone(w)));
 const dup=structuredClone(w);dup.activities[0].tagIds=['agenda-fatal','agenda-fatal'];assert.equal(validateWorkspace(dup),null);
 const bad=structuredClone(w);(bad.activities[0] as {tagIds:unknown}).tagIds='agenda-fatal';assert.equal(validateWorkspace(bad),null);
 const color=structuredClone(w);color.tags[0].color='vermelho';assert.equal(validateWorkspace(color),null);
});
test('etiquetas de processo e da agenda são editadas sem interferir umas nas outras',()=>{
 const w=initialWorkspace('el');const proc=w.tags.filter(t=>!isAgendaTag(t)),agenda=w.tags.filter(isAgendaTag);
 assert.ok(proc.length>0&&agenda.length===suggestedAgendaTags.length);
 const semFatal=mergeAgendaTags(w.tags,agenda.filter(t=>t.id!=='agenda-fatal'));
 assert.equal(semFatal.filter(t=>!isAgendaTag(t)).length,proc.length);assert.ok(!semFatal.some(t=>t.id==='agenda-fatal'));
 const semProc=mergeProcessTags(w.tags,proc.slice(1));
 assert.equal(semProc.filter(isAgendaTag).length,agenda.length);assert.equal(semProc.filter(t=>!isAgendaTag(t)).length,proc.length-1);
 // Uma etiqueta da agenda nunca entra pela tela de processos.
 assert.equal(mergeProcessTags(w.tags,[...proc,{id:'agenda-x',name:'X',color:'#000000'}]).filter(isAgendaTag).length,agenda.length);
});
test('criar etiqueta e marcar compromisso gera alterações individuais',()=>{
 const old=initialWorkspace('el'),next=structuredClone(old);
 next.tags.push({id:'agenda-novo',name:'Nova',color:'#123456'});next.activities[0].tagIds=['agenda-novo'];
 const changes=diffWorkspace(old,next);
 assert.deepEqual(changes.map(c=>c.collection+':'+c.id).sort(),['activities:'+next.activities[0].id,'tags:agenda-novo']);
});
test('cor do texto contrasta com o fundo',()=>{
 assert.equal(tagTextColor('#b71c1c'),'#ffffff');assert.equal(tagTextColor('#f9a825'),'#1f1a14');assert.equal(tagTextColor('#ffffff'),'#1f1a14');
});
