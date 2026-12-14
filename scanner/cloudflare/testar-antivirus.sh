#!/usr/bin/env bash
# Teste exclusivamente local. Não publica imagem nem modifica a Cloudflare.
set -euo pipefail
cd "$(dirname "$0")"
if ! docker info >/dev/null 2>&1; then
 echo "Abra o Docker Desktop e aguarde o motor inicializar. Depois execute novamente."
 exit 1
fi
umask 077
tmp="$(mktemp -d)"
name="sp-scanner-test-$(openssl rand -hex 6)"
cleanup(){ docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
date_utc="$(date -u +%F)"
image="sp-scanner-homologacao:local-$date_utc"
echo "1/3 Preparando a imagem Linux para a Cloudflare. Pode levar alguns minutos."
docker buildx build --load --platform linux/amd64 --build-arg "SIGNATURE_DAY=$date_utc" -t "$image" -f scanner/cloudflare/Dockerfile scanner
echo "2/3 Iniciando contêiner isolado, sem internet, sem portas públicas e sem dados reais."
printf 'SCANNER_TOKEN=%s\n' "$(openssl rand -hex 32)" > "$tmp/scanner.env"
docker run --detach --rm --name "$name" --platform linux/amd64 --network none --memory 4g --env-file "$tmp/scanner.env" "$image" >/dev/null
echo "3/3 Aguardando o motor de antivírus e conferindo arquivos fictícios."
docker exec -i "$name" node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const token=process.env.SCANNER_TOKEN;
const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const eicar=Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
async function scan(bytes,{auth=token,hash=createHash('sha256').update(bytes).digest('hex')}={}){
 const res=await fetch('http://127.0.0.1:8788/scan',{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/octet-stream','X-Content-SHA256':hash},body:bytes,signal:AbortSignal.timeout(8000)});
 return {status:res.status,data:await res.json()};
}
let ready=false;
for(let i=0;i<40;i++){
 try{const r=await scan(pdf);if(r.status===200&&r.data.verdict==='clean'&&r.data.sha256===createHash('sha256').update(pdf).digest('hex')){ready=true;break;}}catch{}
 await wait(3000);
}
assert.ok(ready,'ClamAV não ficou pronto ou as assinaturas não estão atualizadas.');
console.log('PASS: PDF fictício limpo.');
const bad=await scan(eicar);
assert.equal(bad.status,200);assert.equal(bad.data.verdict,'malicious');assert.equal(bad.data.sha256,createHash('sha256').update(eicar).digest('hex'));
console.log('PASS: amostra de teste EICAR detectada.');
assert.equal((await scan(pdf,{auth:'wrong'})).status,401);
console.log('PASS: credencial inválida rejeitada.');
assert.equal((await scan(pdf,{hash:'0'.repeat(64)})).status,400);
console.log('PASS: hash divergente rejeitado.');
assert.equal((await scan(Buffer.alloc(524289))).status,413);
console.log('PASS: limite de tamanho respeitado.');
JS
echo "TESTE LOCAL CONCLUIDO. Nada foi publicado na Cloudflare."
