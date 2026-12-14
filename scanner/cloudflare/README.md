# Cloudflare Containers — preparação local RC17
**NÃO CONTRATAR OU PUBLICAR AGORA.** Em 13/12/2026 o administrador autorizou
somente a preparação, sem contratação. O Worker jurídico online permanece
intocado e o piloto continua bloqueando anexos.

## Arquitetura
Worker jurídico (futuro binding SCANNER) → Worker de homologação privado
`sistema-processos-scanner-container-homologacao` → Durable Object nomeado e
fixo → Container Linux com ClamAV e serviço Node. Nenhum domínio, rota ou
preview público; nenhum D1, R2, cron ou dados de clientes no scanner.
O token interno é um secret do Worker, nunca um parâmetro de build.
O Container não tem acesso à internet em execução; bases oficiais são
baixadas no build via FreshClam. O serviço retorna desconhecido se as
assinaturas excederem 48h, estiverem indisponíveis ou houver erro. Exige
reconstrução periódica (recomendada diária) e atualização operacional
verificada; NÃO é uma atualização automática já implantada.

## Custo
A Cloudflare exige Workers Paid (US$ 5/mês de plano-base) e cobra eventuais
excedentes de memória, disco, CPU e outros recursos. O modelo seleciona
standard-1 (4 GiB, 0,5 vCPU, 8 GB) e timeout de inatividade de 60 segundos,
com um único ID de Durable Object no código. Isso reduz consumo mas **não é
um teto financeiro garantido**. O limite max_instances não é suportado no
modo gerenciado por Durable Object da versão de Wrangler utilizada.
O tamanho foi escolhido conservadoramente para ClamAV, e precisa de medida
real de memória/tempo de inicialização antes de ser aprovado. No cold start
a operação poderá ficar pendente, jamais aprovar sem análise.

Documentação oficial:
- https://developers.cloudflare.com/containers/get-started/
- https://developers.cloudflare.com/containers/platform/pricing/
- https://developers.cloudflare.com/containers/platform/limits/
- https://docs.clamav.net/manual/Usage/SignatureManagement.html

## Validações locais
Executar na raiz do projeto:
```
npx tsc --noEmit
node --experimental-strip-types --test tests/containerScanner.test.ts tests/scannerService.test.ts tests/documentScan.test.ts
```
Para preparar configuração descartável para validação, copie
`scanner/wrangler.container.example.jsonc` para
`scanner/wrangler.container.local.jsonc` e substitua SIGNATURE_DAY pela
data UTC atual (AAAA-MM-DD). O arquivo local é ignorado pelo Git.
```
node scripts/check-container-scanner.mjs scanner/wrangler.container.local.jsonc
npx wrangler deploy --config scanner/wrangler.container.local.jsonc --dry-run --containers-rollout none
```
O dry-run verifica a configuração e o bundle do Worker, sem compilar a
imagem, ativar o Container ou publicar código. A imagem exige Docker com
build linux/amd64 e acesso a repositórios oficiais. Validar imagem,
assinaturas, atualização, cold start, portas internas, política sem egress,
autenticação, EICAR inofensivo, PDF de teste, falha segura e faturamento
**antes** de solicitar qualquer implantação real. Não usar dados de
clientes. O teste atual é local e o motor remoto ainda não foi exercitado.

## Passos futuros, sujeitos a autorização expressa
1. Confirmar plano, custos e limite operacional no painel; não contratar
   automaticamente. Confirmar a região de processamento aplicável.
2. Verificar Docker, imagem e dependências; fazer build diário sem cache
   obsoleto de assinaturas. Confirmar assinatura oficial atual no ClamAV.
3. Publicar unicamente o Worker scanner privado no ambiente de homologação
   após autorização; configurar SCANNER_TOKEN como secret aleatório de 32
   bytes hex e nunca expor o Worker por URL. A implantação deve incluir
   acesso autenticado e monitoramento de falha/consumo, sem logar conteúdo.
4. Criar entrada de teste restrita e temporária para chamadas por binding,
   usando somente dados fictícios, e testar os dois veredictos (PDF e EICAR),
   indisponibilidade, timeout, tamanho, hash, isolamento e R2 privado.
5. Somente depois, por nova atualização autorizada, vincular o scanner ao
   Worker jurídico. A versão atual de worker/pilot.ts proíbe anexos; essa
   proteção não foi removida. A implantação em produção e recuperação da
   base online permanecem pendentes, com revisão separada.

Resultado em 13/12/2026: TypeScript aprovado; 12 verificações direcionadas
aprovadas (incluindo a nova pré-verificação de configuração); Wrangler
4.171.1 dry-run aprovado com binding SCANNER_CONTAINER e Container identificado.
Nenhuma imagem Docker foi construída neste ambiente (Docker indisponível).
Nenhuma assinatura ou credencial foi enviada para um novo serviço,
nenhum plano contratado, nenhum Worker publicado.
