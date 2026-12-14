# Histórico de implantações

| Data | Ambiente | Versão do código | Ação | Versão Cloudflare | Reversão |
|---|---|---|---|---|---|
| 14/12/2026 | Homologação (`sistema-processos-homologacao`) | RC18, commit `deb7e16` (PR #1) | Migrações 0025 e 0026 aplicadas no D1 de homologação; Worker publicado com `scripts/homologar.sh` | `0e34c49c-26f8-4782-9c99-200650d7855d` | `npx wrangler versions deploy fe6449c9-6ecb-4420-aca4-146913e8e6c1@100% --name sistema-processos-homologacao` |
| — | Produção | RC17 (`main`) | Sem alterações desde a entrega de 14/12/2026 | — | — |
