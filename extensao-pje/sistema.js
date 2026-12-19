// Ponte entre a extensão e a página do Sistema de Processos. Entrega a captura
// pendente para a própria página (mesma janela e mesma origem) e avisa a
// extensão quando ela foi gravada ou descartada.
(function(){
 'use strict';
 const ORIGEM=location.origin;
 async function entregar(){
  let r;try{r=await chrome.runtime.sendMessage({tipo:'buscar-captura'});}catch{return;}
  if(r&&r.ok&&r.captura)window.postMessage({source:'capturador-pje',type:'captura',captura:r.captura},ORIGEM);
 }
 window.addEventListener('message',e=>{
  if(e.source!==window||e.origin!==ORIGEM||!e.data||e.data.source!=='sistema-processos')return;
  if(e.data.type==='pronto')entregar();
  if(e.data.type==='concluida'&&typeof e.data.id==='string')chrome.runtime.sendMessage({tipo:'captura-concluida',id:e.data.id}).catch(()=>{});
 });
 chrome.runtime.onMessage.addListener(msg=>{if(msg&&msg.tipo==='captura-disponivel')entregar();});
 entregar();
})();
