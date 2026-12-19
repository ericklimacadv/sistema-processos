'use strict';
const destino=document.getElementById('destino'),oabs=document.getElementById('oabs'),status=document.getElementById('status');
chrome.storage.sync.get({destino:'producao',oabs:['PB29052','PB20556']}).then(v=>{destino.value=v.destino;oabs.value=v.oabs.join('\n');});
document.getElementById('salvar').addEventListener('click',async()=>{
 const lista=oabs.value.split(/[\n,;]+/).map(s=>s.trim().toUpperCase()).filter(Boolean).slice(0,20);
 await chrome.storage.sync.set({destino:destino.value==='homologacao'?'homologacao':'producao',oabs:lista});
 status.textContent='Salvo.';setTimeout(()=>{status.textContent='';},2000);
});
