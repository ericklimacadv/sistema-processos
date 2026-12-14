# Homologação — recuperação D1 e auditoria (12/12/2026)
## Online
- EL e PNADV: pontos internos de recuperação distintos; contagem conferida no diagnóstico.
- A confirmação de restauração exige a digitação de RESTAURAR; botão desabilitado inicialmente. O diálogo foi cancelado sem substituir dados.
- Filtro do histórico PNADV retornou apenas as duas inclusões de teste (cliente e backup). O EL manteve seu próprio histórico.
- Scanner remoto não operacional; os anexos permanecem bloqueados.
## Cópia independente local
Em dois diretórios descartáveis, com configuração exclusiva e ID fictício:
1. Aplicar todas as migrações locais e inserir um cliente fictício com o mesmo ID em cada escritório.
2. Exportar o SQL completo pelo Wrangler (`d1 export --local`).
3. Importar o SQL em outra instância (`d1 execute --local --file`).
4. Validar que EL e PNADV têm um cliente cada; `PRAGMA quick_check` retorna ok; `PRAGMA foreign_key_check` sem violações.
O ensaio executado em 12/12/2026 passou. O roteiro reproduzível fica em `scripts/smoke-d1-recovery.sh`; execute na raiz do projeto com dependências já instaladas: `bash scripts/smoke-d1-recovery.sh`.
Não utiliza dados reais, segredos, recursos remotos ou o banco da homologação online. Os arquivos de teste são temporários.
## Antes da produção
- Fazer exportação remota autorizada e recuperação em ambiente separado, com cópia cifrada protegida, inventário de R2, verificação de integridade e procedimento de recuperação das chaves e credenciais. O teste local não prova recuperação de D1 remoto, R2 remoto nem do serviço completo.
- Definir periodicidade, retenção, custódia, RPO/RTO e testar recuperação periodicamente. Nunca restaurar diretamente sobre produção durante um ensaio.
- Configurar contas individuais e validar acessos online com MFA; preservar as restrições de Mayara (sem financeiro), Paulo (PNADV apenas) e Erick (administrador geral).
- Provisionar scanner persistente e privado, validar o fluxo PDF/R2/antimalware remotamente; revisão independente de segurança.
Nenhuma mudança remota, liberação de anexos, criação de credenciais ou contratação foi executada neste ensaio.
