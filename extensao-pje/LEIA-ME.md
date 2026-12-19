# Capturador PJe (extensão do Chrome)

Coloca uma aba **"Capturar processo"** na lateral direita das telas de processo do PJe
(TJPB 1º e 2º grau, TJPE e TRT13). Com os autos abertos, ela lê da tela o número, a classe,
o órgão, as partes, as movimentações, os expedientes e as audiências, e abre o Sistema de
Processos com uma janela de revisão. **Nada é gravado sem a sua confirmação.**

## Regras de segurança

- Só leitura: a extensão nunca abre documentos, nunca clica em "Visualizar ato", não toma
  ciência, não peticiona e não movimenta. Os únicos cliques são nas abas de visualização do
  próprio processo (Expedientes, Audiência e de volta para Autos).
- Usa o seu login no PJe e no sistema. Não pede nem guarda senha, token ou certificado.
- A captura fica só na memória do Chrome (some ao fechar o navegador) até ser gravada ou
  descartada no sistema, e expira em 6 horas.
- Os dados são entregues apenas às páginas `https://sistema.ericklima.adv.br` e da homologação.
- O endereço do PJe guardado no processo é só a raiz do tribunal (o link completo tem um código
  de acesso da sua sessão e é descartado).

## Instalar (modo desenvolvedor)

1. Baixe e descompacte a pasta `extensao-pje`.
2. No Chrome, abra `chrome://extensions`.
3. Ligue **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e escolha a pasta `extensao-pje`.
5. Fixe o ícone da extensão na barra (quebra-cabeça → alfinete). Clicando nele você escolhe
   para onde enviar (produção ou homologação) e as OABs do escritório (padrão: PB29052 e PB20556).

Para atualizar depois: substitua a pasta e clique em **Recarregar** no cartão da extensão.

## Usar

1. Abra o sistema e entre no escritório certo (ex.: Erick Lima Advocacia ou PNADV).
2. No PJe, abra os autos do processo (Acervo ou Consulta processos, não pela aba Expedientes do
   painel, para não registrar ciência).
3. Clique em **Capturar processo** → **Ler processo** → **Enviar ao sistema para revisão**.
4. No sistema, confira a janela "Cadastrar/Atualizar processo":
   - processo novo: título, clientes, envolvidos, pasta (sugere a do condomínio);
   - processo existente: só acrescenta movimentações novas e completa campos vazios, nunca apaga
     nem substitui o que já existe;
   - histórico: os atos principais já vêm marcados, edite o texto como quiser;
   - agenda: prazos 10 dias antes do fim, título "o que fazer - Final DD/MM", e audiências futuras.
5. Marque "Conferi os dados" e confirme.

## Limitações conhecidas

- TRT13 (PJe-JT): leitura ainda em teste, sem expedientes e audiências.
- Se a lista de expedientes do PJe tiver mais de uma página, só a primeira é lida (aparece um aviso).
- O "o que fazer" do prazo é uma sugestão (ex.: apelação da parte contrária → "Contrarrazões à
  apelação"). Confira sempre o ato antes de confirmar.
