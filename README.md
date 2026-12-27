# Decode Agent Challenge

**Cada desafio tem uma solução. Você sabe escolher a certa?**

Jogo 3D isométrico de consultoria em transformação digital na **Decode Analytics Corporation**:
7 departamentos, 21 desafios, investigação com decisão travada até 4 de 6 pistas
(coletadas clicando nos marcadores azuis na sala) e arquitetura de solução
Microsoft revelada só depois da decisão. Construído em 27/12/2026 a partir do
prompt compartilhado pelo Jurandir, com os personagens definidos do Ella Office
(Ella Ribeiro, Miguel Costa, Kaique e agentes) como consultores e NPCs.

## Como rodar

- Servir a pasta com qualquer servidor estático (`index.html`).
- **Arquivo único offline:** `decode-agent-challenge-offline.html`
  (gerar com `node tools/gerar-offline.mjs`) — abre direto no navegador, sem rede.
- Sem WebGL (ou com `?canvas=1`), o fallback Canvas 2.5D assume automaticamente —
  nunca tela azul muda. Perda de contexto WebGL também cai para o fallback.

## O jogo

- **Prédio em corte** com 7 andares clicáveis e etiquetas: 1 Tecnologia da
  Informação, 2 Recursos Humanos, 3 Financeiro, 4 Marketing, 5 Pré-vendas,
  6 Comercial, 7 Diretoria Executiva. Cada andar tem cor, iluminação, móveis
  temáticos, equipe visível e indicador de conclusão; o prédio evolui
  (vidro, luzes, terraço com heliponto e painéis solares) conforme você avança.
- **Salas 3D mobiliadas** por departamento (servidores, entrevista/treinamento,
  impressora/arquivos, telas de campanha, demonstração/arquitetura, CRM/metas,
  reunião executiva com janelas panorâmicas), NPCs com rotinas
  (trabalhando, caminhando, interagindo, pensando, conversando) e
  point-and-click com balões, nome e cargo.
- **Investigação em 4 fases** — Conversar (Investigar problema / Conhecer o
  processo atual / Propor solução / Encerrar conversa) → Investigar 6 pistas
  (processo, dificuldades, sistemas, dados, restrições, objetivos) → Decidir
  entre 3 propostas → Aprender, com **Visualizar solução Microsoft**: nome,
  produtos (Microsoft 365 Copilot, Agent Builder, Copilot Studio, Agent Flows,
  Power Automate, Microsoft Graph, SharePoint, Dataverse, Microsoft Foundry,
  Agent 365), fluxo visual, complexidade, benefícios, segurança/governança e
  referências oficiais do Microsoft Learn. Sem integração real e sem inventar
  funcionalidade ou licença — a ferramenta só aparece depois da decisão.
- **Gamificação:** acerto 100/50/25 por tentativa (errar desabilita com
  explicação, sem travar), +150 por departamento, +500 pela empresa
  (máx. 3650), ranks, 13 conquistas, comemoração a cada andar e progresso
  salvo localmente (nome, avatar, pontos, conquistas, ajustes).
- **Modo apresentador:** painel por departamento/desafio com pulo direto,
  tecla P liga/desliga; atalhos R revelar / A arquitetura / D alternativas / Z reiniciar /
  B prédio / F tela cheia, toggles Sem pontos e Evoluída (prévia 21/21),
  sem afetar o progresso salvo.
- **Interface** HTML/CSS sobre o 3D: nome, pontuação, departamento, progresso,
  voltar, configurações (reduzir animações, som, reiniciar), apresentador;
  mouse e toque, zoom limitado (roda/pinça), câmera fixa isométrica.

## Visual v3 (27/12/2026)

Redesign após análise comparativa com o jogo original do Jurandir: prédio em
ilha flutuante com câmera afastada e céu dominante, etiquetas brancas à
esquerda com pontinhos de progresso, HUD em pílulas flutuantes (zero emoji,
ícones de linha), salas losango pastel por departamento com mais props,
personagens menores ("!" só nos donos de desafio, NPCs comuns conversáveis),
diálogo inferior, caderno de investigação separado, decisão em modal com
faixa Problema|Objetivo, erro com faixa rosa, arquitetura em raias
(Usuário/Agente/Sistemas/Governança) e apresentador em painel navy.

## Pilha

- `index.html` + `styles.css` — UI; fontes **Baloo 2 + Figtree** (OFL, em `fonts/`).
- `data.js` — conteúdo parametrizável (marca, departamentos, desafios,
  propostas, arquitetura Microsoft, ranks, conquistas, personagens).
- `game.js` — motor do jogo + cena Canvas 2.5D completa (fallback).
- `world3d.js` — mundo 3D (prédio, salas, NPCs, rua/carros/nuvens) sobre
  **Three.js 0.180** vendorizado em `vendor/` (fonte oficial, MIT).
  Performance: geometria estática fundida por material, materiais
  compartilhados, sombra sob demanda, teto de FPS, low-poly.
- Som por Web Audio (opcional). Progresso em `localStorage`.

## Publicação

Somente **GitHub Pages** (repo `Kaiqueaurelio/decode-agent-challenge`, título e
descrição Decode Agent Challenge), decisão do Kaique em 27/12/2026 — não
republicar na Vercel. Site estático com **caminhos relativos**, funciona em
subpasta do GitHub Pages sem depender da raiz do domínio.

## Créditos

Inspirado no **CMC Agent Challenge**, do Jurandir
(https://github.com/Junior-Jurandir/cmc-agent-challenge/) — obrigado pela
inspiração, pelo prompt e por liberar fazer um jogo no mesmo estilo para
treinar (autorização dele ao Kaique em 27/12/2026). Este jogo foi construído
do zero: código, textos dos desafios, arte e personagens próprios; do projeto
dele, só o prompt e a leitura de formato/mecânica/estilo como referência.
Clone de estudo local em `~/workspace/referencia-cmc-agent-challenge/`
(não publicado, nada copiado dele).

## Prova

`node tests/prova.mjs` — fluxo completo headless iPhone 390×844 + desktop +
fallback Canvas, screenshots em
`~/workspace/your_files/decode-agent-challenge-v2-2026-12-27/`.
