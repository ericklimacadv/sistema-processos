#!/bin/bash
# Atualiza SOMENTE a homologação com o código desta pasta. Não toca produção.
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
node -e 'if(+process.versions.node.split(".")[0]<22){console.error("Node.js 22 ou posterior necessário.");process.exit(1)}'
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Há alterações locais não confirmadas; abortado."; exit 1; }
echo "Versão: $(git rev-parse --short HEAD) ($(git rev-parse --abbrev-ref HEAD))"
npm ci
npm test
npm run build:pilot
./node_modules/.bin/wrangler whoami >/dev/null 2>&1 || ./node_modules/.bin/wrangler login
node scripts/homologar.mjs
