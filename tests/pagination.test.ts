import test from 'node:test';
import assert from 'node:assert/strict';
import {paginate} from '../src/pagination.ts';
test('paginação de carteira de 2.000 registros preserva ordem, limites e resultados vazios',()=>{
 const rows=Array.from({length:2000},(_,i)=>i);
 const p=paginate(rows,67,30);assert.equal(p.pages,67);assert.equal(p.first,1981);assert.equal(p.last,2000);assert.equal(p.rows.length,20);
 assert.equal(paginate(rows,999,30).page,67);
 assert.deepEqual(paginate([],2,30),{page:1,pages:1,total:0,first:0,last:0,rows:[]});
 assert.equal(paginate(rows,2,1000).rows.length,100);
});
