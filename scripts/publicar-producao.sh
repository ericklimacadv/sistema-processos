#!/bin/bash
# Publica esta versão em PRODUÇÃO com confirmações. Ver scripts/publicar-producao.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Há alterações locais não confirmadas; abortado."; exit 1; }
echo "Versão: $(git rev-parse --short HEAD) ($(git rev-parse --abbrev-ref HEAD))"
npm ci
npm test
npx tsc --noEmit
npx vite build --config vite.release.config.ts --mode production
npx esbuild worker/production.ts --bundle --platform=browser --external:node:crypto --format=esm --outfile=dist-release/production.mjs
node scripts/verify-release.mjs
./node_modules/.bin/wrangler whoami >/dev/null 2>&1 || ./node_modules/.bin/wrangler login
node scripts/publicar-producao.mjs
