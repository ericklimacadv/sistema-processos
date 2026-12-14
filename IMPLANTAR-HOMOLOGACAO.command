#!/bin/bash
# Somente ambiente de homologação. Não configura senhas nem publica produção.
set -euo pipefail
cd "$(dirname "$0")"
readonly CFG=wrangler.pilot.local.jsonc
readonly TARGET=sistema-processos-homologacao
readonly D1=c5baa823-74cb-454a-b869-29376f60e700
export WRANGLER_SEND_METRICS=false
if [[ "${1:-}" != "" && "${1:-}" != "--check" ]]; then
  echo "Uso: $0 [--check]"; exit 2
fi
command -v node >/dev/null && command -v npm >/dev/null || {
  echo "Instale Node.js LTS (22 ou posterior) do site oficial https://nodejs.org/ e execute novamente."; exit 1;
}
node -e 'if (+process.versions.node.split(".")[0]<22) { console.error("Node.js 22 ou posterior necessário."); process.exit(1); }'
node --input-type=module - "$CFG" <<'JS'
import { readFileSync } from 'node:fs';
const c=JSON.parse(readFileSync(process.argv[2],'utf8'));
if (c.name!=='sistema-processos-homologacao' || c.account_id!=='a814dc4c350becdb8afc04afaf5cf32a' || c.vars?.ACCESS_EMAILS!=='erick-coutinho@hotmail.com' || c.vars?.APP_ORIGIN!=='https://sistema-processos-homologacao.sistema-barone.workers.dev' || c.vars?.ACCESS_TEAM!=='https://shy-bonus-5848.cloudflareaccess.com' || c.vars?.ACCESS_AUD!=='a48b784761ab97828df53310c03e484f8390f5842ec9586212352627f6e76ce3' || c.workers_dev!==false || c.preview_urls!==false || c.route || c.routes || c.env || c.assets?.run_worker_first!==true) {
 console.error('Configuração não corresponde ao alvo privado verificado. Abortado.'); process.exit(1);
}
JS
SP_EXPECTED_STAGING_D1="$D1" node scripts/check-pilot-config.mjs "$CFG"
if [[ "${1:-}" != "--check" || ! -x node_modules/.bin/wrangler ]]; then
  npm ci
fi
npm test
npm run build:pilot
./node_modules/.bin/wrangler deploy --config "$CFG" --dry-run
echo "Pré-verificação concluída."
if [[ "${1:-}" == "--check" ]]; then exit 0; fi
echo
echo "ETAPA REMOTA — apenas $TARGET. O endereço ficará desativado até conferir a política Access."
echo "Nenhum dado real, senha ou chave é transferido por este assistente."
echo "Autentique usando sua própria conta Cloudflare:"
./node_modules/.bin/wrangler login
./node_modules/.bin/wrangler whoami
echo "Confira que a conta exibida é a conta Cloudflare original de Erick."
echo "Digite exatamente $TARGET para iniciar a implantação privada; qualquer outro texto cancela."
read -r confirmation
[[ "$confirmation" == "$TARGET" ]] || { echo "Cancelado; nenhum código implantado."; exit 0; }
./node_modules/.bin/wrangler deploy --config "$CFG" --keep-vars
echo
echo "Implantação concluída pelo Wrangler. NÃO habilite workers.dev antes de conferir Access individual, sem bypass nem previews."
echo "Ainda será necessário cadastrar os segredos MFA_KEY e BOOTSTRAP_SECRET, ativar a rota protegida e testar os perfis."
echo "Envie ao ChatGPT somente a mensagem de resultado (sem tokens ou senhas)."
