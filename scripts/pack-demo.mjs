import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
const source=resolve('dist-demo/index.html');
let html=readFileSync(source,'utf8');
html=html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,path)=>'<script type="module">'+readFileSync(resolve(dirname(source),path),'utf8').replace(/<\/script/gi,'<\\/script')+'</script>');
html=html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,path)=>'<style>'+readFileSync(resolve(dirname(source),path),'utf8')+'</style>');
// Prevent accidental network calls even if future demo code changes.
html=html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">');
writeFileSync('../Sistema-de-Processos-Preview.html',html);
console.log('Prévia offline: ../Sistema-de-Processos-Preview.html');
