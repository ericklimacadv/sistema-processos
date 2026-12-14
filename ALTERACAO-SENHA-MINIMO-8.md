# Alteração de senha — 12/12/2026
Autorização do administrador: mínimo de oito caracteres, mantendo segundo fator obrigatório para operações protegidas.
- Alteração restrita à troca de senha pelo usuário autenticado (8 a 128 caracteres); inicialização, recuperação e senhas provisórias continuam com mínimos anteriores. Senha atual e TOTP, quando ativo, continuam exigidos; sessões são revogadas ao trocar senha.
- src/AccountSecurity.tsx e worker/index.ts sincronizados; tests/api.test.ts verifica rejeição de 7 e aceitação de 8 caracteres fictícios.
- Build e 56 testes passaram. Versão online de homologação a99fff0c ativa; UI online atualizada temporariamente pelo Worker sobre o asset existente (em build integral, os fontes incluem a mudança).
- Teste remoto sem submissão de credenciais: 7 caracteres desabilita botão, 8 e 9 habilitam. Nenhuma senha existente foi alterada.
