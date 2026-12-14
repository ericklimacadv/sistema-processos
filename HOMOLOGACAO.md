# RC16 — roteiro de homologação online restrita
O D1 de homologação foi provisionado e recebeu as 22 migrações em 12/12/2026. A autorização para homologação é distinta da autorização de lançamento. Nenhum dado real nem aplicação de produção foram publicados.

## Pré-requisitos
- Conta Cloudflare controlada pelo administrador; reservar domínio de homologação e domínio definitivo (a configuração abaixo desativa workers.dev e previews; outro desenho exige revisão).
- Repositório privado, se desejado, sem credenciais, dados reais, dumps ou arquivos de clientes.
- D1, R2 e scanner separados para homologação e produção. Bucket privado, sem endereço público. Bridge privado e gateway autenticado; ClamAV disponível e atualizado.
- Copiar os modelos wrangler.staging.example.jsonc e wrangler.production.example.jsonc para arquivos de configuração locais ignorados pelo Git. Preencher identificadores, nomes, domínio HTTPS e rota de domínio personalizado na Cloudflare. Não inserir senhas ou chaves em vars.
- Validar separação com `node scripts/check-environments.mjs wrangler.staging.local.jsonc wrangler.production.local.jsonc`; validação estrutural apenas.
- Gerar segredos MFA_KEY e BOOTSTRAP_SECRET diferentes em cada ambiente, armazenados somente em gerenciador de segredos. Remover segredo de inicialização após criar administrador; configurar SCANNER_TOKEN independente.
- Auditoria atualizada de dependências, incluindo vulnerabilidades publicadas, necessita consulta externa autorizada. A conferência local do lockfile não substitui auditoria.

## Homologação (somente após autorização)
1. Criar recursos de teste e restringir o domínio de homologação a usuários autorizados, preferencialmente por controle de acesso adicional da infraestrutura.
2. Aplicar 22 migrações no D1 de homologação; configurar assets e secrets. Confirmar domínio, HTTPS, private R2 e scanner. Não alterar produção.
3. Implantar código verificável, executar bootstrap único, criar as três contas de teste com senhas fortes e ativar MFA.
4. Exercitar cada perfil: Erick (ambos e administração), Mayara (ambos, sem financeiro), Paulo (somente PNADV). Testar tentativas diretas de URL/API, troca de escritórios, sessão revogada, processos privados, anexos, tarefas e edição.
5. Testar scanner real com amostras oficiais de teste e PDF fictício, assinatura atualizada, indisponibilidade e quarentena. Confirmar que arquivos bloqueados não são baixados.
6. Testar backup, restauração independente em ambiente isolado e procedimento de contingência, com registros fictícios.
7. Teste real de navegador desktop/móvel, verificação de logs sem dados sensíveis e auditoria de segurança externa.
8. Registrar evidências e corrigir falhas antes de solicitar aprovação de produção.

## Critérios de go/no-go
- Nenhum vazamento entre EL e PNADV ou financeiro de Mayara.
- Sem vulnerabilidades críticas/altas não mitigadas; MFA, scanner real, bucket privado e recuperação verificadas.
- Backup restaurável e operação de contingência documentada.
- Homologação aceita pelo administrador; autorização expressa para publicação definitiva.
- Se algum critério falhar, manter exclusivamente o ambiente de teste.

## Preparação RC17 — 12/12/2026
- Nomes reservados na configuração (não provisionados): bucket
  `sistema-processos-homologacao-documentos` e bridge
  `sistema-processos-scanner-homologacao`.
- A configuração de homologação exige um domínio personalizado HTTPS único,
  sem URL workers.dev ou previews, e um scanner sem rota pública.
- Com os arquivos locais preenchidos, executar
  `SP_EXPECTED_STAGING_D1=<id-verificado> node scripts/check-staging-deploy.mjs wrangler.staging.local.jsonc scanner/wrangler.staging.local.jsonc`.
  Essa verificação não substitui o controle de acesso na nuvem.
- O domínio ainda não consta na conta consultada. R2 exige ativação de
  assinatura. Containers exige Workers Paid; nenhum plano foi contratado.
- Modelos systemd e nginx preparados para scanner em servidor Linux dedicado.
  Sem instalação remota e sem validação de nginx/serviço no host final.

## R2 provisionado — 12/12/2026
A assinatura e o bucket Standard exclusivo estão ativos, com acesso público desabilitado. Teste administrativo de upload/download com conteúdo fictício comprovou igualdade byte a byte. O binding DOCUMENTS corresponde ao nome do bucket criado. Ainda faltam scanner remoto, domínio protegido e teste da integração pelo Worker.

## Alternativa temporária: piloto online sem anexos — 12/12/2026
O Cloudflare Access permite proteger um Worker no endereço workers.dev sem comprar
domínio para a fase de prova de conceito. Não substitui o domínio e scanner da
homologação completa. O piloto usa exclusivamente registros fictícios, não é
produção e tem envio, leitura, restauração e exclusão de anexos desativados.
A API principal, configurações definitivas e exigências de produção permanecem.
O frontend fica separado em dist-pilot/client, com aviso e sem formulário de upload.

### Implantação em duas fases (ainda não executada)
1. Ativar Zero Trust Free na conta Cloudflare somente com aceite do administrador.
   O checkout exibiu US$ 0 hoje, 50 usuários, cartão cadastrado e autorização de
   cobrança mensal de excedentes; não foi aceito ou confirmado.
2. Criar Worker exclusivo de homologação **sem workers.dev, rotas ou previews**.
   Não enviar o aplicativo completo a um endereço ainda desprotegido.
3. No Worker, Access > Protect this Worker > All traffic; política Allow somente
   para emails individuais expressamente autorizados, sem Bypass, sem domínio
   amplo. Obter nome da equipe, AUD e endereço workers.dev. Não configurar acesso
   de conta inteira nem modificar outros Workers.
4. Copiar wrangler.pilot.example.jsonc para wrangler.pilot.local.jsonc, preencher
   valores reais de homologação e executar
   `SP_EXPECTED_STAGING_D1=<id-verificado> node scripts/check-pilot-config.mjs wrangler.pilot.local.jsonc`.
   A validação inicial exige workers_dev=false e ativos passando pelo Worker.
   Configurar segredos de MFA e bootstrap no Worker; nunca colocá-los em vars.
5. `npm run build:pilot`, implantar inicialmente sem rota pública, conferir
   configuração/Access/D1/R2. Depois habilitar apenas workers.dev mantendo a
   proteção Access em todo o tráfego. Não habilitar previews.
6. Testar sem cookie Access, com identidade não autorizada, com JWT adulterado,
   com sessão válida e com URL direta para assets/API. Verificar MFA interno,
   três perfis de teste e isolamento; nunca enviar dados verdadeiros. A política
   de acesso externa não substitui a autenticação e autorização internas do app.
7. Bloquear explicitamente uso documental, testar auditoria/backup e encerrar
   o piloto se qualquer controle falhar. Migrar para a homologação completa
   somente após provisionar scanner e domínio, com configuração definitiva.

### Garantias e limitações
- O Worker piloto valida adicionalmente assinatura RS256, issuer, audience,
  expiração e lista individual de emails, usando as chaves públicas oficiais
  do domínio de equipe. Na falta de JWT ou configuração, nega por padrão.
- Todos os assets passam pelo Worker; rotas de documentos retornam 503 antes
  de processamento do corpo da requisição. A UI piloto não fornece upload.
- A sentinela interna de scanner sempre retorna indisponível, nunca aceitando
  arquivo. O monitor não deve ser interpretado como scanner funcional.
- Teste local com chave RSA gerada, não é homologação do Access real; ainda
  exige verificação remota e análise de segurança independente.
- Nenhum Worker implantado e nenhum dado real publicado nesta rodada.

## Validação da sonda privada — 12/12/2026
A etapa provisória de infraestrutura foi comprovada na Cloudflare: versão cd877d69,
redirecionamento de visitante não autenticado ao Access e resposta autenticada
`{"ambiente":"homologacao","d1":true,"r2":true,"piloto":false}`.
O arquivo PILOTO-DEPLOY.md contém o procedimento restante. Configuração local
preenchida e compilação/dry-run aprovados. Aplicativo completo não implantado;
dados reais, documentos e produção permanecem bloqueados.
