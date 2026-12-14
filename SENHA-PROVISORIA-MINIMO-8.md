# Senha provisória — mínimo de 8 caracteres
Ajuste autorizado em 12/12/2026, exclusivo ao cadastro de usuários:
- Formulário administrativo: mínimo 8, máximo 128.
- API de cadastro: rejeita 7 ou menos e mais de 128; aceita a partir de 8.
- Prévia offline: mesma política.
- Troca autenticada permanece 8 a 128. A inicialização e recuperação mantêm regras mais fortes. MFA permanece obrigatório em HTTPS.
- Testes API cobrem 7, 8 e 129 caracteres, com informação fictícia.
- O patch não altera senhas existentes, contas ou permissões. Requer compilação, testes aprovados e implantação apenas no ambiente de homologação.
