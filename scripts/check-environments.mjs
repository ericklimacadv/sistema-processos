import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {validateConfig} from './check-production-config.mjs';
export function validatePair(staging,production){
 const errors=[...validateConfig(staging).map(e=>'Homologação: '+e),...validateConfig(production).map(e=>'Produção: '+e)];
 const fields=[
 ['Worker',c=>c.name],['Origem',c=>c.vars?.APP_ORIGIN],
 ['Banco D1',c=>c.d1_databases?.find(d=>d.binding==='DB')?.database_id],
 ['Bucket R2',c=>c.r2_buckets?.find(d=>d.binding==='DOCUMENTS')?.bucket_name],
 ['Scanner',c=>c.services?.find(d=>d.binding==='SCANNER')?.service]
 ];
 for(const [label,get] of fields)if(get(staging)&&get(staging)===get(production))errors.push(label+' deve ser separado entre os ambientes.');
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
 const read=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\s*\/\/.*$/gm,''));
 const errors=validatePair(read(process.argv[2]),read(process.argv[3]));
 if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Separação estrutural aprovada; recursos remotos não consultados.');
 }catch{console.error('Uso: node scripts/check-environments.mjs HOMOLOGACAO.jsonc PRODUCAO.jsonc');process.exitCode=1;}
}
