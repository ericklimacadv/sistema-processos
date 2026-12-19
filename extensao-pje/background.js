// Guarda a captura só na memória da sessão do navegador (some ao fechar o Chrome)
// e abre o Sistema de Processos para a revisão.
'use strict';
const DESTINOS={
 producao:'https://sistema.ericklima.adv.br/',
 homologacao:'https://sistema-processos-homologacao.sistema-barone.workers.dev/'
};
const VALIDADE=6*60*60*1000;
async function destino(){const {destino}=await chrome.storage.sync.get({destino:'producao'});return DESTINOS[destino]||DESTINOS.producao;}
async function pendente(){
 const {pendente}=await chrome.storage.session.get('pendente');
 if(pendente&&Date.now()-pendente.recebidaEm>VALIDADE){await chrome.storage.session.remove('pendente');return null;}
 return pendente||null;
}
async function abrirSistema(){
 const url=await destino();
 const abas=await chrome.tabs.query({url:url+'*'});
 if(abas.length){
  const aba=abas[0];
  await chrome.tabs.update(aba.id,{active:true});
  await chrome.windows.update(aba.windowId,{focused:true});
  try{await chrome.tabs.sendMessage(aba.id,{tipo:'captura-disponivel'});}catch{await chrome.tabs.reload(aba.id);}
 }else await chrome.tabs.create({url});
}
const ehPje=url=>{try{const h=new URL(url).hostname;return /(^|\.)(tjpb|tjpe|trt13)\.jus\.br$/.test(h);}catch{return false;}};
const ehSistema=url=>Object.values(DESTINOS).some(d=>typeof url==='string'&&url.startsWith(d));
chrome.runtime.onMessage.addListener((msg,remetente,responder)=>{
 (async()=>{
  const origem=remetente.tab&&remetente.tab.url||remetente.url||'';
  if(msg&&msg.tipo==='nova-captura'&&ehPje(origem)){
   if(!msg.captura||typeof msg.captura.numero!=='string')throw new Error('captura inválida');
   await chrome.storage.session.set({pendente:{captura:msg.captura,recebidaEm:Date.now()}});
   await abrirSistema();
   return {ok:true};
  }
  if(msg&&msg.tipo==='buscar-captura'&&ehSistema(origem)){const p=await pendente();return {ok:true,captura:p&&p.captura||null};}
  if(msg&&msg.tipo==='captura-concluida'&&ehSistema(origem)){
   const p=await pendente();if(p&&p.captura.id===msg.id)await chrome.storage.session.remove('pendente');
   return {ok:true};
  }
  return {ok:false,erro:'mensagem não reconhecida'};
 })().then(responder,e=>responder({ok:false,erro:String(e&&e.message||e)}));
 return true;
});
