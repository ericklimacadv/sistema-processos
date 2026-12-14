#!/usr/bin/env bash
# Implantação explícita somente do scanner privado, sem tocar no Worker jurídico.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
account='a814dc4c350becdb8afc04afaf5cf32a'
command -v node >/dev/null || { echo 'Node.js não encontrado.'; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Abra o Docker Desktop.'; exit 1; }
umask 077
tmp="$(mktemp -d)"
cfg=scanner/wrangler.container.local.jsonc
probe=scanner/cloudflare/probe/wrangler.local.jsonc
pid=''
cleanup(){ if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -f "$cfg" "$probe"; rm -rf "$tmp"; }
trap cleanup EXIT
echo 'Preparando Wrangler oficial...'
npm install --prefix "$tmp" --no-audit --no-fund --no-save wrangler@4.171.1
wrangler(){ "$tmp/node_modules/.bin/wrangler" "$@"; }
echo 'Conferindo conta Cloudflare...'
if ! wrangler whoami 2>&1 | grep -F "$account" >/dev/null; then
 echo 'A conta correta não está autenticada. Abrindo login Cloudflare.'
 wrangler login
 wrangler whoami 2>&1 | grep -F "$account" >/dev/null || { echo 'Conta Cloudflare não confirmada. Nenhuma publicação realizada.'; exit 1; }
fi
echo 'Será publicado APENAS o scanner privado de homologação.'
echo 'A execução de Containers pode gerar consumo adicional no plano Workers Paid.'
printf 'Para autorizar publicação e teste na nuvem, digite PUBLICAR e pressione Enter: '
read -r answer
[ "$answer" = PUBLICAR ] || { echo 'Cancelado.'; exit 0; }
node --input-type=module - "$account" <<'JS'
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
const account=process.argv[2],config=JSON.parse(fs.readFileSync('scanner/wrangler.container.example.jsonc','utf8'));
config.account_id=account;
config.containers[0].images.base.build_vars.SIGNATURE_DAY=new Date().toISOString().slice(0,10);
fs.writeFileSync('scanner/wrangler.container.local.jsonc',JSON.stringify(config,null,2));
const probe={name:'sistema-processos-scanner-probe-local',main:'worker.ts',account_id:account,compatibility_date:'2026-12-08',workers_dev:false,preview_urls:false,observability:{enabled:false},services:[{binding:'SCANNER',service:config.name,remote:true}],vars:{PROBE_NONCE:randomBytes(32).toString('hex')}};
fs.writeFileSync('scanner/cloudflare/probe/wrangler.local.jsonc',JSON.stringify(probe,null,2));
JS
node scripts/check-container-scanner.mjs "$cfg"
echo 'Publicando scanner privado. Pode levar alguns minutos...'
wrangler deploy --config "$cfg"
echo 'Verificando credencial interna do scanner...'
wrangler secret list --config "$cfg" --format json > "$tmp/secrets.json"
if node --input-type=module - "$tmp/secrets.json" <<'JS'
import fs from 'node:fs';
const a=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!Array.isArray(a))throw Error('Resposta de segredos inválida.');
process.exitCode=a.some(x=>x.name==='SCANNER_TOKEN')?0:2;
JS
then echo 'Credencial existente preservada.'
else
 rc=$?
 [ "$rc" = 2 ] || { echo 'Não foi possível conferir a credencial. Interrompido.'; exit 1; }
 openssl rand -hex 32 | wrangler secret put SCANNER_TOKEN --config "$cfg"
fi
echo 'Scanner publicado; iniciando verificação via binding remoto e proxy local.'
port="$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")"
nonce="$(node -p "JSON.parse(require('fs').readFileSync('$probe','utf8')).vars.PROBE_NONCE")"
# Execute from local ephemeral environment; no deploy of probe and no open external route.
# Start the actual CLI executable (npm exec child) in background; cleanup closes it.
"$tmp/node_modules/.bin/wrangler" dev --config "$probe" --ip 127.0.0.1 --port "$port" > "$tmp/probe.log" 2>&1 &
pid=$!
for i in $(seq 1 18); do
 if curl --noproxy '*' --silent --fail --max-time 25 -H "X-SP-Probe: $nonce" "http://127.0.0.1:$port/run" > "$tmp/result.json" && node -e "const r=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));if(!r.ok||r.checks?.length!==3)process.exit(1);console.log(r.checks.join(' | '));" "$tmp/result.json"; then
  echo 'SCANNER NA CLOUDFLARE: TESTE REMOTO CONCLUIDO.'
  echo 'Sistema jurídico permanece inalterado. Envie apenas esta mensagem de conclusão.'
  exit 0
 fi
 sleep 5
done
echo 'Scanner publicado, mas teste remoto não confirmado. Não liberar anexos.'
exit 1
