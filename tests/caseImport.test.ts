import test from 'node:test';
import assert from 'node:assert/strict';
import {IMPORT_HEADERS,parseCaseImport} from '../src/caseImportRules.ts';
import {blankCase} from '../src/cases.ts';
const header=IMPORT_HEADERS.join(';');
const row=(number:string)=>['"Título; fictício"',number,'Cliente fictício','','Autor','Cível','Ativo','1º Grau','','','','"Observação ""teste"""'].join(';');
test('CSV de processos aceita BOM, aspas, campos vazios e detecta duplicidade normalizada',()=>{
 const text='\uFEFF'+header+'\r\n'+row('0001-22')+'\r\n'+row('000122');
 const result=parseCaseImport(text,[],'Erick');assert.equal(result.cases.length,1);assert.equal(result.issues.length,1);assert.equal(result.cases[0].title,'Título; fictício');assert.equal(result.cases[0].notes,'Observação "teste"');
 assert.equal(parseCaseImport(header+'\n'+row('0001-22'),[{...blankCase(),number:'000122'}],'Erick').issues.length,1);
 assert.equal(parseCaseImport('invalido',[],'Erick').issues.length,1);
 assert.equal(parseCaseImport(header+'\n'+Array.from({length:501},(_,i)=>row(String(i))).join('\n'),[],'Erick').cases.length,0);
});
