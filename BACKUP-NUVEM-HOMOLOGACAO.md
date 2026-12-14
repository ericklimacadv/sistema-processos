# Backup externo — homologação privada
Ferramenta experimental; não é uma implantação do aplicativo. Todos os testes locais usam dados fictícios. A exportação remota NÃO foi realizada neste ambiente.

## Pré-requisitos
No Mac do administrador, na pasta original do projeto (Node 24, dependências instaladas, Wrangler autenticado). Copie scripts/pilot-cloud-backup.mjs para a pasta scripts. O arquivo offline-backup.mjs precisa existir, assim como check-pilot-config.mjs. Confirme que wrangler.pilot.local.jsonc é o arquivo de homologação originalmente validado, com o D1 e o R2 exclusivos do piloto. O script recusa outro alvo e requer uma autorização explícita. Não use com produção.

A exportação pode bloquear temporariamente o D1; agende uma janela de manutenção, sem operações concorrentes de usuários ou do scanner. A exportação D1 e a leitura R2 não são uma transação única; consistência depende da pausa de gravações. Referência oficial: https://developers.cloudflare.com/d1/best-practices/import-export-data/

## Executar apenas no computador autorizado
Ative FileVault, use uma pasta privada fora de sincronização automática e guarde a senha de backup em gerenciador seguro. O SQL e os objetos transitam temporariamente em disco sem criptografia própria antes da criação do pacote. São removidos no encerramento normal; interrupções podem deixar arquivos temporários e exclusão não é apagamento seguro. O pacote inclui dados sensíveis das contas e não deve ser enviado pelo chat.

Abra o Terminal na pasta do projeto e digite `bash`. Depois:

```bash
umask 077
mkdir -p "$HOME/.sistema-processos-backups"
read -r -s -p 'Senha exclusiva de backup (16+ caracteres): ' SP_BACKUP_PASSWORD
echo
export SP_BACKUP_PASSWORD
export SP_EXPECTED_STAGING_D1=c5baa823-74cb-454a-b869-29376f60e700
backup="$HOME/.sistema-processos-backups/piloto-$(date +%Y%m%d-%H%M%S).spbackup"
node scripts/pilot-cloud-backup.mjs wrangler.pilot.local.jsonc "$backup" EXPORTAR-HOMOLOGACAO
node scripts/offline-backup.mjs verify "$backup"
unset SP_BACKUP_PASSWORD
```

Antes de executar, confirme o ID D1 no painel Cloudflare. Somente um resultado verified:true confirma sucesso. Não reutilize senha de login. O pacote permanece no Mac; mantenha outra cópia cifrada em mídia independente autorizada e guarde a senha separadamente. Não publique o pacote.

## Escopo
Exporta SQL D1 através de Wrangler, importa em uma instância SQLite local descartável, busca apenas objetos R2 referenciados, verifica tamanho/hash, cifra em AES-256-GCM com scrypt e testa restauração local antes de criar o arquivo final sem sobrescrever. Recuperação local invalida sessões. Limite experimental de 64 MiB; pacotes maiores exigem outro método. Objetos órfãos não são incluídos. Não inclui os segredos Cloudflare (por exemplo MFA_KEY), configurações e infraestrutura remotas. Preserve-os por procedimento separado e seguro. A recuperação integral para um novo ambiente Cloudflare permanece pendente; não execute restauração em servidor ativo. Não substitui os backups gerenciados pela Cloudflare.

## Scanner
O scanner ClamAV já teve teste local, mas precisa de hospedeiro persistente com TLS, autenticação e atualização de assinaturas. Até a implantação e teste integrado, os anexos permanecem bloqueados. Não cadastrar dados reais no piloto.

## Resultado dos testes locais
- 3 testes automatizados aprovados (pacote, objetos legados e R2 simulados, adulteração, alvo inválido, separação de escritórios, sessões revogadas).
- Exportação D1 local com Wrangler após 23 migrações; importação em instância independente; dois clientes fictícios em escritórios distintos; verificações de integridade e chaves estrangeiras aprovadas.
- Segunda importação isolada pela ferramenta nova, pacote cifrado e restauração aprovados.
- Sem exportação remota ou alterações no Worker publicado.
