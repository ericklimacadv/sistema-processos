// Offline, read-only inspection of an encrypted backup; restore only into a disposable directory.
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,lstatSync,realpathSync,readFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {restoreBackup} from './offline-backup.mjs';
export function auditRestoredBackup({input,password}){
 input=resolve(input);
 if(!lstatSync(input).isFile()||realpathSync(input)!==join(realpathSync(dirname(input)),input.split('/').at(-1)))throw Error('Backup precisa ser um arquivo regular.');
 const root=mkdtempSync(join(dirname(input),'.auditoria-restauracao-'));
 let db;
 try{
  const restored=restoreBackup({input,password,destination:join(root,'isolado')});
  db=new DatabaseSync(restored.database,{readOnly:true});
  const has=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n; // fixed internal names only
  for(const name of ['offices','users','memberships','sessions','private_documents','workspace_records','workspace_backups','workspace_backup_records'])if(!has(name))throw Error('Estrutura obrigatória ausente.');
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Banco inconsistente.');
  const sessions=count('sessions'),trusted=has('trusted_devices')?count('trusted_devices'):null;
  if(sessions!==0||(trusted!==null&&trusted!==0))throw Error('Sessões/dispositivos antigos presentes.');
  const mismatches=db.prepare('SELECT count(*) n FROM workspace_backups b WHERE b.record_count<>(SELECT count(*) FROM workspace_backup_records r WHERE r.backup_id=b.id)').get().n;
  if(mismatches!==0)throw Error('Contagem de backups internos divergente.');
  return {offices:count('offices'),users:count('users'),memberships:count('memberships'),records:count('workspace_records'),documents:count('private_documents'),backups:count('workspace_backups'),sessions,trusted,unhashedDocuments:db.prepare("SELECT count(*) n FROM private_documents WHERE sha256 IS NULL OR sha256=''").get().n};
 }finally{db?.close();rmSync(root,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 process.umask(0o077);
 try{
  const password=readFileSync(0,'utf8');
  const r=auditRestoredBackup({input:process.argv[2],password});
  console.log('Pacote cifrado autenticado e restaurado em cópia SQLite descartável.');
  console.log('Integridade do banco, vínculos e contagens dos backups internos: conferidos.');
  console.log('Escritórios: '+r.offices+' | Usuários: '+r.users+' | Vínculos: '+r.memberships+' | Registros: '+r.records+' | Documentos: '+r.documents+' | Backups internos: '+r.backups);
  console.log('Sessões restauradas: '+r.sessions+' | Dispositivos confiáveis: '+(r.trusted===null?'tabela ainda não existia':r.trusted));
  console.log('Documentos sem hash original: '+r.unhashedDocuments);
  console.log('RESTAURAÇÃO LOCAL ISOLADA: APROVADA. Nenhuma alteração na Cloudflare.');
 }catch{console.error('RESTAURAÇÃO LOCAL: NÃO APROVADA. Senha, arquivo, estrutura ou integridade não confirmados. Nenhum dado enviado.');process.exitCode=1;}
}
