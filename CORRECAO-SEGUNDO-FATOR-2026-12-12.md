# Correção de interface do segundo fator — 12/12/2026
A tela Segurança da conta usava rótulos diretamente no painel, sem os estilos de entrada aplicados aos formulários usuais. A redefinição de CSS deixava o campo de senha sem borda, aparentando estar ausente. 
- src/style.css: campos Senha atual, Nova senha e Código de seis dígitos agora têm borda, altura mínima, largura e foco visíveis.
- Homologação online: versão e61e8607 ativa. Correção aplicada via HTMLRewriter na resposta HTML do Worker, preservando os assets já implantados e todas as validações existentes. Em futuras compilações completas, o CSS fonte inclui os mesmos estilos.
- Verificação online: dois campos de senha exibidos com altura de 46px e borda de 1px; botão habilitado com entrada fictícia (sem submissão), campo limpo em seguida.
- Build de homologação e 56 testes automatizados passaram.
- A ativação real do TOTP permanece pendente de ação pessoal do administrador. Não há alteração nas credenciais, nos dados ou no servidor de produção.
