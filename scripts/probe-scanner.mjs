// Verificação exclusivamente com dados fictícios. Não modifica D1, R2 ou Workers.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {stagingNames} from './check-staging-deploy.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const clean=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
// Amostra padronizada inofensiva para o teste de antivírus, não malware.
const eicar=Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
export function validateScannerTarget(c){
 let url;try{url=new URL(c.vars.SCANNER_ORIGIN)}catch{}
 if(c?.name!==stagingNames.scanner||c?.main!=='bridge.ts'||c?.workers_dev!==false||c?.preview_urls!==false||c?.route||c?.routes?.length||c?.env||!url||url.protocol!=='https:'||url.origin!==c.vars.SCANNER_ORIGIN||url.username||url.password||url.hostname.endsWith('.workers.dev')||/localhost|SUBSTITUIR|PLACEHOLDER/i.test(url.hostname)||Object.keys(c.vars).some(k=>/SECRET|TOKEN|PASSWORD|KEY/i.test(k)))throw Error('Configuração exclusiva e privada do scanner de homologação obrigatória.');
 return url.origin;
}
async function limitedJSON(response){
 if(!response.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw Error('Resposta não é JSON.');
 const reader=response.body?.getReader();if(!reader)throw Error('Resposta vazia.');
 const decoder=new TextDecoder();let n=0,raw='';
 try{while(true){const chunk=await reader.read();if(chunk.done)break;n+=chunk.value.length;if(n>4096){void reader.cancel();throw Error('Resposta excessiva.');}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();return JSON.parse(raw);}
 finally{reader.releaseLock()}
}
export async function probeScanner({config,token,confirm,fetcher=fetch}){
 if(confirm!=='TESTAR-SCANNER-HOMOLOGACAO')throw Error('Confirmação explícita necessária.');
 const origin=validateScannerTarget(config);
 if(!/^[a-f0-9]{64}$/i.test(token??''))throw Error('Credencial ausente ou inválida.');
 const wrong=randomBytes(32).toString('hex');
 const cases=[
  {name:'autenticação ausente',body:clean,auth:null,status:401},
  {name:'credencial incorreta',body:clean,auth:wrong,status:401},
  {name:'hash divergente',body:clean,auth:token,hash:'0'.repeat(64),status:400},
  {name:'limite de tamanho',body:Buffer.alloc(524289),auth:token,status:413},
  {name:'PDF fictício limpo',body:clean,auth:token,status:200,verdict:'clean'},
  {name:'EICAR inofensivo',body:eicar,auth:token,status:200,verdict:'malicious'}
 ];
 const checks=[];
 for(const c of cases){
  const hash=c.hash??digest(c.body);
  const headers={'Content-Type':'application/octet-stream','X-Content-SHA256':hash};
  if(c.auth)headers.Authorization='Bearer '+c.auth;
  let response;
  try{
   response=await fetcher(origin+'/scan',{method:'POST',headers,body:c.body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(response.status!==c.status)throw Error('Status inesperado.');
   if(c.verdict){
    const data=await limitedJSON(response);
    if(data?.sha256!==hash||data?.verdict!==c.verdict)throw Error('Resultado inconsistente.');
   }else{void response.body?.cancel();}
   checks.push(c.name);
  }catch{throw Error('Verificação reprovada: '+c.name+'. Nenhum detalhe sensível foi registrado.');}
 }
 return {approved:true,checks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [file,confirm]=process.argv.slice(2);
 try{
  if(!file)throw Error('Informe o arquivo de configuração do bridge de homologação.');
  const config=JSON.parse(readFileSync(file,'utf8').replace(/^\s*\/\/.*$/gm,''));
  const result=await probeScanner({config,token:process.env.SP_SCANNER_TOKEN,confirm});
  for(const name of result.checks)console.log('PASS: '+name);
  console.log('Gateway aprovado neste teste. Ainda é necessário validar bridge e aplicação.');
 }catch(e){console.error(e.message);process.exitCode=1}
}
