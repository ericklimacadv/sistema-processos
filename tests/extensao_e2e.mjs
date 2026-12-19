// Teste de ponta a ponta da extensão do PJe (manual: node tests/extensao_e2e.mjs).
// Carrega a extensão de verdade no Chromium, serve uma cópia fictícia da tela do PJe
// e a prévia offline do sistema (vite build --mode demo) nos endereços reais, sem rede.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {readFileSync,existsSync,mkdtempSync} from 'node:fs';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
const raiz=resolve(import.meta.dirname,'..'),ext=join(raiz,'extensao-pje'),demo=join(raiz,'dist-demo');
if(!existsSync(join(demo,'index.html')))throw new Error('Rode antes: npx vite build --mode demo --config vite.demo.config.ts');
const tipos={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const ctx=await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(),'pje-e2e-')),{headless:false,args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:1280,height:900}});
await ctx.route('https://pje.tjpb.jus.br/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync(join(raiz,'tests/fixtures/pje-processo.html'))}));
await ctx.route('https://sistema.ericklima.adv.br/**',r=>{const p=new URL(r.request().url()).pathname;const f=join(demo,p==='/'?'index.html':p.replace(/^\/+/,''));return existsSync(f)?r.fulfill({contentType:tipos[extname(f)]||'application/octet-stream',body:readFileSync(f)}):r.fulfill({status:404,body:''});});
const ok=(c,m)=>{if(!c){throw new Error('FALHOU: '+m)}console.log('ok -',m)};
try{
 // 1) Sistema aberto e logado (prévia offline), escritório Erick Lima.
 const sistema=await ctx.newPage();
 await sistema.goto('https://sistema.ericklima.adv.br/');
 await sistema.locator('input[name="email"]').fill('teste@exemplo.com');
 await sistema.locator('input[name="password"]').fill('Teste123');
 await sistema.getByRole('button',{name:'Entrar no sistema'}).click();
 await sistema.getByRole('button',{name:/Erick Lima Advocacia/}).click();
 await sistema.getByText('Visão geral').first().waitFor();
 // 2) PJe: abinha lateral, leitura e envio.
 const pje=await ctx.newPage();
 await pje.goto('https://pje.tjpb.jus.br/pje/Processo/ConsultaProcesso/Detalhe/listProcessoCompletoAdvogado.seam?id=1&ca=abc');
 const aba=pje.locator('#capturador-pje-raiz').getByRole('button',{name:'Capturar processo'});
 await aba.waitFor();ok(true,'abinha aparece na página do processo');
 await aba.click();
 await pje.locator('#capturador-pje-raiz').getByRole('button',{name:'Ler processo'}).click();
 await pje.locator('#capturador-pje-raiz').getByText('Enviar ao sistema para revisão').waitFor({timeout:20000});
 const resumo=await pje.locator('#capturador-pje-raiz .painel').innerText();
 ok(resumo.includes('0000001-11.2026.8.15.2001'),'número lido');
 ok(/Movimentações\s*5/.test(resumo),'5 movimentações (incluindo a 2ª página)');
 ok(/Expedientes abertos\s*1 de 2/.test(resumo),'expedientes lidos');
 ok(/Audiências\s*1/.test(resumo),'audiência lida');
 await pje.locator('#capturador-pje-raiz').getByText('Enviar ao sistema para revisão').click();
 await pje.locator('#capturador-pje-raiz').getByText(/Enviado/).waitFor();
 // 3) Sistema: revisão e gravação.
 const dialogo=sistema.getByRole('dialog',{name:'Importar processo do PJe'});
 await dialogo.waitFor({timeout:10000});ok(true,'janela de revisão abriu no sistema');
 const texto=await dialogo.innerText();
 ok(texto.includes('Erick Lima Advocacia'),'mostra o escritório de destino');
 ok(await dialogo.locator('input[value="Maria Fictícia da Silva x Empresa Fictícia Ltda"]').count()===1,'título sugerido');
 ok(await dialogo.locator('input[value^="Contrarrazões à apelação - Final "]').count()===1,'prazo sugerido como contrarrazões, com final real');
 ok(await dialogo.locator('input[value^="Audiência de conciliação"]').count()===1,'audiência sugerida');
 await sistema.screenshot({path:join(raiz,'tests/fixtures/.e2e-revisao.png'),fullPage:false});
 const gravar=dialogo.getByRole('button',{name:'Cadastrar processo'});
 ok(await gravar.isDisabled(),'não grava sem confirmar');
 await dialogo.getByText('Conferi os dados').click();
 await gravar.click();
 await dialogo.waitFor({state:'detached'});
 await sistema.getByText('Maria Fictícia da Silva x Empresa Fictícia Ltda').first().waitFor();
 ok(true,'processo cadastrado e listado');
 await sistema.getByText('Maria Fictícia da Silva x Empresa Fictícia Ltda').first().click();
 await sistema.getByRole('button',{name:'Histórico'}).first().click().catch(()=>{});
 await sistema.screenshot({path:join(raiz,'tests/fixtures/.e2e-processo.png')});
 // 4) A captura foi concluída: recarregar o sistema não reabre a revisão.
 await sistema.reload();
 await sistema.locator('input[name="email"]').fill('teste@exemplo.com');
 await sistema.locator('input[name="password"]').fill('Teste123');
 await sistema.getByRole('button',{name:'Entrar no sistema'}).click();
 await sistema.getByRole('button',{name:/Erick Lima Advocacia/}).click();
 await sistema.waitForTimeout(1500);
 ok(await sistema.getByRole('dialog',{name:'Importar processo do PJe'}).count()===0,'captura não reaparece depois de gravada');
 console.log('\nTodos os passos passaram.');
}finally{await ctx.close();}
