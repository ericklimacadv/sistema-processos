# Atualização RC17 — Cadastro e senhas, 12/12/2026
- Causa confirmada no ambiente online: PBKDF2 de 600.000 iterações rejeitado (NotSupportedError), tanto pela API WebCrypto quanto pela API Node.
- Alternativa testada no ambiente online: scrypt, N=32768, r=8, p=3, 32 bytes, maxmem=64 MiB; parâmetros listados pela OWASP. Senhas novas usam v3; verificação anterior mantida onde o runtime suporta PBKDF2. Não há usuários v2 no D1 do piloto.
- Worker de homologação: versão 623874f2 ativa, diagnóstico temporário removido, Access e chaves preservados. Banco exclusivo: migração 0023 aplicada e registrada após verificar o trigger de recuperação. Nenhuma conta criada pelo assistente; cadastro depende da chave e senha privadas do usuário.
- 56 testes locais passaram; TypeScript e build piloto concluídos. A criação e o primeiro login remotos ainda precisam de confirmação.
- Não houve publicação em produção, alteração da Barone, dados reais nem contratação de plano. Anexos permanecem desativados. A contingência de chaves públicas do Access continua temporária até 13/12/2026 15h30 (Fortaleza) e precisa de resolução permanente.
- Arquivos deste pacote devem substituir os correspondentes no projeto RC17 antes de uma futura implantação. Não execute nova implantação agora: a versão corrigida já está online. Não contém segredos.
