# Implantação privada — Sistema de Processos RC17 — 12/12/2026
## Evidências remotas
Worker exclusivo `sistema-processos-homologacao`, versão de sonda **cd877d69**, ativo.
Endereço: https://sistema-processos-homologacao.sistema-barone.workers.dev/
O visitante não autenticado foi enviado à autenticação Cloudflare Access; após autenticação individual, a sonda respondeu:
```json
{"ambiente":"homologacao","d1":true,"r2":true,"piloto":false}
```
D1 realizou SELECT 1; R2 retornou o objeto sintético previamente gravado, com 111 bytes e SHA-256 esperado. O resultado não demonstra o funcionamento de todos os módulos.
Nenhum dado real foi carregado. O sistema Barone não foi alterado.
## Preparação do pacote
O arquivo `wrangler.pilot.local.jsonc` contém apenas identificadores e variáveis não secretas do alvo privado; é ignorado pelo Git. Não compartilhar publicamente. Inclui workers_dev=false e preview_urls=false deliberadamente.
O pré-teste estrutural, a compilação e o dry-run Wrangler foram aprovados; ainda não houve deploy do código funcional.
## Próximo passo (terminal com acesso à Cloudflare)
1. Extraia este pacote em pasta privada. Com Node compatível com o projeto, instale as dependências travadas: `npm ci`.
2. Autentique na conta correta com `npx wrangler login` e confira com `npx wrangler whoami`. Não cole tokens ou senhas no chat.
3. Confirme no painel existente que a política Access é individual e cobre todo o tráfego; sem bypass nem previews. Não altere outros Workers.
4. Execute:
```bash
SP_EXPECTED_STAGING_D1=c5baa823-74cb-454a-b869-29376f60e700 node scripts/check-pilot-config.mjs wrangler.pilot.local.jsonc
npm test
npm run build:pilot
npx wrangler deploy --config wrangler.pilot.local.jsonc --dry-run
```
5. No painel do Worker exclusivo, configure MFA_KEY (32 bytes aleatórios em hexadecimal) e BOOTSTRAP_SECRET (aleatório, único) como segredos, com custódia segura. Nenhum segredo está neste pacote. Confirme segredos e bindings existentes antes de implantar.
6. Execute `npx wrangler deploy --config wrangler.pilot.local.jsonc --keep-vars` (somente o Worker de homologação). O deploy inicial pode deixar o endereço workers.dev desativado. Antes de habilitar novamente, confira se o Access continua protegido e se não há endpoints alternativos; se não for possível garantir, mantenha desativado.
7. Confirme proteção de todos os assets, autenticação, API e MFA. Faça bootstrap e teste contas sintéticas por fluxo interno; remova o BOOTSTRAP_SECRET após bootstrap. Siga HOMOLOGACAO.md. Não abra o acesso a terceiros nem insira clientes reais.
8. Para produção, scanner, recuperação/backup remoto, revisão de segurança e aceite ainda são indispensáveis. O piloto desabilita anexos; não é lançamento definitivo.
## Limitação operacional
O editor web aceitou a sonda curta, mas não oferece importação do pacote multi-arquivos e binding de assets através desse fluxo. O terminal atual não possui conexão autorizada com a API da Cloudflare. A transferência do aplicativo completo exige Wrangler autenticado em ambiente de rede que suporte a API ou integração CI privada separadamente autorizada.
