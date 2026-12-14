-- Visão integral por escritório (concedida pelo administrador geral).
-- O usuário passa a ver todos os processos do escritório indicado, inclusive
-- Privados e Envolvidos, e seus anexos. Não concede administração, alteração
-- de sigilo, financeiro nem acesso a outros escritórios. Tabela nova e aditiva:
-- nenhum dado existente é alterado; sem linhas, o comportamento é o anterior.
CREATE TABLE office_full_view(
 office_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 granted_by TEXT NOT NULL REFERENCES users(id),
 granted_at INTEGER NOT NULL,
 PRIMARY KEY(office_id,user_id),
 FOREIGN KEY(office_id,user_id) REFERENCES memberships(office_id,user_id) ON DELETE CASCADE
);
