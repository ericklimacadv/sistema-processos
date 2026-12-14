// Local-only disaster recovery prototype. No Cloudflare or network calls.
import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync,statSync,realpathSync} from 'node:fs';
import {join,resolve,dirname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,scryptSync,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const MAGIC=Buffer.from('SPBACKUP1');
const MAX=64*1024*1024;
const hash=b=>createHash('sha256').update(b).digest('hex');
const key=(password,salt)=>{
 if(typeof password!=='string'||password.length<16)throw new Error('Senha de backup deve ter pelo menos 16 caracteres.');
 return scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
};
const boundedRead=path=>{if(statSync(path).size>MAX)throw new Error('Limite experimental de 64 MiB excedido.');return readFileSync(path)};
function assertDatabase(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Banco inconsistente.');
}
function records(db){return db.prepare('SELECT office_id,id,size,content,object_key,sha256 FROM private_documents ORDER BY office_id,id').all()}
function validKey(row){return /^[a-zA-Z0-9_-]+$/.test(row.office_id)&&/^[a-zA-Z0-9_-]+$/.test(row.id)&&row.object_key==='private/'+row.office_id+'/'+row.id}
function verify(row,bytes){
 if(bytes.length!==row.size||(row.sha256&&hash(bytes)!==row.sha256))throw new Error('Documento ausente ou com integridade inválida.');
}
function encrypt(payload,password){
 const salt=randomBytes(16),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(password,salt),iv);
 cipher.setAAD(MAGIC);
 return Buffer.concat([MAGIC,salt,iv,cipher.update(payload),cipher.final(),cipher.getAuthTag()]);
}
function decrypt(blob,password){
 if(blob.length<MAGIC.length+44||!blob.subarray(0,MAGIC.length).equals(MAGIC))throw new Error('Formato de backup inválido.');
 const n=MAGIC.length,decipher=createDecipheriv('aes-256-gcm',key(password,blob.subarray(n,n+16)),blob.subarray(n+16,n+28));
 decipher.setAAD(MAGIC);decipher.setAuthTag(blob.subarray(-16));
 return Buffer.concat([decipher.update(blob.subarray(n+28,-16)),decipher.final()]);
}
export async function createBackup({database,objectsDir,output,password}){
 const temp=mkdtempSync(join(tmpdir(),'sp-backup-')),snapshot=join(temp,'snapshot.sqlite');
 let db;
 try{
  db=new DatabaseSync(database,{readOnly:true});
  await backup(db,snapshot);db.close();db=new DatabaseSync(snapshot,{readOnly:true});assertDatabase(db);
  const data=boundedRead(snapshot),objects=[];let size=data.length;
  for(const row of records(db)){
   if(!row.object_key){verify(row,Buffer.from(row.content,'base64'));continue}
   if(!objectsDir||!validKey(row))throw new Error('Diretório de objetos ausente ou chave inválida.');
   const root=realpathSync(objectsDir),path=realpathSync(join(root,row.object_key));
   if(!path.startsWith(root+sep))throw new Error('Objeto fora do diretório autorizado.');
   const bytes=boundedRead(path);verify(row,bytes);size+=bytes.length;if(size>MAX/2)throw new Error('Limite experimental do pacote excedido.');
   objects.push({key:row.object_key,sha256:hash(bytes),data:bytes.toString('base64')});
  }
  const payload=Buffer.from(JSON.stringify({version:1,database:data.toString('base64'),databaseHash:hash(data),objects}));
  if(payload.length>MAX-128)throw new Error('Limite experimental do pacote excedido.');
  writeFileSync(output,encrypt(payload,password),{flag:'wx',mode:0o600});
  return {documents:records(db).length,objects:objects.length};
 }finally{db?.close();rmSync(temp,{recursive:true,force:true})}
}
export function restoreBackup({input,destination,password}){
 const payload=JSON.parse(decrypt(boundedRead(input),password).toString('utf8'));
 if(payload.version!==1||!Array.isArray(payload.objects)||typeof payload.database!=='string')throw new Error('Formato interno inválido.');
 const data=Buffer.from(payload.database,'base64');if(hash(data)!==payload.databaseHash)throw new Error('Banco adulterado.');
 // Never overwrite a live database or existing directory.
 mkdirSync(destination,{mode:0o700});let db;
 try{
  const database=join(destination,'database.sqlite'),objectsDir=join(destination,'objects');
  writeFileSync(database,data,{flag:'wx',mode:0o600});db=new DatabaseSync(database);assertDatabase(db);
  const objects=new Map(payload.objects.map(o=>[o.key,o]));
  if(objects.size!==payload.objects.length)throw new Error('Objetos duplicados.');
  mkdirSync(objectsDir,{mode:0o700});
  for(const row of records(db)){
   if(!row.object_key){verify(row,Buffer.from(row.content,'base64'));continue}
   if(!validKey(row))throw new Error('Chave de objeto inválida.');
   const item=objects.get(row.object_key);if(!item)throw new Error('Objeto ausente.');
   const bytes=Buffer.from(item.data,'base64');verify(row,bytes);if(hash(bytes)!==item.sha256)throw new Error('Objeto adulterado.');
   const path=join(objectsDir,row.object_key);mkdirSync(dirname(path),{recursive:true,mode:0o700});writeFileSync(path,bytes,{flag:'wx',mode:0o600});objects.delete(row.object_key);
  }
  if(objects.size)throw new Error('Objetos não referenciados.');
  // Invalidate restored sessions; never resurrect credentials for an old session.
  db.exec('BEGIN');
  try{
   db.exec('DELETE FROM sessions');
   if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trusted_devices'").get())db.exec('DELETE FROM trusted_devices');
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  assertDatabase(db);db.close();db=undefined;
  return {database,objectsDir};
 }catch(e){db?.close();rmSync(destination,{recursive:true,force:true});throw e}
}
export function verifyBackup({input,password}){
 const root=mkdtempSync(join(tmpdir(),'sp-verify-'));
 try{restoreBackup({input,password,destination:join(root,'restored')});return {verified:true};}
 finally{rmSync(root,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,a,b,c]=process.argv.slice(2),password=process.env.SP_BACKUP_PASSWORD;
 try{
 if(mode==='create'&&a&&b)console.log(await createBackup({database:a,output:b,objectsDir:c,password}));
 else if(mode==='verify'&&a)console.log(verifyBackup({input:a,password}));
 else if(mode==='restore'&&a&&b)console.log(restoreBackup({input:a,destination:b,password}));
 else throw new Error('Uso: create BANCO.SQlite PACOTE.spbackup [DIR_OBJETOS] | verify PACOTE.spbackup | restore PACOTE.spbackup NOVO_DIRETORIO');
 }catch(e){console.error('Backup/recuperação não concluído:',e.message);process.exitCode=1}
}
