#!/usr/bin/env bash
# Runs only against disposable Wrangler storage; no remote actions.
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
export SP_SMOKE_ORIGIN="http://127.0.0.1:${SP_SMOKE_PORT:-8789}"
if curl --max-time 1 -s "$SP_SMOKE_ORIGIN/" >/dev/null; then echo "Porta já em uso; escolhe outra em SP_SMOKE_PORT." >&2; exit 1; fi
export SP_SMOKE_BOOTSTRAP="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
tmp="$(mktemp -d)"
config="$(mktemp ./wrangler.smoke-XXXXXXXX.local.jsonc)"
pid=""
cleanup(){ if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -f "$config"; rm -rf "$tmp"; }
trap cleanup EXIT
node - "$config" <<'JS'
const fs=require('node:fs'),crypto=require('node:crypto');
const c=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));
c.name='sistema-processos-smoke-local';
c.assets.directory='./dist-release/client';
c.vars={APP_ORIGIN:process.env.SP_SMOKE_ORIGIN,BOOTSTRAP_SECRET:process.env.SP_SMOKE_BOOTSTRAP,MFA_KEY:crypto.randomBytes(32).toString('hex'),REQUIRE_PRIVATE_STORAGE:'1',REQUIRE_DOCUMENT_SCAN:'1'};
c.r2_buckets=[{binding:'DOCUMENTS',bucket_name:'sistema-processos-smoke-local'}];
fs.writeFileSync(process.argv[2],JSON.stringify(c,null,2),{mode:0o600});
JS
test -f dist-release/client/index.html || npm run build:release
node_modules/.bin/wrangler d1 migrations apply DB --local --config "$config" --persist-to "$tmp"
node_modules/.bin/wrangler dev --local --config "$config" --ip 127.0.0.1 --port "${SP_SMOKE_PORT:-8789}" --persist-to "$tmp" >"$tmp/worker.log" 2>&1 &
pid=$!
for i in $(seq 1 30); do
  if curl --max-time 1 -s "$SP_SMOKE_ORIGIN/api/me" >/dev/null; then break; fi
  kill -0 "$pid" 2>/dev/null || { tail -20 "$tmp/worker.log"; exit 1; }
  sleep 1
done
if [ "${SP_BROWSER_LIVE:-0}" = 1 ]; then
  python tests/browser_live_smoke.py || { tail -20 "$tmp/worker.log"; exit 1; }
else
  node --experimental-strip-types tests/worker_smoke.mjs || { tail -20 "$tmp/worker.log"; exit 1; }
fi
