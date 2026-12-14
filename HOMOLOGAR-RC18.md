# Roteiro de homologação — RC18

Somente o ambiente `sistema-processos-homologacao`, com dados **fictícios**. A produção não é tocada.

## 1. Atualizar a homologação (no Mac autorizado)
```
git clone https://github.com/ericklimacadv/sistema-processos.git   # ou git pull, se já tiver
cd sistema-processos
git checkout feature/visao-total-escritorio
bash scripts/homologar.sh
```
O script roda os testes e o build, pede login na **sua** conta Cloudflare (se necessário) e lê a versão ativa da homologação, preservando bindings, variáveis e segredos. Depois:
- mostra as migrações pendentes **só do banco de homologação** e pede `APLICAR`;
- pede `HOMOLOGAR` antes de publicar;
- no fim, mostra o comando para voltar à versão anterior.

Nenhuma senha ou chave passa pelo chat. Se aparecer `INTERROMPIDO`, copie apenas essa linha.

## 2. Preparar contas fictícias (Central administrativa, como Erick)
- `paulo.teste@example.test`: somente PNADV, acesso financeiro, **marcar "Ver todos os processos deste escritório"** em PNADV.
- `financeiro.teste@example.test`: somente Erick Lima, acesso financeiro, **marcar "Nos processos, apenas lançamentos financeiros"**.
- `mayara.teste@example.test`: os dois escritórios, sem financeiro.

O Cloudflare Access continua liberando só o seu e-mail. Você entra pelo Access e depois faz login no sistema com cada conta fictícia.

## 3. Conferências
| Perfil | Deve conseguir | Não deve conseguir |
|---|---|---|
| Paulo teste | Ver processos Públicos, Privados e Envolvidos do PNADV e seus anexos | Ver o escritório Erick Lima; mudar o sigilo; excluir anexos; abrir a Central |
| Financeiro teste | Ver processos do EL; lançar e editar Honorários, Despesas, Valores e Timesheet | Criar processo; editar cadastro; excluir processo; editar Histórico/Documentos/Atendimentos |
| Mayara teste | Ver processos Públicos e os em que está como Envolvida | Ver Privados; ver valores financeiros |
| Erick | Tudo, como antes | — |

Também conferir que desmarcar as caixas na Central devolve o comportamento anterior.

## 4. Resultado
Se tudo passar, me avise. A publicação em produção exige sua autorização explícita e segue `PERMISSOES-RC18.md` (backup antes, migrações antes do Worker).
