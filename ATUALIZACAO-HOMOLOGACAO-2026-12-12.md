# Atualização de homologação — 12/12/2026
Aplicada pelo painel Cloudflare, versão ativa fd9da1cc. A tela de login e a página protegida /inicializar abriram online. Não é necessário reinstalar ou implantar novamente este pacote agora.
- 55 testes locais passaram; compilação piloto aprovada.
- O Worker verifica assinatura RS256, emissor, audiência, identidade autorizada e validade. A busca remota de JWKS falhou. A contingência usa exclusivamente as duas chaves públicas oficiais do time, obtidas por HTTPS, até 13/12/2026 às 15h30 (Fortaleza). Após esse horário, a falha de rede volta a impedir o acesso. A contingência não é aceitável como solução definitiva de produção.
- A inicialização somente está disponível após Cloudflare Access e antes de existir qualquer usuário. O segredo já configurado e uma senha exclusiva são obrigatórios; a aplicação exige MFA depois do login.
- Não usar dados reais, não enviar anexos, não alterar o sistema Barone. O portal é apenas homologação.
- Este ZIP contém somente os arquivos-fonte atualizados para incorporar ao projeto local em eventual manutenção. Não reimplantar a versão antiga. Nenhum segredo ou credencial de usuário consta no pacote.
- Pendências: inicialização do administrador por Erick, ativação de MFA, criação dos escritórios/testadores fictícios, testes remotos, corrigir a busca dinâmica de chaves, validar scanner, backups, isolamento e critérios de produção.
