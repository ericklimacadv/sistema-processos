// Falha se dois arquivos do repositório diferem apenas em maiúsculas/minúsculas.
// macOS e Windows não distinguem esses nomes; o Linux do CI distingue.
import {execFileSync} from 'node:child_process';
const files=execFileSync('git',['ls-files'],{encoding:'utf8'}).split('\n').filter(Boolean);
const seen=new Map(),clashes=[];
for(const f of files){const k=f.toLowerCase().replace(/\.(tsx?|mjs|js)$/,'');if(seen.has(k))clashes.push(seen.get(k)+' <-> '+f);else seen.set(k,f);}
if(clashes.length){console.error('Nomes que colidem em sistemas sem distinção de maiúsculas:\n'+clashes.join('\n'));process.exit(1);}
console.log('Nomes de arquivos sem colisão de maiúsculas/minúsculas.');
