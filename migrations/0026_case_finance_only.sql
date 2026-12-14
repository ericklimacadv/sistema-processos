-- Perfil "somente financeiro nos processos" (concedido pelo administrador geral).
-- Com o valor 1, o usuário vê os processos permitidos, mas nas fichas só pode
-- incluir, alterar ou remover lançamentos financeiros e valores da causa/condenação.
-- Não pode criar, excluir nem alterar dados jurídicos de processos.
-- Coluna nova com padrão 0: nenhuma conta existente muda de comportamento.
ALTER TABLE users ADD COLUMN cases_finance_only INTEGER NOT NULL DEFAULT 0 CHECK(cases_finance_only IN (0,1));
