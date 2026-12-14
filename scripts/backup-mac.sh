#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
export WRANGLER_SEND_METRICS=false
export SP_EXPECTED_STAGING_D1=c5baa823-74cb-454a-b869-29376f60e700
account=a814dc4c350becdb8afc04afaf5cf32a
node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)' || { echo 'Instale Node.js 24 ou superior.'; exit 1; }
if [ "$(uname -s)" = Darwin ]; then
 if ! fdesetup status | grep -q 'FileVault is On'; then
  echo 'Ative o FileVault antes de baixar dados de contas. Nenhuma exportação realizada.'
  exit 1
 fi
fi
node scripts/check-pilot-config.mjs wrangler.pilot.local.jsonc
npm install --no-audit --no-fund --save-exact wrangler@4.171.1
if ! ./node_modules/.bin/wrangler whoami 2>&1 | grep -F "$account" >/dev/null; then
 ./node_modules/.bin/wrangler login
 ./node_modules/.bin/wrangler whoami 2>&1 | grep -F "$account" >/dev/null || { echo 'Conta incorreta. Nenhuma exportação realizada.'; exit 1; }
fi
echo 'Feche o sistema e garanta que ninguém esteja gravando dados durante o backup.'
echo 'A exportação pode bloquear o banco temporariamente; nenhum deploy ou alteração será realizado.'
printf 'Para confirmar a exportação privada, digite BACKUP: '
read -r answer
[ "$answer" = BACKUP ] || { echo 'Cancelado.'; exit 0; }
dir="$HOME/.sistema-processos-backups"
mkdir -p "$dir"
[ ! -L "$dir" ] || { echo 'Diretório de backup não pode ser um link.'; exit 1; }
chmod 700 "$dir"
work="$(mktemp -d "$dir/.temporario.XXXXXXXX")"
cleanup(){ unset SP_BACKUP_PASSWORD repeat; rm -rf "$work"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
export TMPDIR="$work"
read -r -s -p 'Crie uma senha exclusiva de backup (16 caracteres ou mais): ' SP_BACKUP_PASSWORD
echo
read -r -s -p 'Confirme a senha de backup: ' repeat
echo
[ "${#SP_BACKUP_PASSWORD}" -ge 16 ] && [ "$SP_BACKUP_PASSWORD" = "$repeat" ] || { echo 'Senhas diferentes ou muito curtas. Nenhuma exportação realizada.'; exit 1; }
unset repeat
export SP_BACKUP_PASSWORD
backup="$dir/piloto-$(date +%Y%m%d-%H%M%S).spbackup"
node scripts/pilot-cloud-backup.mjs wrangler.pilot.local.jsonc "$backup" EXPORTAR-HOMOLOGACAO
node scripts/offline-backup.mjs verify "$backup"
echo 'BACKUP CRIPTOGRAFADO: CONCLUIDO E VERIFICADO.'
echo "Arquivo mantido no seu Mac: $backup"
echo 'Guarde a senha separadamente. Não envie o backup nem a senha pelo chat.'
