import test from 'node:test';
import assert from 'node:assert/strict';
import {initialWorkspace} from '../src/tenants.ts';
import {applyWorkspaceChanges,diffWorkspace} from '../src/workspacePatch.ts';
test('edição envia somente registros alterados; inclusão e exclusão por ID',()=>{
 const old=initialWorkspace('el'),next=structuredClone(old);next.cases[1].title='Novo título fictício';next.activities.pop();
 const changes=diffWorkspace(old,next);assert.equal(changes.length,2);assert.equal(changes[0].id,old.cases[1].id);assert.deepEqual(applyWorkspaceChanges(old,changes),next);
 assert.equal(applyWorkspaceChanges(old,[...changes,...changes]),null);
 assert.equal(applyWorkspaceChanges(old,[{collection:'__proto__',id:'x',operation:'delete'}]),null);
 assert.equal(applyWorkspaceChanges(old,[{collection:'cases',id:'outro',operation:'upsert',record:next.cases[1]}]),null);
});
