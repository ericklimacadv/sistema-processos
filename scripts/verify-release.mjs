import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2]==='pilot'?'dist-pilot/client':'dist-release/client';
const scan=dir=>readdirSync(dir).flatMap(name=>{const p=join(dir,name);return statSync(p).isDirectory()?scan(p):[p]});
const files=scan(root);
const text=files.filter(f=>/\.(js|html|css)$/.test(f)).map(f=>readFileSync(f,'utf8')).join('\n');
for(const forbidden of ['MayaraTeste123','PauloTeste123','Teste123','teste@exemplo.com','mayara@example.test','paulo@example.test'])if(text.includes(forbidden))throw new Error('Credencial demonstrativa na compilação: '+forbidden);
if(!files.some(f=>f.endsWith('/_headers')))throw new Error('Cabeçalhos de segurança ausentes');
if(!files.some(f=>f.endsWith('/index.html')))throw new Error('HTML ausente');
if(files.some(f=>f.endsWith('.map')))throw new Error('Source map público detectado');
const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
let checked=0;const problems=[];
for(const [path,meta] of Object.entries(lock.packages)){if(!path)continue;try{const installed=JSON.parse(readFileSync(join(path,'package.json'),'utf8'));if(installed.version!==meta.version)problems.push(path+': versão divergente');checked++;}catch(e){if(!meta.optional)problems.push(path+': ausente');}}
if(problems.length)throw new Error(problems.join('\n'));
console.log('Compilação sem credenciais demo e sem source maps; '+checked+' dependências instaladas conferidas com lockfile. Não é auditoria de CVEs.');
