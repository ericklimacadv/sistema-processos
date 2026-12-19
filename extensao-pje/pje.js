// Abinha lateral nas páginas do PJe. Mostra o processo aberto, lê a tela
// (leitor-pje.js) e entrega a captura ao Sistema de Processos para revisão.
(function(){
 'use strict';
 if(window.top!==window||document.getElementById('capturador-pje-raiz'))return;
 const leitor=window.LeitorPJe;if(!leitor)return;

 const raiz=document.createElement('div');raiz.id='capturador-pje-raiz';
 const sombra=raiz.attachShadow({mode:'open'});
 sombra.innerHTML=`<style>
  :host{all:initial}
  .aba{position:fixed;right:0;top:42%;z-index:2147483646;background:#1f1a14;color:#f8e4bf;border:0;border-radius:8px 0 0 8px;padding:12px 8px;font:600 12px system-ui,sans-serif;writing-mode:vertical-rl;transform:rotate(180deg);cursor:pointer;box-shadow:0 4px 16px #0004;letter-spacing:.5px}
  .aba:hover{background:#3a2f22}
  .painel{position:fixed;right:12px;top:12%;z-index:2147483647;width:320px;max-height:76vh;overflow:auto;background:#fff;color:#292929;border-radius:12px;box-shadow:0 12px 48px #0005;font:13px/1.45 system-ui,sans-serif;padding:16px;display:none}
  .painel.aberto{display:block}
  h2{font-size:15px;margin:0 0 2px}small{color:#7a705f}
  .topo{display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:10px}
  .fechar{border:0;background:none;font-size:18px;cursor:pointer;color:#7a705f}
  .num{font-weight:700;font-size:14px;margin:6px 0}
  .linha{display:flex;justify-content:space-between;border-bottom:1px solid #eee8df;padding:4px 0}
  .btn{width:100%;margin-top:10px;padding:10px;border-radius:8px;border:0;background:#1f1a14;color:#f8e4bf;font:600 13px system-ui,sans-serif;cursor:pointer}
  .btn.sec{background:#fff;color:#292929;border:1px solid #ded8ce}
  .btn:disabled{opacity:.5;cursor:default}
  .aviso{background:#fbf5e9;border:1px solid #ecdcbc;border-radius:8px;padding:8px;margin-top:8px;font-size:12px}
  .erro{background:#fbeceb;border-color:#efc9c6;color:#8a2f29}
  .nota{font-size:11px;color:#7a705f;margin-top:10px}
 </style>
 <button class="aba" title="Capturar este processo para o Sistema de Processos">Capturar processo</button>
 <section class="painel" role="dialog" aria-label="Capturador PJe">
  <div class="topo"><div><h2>Capturar processo</h2><small>Sistema de Processos</small></div><button class="fechar" aria-label="Fechar">×</button></div>
  <div class="conteudo"></div>
  <p class="nota">Só leitura: a extensão não abre documentos, não toma ciência e não peticiona. Nada é gravado sem a sua confirmação no sistema.</p>
 </section>`;
 const aba=sombra.querySelector('.aba'),painel=sombra.querySelector('.painel'),conteudo=sombra.querySelector('.conteudo');
 const el=(tag,props={},filhos=[])=>{const e=document.createElement(tag);Object.assign(e,props);for(const f of filhos)e.append(f);return e;};
 let captura=null;

 function telaInicial(){
  conteudo.replaceChildren();
  if(!leitor.ehPaginaDeProcesso()){
   conteudo.append(el('p',{textContent:'Abra os autos de um processo no PJe para capturar.'}));
   return;
  }
  conteudo.append(el('div',{className:'num',textContent:leitor.numeroDaTela()||'Processo aberto'}),
   el('p',{textContent:'Vou ler partes, movimentações, expedientes e audiências desta tela.'}),
   el('button',{className:'btn',textContent:'Ler processo',onclick:ler}));
 }
 async function ler(){
  conteudo.replaceChildren(el('p',{textContent:'Lendo o processo…'}));
  const status=conteudo.firstChild;
  try{
   const {oabs}=await chrome.storage.sync.get({oabs:['PB29052','PB20556']});
   captura=await leitor.lerProcesso({oabs,progresso:t=>{status.textContent=t;}});
   resumo();
  }catch(e){
   conteudo.replaceChildren(el('div',{className:'aviso erro',textContent:'Não foi possível ler esta tela: '+(e&&e.message||e)}),el('button',{className:'btn sec',textContent:'Tentar de novo',onclick:telaInicial}));
  }
 }
 function resumo(){
  const c=captura;const abertos=c.expedientes.filter(x=>!x.fechado&&x.limite).length;
  const linhas=[['Classe',c.classe||'—'],['Órgão',c.orgao||'—'],['Polo ativo',c.ativo.map(p=>p.nome).join('; ')||'—'],['Polo passivo',c.passivo.map(p=>p.nome).join('; ')||'—'],['Movimentações',String(c.movimentos.length)],['Expedientes abertos',String(abertos)+' de '+c.expedientes.length],['Audiências',String(c.audiencias.length)]];
  conteudo.replaceChildren(el('div',{className:'num',textContent:c.numero}),
   ...linhas.map(([a,b])=>el('div',{className:'linha'},[el('span',{textContent:a}),el('strong',{textContent:b.length>60?b.slice(0,60)+'…':b})])),
   ...c.avisos.map(a=>el('div',{className:'aviso',textContent:a})),
   el('button',{className:'btn',textContent:'Enviar ao sistema para revisão',onclick:enviar}),
   el('button',{className:'btn sec',textContent:'Ler de novo',onclick:ler}));
 }
 async function enviar(){
  const botao=conteudo.querySelector('.btn');botao.disabled=true;botao.textContent='Enviando…';
  try{
   const r=await chrome.runtime.sendMessage({tipo:'nova-captura',captura});
   if(!r||!r.ok)throw new Error(r&&r.erro||'sem resposta');
   conteudo.replaceChildren(el('div',{className:'aviso',textContent:'Enviado. Confira e confirme na janela do sistema que foi aberta.'}),el('button',{className:'btn sec',textContent:'Capturar de novo',onclick:telaInicial}));
  }catch(e){
   botao.disabled=false;botao.textContent='Enviar ao sistema para revisão';
   conteudo.append(el('div',{className:'aviso erro',textContent:'Falha ao enviar: '+(e&&e.message||e)+'. Recarregue a extensão e tente de novo.'}));
  }
 }
 aba.addEventListener('click',()=>{painel.classList.toggle('aberto');if(painel.classList.contains('aberto')&&(!captura||captura.numero!==leitor.numeroDaTela())){captura=null;telaInicial();}});
 sombra.querySelector('.fechar').addEventListener('click',()=>painel.classList.remove('aberto'));
 // A abinha só aparece em páginas de processo (no TRT a página muda sem recarregar).
 const mostrar=()=>{aba.style.display=leitor.ehPaginaDeProcesso()?'block':'none';};
 document.documentElement.append(raiz);mostrar();
 setInterval(mostrar,2000);
})();
