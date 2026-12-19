// Leitor do processo aberto no PJe. SÓ LEITURA.
// Regras: nunca abrir documentos, nunca clicar em "Visualizar ato", nunca tomar
// ciência, peticionar ou movimentar. O único clique permitido é nas abas de
// visualização do próprio processo (Expedientes, Audiência e de volta a Autos),
// que só trocam o que aparece na tela.
(function(){
 'use strict';
 const NUMERO=/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;
 const MESES={jan:1,fev:2,mar:3,abr:4,mai:5,jun:6,jul:7,ago:8,set:9,out:10,nov:11,dez:12};
 const espera=ms=>new Promise(r=>setTimeout(r,ms));
 const txt=e=>{if(!e)return '';const c=e.cloneNode(true);c.querySelectorAll('script,style').forEach(s=>s.remove());return c.textContent.replace(/\s+/g,' ').trim();};
 const proprio=e=>e?[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').replace(/\s+/g,' ').trim():'';
 const pad=n=>String(n).padStart(2,'0');
 // "15/12/2026" ou "15/12/2026 09:30" -> {data:"2026-12-15",hora:"09:30"}
 function dataBR(s){const m=/(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/.exec(s||'');return m?{data:m[3]+'-'+m[2]+'-'+m[1],hora:m[4]?m[4]+':'+m[5]:''}:{data:'',hora:''};}
 // "09 dez 2026" -> "2026-12-09"
 function dataExtenso(s){const m=/(\d{1,2})\s+([a-zç]{3})[a-zç.]*\s+(\d{4})/i.exec(s||'');if(!m)return dataBR(s).data;const mes=MESES[m[2].toLowerCase()];return mes?m[3]+'-'+pad(mes)+'-'+pad(m[1]):'';}
 const normOab=s=>(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^([A-Z]{2})0*/,'$1');

 function tribunal(){
  const h=location.hostname,p=location.pathname;
  if(/trt13/.test(h))return {tribunal:'TRT13',grau:/segundo|2g|\/2grau/i.test(p)?'2º grau':'1º grau'};
  const t=/tjpe/.test(h)?'TJPE':/tjpb/.test(h)?'TJPB':h;
  const segundo=/pjesg|pje2g/.test(h)||/\/(2g|pje2g)\b/.test(p)||/2º Grau/i.test(document.title);
  return {tribunal:t,grau:segundo?'2º grau':'1º grau'};
 }
 const ehKz=()=>/\/pjekz\//.test(location.pathname);

 function ehPaginaDeProcesso(){
  if(ehKz())return /\/pjekz\/processo\/\d+/.test(location.pathname);
  return !!(document.getElementById('divTimeLine')||document.getElementById('maisDetalhes'))&&NUMERO.test(document.title+' '+txt(document.querySelector('.titulo-topo')));
 }
 function numeroDaTela(){const m=NUMERO.exec(document.title)||NUMERO.exec(txt(document.querySelector('.titulo-topo')))||NUMERO.exec(txt(document.body).slice(0,5000));return m?m[0]:'';}

 // ---------- PJe 2.x (TJPB, TJPE) ----------
 function detalhes(){
  const out={};const md=document.getElementById('maisDetalhes');if(!md)return out;
  md.querySelectorAll('dt').forEach(dt=>{const dd=dt.nextElementSibling;if(dd&&dd.tagName==='DD')out[txt(dt).replace(/\?$/,'').toLowerCase()]=txt(dd);});
  return out;
 }
 function parte(principal,reps,oabs){
  const s=txt(principal);
  const qual=(/\(([^()]+)\)\s*$/.exec(s)||[])[1]||'';
  const doc=(/(?:CPF|CNPJ):\s*([\d./-]+)/.exec(s)||[])[1]||'';
  const nome=s.replace(/\s*\([^()]+\)\s*$/,'').replace(/\s+-\s+(CPF|CNPJ|OAB)\b.*$/,'').trim();
  const advogados=reps.map(li=>{const t=txt(li);const nomeAdv=t.replace(/\s+registrad[oa]\(a\) civilmente como.*?(?=\s+-\s+OAB|\s+-\s+CPF|\s*\(|$)/i,'').replace(/\s+-\s+CPF:.*$/,'').replace(/\s*\([^()]+\)\s*$/,'').trim();return nomeAdv;}).filter(Boolean);
  const nossoAdvogado=reps.some(li=>{const m=/OAB\s*([A-Z]{2}\s*\d+[A-Z]?)/i.exec(txt(li));return !!m&&oabs.includes(normOab(m[1]));});
  return {nome,documento:doc,qualificacao:qual,advogados,nossoAdvogado};
 }
 function polo(el,oabs){
  if(!el)return [];
  return [...el.querySelectorAll('table > tbody > tr')].map(tr=>{const principal=tr.querySelector('td > span');if(!principal)return null;return parte(principal,[...tr.querySelectorAll('li')],oabs);}).filter(p=>p&&p.nome);
 }
 function outrosPolos(oabs){
  const ativo=document.getElementById('poloAtivo');if(!ativo||!ativo.parentElement)return [];
  // Só seções de partes (ex.: "outros interessados"); a tabela de habilitações fica de fora.
  return [...ativo.parentElement.children].filter(e=>/^polo|outros|interessad|terceir/i.test(e.id)&&e.id!=='poloAtivo'&&e.id!=='poloPassivo'&&e.querySelector('table')).flatMap(e=>polo(e,oabs));
 }
 async function carregarTimeline(avisos){
  const caixa=document.getElementById('divTimeLine:divEventosTimeLine');
  const total=()=>Number(document.getElementById('totalPaginas')?.value||1),atual=()=>Number(document.getElementById('paginaAtual')?.value||1);
  const lista=()=>document.getElementById('divTimeLine:eventosTimeLineElement');
  if(!caixa||!lista())return;
  for(let i=0;i<60&&atual()<total();i++){
   const antes=lista().querySelectorAll('.media').length,pag=atual();
   caixa.scrollTop=caixa.scrollHeight;caixa.dispatchEvent(new Event('scroll'));
   let ok=false;for(let t=0;t<40;t++){await espera(250);if(atual()>pag||lista().querySelectorAll('.media').length>antes){ok=true;break;}}
   if(!ok){avisos.push('Nem todas as páginas de movimentações carregaram ('+atual()+' de '+total()+'). Role a lista até o fim e capture de novo.');break;}
  }
 }
 function movimentos(){
  const lista=document.getElementById('divTimeLine:eventosTimeLineElement');if(!lista)return [];
  const out=[];let dia='';
  // As páginas seguintes chegam dentro de blocos novos; por isso a busca é em toda a lista.
  for(const item of lista.querySelectorAll('.media.data, .media.interno')){
   const c=item.classList;
   if(c.contains('data')){const d=dataExtenso(txt(item));if(d)dia=d;continue;}
   if(!c.contains('interno')||!dia)continue;
   const corpo=item.querySelector('.media-body')||item;
   const docs=[...corpo.querySelectorAll('.anexos a')].map(a=>txt(a).replace(/^\d+\s*-\s*/,'')).filter(Boolean);
   const texto=txt(corpo.querySelector('.texto-movimento'))||docs[0]||'';
   if(!texto)continue;
   const icone=item.querySelector('.media-left .icon-auto');
   const autor=icone?['PA','PP','sistema','magistrado','servidor'].find(k=>icone.classList.contains(k))||'':'';
   const hora=(/(\d{2}:\d{2})/.exec(txt(corpo.querySelector('small.text-muted')))||[])[1]||'';
   out.push({data:dia,hora,texto,documentos:docs,autor});
  }
  return out;
 }
 async function abrirAba(id,alvo){
  if(document.getElementById(alvo))return document.getElementById(alvo);
  const aba=document.getElementById(id);if(!aba)return null;
  aba.click();
  for(let t=0;t<48;t++){await espera(250);const e=document.getElementById(alvo);if(e)return e;}
  return null;
 }
 function expedientes(tabela){
  if(!tabela)return [];
  return [...tabela.querySelectorAll(':scope > tbody > tr')].filter(tr=>tr.children.length>=4).map(tr=>{
   const c0=tr.children[0];const span=c0.querySelector('span > div > span')||c0;
   const divs=[...span.querySelectorAll(':scope > div')].map(txt);
   const ato=(divs[0]||'').replace(/\s*-\s*Prioridade:.*$/,'').trim();
   const destinatario=txt(span.querySelector('h6'));
   const meio=divs.find(d=>/\(\d{2}\/\d{2}\/\d{4}/.test(d))||'';
   const ciencia=divs.find(d=>/ci[eê]ncia/i.test(d))||'';
   const prazo=(/Prazo:\s*(.+)$/i.exec(proprio(span))||/Prazo:\s*(\d+\s*dias?(?:\s*[úu]teis)?|sem prazo)/i.exec(txt(c0))||[])[1]||'';
   const lim=dataBR(txt(tr.children[1]));
   const fechado=/^sim/i.test(txt(tr.children[tr.children.length-1]));
   return {ato,destinatario,expedicao:dataBR(meio).data,ciencia,prazo:prazo.trim(),limite:lim.data,fechado};
  }).filter(e=>e.ato);
 }
 function audiencias(tabela){
  if(!tabela)return [];
  const cab=[...tabela.querySelectorAll(':scope > thead th')].map(th=>txt(th).toLowerCase());
  const col=nome=>cab.findIndex(h=>h.includes(nome));
  const iData=col('data'),iTipo=col('tipo'),iSala=col('sala'),iSit=col('status'),iUni=col('unidade'),iLink=col('link');
  return [...tabela.querySelectorAll(':scope > tbody > tr')].map(tr=>{
   const cel=i=>i>=0&&tr.children[i]?txt(tr.children[i]):'';
   const d=dataBR(cel(iData));if(!d.data)return null;
   return {data:d.data,hora:d.hora,tipo:cel(iTipo),sala:[cel(iUni),cel(iSala)].filter(Boolean).join(' - '),situacao:cel(iSit),virtual:!!cel(iLink)||/virtual|videoconf/i.test(cel(iSala)+cel(iTipo))};
  }).filter(Boolean);
 }
 async function lerPje2(oabs,progresso){
  const avisos=[];const det=detalhes();
  const ativo=polo(document.getElementById('poloAtivo'),oabs),passivo=polo(document.getElementById('poloPassivo'),oabs),outros=outrosPolos(oabs);
  // A linha do tempo só existe na aba Autos.
  if(!await abrirAba('navbar:linkAbaAutos','divTimeLine:eventosTimeLineElement'))avisos.push('Não encontrei a linha do tempo. Abra a aba Autos e capture de novo.');
  progresso('Carregando todas as movimentações…');
  await carregarTimeline(avisos);
  const movs=movimentos();
  progresso('Lendo expedientes…');
  const tabExp=await abrirAba('navbar:linkAbaExpedientes','processoParteExpedienteMenuGridList');
  if(!tabExp)avisos.push('Não consegui ler a aba Expedientes.');
  const exps=expedientes(tabExp);
  if(tabExp&&tabExp.closest('form')?.querySelector('.rich-datascr'))avisos.push('A lista de expedientes tem mais de uma página; só a primeira foi lida.');
  progresso('Lendo audiências…');
  const tabAud=await abrirAba('navbar:linkAbaAudiencia','processoConsultaAudienciaGridList');
  if(!tabAud)avisos.push('Não consegui ler a aba Audiência.');
  const auds=audiencias(tabAud);
  document.getElementById('navbar:linkAbaAutos')?.click();
  if(!ativo.length&&!passivo.length)avisos.push('Não encontrei as partes do processo.');
  if(!ativo.concat(passivo).some(p=>p.nossoAdvogado))avisos.push('Nenhuma OAB do escritório aparece nas partes. Confira quem é o cliente antes de gravar.');
  return {
   numero:numeroDaTela(),classe:det['classe judicial']||'',assuntos:det['assunto']||'',orgao:det['órgão julgador']||det['orgão julgador']||'',jurisdicao:det['jurisdição']||'',
   autuacao:dataExtenso(det['autuação']||''),valorCausa:det['valor da causa']||'',gratuidade:det['justiça gratuita']||'',prioridade:det['prioridade']||'',segredo:det['segredo de justiça']||'',
   ativo,passivo,outros,movimentos:movs,expedientes:exps,audiencias:auds,avisos
  };
 }

 // ---------- PJe-JT (TRT13, /pjekz/) — em teste ----------
 async function lerKz(oabs,progresso){
  progresso('Lendo a tela do TRT…');
  const avisos=['Leitura do TRT13 ainda em teste: confira tudo antes de gravar.'];
  const movs=[];let dia='';
  const itens=document.querySelectorAll('pje-timeline li, .tl-item-container, [class*="tl-data"], [class*="tl-item"]');
  for(const e of itens){
   const t=txt(e);
   if(/tl-data/.test(e.className)&&!/tl-item/.test(e.className)){const d=dataExtenso(t)||dataBR(t).data;if(d)dia=d;continue;}
   if(!/tl-item-container/.test(e.className)&&e.tagName!=='LI')continue;
   const d=dataBR(t).data;if(d&&!dia)dia=d;
   const texto=txt(e.querySelector('.tl-item-conteudo, [class*="descricao"], a'))||t;
   if(dia&&texto)movs.push({data:dia,hora:(/(\d{2}:\d{2})/.exec(t)||[])[1]||'',texto:texto.slice(0,400),documentos:[],autor:''});
  }
  if(!movs.length)avisos.push('Não encontrei movimentações na tela. Abra a linha do tempo do processo.');
  const corpo=txt(document.body);
  const campo=r=>(r.exec(corpo)||[])[1]||'';
  const partes=sel=>[...document.querySelectorAll(sel)].map(e=>{const t=txt(e);return {nome:t.replace(/\s*\(.*$/,'').replace(/\s+-\s+(CPF|CNPJ).*$/,'').trim(),documento:(/(?:CPF|CNPJ):?\s*([\d./-]+)/.exec(t)||[])[1]||'',qualificacao:(/\(([^()]+)\)/.exec(t)||[])[1]||'',advogados:[],nossoAdvogado:oabs.some(o=>normOab(t).includes(o))};}).filter(p=>p.nome);
  const ativo=partes('[class*="polo-ativo"] [class*="nome"], #polo-ativo li'),passivo=partes('[class*="polo-passivo"] [class*="nome"], #polo-passivo li');
  if(!ativo.length&&!passivo.length)avisos.push('Não encontrei as partes; o cadastro precisará ser completado na revisão.');
  return {numero:numeroDaTela(),classe:campo(/Classe(?: judicial)?:?\s*([^\n]{3,80}?)\s{2}/),assuntos:'',orgao:campo(/[ÓO]rg[aã]o julgador:?\s*([^\n]{3,120}?)\s{2}/),jurisdicao:'',autuacao:dataBR(campo(/Autuad[oa](?: em)?:?\s*(\d{2}\/\d{2}\/\d{4})/)).data,valorCausa:campo(/Valor da causa:?\s*(R\$\s*[\d.,]+)/),gratuidade:'',prioridade:'',segredo:'',ativo,passivo,outros:[],movimentos:movs,expedientes:[],audiencias:[],avisos};
 }

 async function lerProcesso(opcoes){
  const oabs=(opcoes&&opcoes.oabs||[]).map(normOab).filter(Boolean);
  const progresso=opcoes&&opcoes.progresso||(()=>{});
  const base=tribunal();
  const dados=ehKz()?await lerKz(oabs,progresso):await lerPje2(oabs,progresso);
  return {id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())),capturadoEm:new Date().toISOString(),...base,endereco:location.origin+'/',...dados};
 }

 window.LeitorPJe={ehPaginaDeProcesso,lerProcesso,numeroDaTela,_teste:{dataBR,dataExtenso,normOab}};
})();
