# Sistema de Processos — 1.0.0-rc.1
**Candidata para homologação, não aprovada para produção.** 08/12/2026.

## Evidências locais
- 33/33 testes automatizados: API, sigilo, permissões, MFA, recuperação, SQLite persistente, backup criptografado, anexos simulados, revisões simultâneas e capacidade.
- Gravações concorrentes da mesma revisão: uma aceita (200), outra rejeitada (409).
- 2.000 processos fictícios: 1.133.721 bytes; validação, busca e filtragem de sigilo em 71 ms nesta execução. 500 registros simples: 283.871 bytes.
- Limite de payload 740.000 bytes por escritório, incluindo campos UTF-8 e registros ocultos reintegrados. Solicitações maiores são rejeitadas sem gravar. Não equivale a 500 processos garantidos: documentos, observações e atividades variam.
- Compilação de produção local: TypeScript, cliente independente, bundle Worker, sem seis credenciais demonstrativas, sem sourcemaps, cabeçalhos estáticos. 171 dependências instaladas comparadas ao lockfile, não auditadas contra CVEs.
- Navegação automatizada não validada: Chromium disponível apenas como lançador, sem binário funcional neste ambiente (ou Playwright indisponível). Não baixar sem autorização.
- D1/R2/scanner simulados; testes não substituem homologação real e avaliação independente.

## Antes da homologação externa (somente com autorização)
1. Definir domínio de homologação e conta proprietária; usar ambientes, bancos e buckets separados da futura produção. Não usar dados de clientes.
2. Criar repositório privado (opcional para deploy manual), verificar que contém apenas fonte, migrações, configurações-modelo e testes; excluir secrets e artefatos de demo do deploy.
3. Instalar dependências do lockfile em ambiente confiável. Executar auditoria atualizada de CVEs e corrigir achados relevantes; executar npm test e npm run build:release.
4. Criar D1 e bucket R2 estritamente privado. Provisionar scanner real privado com contrato POST / (PDF bruto, cabeçalho de hash, retorno JSON verdict e sha256 conforme worker/documents.ts). Confirmar que não registra/reenvia PDFs, tem timeout e bloqueia conteúdo inconclusivo.
5. Copiar wrangler.production.example.jsonc para configuração de homologação independente. Substituir nome, IDs, bindings e APP_ORIGIN pela origem HTTPS exata. Manter REQUIRE_PRIVATE_STORAGE=1 e REQUIRE_DOCUMENT_SCAN=1. Não apontar para produção. Provisionar MFA_KEY aleatória de 32 bytes em hex (64 caracteres), custódia independente; BOOTSTRAP_SECRET aleatório de pelo menos 32 caracteres, remover após inicialização. Nunca salvar valores no repositório.
6. Aplicar as migrações 0001–0015 no D1 de homologação; verificar integridade, relações, permissões e backups. Publicar somente o cliente dist-release/client e Worker configurado; nunca a prévia HTML.
7. Restringir homologação a usuários de teste; testar cadastro, agenda, casos, contatos, anexos, recuperação, auditoria, logout, concorrência, navegador desktop/mobile, desativação e sigilo. Confirmar que Paulo só recebe PNADV e Mayara nunca recebe financeiro. Testar scanner com amostra segura e resultado malicioso/inconclusivo controlado.
8. Testar restauração de D1/R2, backup independente e rotação de credenciais; definir RPO/RTO, retenção, responsável e procedimento de incidentes. Backup local atual não automatiza exportação remota.

## Bloqueios de publicação profissional
- Normalizar gravações por registro com paginação para suportar carteira acima do limite do snapshot, especialmente importações volumosas; homologar volume de uso realista no D1. Atualmente apenas piloto limitado.
- Homologar navegador, infraestrutura, limites de execução, scanner e recuperação de desastre.
- Completar procedimento seguro de recuperação de contas sem MFA/códigos restantes e renovação de códigos.
- Revisar sigilo granular em textos livres (detecção heurística não garante confidencialidade); revisão independente de segurança e privacidade.
- Definir política de acesso, MFA obrigatório para equipe, retenção, backups, incidentes e responsabilidades. Confirmar permissões financeiras de Paulo.
- Não incluir dados reais antes de autorização e validação desses controles. Produção exige aprovação explícita após homologação.

## Comandos exclusivamente locais
- npm test
- npm run build:release
- npm run demo
- python tests/browser_smoke.py (quando Chromium/Playwright locais estiverem disponíveis)

## Atualização RC 3
- 35 testes aprovados; migrações até 0017.
- Leitura via registros individuais, paginação visual e envio de diferenças. Snapshot ainda necessário para gravação, backup e projeções; limite de capacidade permanece. Não homologado em D1 real.

## Atualização RC 4
- 37 testes aprovados, migrações até 0018; restauração por registro. Reconstrução em memória de 5.000/10.000 fichas testada.
- Verificação da compilação de produção bloqueada por divergência local de @rolldown/pluginutils. Reinstalar versão exata do lockfile em ambiente autorizado e repetir checagem. Gravação independente e volume real D1 continuam pendentes.

## Atualização RC 5
- 39 testes aprovados. Migração até 0019. Gravação individual autoritativa, backup individual, teste persistente de 10.000 fichas em lotes, migração de dados antigos.
- Limite global de bytes substituído por limite de transação. Leitura completa e projeções são ainda reconstruídas, restauração grande exige aperfeiçoamento; importação pela interface, D1/R2 e dependência divergente pendentes.

## Atualização RC 6
- 40 testes aprovados; importação CSV pela interface e API administrativa, com validação e confirmação.
- Restauração de grandes diferenças, paginação SQL, auditoria atualizada de dependências e homologação externa ainda pendentes.

## Atualização RC 7
- Migrações até 0020. Restauração volumosa direta no banco, testada com 10.000 fichas. 40 testes aprovados.
- Paginação SQL, limites D1 e recuperação externa, scanner, auditoria de dependências e teste de navegador permanecem pendentes.

## Atualização RC 8
- 40 testes aprovados; consulta paginada SQL e integração inicial à lista. Carregamento inicial completo ainda necessário para edição e módulos integrados.
- Homologação D1, navegador, scanner e auditoria de dependências permanecem pendentes.

## Atualização RC 9
- Login sem download inicial da carteira; dashboard e relatórios consultam agregados. 40 testes aprovados.
- Edição ainda requer workspace completo; homologação no navegador, D1/R2, scanner, recuperação externa e auditoria das dependências continuam pendentes.

## Atualização RC 10
- 41 testes aprovados. Lockfile restaurado, compilação de produção e conferência das 171 dependências aprovadas.
- MFA obrigatório em HTTPS; script de pré-verificação de configuração disponível.
- Ainda não executar produção: auditoria CVEs atualizada, scanner, recuperação de contas e homologação D1/R2/browser pendentes; nenhuma publicação.

## Atualização RC 11
- Recuperação administrativa de usuários comuns, com reautenticação forte, auditoria, revogação de sessões e mudança obrigatória da senha temporária. Migração 0021.
- 41 testes locais aprovados. Validar a entrega segura da senha e o procedimento de contingência do administrador geral antes da produção.
- Pendentes: homologação real D1/R2 e scanner, navegador, auditoria CVE atualizada e procedimento de contingência da infraestrutura. Nenhuma publicação.

## Atualização RC 12
- Contingência global documentada e testada em SQLite local; homologação de execução e validação do procedimento operacional externo ainda pendentes.
- Permanecem pendentes D1/R2, scanner real, navegador real e auditoria CVE atualizada. Sem publicação.

## Atualização RC 13
- Reforço de formato PDF, nomes, limites e quarentena persistente; testes de scanner simulado, isolamento e integridade.
- Serviço antivírus real, D1/R2, navegador e CVEs ainda pendentes. Não publicar antes da homologação.

## Atualização RC 14
- Serviço antimalware e bridge implementados, configuração e roteiro de homologação documentados.
- Pendentes: motor ClamAV real, atualização/monitoramento de assinaturas, gateway HTTPS, D1/R2/Cloudflare, navegador real e CVEs atualizadas. Não publicar.

## Atualização RC 15
- Monitor administrativo, verificação de assinaturas e verificação de backup independente implementados.
- Operação futura: verificar painel diariamente; investigar scanner indisponível, assinatura antiga e backups ausentes/inconsistentes; executar verificação de pacote independente periodicamente em ambiente autorizado. Ainda não há agendamento externo.
- Próxima RC: revisão de segurança e preparação da configuração de homologação, auditoria atualizada dependente de acesso externo. Nenhum deploy.

## Atualização RC 16
- Revisão local direcionada, proteção adicional de tentativa de login e validações de segregação de ambientes concluídas.
- Próximo passo: autorização de homologação, domínio e provisionamento dos recursos, auditoria atualizada, scanner real e testes com navegador. Não publicar produção.

## Revalidação RC 16 — 12/12/2026
- 49/49 testes automatizados aprovados; build de produção e conferência local de 171 dependências aprovados.
- Wrangler/workerd local: 22/22 migrações aplicadas em banco descartável; 43 respostas HTTP validadas com D1 e R2 locais, incluindo EL/PNADV, bloqueio financeiro de Mayara, concorrência (200/409), quarentena, restauração efetiva e revogação de sessão.
- Adicionado `tests/worker_smoke.mjs` e executor `scripts/smoke-local.sh`. Requer Wrangler, Node e curl. O ambiente de teste restringiu a enumeração das interfaces de rede; foi usado fallback de loopback temporário apenas no processo local de Wrangler. Não é alteração do aplicativo.
- Chromium não inicia por ausência do executável efetivo; ClamAV real não instalado; auditoria npm online consultou o registro de advisories (HTTP 200), com 0 vulnerabilidades reportadas para a árvore de dependências. Isso não equivale a auditoria independente da aplicação. Permanecem pendentes homologação externa, avaliação independente de segurança e teste visual.
- Sem publicação, alteração de recursos remotos ou dados reais nesta rodada.

## Complemento de homologação — 12/12/2026
- Chromium 158 executado a partir de pacote temporário; teste visual da prévia offline
  passou em desktop (1440×900) e móvel (390×844).
- Teste adicional `SP_BROWSER_LIVE=1 bash scripts/smoke-local.sh`: frontend de release
  compilado, Worker real local, 22 migrações D1 e R2 local. Ambos os tamanhos passaram
  em login, criação e conclusão de tarefa, persistência após recarregar, alternância
  de escritório e bloqueio financeiro/administrativo. Sem exceções JavaScript.
- ClamAV real 1.4.6, assinaturas oficiais atualizadas (daily 28208, de 11/12/2026):
  PDF limpo e EICAR detectado; serviço HTTP rejeitou token e hash inválidos.
  Teste em loopback TCP isolado por limitação de socket Unix do ambiente.
- D1 remoto de homologação confirmado: SELECT retornou 1; somente a tabela interna
  Cloudflare _cf_KV existe. Migrações remotas não aplicadas; ainda sem dados jurídicos.
- R2 remoto continua exigindo ativação da assinatura recorrente: US$ 0,00 inicial
  e franquia mensal gratuita de 10 GB, sujeita a cobrança por excedentes.
- O host persistente do scanner e o gateway HTTPS privado ainda precisam ser
  provisionados. Sem homologação online, auditoria independente e recuperação na
  nuvem; a publicação definitiva permanece bloqueada.

## D1 remoto — 12/12/2026
- Banco exclusivo `sistema-processos-homologacao`: 22/22 migrações aplicadas em
  transações pelo D1 Studio, com registro em `d1_migrations`.
- Esquema local e remoto: 35 tabelas, 16 índices explícitos, 15 gatilhos e 2 visões
  (excluídas as tabelas internas e de migração). Integridade SQLite `quick_check=ok`,
  chaves estrangeiras habilitadas, nenhuma violação.
- Banco sem usuários, escritórios, processos, documentos ou registros jurídicos.
- Ainda faltam R2 privado, host/gateway do antimalware, domínio restrito, secrets,
  implantação homologada, verificações HTTP remotas, recuperação externa e avaliação
  independente. Não publicar produção.

## RC17 — preparação operacional de 12/12/2026
- 51/51 testes automatizados passaram, incluindo credencial privada do scanner
  e validação de destino de homologação/rota única/bridge privado.
- Build release aprovado. Pré-verificação atual rejeitou corretamente a
  configuração incompleta por ausência das origens HTTPS.
- Modelos systemd e nginx criados; verificação systemd local apontou ausência
  do daemon e do Node no caminho esperado nesta máquina. Validar no host final.
- Painel Cloudflare: R2 não ativado, Containers requer Workers Paid, nenhum
  domínio próprio cadastrado. Nenhuma contratação, credencial remota ou publicação.

## R2 remoto — 12/12/2026
- Assinatura R2 ativada pelo administrador. Criado bucket exclusivo de homologação `sistema-processos-homologacao-documentos`, Standard, localização automática ENAM.
- Acesso público desabilitado, sem domínio personalizado, sem URL pública de desenvolvimento e sem política CORS. Nenhum token S3 adicional criado.
- Upload, visualização e download de arquivo fictício de 111 bytes pelo painel administrativo aprovados. Comparação local byte a byte idêntica; SHA-256 db7ca4932875d7cbf968e6b43de96dc30a425f29ef651aa0e437a59015b3916f.
- Objeto de teste mantido como evidência, sem dados reais. Ainda não testado o binding R2 pelo Worker remoto. Sem deploy de produção.
- Antes de usar dados reais, revisar local de processamento (ENAM) e controles de privacidade, definir política de retenção e backup independente.

## Preparação alternativa de piloto online — 12/12/2026
- Entrada separada `worker/pilot.ts`, gate JWT Access para todos os assets/API,
  anexos recusados, compilação e configuração distintas de produção.
- Verificação local: 53/53 testes automatizados e ambas as compilações aprovadas.
  O teste de JWT é local, com chave sintética; nenhum token real foi obtido.
- Cloudflare Zero Trust Free ainda não ativo. Checkout aberto com US$ 0 hoje e
  autorização de cobrança de excedentes; não houve aceite, cobrança ou deploy.
- Piloto exige Access habilitado e emails autorizados, secrets, teste remoto.
  Domínio e scanner persistente continuam obrigatórios antes de uso definitivo.

## Recuperação D1 e auditoria — 12/12/2026
- Homologação online: monitor confirmou contagens dos backups EL e PNADV; diálogo de recuperação exige confirmação digitada, cancelado sem alteração. Filtro de auditoria PNADV mostrou somente seus eventos.
- Exportação e importação local D1 em diretórios descartáveis: cliente fictício por escritório preservado, quick_check=ok, foreign_key_check sem violações. Roteiro em `scripts/smoke-d1-recovery.sh`.
- Recuperação remota integral, scanner remoto e contas individuais online ainda pendentes. Ver `RECUPERACAO-D1-HOMOLOGACAO.md`.
