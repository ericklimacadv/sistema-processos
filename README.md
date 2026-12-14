# Sistema de Processos — v0.1.3

Base de gestão jurídica com identidade própria, React, TypeScript, Tailwind CSS, Vite, Cloudflare Workers e D1. Nenhum dado de cliente é fornecido. Não há implantação automática.

## Desenvolvimento local
Requisitos: Node.js 24, npm e terminal.
```sh
npm ci
npm run db:local
cp .dev.vars.example .dev.vars
```
Substitua o segredo em .dev.vars por um valor aleatório forte (por exemplo, gere com `openssl rand -hex 32`). Inicie `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`; use no navegador http://localhost:5173. O APP_ORIGIN deve corresponder exatamente ao endereço utilizado.

Crie o primeiro escritório e administrador pela API de bootstrap, localmente. Use dados fictícios para testes. Exemplo abaixo: substitua os valores e nunca coloque credenciais reais no Git.
```sh
curl -X POST http://localhost:5173/api/bootstrap \
  -H 'Origin: http://localhost:5173' -H 'Content-Type: application/json' \
  -d '{"secret":"SEGREDO_CONFIGURADO","office":"Escritório de teste","name":"Administrador de teste","email":"teste@example.test","password":"Senha-Ficticia-123"}'
```
Entre com o e-mail e senha cadastrados. Remova BOOTSTRAP_SECRET e reinicie para desabilitar criação de escritórios por essa rota.

## Recursos
- Login/logout com PBKDF2, salt individual, tokens aleatórios armazenados como hash, cookie HttpOnly e SameSite Strict, expiração de 24h, limitação de tentativas e verificação do Origin.
- Dashboard real consultando D1; estados vazios sem dados artificiais.
- Multi-tenant: membership e sessão vinculam usuário ao escritório; consultas filtradas pelo escritório autenticado; chaves estrangeiras compostas impedem cruzamento de clientes/processos/atividades.
- Menu responsivo e páginas explicitamente sinalizadas como futuras. Não há CRUD de processos/clientes, convite de usuários, seletor de escritório, MFA, auditoria completa, prazos jurídicos automáticos ou integração Astrea nesta versão.
- Estrutura inicial de papéis admin/lawyer/assistant; ainda não há operações de negócio que exijam permissões diferenciadas. Login seleciona a primeira associação; seleção multi-escritório e administração de membros são etapas posteriores.

## Testes e build
```sh
npm test
npm run build
```
O workflow GitHub Actions executa ambos em pushes e pull requests. O banco local não deve ser enviado ao Git.

## Preparação Cloudflare (não executada)
1. Crie um repositório privado GitHub e adicione os arquivos deste pacote, sem node_modules, .wrangler ou segredos.
2. Após autorização, crie um D1 com `npx wrangler d1 create sistema-processos` e substitua o UUID placeholder em wrangler.jsonc.
3. Configure APP_ORIGIN para o endereço HTTPS definitivo; execute `npx wrangler d1 migrations apply DB --remote` somente no banco correto.
4. Configure o segredo de bootstrap via `npx wrangler secret put BOOTSTRAP_SECRET` conforme necessário; remova-o após provisionamento.
5. Após revisão de segurança e aprovação expressa, compile e publique com `npm run build && npm run deploy`. Não há publicação automática no workflow.

## Antes de usar dados reais
Realizar revisão de segurança e LGPD, gestão de usuários e permissões, MFA, recuperação de senha, política de backups e restauração, auditoria, proteção contra abuso com controles adicionais de borda, monitoramento, testes de isolamento e validação de operações jurídicas. A estrutura inicial não é uma solução pronta para produção.

## Validação desta entrega
Compilação TypeScript/Vite concluída; migração inicial D1 aplicada localmente; 4 testes automatizados aprovados, incluindo teste de API com adaptador SQLite em memória, dois escritórios fictícios e verificação de isolamento. A inicialização do servidor HTTP foi bloqueada pelas restrições de rede do ambiente de desenvolvimento desta entrega; teste visual e teste ponta a ponta com Worker real ainda pendentes.

## Prévia offline (v0.1.2)
`npm run demo` gera um único arquivo HTML na pasta acima do projeto, contendo React, CSS e marca original incorporados. Abra o arquivo no navegador, sem servidor ou conexão externa. Credenciais exclusivamente fictícias: teste@exemplo.com / Teste123. A compilação de demonstração usa dados em memória e telas de consulta ilustrativas; os dados não são persistidos. O build normal continua utilizando o Worker e D1, sem o modo demonstrativo. Atendimentos e IA têm entradas de navegação; as operações de negócio permanecem futuras.

## Prévia v0.1.3
Agenda, Prazos e Tarefas compartilham registros de sessão. Cadastro, edição, conclusão, reabertura, exclusão confirmada, filtros e calendário mensal. Processos, Clientes, Atendimentos, Publicações, Documentos (metadados), Financeiro e Configurações (preferências) possuem CRUD demonstrativo. Relatórios calculam indicadores. Alterações não persistem após recarregar, nem são enviadas a D1. Recorrência, notificações, anexos, integração externa e CRUD no Worker não estão implementados. Login sem logotipo; marca preservada no menu.

## Prévia v0.1.4 — Processos e casos
Cadastro especializado com pastas reutilizáveis (nome, CPF/CNPJ, número e tipo), etiquetas coloridas, múltiplos clientes e envolvidos, dados judiciais, valores, responsável, acesso demonstrativo e filtros combinados. Ficha interna com resumo, atividades vinculadas por ID estável, histórico e registros auxiliares. Documentos são somente metadados; registros financeiros e de atendimento internos ainda não sincronizam com os módulos gerais. A classificação de acesso e vínculo com o tribunal são campos manuais, não autorização efetiva ou integração. Nenhum dado real foi importado. Opera somente no modo demo; CRUD no Worker/D1 e persistência permanente ainda não estão implementados.

## Prévia v0.1.5 — dois escritórios
Central de acesso para Erick Lima (administrador) e Mayara (advogada); Paulo Nascimento abre diretamente PNADV e não recebe seletor EL. Credenciais locais demonstrativas: teste@exemplo.com / Teste123; mayara@example.test / MayaraTeste123; paulo@example.test / PauloTeste123. Não são credenciais reais. EL conserva os exemplos da versão anterior, PNADV nasce sem processos, clientes, agenda, finanças ou pastas copiados. Cada escritório conserva seu estado independente na sessão, inclusive após troca de usuário. A logomarca PNADV foi extraída do cabeçalho do timbrado autorizado, sem copiar seu conteúdo ou rodapé. O Worker lista exclusivamente memberships do usuário e troca o escritório mediante autorização no servidor, rotacionando o token; consultas de dashboard seguem filtradas pelo office_id da sessão. O CRUD da prévia ainda é somente em memória e não deve ser usado com dados reais. O arquivo HTML incorpora os exemplos e credenciais de demonstração, portanto não é um mecanismo de segurança real; antes de uso efetivo, é necessário provisionar contas reais, concluir CRUD no backend e validar a autorização por escritório em todas as operações. Não publicado.

## v0.2.0 — homologação local, não publicar
- Migração 0002: armazenamento de cadastros por escritório, revisão otimista e auditoria de cada gravação, ativação/desativação de usuários no banco.
- API /api/workspace: leitura e gravação autenticadas; escritório informado na gravação deve corresponder à sessão. A interface real carrega e salva os módulos no servidor, sem copiar dados fictícios. Conflitos bloqueiam novas edições até recarregar.
- /api/audit: últimas 100 gravações do escritório, somente administrador.
- Executar `npm run db:local`, `npm run dev` e `npm test`. A configuração de origem local permanece 5173; UUID D1 é propositalmente fictício. Não realizar deploy.
- Limitações: armazenamento inicial em snapshot JSON, teto de 750 KB por requisição; antes da produção migrar para registros normalizados e permissões por processo, integrar arquivos privados R2, 2FA, URIs reais de produção, gestão de usuários, backups e restauração testada, auditoria granular e testes em navegador. O campo acesso da ficha não implementa autorização individual: NÃO inserir dados reais nem publicar até concluir este controle.
- A prévia HTML continua em memória e não testa a persistência real. Os testes de API usam SQLite local, sem serviços externos.

## v0.3.0 — Central administrativa
- Erick: administrador geral, acesso integral e a todos os escritórios cadastrados; Mayara: advogada EL/PNADV, sem financeiro; Paulo: advogado PNADV com financeiro apenas do seu escritório (premissa de gestão).
- A central permite criar/editar escritórios e usuários, atribuir escritórios, alterar permissão financeira e ativar/desativar contas. Alterações de usuários revogam sessões; administrador geral protegido. Não há exclusão de contas.
- O servidor remove dados estruturados de finanças das respostas sem permissão e preserva os dados financeiros em edições jurídicas; exclusão integral de processo reservada a quem tem acesso financeiro. Textos livres/documentos não têm classificação automática; não inserir dados financeiros em campos jurídicos livres.
- Base local de homologação **vazia**: `npm run db:local` e `npm run seed:local` (não executar em produção nem em base já populada). Prévia HTML simula os perfis e não persiste cadastros após fechar/recarregar.
- Instalações existentes devem definir explicitamente o administrador geral e acesso financeiro em migração operacional supervisionada; não se promove usuários antigos automaticamente.
- Ainda pendentes: 2FA, recuperação de conta, armazenamento privado de documentos, autorização por processo e revisão de segurança integral. Não publicar nem usar dados reais.

## v0.4.0-alpha.1 — testes de segurança iniciais
- Inicialização única protegida por tabela com chave exclusiva; senha com PBKDF2-HMAC-SHA256 de 600.000 iterações para novos hashes, com atualização transparente de hashes antigos após login válido.
- Limites de corpo por rota e validação JSON; HTTP rejeitado exceto loopback; respostas API sem cache, sem incorporação em frames.
- Regressão local: sessão forjada/expirada, acesso entre escritórios, administração, origem, bloqueio por tentativas, injeção em login, payload malformado e manipulação financeira.
- Não é certificação de segurança. Pendentes: MFA, recuperação de conta, autorização por processo, verificação de documentos e texto livre, auditoria de acesso detalhada, backup/restauração e testes de ponta a ponta em navegador e em homologação HTTPS real.

## v0.4.0-alpha.2 — segurança de conta
- Segundo fator TOTP opcional (chave manual para aplicativo autenticador, 6 dígitos, 30 segundos). Configuração pendente expira em 5 minutos; confirmação encerra sessões. Código utilizado não pode ser reaproveitado.
- Definir MFA_KEY como segredo AES-256 de 64 caracteres hexadecimais aleatórios em .dev.vars local; nunca no ZIP ou repositório. Exemplo de geração local: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Perder essa chave impede validar os autenticadores cadastrados; manter backup protegido.
- Senha atual e segundo fator (quando ativo) exigidos para alterar senha ou encerrar sessões. Histórico pessoal registra entradas, ativação MFA, alteração de senha e revogação.
- Recuperação de conta esquecida e perda do autenticador ainda não implementadas; NÃO habilitar MFA em contas reais até concluir recuperação. MFA não obrigatório ainda. HTML offline mostra menu informativo; operações reais exigem servidor e MFA_KEY.
- Testes automatizados verificam fluxo de API, replay, código expirado, vetor conhecido, cifragem e adulteração. Não substituem homologação em navegador e testes de infraestrutura.

## v0.4.0-alpha.3 — recuperação de conta
- Na ativação de MFA são emitidos 8 códigos aleatórios de emergência de 128 bits, exibidos uma vez e armazenados somente como hashes. Cada código é consumido atomicamente uma única vez.
- Login com senha e código de emergência substitui o código TOTP. Recuperação de senha exige e-mail e código de emergência válido, invalida sessões e mantém MFA ativo. Para voltar a entrar após recuperar a senha, use o autenticador ou outro código de emergência.
- Contas sem MFA ou sem códigos restantes ainda exigem procedimento administrativo seguro futuro; contas que ativaram MFA em versões anteriores precisam de nova emissão de códigos (pendente). Não ativar em contas reais até concluir renovação e recuperação administrativa.
- Prévia HTML não executa recuperação real. Testes de API foram executados em SQLite local. Não publicar.

## v0.4.0-alpha.4 — controle de acesso a processos
- Público = membros autorizados do escritório, nunca internet; Privado = administrador geral; Envolvidos = administrador geral e usuários selecionados do escritório.
- Somente administrador geral altera classificação e lista de usuários. API aplica filtros antes de retornar fichas, atividades vinculadas e linhas com referências identificáveis. Gravações preservam registros ocultos e rejeitam tentativas de reclassificação.
- Dados legados sem lista de usuários são tratados como lista vazia. Processos privados podem exigir revisão administrativa antes da importação real.
- Limitação: módulos de texto livre, pastas e contatos podem conter referências indiretas não detectáveis; anexos binários ainda não são armazenados. Não usar dados reais até normalização das relações e autorização granular de documentos. Testes locais não certificam segurança.

## v0.4.0-alpha.5 — auditoria de registros
- Migração 0007: histórico transacional de inclusão, alteração e exclusão de registros por escritório, autor e revisão, incluindo entradas vinculadas ao processo.
- Consulta somente para administrador geral com vínculo ao escritório, últimas 100 operações; sem conteúdo dos registros. Não retroativa.
- Prévia offline: histórico simulado em memória, apagado ao recarregar.
- Não constitui auditoria inviolável: administradores do banco podem alterar dados; alterações de usuários/escritórios e exportações ainda precisam de auditoria específica. Antes de produção, validar desempenho com volume realista e retenção.

## v0.4.0-alpha.6 — anexos privados (protótipo)
- Upload, lista e download de PDFs vinculados por ID do processo; cada consulta verifica sessão, escritório e classificação de sigilo diretamente no servidor.
- Limite experimental 512 KiB; conteúdo em base64 na D1/SQLite, exclusão lógica apenas pelo administrador geral e auditoria transacional. Processo com anexo ativo não pode ser excluído.
- A prévia usa memória do navegador, não envia arquivos. Exclusões na prévia não reproduzem retenção nem auditoria de anexos do servidor.
- Não é armazenamento definitivo: falta migração R2 privada, validação D1 real, limites por escritório, verificação antimalware, política de retenção e restauração, criptografia gerenciada, e testes de carga. Não utilizar dados reais.

## v0.4.0-alpha.7 — pontos de recuperação
- Central administrativa: criação manual e restauração de snapshots dos registros jurídicos do escritório atual. Confirmação explícita, revisão otimista, autorização de administrador geral e cópia automática anterior à restauração na mesma transação.
- Restauração preserva auditoria, rejeita permissões inválidas e não remove processos com anexos ativos. Não restaura binários, contas ou sessões.
- Demonstração em memória; snapshots não sobrevivem ao recarregamento. Backup integral externo, criptografia, retenção, automação e recuperação de desastre ainda pendentes.

## v0.4.0-alpha.8 — preparação do armazenamento R2 privado
- Migração 0010 acrescenta chave de objeto e SHA-256 aos metadados. Novos arquivos usam R2 quando o binding DOCUMENTS está configurado; D1 retém metadados, e arquivos antigos continuam legíveis.
- A autorização é reavaliada após o acesso assíncrono ao bucket. Downloads passam pelo Worker, sem URL pública; tamanho e hash são verificados. Falta de objeto/integração retorna erro, nunca dados de outro escritório.
- Exemplo de configuração de produção exige armazenamento privado (REQUIRE_PRIVATE_STORAGE=1). Nenhum bucket foi criado nem publicado. R2 foi simulado em memória nos testes.
- Limite permanece 512 KiB; não há varredura antimalware, migração automática dos anexos legados, reconciliação de objetos órfãos após falha ambígua de escrita, backup integral de PDFs ou normalização completa dos registros jurídicos. Exigir bucket sem acesso público, credenciais protegidas e homologação D1/R2 antes de dados reais.

## v0.4.0-alpha.9 — primeira normalização relacional
- Migração 0011 cria projeção relacional sincronizada na mesma transação dos snapshots: processos, pastas, etiquetas, membros autorizados e atividades. Chaves compostas por escritório e chaves estrangeiras nas relações.
- Backfill preserva payloads, revisões e auditoria. Referências legadas ausentes ficam sem vínculo na projeção, sem apagar o registro original. Autorização de anexos consulta os índices relacionais.
- Ainda não é normalização integral: snapshots JSON continuam sendo a fonte principal; contatos, financeiro, partes, histórico e arquivos precisam de migração incremental. Testar limites de escrita e desempenho no D1 antes de produção.

## v0.4.0-alpha.10 — segunda etapa relacional
- Migração 0012 projeta contatos, partes processuais, lançamentos financeiros, registros internos e campos monetários em tabelas relacionais separadas, com chaves compostas por escritório e processo.
- Registros financeiros são classificados com as mesmas regras da API; valores ficam em tabelas distintas, mas não são expostos por endpoints novos. Permissões atuais continuam vigentes.
- Valores monetários legados mantidos como texto para preservar conteúdo sem arredondamento. Partes ainda não são vinculadas automaticamente aos contatos (evita associação incorreta). JSON continua fonte principal; projeções não representam uma migração definitiva, e não foram homologadas em D1.

## v0.4.0-alpha.11 — homologação local, primeira rodada
- Novo teste integrado em SQLite persistente temporário (todas as migrações), com três contas fictícias, recuperação após fechar e reabrir o banco, revisão concorrente, sigilo, financeiro, anexos, backup, restauração e logout.
- Verificação de integridade SQLite e chaves estrangeiras aprovada.
- Roteiro de navegação offline em tests/browser_smoke.py, requer Playwright e Chromium local. Execução ainda bloqueada neste ambiente: o lançador existe, mas o binário Chromium não está instalado. Não baixar dependências nem publicar sem autorização.
- Homologação visual, validação em D1/R2 e avaliação de segurança de produção ainda pendentes.

## v0.4.0-alpha.12 — recuperação de anexos
- Lixeira por escritório, exclusiva do administrador geral. Restauração exige confirmação, processo existente, autorização atual e validação de tamanho/hash do conteúdo. Arquivo restaurado gera auditoria transacional.
- Ausência ou adulteração do objeto impede restauração; documentos excluídos continuam indisponíveis por download.
- A demonstração usa memória. Lixeira não é backup independente de desastre: perda do bucket/banco não é coberta. Retenção, varredura antimalware, backup externo e homologação D1/R2 ainda pendentes.

## v0.4.0-alpha.13 — backup independente offline
- Utilitário administrativo de recuperação local `scripts/offline-backup.mjs` (Node 24). Gera cópia consistente do SQLite e inclui todos os PDFs legados e objetos privados previamente exportados para um diretório local, inclusive lixeira. AES-256-GCM autenticado, chave derivada por scrypt, verificação de integridade e restauração em diretório novo, sem sobrescrever dados.
- Executar somente com dados fictícios, em ambiente de manutenção sem escritas simultâneas no banco/objetos. Senha via variável SP_BACKUP_PASSWORD (mínimo 16 caracteres; não usar senha de conta). O pacote contém todos os escritórios, credenciais derivadas e segredos de autenticação: operador autorizado deve manter a cópia e a senha separadas. O limite experimental é 64 MiB do pacote.
- Com a variável configurada, comando local: `node scripts/offline-backup.mjs create BANCO.sqlite BACKUP.spbackup DIRETORIO_OBJETOS`; restauração: `node scripts/offline-backup.mjs restore BACKUP.spbackup DIRETORIO_NOVO`. A restauração invalida sessões antigas, mas credenciais e permissões refletem o momento do backup; revisar e rotacionar senhas/segredos antes de reativar um ambiente recuperado. MFA_KEY não é incluída e precisa de custódia separada.
- Não exporta D1/R2 remoto, não automatiza cronograma, não testa antimalware, não garante consistência com escritas concorrentes no bucket. A restauração só cria arquivos locais; não substitui ambiente ativo. Validar recuperação de desastre real antes de produção.

## v0.4.0-alpha.14 — política de segurança do upload
- Bloqueio conservador de nomes de recursos ativos em PDF, incluindo nomes escapados; não é parser PDF completo nem antivírus. Não detecta todos os recursos comprimidos, ofuscados ou exploits.
- Migração 0014: documentos novos e legados sem verificação ficam pendentes. Quando REQUIRE_DOCUMENT_SCAN=1, downloads pendentes/ bloqueados são recusados. Serviço privado SCANNER (binding Worker) deve retornar JSON com verdict clean/malicious e sha256 igual ao arquivo; ausência/falha ou resultado inconclusivo não libera.
- Administrador pode solicitar nova verificação individual. O exemplo de produção exige scanner privado; integração testada com serviço simulado, sem scanner real instalado ou chamado. O modo de demonstração não realiza análise antimalware.
- Não utilizar dados reais até homologar um motor antimalware, revisar a política de arquivos e operar a quarentena com segurança.

### 0.4.0-alpha.15 — revisão de confidencialidade
- Filtragem de processos privados também em pastas exclusivas, contatos identificáveis e atividades com referência legada por título ou número.
- Preservação de registros ocultos na gravação e rejeição de tentativas de sobrescrever seus identificadores ou usar pasta restrita.
- Pastas compartilhadas permanecem acessíveis. Referências em texto livre são detectadas de forma conservadora, sem garantia de identificação de toda informação confidencial.
- 29 testes automatizados aprovados; homologação real de D1/R2 e navegador ainda pendente. Sem publicação.

### 0.4.0-alpha.16 — sessões e superfície da API
- Migração 0015 revoga sessões na mesma transação de mudanças de credenciais, permissões ou vínculo; reativação não restaura tokens antigos.
- API aceita somente a origem configurada, inclusive nas leituras; mídia JSON validada exatamente.
- Auditoria antiga também restrita ao administrador geral.
- Testes locais SQLite/API; verificar migração e origem no ambiente Cloudflare antes de produção.

## 1.0.0-rc.1 — candidata à homologação (não publicar)
- Compilação de produção independente via npm run build:release, sem credenciais demo, com verificação de versões instaladas e cabeçalhos estáticos.
- HTTPS recusa ambientes sem R2 privado, scanner e chave MFA válida. Configuração modelo aponta para dist-release/client.
- Limite de payload pós-junção de registros e teste concorrente; 33/33 testes locais. A carteira volumosa ainda exige persistência incremental.
- Consulte RELEASE-CHECKLIST.md para evidências, bloqueios e roteiro de homologação. Não houve publicação nem envio de dados.

## 1.0.0-rc.2 — primeira fase de persistência individual
- Cliente envia diferenças por coleção e ID, em vez do workspace completo. Endpoint conserva CAS, validação e filtros de autorização; endpoint antigo mantido para compatibilidade.
- Migração 0016 cria armazenamento individual por escritório/coleção/ID, com backfill e sincronização transacional; registros inalterados preservam revisão.
- 34 testes aprovados. O snapshot ainda é fonte autoritativa e mantém o limite de 740.000 bytes; a migração é preparatória, não remove esse limite. Próxima fase: tornar registros a fonte autoritativa, separar recuperação e projeções e implementar leitura paginada.

## 1.0.0-rc.3 — leitura individual e paginação
- Migração 0017 preserva ordem de registros e revisão individual. Leitura da carteira, dashboard e base de edição passa pela tabela workspace_records, em uma consulta consistente.
- Paginação visual de 10/30/50/100 itens, aplicada após pesquisa e filtros; navegação se adapta a exclusões e resultados vazios.
- 35 testes locais aprovados. Ainda não é paginação SQL nem persistência independente do snapshot: backups e projeções continuam dependentes dele, e limite de 740.000 bytes permanece. Sem publicação.

## 1.0.0-rc.4 — preparação dos backups individualizados
- Migração 0018 copia os registros de backups existentes e novos, preservando ordem e contagem. Restauração usa os registros individuais e recusa cópia incompleta.
- Testes de reconstrução, sigilo, pesquisa e paginação em memória local: 5.000 fichas em 180 ms e 10.000 em 199 ms nesta execução; 37/37 testes aprovados. Não representam gravação D1 nem teste de carga de produção.
- Gravação e criação de backup ainda dependem do snapshot e do limite de 740.000 bytes. Compilação cliente/Worker concluída, mas verificação final de dependências bloqueada: @rolldown/pluginutils instalada 1.0.0-rc.3, lock exige 1.0.0-rc.4. Não alterar lock nem baixar sem autorização. Demonstração compilada separadamente.

## 1.0.0-rc.5 — persistência individual autoritativa
- Migração 0019: registros individuais passam a ser a fonte de gravação. Transação SQL aplica diferenças, preserva revisão, auditoria de entradas, ACL/projeções e bloqueio de exclusão de processo com anexos ativos. Snapshot legado permanece como coluna vazia, sem ser utilizado para gravações; backups anteriores mantidos.
- Novo backup copia registros ativos; restauração cria cópia anterior na mesma transação. Limite de 740.000 bytes agora por conjunto de alterações e restauração, não por carteira. Ainda há limite de 10.000 registros por coleção validada e a leitura completa e reconstrução das projeções não são paginadas no servidor.
- 39 testes aprovados. SQLite em disco: 10.000 fichas em 20 lotes, backup, reabertura, integridade, isolamento e conflito de revisão em 3130 ms nesta execução. Migração de carteira/backup legado testada. Não é benchmark D1.
- Importação por interface, recuperação de backups muito grandes e projeções incrementais ainda pendentes. Não publicar até homologação e correção da divergência de dependência registrada na RC4.

## 1.0.0-rc.6 — importação em lote
- Central de importação CSV UTF-8, exclusivamente administrador geral. Modelo, prévia (10 primeiras linhas), erros por registro, confirmação, até 500 registros/650 KB por arquivo.
- Campos obrigatórios título, número, cliente; número normalizado contra registros existentes e o próprio lote. API exige criação de novos IDs, restringe escritório, revisões e classificação inicial aos membros autorizados. Lote rejeitado integralmente quando inválido; sem sobrescrita. Campos financeiros excluídos da importação.
- 40 testes locais aprovados, incluindo autorização, duplicidade, reenvio e CSV com aspas. Prévia compilada; navegador/D1 e dependência divergente continuam pendentes.

## 1.0.0-rc.7 — restauração volumosa
- Migração 0020 restaura diretamente das linhas do backup, na mesma transação que cria a cópia anterior, gera auditoria, preserva ordem e revisão de registros inalterados, recalcula projeções e verifica escritório, revisão, contagem, vínculos e anexos ativos.
- Não serializa o conjunto de mudanças no parâmetro SQL; remove a limitação antiga de 740.000 bytes da restauração. Ainda há limite de 10.000 registros por coleção na validação e leitura integral do backup em memória; limites reais D1 precisam de homologação.
- Teste local: 10.000 fichas excluídas em lotes e restauradas atomicamente em 225 ms nesta execução; rejeição de backup incompleto, escritório incorreto e revisão antiga. 40 testes aprovados. Validação de integridade quantitativa não substitui hash criptográfico de backup independente.

## 1.0.0-rc.8 — consulta paginada SQL
- GET /api/cases/page aplica escopo de escritório e ACL antes de contagem, busca e paginação; retorna até 100 fichas e revisão consistente numa consulta. Parâmetros vinculados, filtros por pasta, etiqueta, situação, instância, vínculo, responsável, data e importância; pesquisa textual e documental normalizada.
- A lista online usa a resposta paginada quando a revisão coincide com o estado local; a demonstração e fallback continuam locais. O carregamento completo do workspace permanece necessário para edição, agenda e compatibilidade; ainda não representa redução completa do carregamento inicial. Ordenação SQL por texto normalizado não é collation pt-BR completa.
- 40 testes aprovados, incluindo busca e sigilo via API e 3 consultas SQL sobre 10.000 fichas em 217 ms nesta execução. D1 real e navegador pendentes.

## 1.0.0-rc.9 — carregamento inicial sob demanda
- Dashboard inicia com endpoint agregado, sem baixar a carteira completa no navegador. Relatórios, segurança da conta e administração independem do download inicial. O workspace é solicitado somente ao entrar em módulo que precisa editar ou integrar os registros.
- Dashboard lê apenas casos, pastas e atividades; relatório inclui contatos. Ambos preservam filtros de sigilo e isolamento. Carregamento antigo completo ainda é necessário para módulos de edição; não é paginação integral do aplicativo.
- 40 testes automatizados locais aprovados, incluindo agregados com processos privados e escritório separado. Compilação demo aprovada; teste visual em navegador e homologação real permanecem pendentes. Sem publicação.

## 1.0.0-rc.10 — preparação final local
- Corrigido lockfile com base na versão anterior íntegra: substituição global de versão do projeto havia alterado inadvertidamente @rolldown/pluginutils e dependência declarada pelo plugin React. Alterar somente versão raiz de package.json/lockfile em versões futuras.
- Compilação de produção e verificação de 171 dependências instaladas aprovadas; sem credenciais demonstrativas ou source maps. Não é auditoria atualizada de vulnerabilidades.
- HTTPS exige MFA antes de acesso a dados jurídicos/administrativos; permite somente operações necessárias à configuração da conta. Interface direciona usuário à segurança.
- Pré-verificação local: node scripts/check-production-config.mjs CONFIG.jsonc; rejeita placeholders, incorreções estruturais e segredos no arquivo. Não confirma serviços remotos. 41 testes aprovados. Homologação externa, scanner, CVEs, navegador e política de recuperação de contas pendentes.

## 1.0.0-rc.11 — recuperação administrativa
- Na central administrativa, recuperação de conta ativa não administrativa exige senha atual do administrador geral, código TOTP inédito e confirmação RECUPERAR. Limite de cinco tentativas em 15 minutos.
- Migração 0021 registra autor e alvo da recuperação, revoga sessões, invalida fatores e códigos de emergência anteriores e exige troca da senha provisória aleatória antes de acessar registros ou cadastrar MFA.
- Entregar a senha provisória exclusivamente por canal seguro após confirmar identidade; nunca registrar em chamados, logs ou mensagens abertas. A demonstração offline não executa recuperação real.
- O administrador geral não pode recuperar a própria conta por essa rota. Se perder todos os fatores, bloquear a operação e seguir procedimento manual de recuperação de infraestrutura formalmente autorizado, sem contornar o MFA via aplicativo.
- 41 testes aprovados, incluindo novas asserções de recuperação administrativa e troca obrigatória de senha. Homologação real permanece necessária.

## 1.0.0-rc.12 — contingência do administrador geral
- Migração 0022 e gerador local de pacote de recuperação de infraestrutura; não há rota HTTP de recuperação global.
- Senha aleatória separada do SQL, arquivos privados, auditoria por incidente único, revogação de sessões e troca obrigatória de senha. Guia em ADMIN-CONTINGENCIA.md.
- Teste local não substitui homologação D1 e procedimento autorizado de infraestrutura.

## 1.0.0-rc.13 — reforço da quarentena de documentos
- PDF com versão reconhecida, base64 canônico e marcador final sem conteúdo posterior; nomes com caracteres de controle direcional rejeitados. Política conservadora, não é parser completo nem antivírus.
- Scanner: resposta limitada a 4 KiB, prazo de 8 segundos e resultado inconclusivo em caso de erro. Resultado malicioso permanece bloqueado, inclusive após nova análise. Atualização otimista evita sobrescrever estado concorrente.
- Objetos R2 maiores que 512 KiB são rejeitados antes da leitura. Interface real impede downloads de documentos pendentes ou bloqueados; resposta do servidor em HTTPS exige análise limpa.
- Sem serviço antimalware real instalado ou homologado; testes usam respostas simuladas.

## 1.0.0-rc.14 — serviço antimalware separado
- Implementação do adaptador Clamd INSTREAM, serviço HTTP local autenticado, bridge Worker privado e configuração de exemplo. Limites de tamanho, integridade SHA-256, concorrência e tempo de análise.
- Guia em scanner/README.md. ClamAV e gateway não instalados/provisionados; testes simulam respostas do motor, e executam a API de scanner em loopback.

## 1.0.0-rc.15 — monitoramento operacional
- Central administrativa: diagnóstico sob demanda, exclusivo do administrador geral, com rechecagem da sessão; consulta D1, situação do binding R2 (não prova acesso ao bucket), amostra sintética ao scanner, contagem de quarentena e último backup por escritório.
- Backup interno sinaliza ausência, idade acima de 24h e divergência de contagem; não é prova criptográfica. Verificação local de pacote independente: `node scripts/offline-backup.mjs verify PACOTE.spbackup`, senha via SP_BACKUP_PASSWORD. Restauração em diretório temporário protegido e removido ao concluir.
- Serviço real Clamd exige timestamp de assinaturas de até 48h, formato VERSION reconhecido e relógio consistente; configurar host UTC e homologar formato com motor real. Em caso de falha, arquivo permanece inconclusivo.
- Não há monitoramento contínuo, envio de alertas externos ou cron instalado; diagnóstico manual, alertas visuais e procedimento operacional somente.

## 1.0.0-rc.16 — preparação de homologação
- Limite adicional de login por conta (12 tentativas/15 minutos), além do limite por IP; testes de tentativas distribuídas. Cabeçalho Permissions-Policy na API.
- Configurações separadas de homologação e produção, desativando URLs alternativas workers.dev e preview; requer domínio autorizado. Pré-verificação rejeita divergências de segurança, segredos em vars, scanner recursivo e recursos compartilhados entre ambientes.
- Roteiro em HOMOLOGACAO.md. Nenhuma consulta externa de CVEs ou publicação; somente revisão direcionada e verificação local.
