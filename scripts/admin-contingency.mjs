// Generates a local, single-incident recovery package. Never connects to any service.
import {randomBytes,scryptSync} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
export function generateRecovery(target,incident,out){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(target)||!/^[a-zA-Z0-9_-]{8,80}$/.test(incident)||!out)throw new Error('Identificador, incidente e diretório válidos são obrigatórios.');
 const password=randomBytes(24).toString('hex'),salt=randomBytes(16).toString('hex');
 const hash='v3:'+scryptSync(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex');
 const dir=resolve(out);
 mkdirSync(dir,{mode:0o700});
 writeFileSync(join(dir,'recovery.sql'),"INSERT INTO admin_contingency_requests(target_id,incident,password_hash,salt) VALUES('"+target+"','"+incident+"','"+hash+"','"+salt+"');\n",{mode:0o600,flag:'wx'});
 writeFileSync(join(dir,'temporary-password.txt'),password+'\n',{mode:0o600,flag:'wx'});
 return dir;
}
if(process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname){
 try{
 const [target,incident,out,confirm]=process.argv.slice(2);
 if(confirm!=='GERAR-CONTINGENCIA')throw new Error('Uso: node scripts/admin-contingency.mjs ID INCIDENTE DIRETORIO GERAR-CONTINGENCIA');
 generateRecovery(target,incident,out);
 console.log('Pacote local gerado. Proteja a senha provisória; nenhuma alteração no banco foi executada.');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
