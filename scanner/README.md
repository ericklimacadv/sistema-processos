# Serviço antimalware — RC14
Arquitetura proposta: Worker jurídico → binding SCANNER → Worker bridge privado → gateway HTTPS autenticado → serviço Node em loopback → socket Unix Clamd. Não há deploy nem transferência de documentos nesta versão.

## Instalação futura autorizada
- Provisionar host privado administrado pelo escritório, ClamAV/clamd e atualizador FreshClam de fontes oficiais; manter assinaturas atualizadas. Não aprovar produção se o motor estiver indisponível ou desatualizado.
- Configurar socket Unix acessível apenas ao usuário do serviço, e limites de tamanho, descompressão, recursão e tempo adequados. O limite da aplicação é 512 KiB. Configurar alertas de falha de atualização e scanner.
- Gerar segredo aleatório distinto de MFA_KEY, com 32 bytes em hexadecimal. Inserir SCANNER_TOKEN no ambiente seguro do serviço e como segredo do bridge; nunca no arquivo de configuração, histórico ou repositório.
- Executar `node scanner/service.mjs` com CLAMD_SOCKET apontando ao socket autorizado, PORT opcional (8788). O servidor real escuta apenas 127.0.0.1.
- Um gateway HTTPS administrado e autenticado deve encaminhar exclusivamente /scan ao serviço loopback. Restringir acesso, limitar requisições, não registrar corpo ou token e validar TLS. O gateway não está provisionado; não expor diretamente o serviço HTTP ou o socket.
- Configurar scanner/wrangler.example.jsonc com origem HTTPS do gateway, workers_dev=false e preview_urls=false. Somente em homologação autorizada, vincular o Worker privado ao SCANNER do sistema jurídico. Sem rotas públicas do bridge.
- Garantir que arquivos, inclusive nomes, não sejam armazenados/logados pelo serviço. O scanner recebe bytes e hash, não dados cadastrais. O processamento é feito em memória; confirmar configuração do motor e gateway quanto a arquivos temporários e logs.
- Verificar juridicamente e operacionalmente o local de processamento e os controles do fornecedor antes de usar documentos reais.

## Critérios de homologação
1. PDF benigno de teste passa e pode ser baixado.
2. Amostra de teste antimalware oficial, em ambiente isolado, é rejeitada pelo motor (não usar malware real).
3. Serviço indisponível, assinatura desatualizada ou análise inconclusiva não libera download. Assinaturas desatualizadas exigem monitoramento operacional, ainda não implementado como checagem automática.
4. Token incorreto, hash divergente, arquivos acima de 512 KiB são rejeitados.
5. Resultado malicioso permanece bloqueado e não pode ser liberado pela interface.
6. Confirmar funcionamento em produção simulada, limites e ausência de registro de conteúdo.
7. Verificar isolamento EL/PNADV e validar tráfego exclusivamente na infraestrutura autorizada.

## Limitações
Os testes locais exercitam o protocolo INSTREAM com servidor TCP simulado, a API HTTP em loopback e o bridge com fetch simulado. O socket Unix real não pôde ser aberto no ambiente de testes (EPERM). ClamAV, gateway HTTPS, atualização de assinaturas, acesso remoto e homologação real ainda não executados. Não afirmar que o serviço já detecta malware real.

## Revalidação de 12/12/2026
ClamAV 1.4.6 com bases oficiais main 63, daily 28208 (11/12/2026) e bytecode 339
baixadas e verificadas pelo FreshClam. Teste de integração real aprovado:
PDF de teste limpo, EICAR (amostra inofensiva padronizada) detectado, token incorreto e
hash incorreto rejeitados. O teste `node tests/clamav_smoke.mjs` usa Clamd em loopback
TCP somente porque o ambiente de execução não suporta sockets Unix. O serviço em
produção continua exigindo socket Unix privado. O modelo `clamd.conf.example`
também configura alerta por ultrapassagem de limites de análise (fail closed).
A checagem automática de assinatura de até 48 horas já existe no serviço.
Não foram provisionados host persistente, gateway HTTPS ou bridge remoto.

## Preparação RC17 — instalação em servidor permanente
Os modelos `deploy/sp-scanner.service` e `deploy/nginx-scanner.conf.example` são
destinados a um host Linux dedicado. Não foram instalados em host remoto.
- Provisionar Node 22+, clamd e freshclam oficiais; verificar a instalação real,
  caminho absoluto do Node, nome da unidade clamd, grupos e socket privado.
  O modelo assume Debian/Ubuntu e `/usr/bin/node`; ajustar conforme o host.
- Criar conta de serviço sem login `sp-scanner`, com acesso ao socket via grupo
  clamav; instalar somente `service.mjs`, `clamd.mjs` e arquivos necessários
  em diretório controlado pelo administrador e sem permissão de escrita pelo serviço.
- Gerar a credencial com 32 bytes aleatórios fora do repositório, guardar em
  `/etc/sistema-processos/scanner-token` com leitura restrita ao root. Systemd
  fornece cópia privada via LoadCredential. O bridge recebe a mesma credencial
  por secret da Cloudflare. Não usar simultaneamente SCANNER_TOKEN via ambiente.
- Configurar nginx com certificado confiável para domínio dedicado, limitar
  acesso e taxa, e encaminhar somente POST /scan ao loopback. Confirmar
  `nginx -t`, configuração de logs e ausência de armazenamento de documentos.
- Verificar `systemd-analyze verify` no host real antes de iniciar o serviço;
  confirmar regra de firewall, atualização de assinaturas, reinicialização,
  EICAR, PDF fictício, falha segura e TLS. Não expor a porta 8788.
- Cloudflare Containers é uma alternativa de arquitetura, não foi contratado
  e exige Workers Paid na conta consultada. Não é uma substituição automática
  dos arquivos de instalação acima.

## Verificação do gateway antes de habilitar anexos
O script `scripts/probe-scanner.mjs` executa seis verificações HTTP contra um
gateway de homologação autorizado: ausência de credencial, credencial errada,
hash divergente, tamanho acima de 512 KiB, PDF de teste e EICAR inofensivo.
Exige origem HTTPS exclusiva, validação TLS padrão, bridge privado e
confirmação explícita; não segue redirecionamentos, não envia dados de clientes,
não altera D1/R2/Workers e não registra o token nem o corpo das respostas.

No computador autorizado, após provisionar o serviço e preencher
`scanner/wrangler.staging.local.jsonc` com o endereço **real e exclusivo** do
gateway, execute em bash:

```bash
read -r -s -p 'Credencial do scanner: ' SP_SCANNER_TOKEN
echo
export SP_SCANNER_TOKEN
node scripts/probe-scanner.mjs scanner/wrangler.staging.local.jsonc TESTAR-SCANNER-HOMOLOGACAO
unset SP_SCANNER_TOKEN
```

Use somente a credencial específica do scanner, não senha de usuário ou token
Cloudflare. Execute a partir de rede autorizada. O gateway deve retornar 401
quando faltar ou estiver errada a credencial, 400 no hash divergente e 413 no
arquivo acima do limite. Não desative defesas para fazer passar um teste.
O teste de seis verificações não substitui a homologação do binding, do R2
privado, da aplicação, do isolamento dos escritórios e de falha do motor.
A aplicação piloto mantém anexos bloqueados. Não usar em produção nem enviar
dados reais até os testes remotos e a revisão final.

O teste automatizado local usa servidor HTTP real em loopback e motor
simulado; TLS remoto e ClamAV instalado no host permanente não são validados
por esse teste. A validação anterior com ClamAV real está documentada acima.
