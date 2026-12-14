# 1.0.0-rc.18 — permissões de Paulo e do Financeiro

Requisitos definidos por Erick em 14/12/2026:
- Paulo vê **todos** os processos do PNADV, inclusive Privados e Envolvidos.
- O usuário Financeiro vê os processos e lança valores financeiros, mas **não cria, não exclui e não altera dados jurídicos** de processos.

## O que mudou
| Arquivo | Mudança |
|---|---|
| `migrations/0025_office_full_view.sql` | Tabela nova `office_full_view` (visão integral por usuário e escritório). Aditiva. |
| `migrations/0026_case_finance_only.sql` | Coluna nova `users.cases_finance_only` (padrão 0). Aditiva. |
| `src/caseAccess.ts` | Quem tem visão integral no escritório da sessão vê todos os processos dele. Continua sem poder alterar sigilo. |
| `worker/casePage.ts`, `worker/index.ts` | Visão integral aplicada à listagem paginada e aos anexos; perfil financeiro validado no servidor a cada gravação; central administrativa grava os dois novos campos. Exclusão/restauração de anexos e administração continuam exclusivas do administrador geral. |
| `src/permissions.ts` | `financeOnlyCases`: só permite mudar lançamentos financeiros (Honorários, Despesas, Valores, Timesheet ou status financeiro), valores monetários e valor da causa/condenação. |
| `src/Processes.tsx`, `src/main.tsx` | Botões de cadastro jurídico desativados para o perfil financeiro. |
| `src/Admin.tsx` | Novas caixas: "Ver todos os processos deste escritório, inclusive privados" (por escritório) e "Nos processos, apenas lançamentos financeiros". |
| `tests/officeFullView.test.ts`, `tests/caseFinanceOnly.test.ts` | Testes novos. `tests/api.test.ts` aplica as novas migrações. |

Nenhuma conta muda de comportamento só com a publicação: as permissões são concedidas depois, pela central administrativa.

## Testes
93/93 testes, `tsc --noEmit` sem erros, build de produção (`vite.release.config.ts` + `worker/production.ts`) e verificação de release aprovados localmente.

## Publicação (somente com autorização, homologação primeiro)
1. Backup antes: `bash ~/.sistema-processos-rotinas/executar.sh --agora` e conferir `status.sh`.
2. **Migrações antes do Worker** (o Worker novo consulta a tabela nova; o Worker atual funciona normalmente com o banco já migrado):
   `npx wrangler d1 migrations apply <banco> --remote` (aplica só 0025 e 0026).
3. Publicar o Worker e o cliente compilados.
4. Na Central administrativa: Paulo → marcar visão integral em PNADV; Financeiro → marcar "Nos processos, apenas lançamentos financeiros". Salvar encerra as sessões deles; eles entram de novo.
5. Conferir com Paulo (vê privados do PNADV, não vê EL) e com Financeiro (lança honorário; ao editar título recebe recusa).

## Reversão
- Worker: `npx wrangler rollback` para a versão anterior (rc.17). As migrações podem permanecer: a versão anterior ignora a tabela e a coluna novas.
- Permissões: desmarcar as caixas na Central administrativa.
- Não é necessário nem recomendado apagar a tabela/coluna.

## Limitações conhecidas
- Tela de Processos para o perfil financeiro: "Novo registro", "Editar cadastro", exclusão, marcação de importante e inclusão/edição/exclusão de registros não financeiros ficam desativados; seções financeiras (Honorários, Despesas, Timesheet, Valores) continuam disponíveis. O servidor continua sendo a barreira efetiva. Não houve teste visual em navegador.
- Valor da causa/condenação: o servidor aceita alteração pelo perfil financeiro, mas na tela esses campos ficam no formulário de cadastro, que está bloqueado para esse perfil.
- Pastas, etiquetas, agenda e módulo Financeiro não foram restringidos para o perfil financeiro (o requisito tratou só dos processos).
