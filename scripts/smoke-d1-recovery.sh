#!/usr/bin/env bash
# Teste descartável de exportação/importação D1, sem credenciais ou acesso remoto.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
w="$root/node_modules/.bin/wrangler"
test -x "$w"
umask 077
export WRANGLER_SEND_METRICS=false
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for d in source restored; do
  mkdir "$tmp/$d"
  cp -R migrations "$tmp/$d/"
  cat > "$tmp/$d/wrangler.jsonc" <<'JSON'
{"name":"sp-recovery-test-local","compatibility_date":"2026-12-08","d1_databases":[{"binding":"DB","database_name":"sp-recovery-test-local","database_id":"00000000-0000-0000-0000-000000000000","migrations_dir":"migrations"}]}
JSON
done
cd "$tmp/source"
"$w" d1 migrations apply DB --local > "$tmp/migrations.log" 2>&1 || { tail -25 "$tmp/migrations.log"; exit 1; }
"$w" d1 execute DB --local --command "INSERT INTO offices(id,name) VALUES('el','EL teste'),('pn','PNADV teste'); INSERT INTO clients(id,office_id,name) VALUES('ficticio','el','Cliente EL fictício'),('ficticio','pn','Cliente PNADV fictício');" > "$tmp/seed.log" 2>&1 || { tail -25 "$tmp/seed.log"; exit 1; }
"$w" d1 export DB --local --output "$tmp/backup.sql" > "$tmp/export.log" 2>&1 || { head -15 "$tmp/export.log"; exit 1; }
cd "$tmp/restored"
"$w" d1 execute DB --local --file "$tmp/backup.sql" > "$tmp/import.log" 2>&1 || { tail -25 "$tmp/import.log"; exit 1; }
"$w" d1 execute DB --local --command "SELECT office_id,count(*) contador FROM clients GROUP BY office_id ORDER BY office_id; PRAGMA quick_check; PRAGMA foreign_key_check;" --json > "$tmp/result.json"
node --input-type=module - "$tmp/result.json" <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.equal(r.length,3);
assert.ok(r.every(x=>x.success));
assert.deepEqual(r[0].results,[{office_id:'el',contador:1},{office_id:'pn',contador:1}]);
assert.deepEqual(r[1].results,[{quick_check:'ok'}]);
assert.deepEqual(r[2].results,[]);
console.log('PASS: exportação D1, importação isolada, um cliente por escritório, integridade e chaves estrangeiras.');
JS
node --input-type=module - "$root" "$tmp" <<'JS'
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
const [root,tmp]=process.argv.slice(2);
const {importDump,packageDatabase}=await import(pathToFileURL(join(root,'scripts/pilot-cloud-backup.mjs')));
const {restoreBackup}=await import(pathToFileURL(join(root,'scripts/offline-backup.mjs')));
const database=importDump(join(tmp,'backup.sql'),tmp);
const output=join(tmp,'pilot.spbackup'),password='Senha-ficticia-2026-long';
assert.deepEqual(await packageDatabase({database,objectsDir:join(tmp,'objects'),output,password,fetchObject:()=>{throw Error('unexpected object')}}),{documents:0,objects:0,verified:true});
const r=restoreBackup({input:output,destination:join(tmp,'recovered-pilot'),password});
const db=new DatabaseSync(r.database);
assert.equal(db.prepare('SELECT COUNT(*) n FROM clients').get().n,2);
db.close();
console.log('PASS: importação Wrangler e pacote cifrado com recuperação independente.');
JS
