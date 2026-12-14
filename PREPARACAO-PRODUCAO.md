# Sistema de Processos — preparação do ambiente definitivo (13/12/2026)
**Não executar deploy deste pacote.** Preparação local; não autoriza dados reais.

Domínio previsto: https://sistema.ericklima.adv.br. O domínio principal pode ser reservado ao site institucional. A homologação existente e a Barone não são modificadas.

## Isolamento
- Worker: sistema-processos-producao.
- D1: sistema-processos-producao (UUID novo, nenhuma importação de banco fictício).
- R2: sistema-processos-producao-documentos (privado, sem r2.dev ou domínio público).
- Scanner: sistema-processos-scanner-container-producao (privado, sem rota pública).
- Segredos novos e independentes; não reutilizar MFA_KEY, token do scanner ou chave de bootstrap da homologação.
- Cloudflare Access: nova aplicação para todo o hostname, audiência própria, política explícita por e-mail, sem bypass. Confirmar os e-mails de autenticação Access, que podem diferir dos logins internos. Verificar externamente JWT, expiração e acesso negado. O Worker exige JWT assinado também para arquivos da interface, sem chaves de contingência específicas do piloto.
- Template sem rotas, URLs alternativas desativadas; PRODUCTION_READY=0 e ENABLE_REAL_DOCUMENTS=0. O arquivo é um exemplo, não uma configuração executável. A configuração da produção definitiva usa worker/production.ts, não worker/index.ts.
- Compilar interface de release, não de piloto. Conferir versões, comportamento do login, MFA e segregação de escritórios.

## Sequência de implantação (pendente)
1. Confirmar zona ativa na Cloudflare, conferir MX/TXT e ativar DNSSEC com DS correto.
2. Confirmar a política Cloudflare Access para o novo hostname, antes de publicar qualquer rota.
3. Criar recursos independentes e confirmar seus IDs, isolamento, custos e inexistência de exposição pública.
4. Aplicar somente migrações de estrutura ao banco novo, sem seed demonstrativo. Preparar inicialização exclusiva do administrador, por procedimento controlado, e remover o segredo de inicialização depois.
5. Preparar atualização recorrente das assinaturas do scanner e teste remoto com amostras sintéticas. Verificar indisponibilidade/rejeição quando não há veredito confiável ou assinaturas válidas.
6. Configurar backups criptografados e recorrentes, testar restauração isolada e definir retenção.
7. Somente após verificações, publicar rota customizada e habilitar a aplicação em etapas; validar HTTPS e negar acesso de terceiros, usuários de outros escritórios, sessões expiradas e URLs alternativas.
8. Confirmar usuários, permissões e MFA: Erick administrador geral, Mayara ambos os escritórios sem financeiro, Paulo somente PNADV com financeiro. Nenhum administrador de teste em produção.
9. Liberar anexos reais e dados reais somente após testes completos do ambiente definitivo e autorização de entrada em produção. Revisar segurança, privacidade e operação.

A preparação local não cria recursos remotos nem demonstra estado do domínio ou proteção efetiva na Cloudflare. O scanner e as rotinas de backup automatizadas ainda precisam de implementação e aprovação remota.
