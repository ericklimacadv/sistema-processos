# Contingência do administrador geral — RC12
Este procedimento é reservado ao responsável autorizado pela infraestrutura, não é uma funcionalidade da interface web. Não execute em produção sem validação em homologação e autorização específica.

## Prevenção
- Manter códigos de emergência em cofre offline, separado do autenticador e do computador.
- Proteger a conta de infraestrutura com MFA independente e guardar seus próprios meios de recuperação.
- Não compartilhar credenciais ou códigos com funcionários. Não registrar senhas em chamados.
- Usar primeiro a recuperação normal, quando houver códigos disponíveis.

## Incidente de perda total
1. Confirmar a identidade de Erick por canal independente e verificar se há suspeita de invasão. Registrar incidente único e autorização; interromper o uso do sistema enquanto se avalia comprometimento.
2. Confirmar ambiente, identificador interno do administrador ativo e atribuição global. Fazer backup protegido e verificar possibilidade de restauração. Conferir migrações 0022 e 0023 (formato v3 scrypt). Nunca testar com clientes reais.
3. Em ambiente local protegido, executar:
   `node scripts/admin-contingency.mjs ID_ADMIN INC-2026-001 /caminho/privado/recuperacao GERAR-CONTINGENCIA`
   O diretório deve ser novo. São gerados SQL com hash e arquivo separado com senha temporária. Nenhuma conexão externa é feita.
4. Somente o responsável autorizado pelo banco pode aplicar o SQL no banco correto. Não copiar senha no console, não colocar arquivos no repositório. O comando de execução remota deve ser validado em homologação antes de uso.
5. A transação revoga sessões, remove fatores antigos, exige troca de senha e registra o incidente. Conferir que exatamente um evento com o identificador aparece em admin_contingency_audit e que as sessões antigas foram revogadas.
6. Entregar a senha por canal seguro, trocar imediatamente, entrar novamente e cadastrar MFA. Em HTTPS o sistema só libera os módulos após novo cadastro. Guardar os novos códigos de emergência separadamente.
7. Verificar permissões, revisar histórico, investigar eventual comprometimento e confirmar operação normal. Eliminar o pacote de recuperação após uso conforme política interna. Se houver suspeita de comprometimento da infraestrutura, tratar também credenciais dessa infraestrutura antes de reabrir acesso.

## Limitações
Quem detém escrita direta no banco possui poder privilegiado; o mecanismo não oferece proteção contra um operador de infraestrutura malicioso. O identificador do incidente é único, não é segredo. O evento registra o alvo e incidente, não identifica automaticamente o operador externo; registrar essa identidade no controle de incidentes. Não há endpoint HTTP, senha mestra ou recuperação pública. O processo foi testado em SQLite local, não em D1 real.
