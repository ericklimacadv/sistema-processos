import test from 'node:test';
import assert from 'node:assert/strict';
import {pdfValid,safeFilename,riskyPdf,scanPdf} from '../worker/documents.ts';
test('política PDF detecta nomes ativos simples e escapados',()=>{
 for(const name of ['JavaScript','Java#53cript','Launch','EmbeddedFile','Encrypt','OpenAction','AA'])assert.equal(riskyPdf(btoa('%PDF-1.4\n/'+name+' /X\n%%EOF')),true);
 assert.equal(riskyPdf(btoa('%PDF-1.4\n/Type /Page\n%%EOF')),false);
});
test('scanner inconclusivo ou indisponível jamais confirma arquivo limpo',async()=>{
 const bytes=new Uint8Array([1,2,3]),hash='test-hash';
 assert.equal(await scanPdf(undefined,bytes,hash),'pending');
 for(const response of [Response.json({sha256:'wrong',verdict:'clean'}),Response.json({sha256:hash,verdict:'unknown'}),new Response('invalid',{status:503})]){
 assert.equal(await scanPdf({fetch:async()=>response} as any,bytes,hash),'pending');
 }
 assert.equal(await scanPdf({fetch:async()=>{throw new Error('offline')}} as any,bytes,hash),'pending');
 assert.equal(await scanPdf({fetch:async()=>Response.json({sha256:hash,verdict:'malicious'})} as any,bytes,hash),'blocked');
 assert.equal(await scanPdf({fetch:async()=>Response.json({sha256:hash,verdict:'clean'})} as any,bytes,hash),'clean');
});
test('validação de PDF rejeita versão inválida, dados anexados e nomes enganosos',()=>{
 for(const raw of ['%PDF-exe\n%%EOF','%PDF-1.4\n%%EOF\nMZ','%PDF-1.4\nsem fim','%PDF-1.4\n'+'x'.repeat(524288)+'%%EOF'])assert.equal(pdfValid(btoa(raw)),null);
 assert.ok(pdfValid(btoa('%PDF-1.7\r\n/Type /Page\n%%EOF\r\n')));
 for(const name of ['../doc.pdf','doc\u202e.pdf','doc.pdf.exe',' doc.pdf'])assert.equal(safeFilename(name),'');
 assert.equal(safeFilename('Petição inicial.pdf'),'Petição inicial.pdf');
});
test('scanner com resposta excessiva ou JSON inválido fica inconclusivo',async()=>{
 for(const response of [new Response('x'.repeat(5000)),new Response('{'),Response.json(null)]){
 assert.equal(await scanPdf({fetch:async()=>response} as any,new Uint8Array([1]),'hash'),'pending');
 }
});
test('modo manual compatível com Cloudflare antigo, sem seguir redirecionamento',async()=>{
 const bytes=new Uint8Array([1,2,3]),hash='fixed';
 let calls=0;
 const scanner={fetch:async(_url:string,init:RequestInit)=>{
  calls++;assert.equal(init.redirect,'manual');
  return new Response(JSON.stringify({sha256:hash,verdict:'clean'}),{status:302,headers:{Location:'https://untrusted.invalid'}});
 }} as unknown as Fetcher;
 assert.equal(await scanPdf(scanner,bytes,hash),'pending');assert.equal(calls,1);
});
