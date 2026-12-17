# Histórico de implantações

| Data | Ambiente | Versão do código | Ação | Versão Cloudflare | Reversão |
|---|---|---|---|---|---|
| 14/12/2026 | Homologação (`sistema-processos-homologacao`) | RC18, commit `deb7e16` (PR #1) | Migrações 0025 e 0026 aplicadas no D1 de homologação; Worker publicado com `scripts/homologar.sh` | `0e34c49c-26f8-4782-9c99-200650d7855d` | `npx wrangler versions deploy fe6449c9-6ecb-4420-aca4-146913e8e6c1@100% --name sistema-processos-homologacao` |
| 14/12/2026 | Produção (`sistema-processos-producao`) | RC18, commit `28ae99b` (PR #1) | Backup diário do dia e antivírus conferidos; migrações 0025 e 0026 aplicadas no D1 de produção; Worker publicado com `scripts/publicar-producao.sh` (variáveis, ACCESS_EMAILS e segredos preservados) | `19a08b7c-ec29-44ec-b6fe-350fa1e15ce0` (anterior `3ebc178f-c8cb-44e3-bfc5-3c9f7dc65641`) | `npx wrangler versions deploy 3ebc178f-c8cb-44e3-bfc5-3c9f7dc65641@100% --name sistema-processos-producao` |
| 17/12/2026 | Produção (`sistema-processos-producao`) | commit `83d1a9d` (PR #2: janela de detalhes da Agenda) | Só interface, sem migração. Homologação dispensada por autorização expressa do Erick. Backup e antivírus conferidos; Worker publicado com `scripts/publicar-producao.sh` | `c970ca9b-9da8-49aa-b742-bd65e200843a` (anterior `19a08b7c-ec29-44ec-b6fe-350fa1e15ce0`) | `npx wrangler versions deploy 19a08b7c-ec29-44ec-b6fe-350fa1e15ce0@100% --name sistema-processos-producao` |

Pendente após a publicação: marcar na Central administrativa "Ver todos os processos deste escritório" (Paulo, PNADV) e "Nos processos, apenas lançamentos financeiros" (Financeiro).
