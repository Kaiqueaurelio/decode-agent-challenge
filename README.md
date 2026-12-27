# Decode Agent Challenge

Jogo de simulação corporativa da Decode Analytics, criado em 27/12/2026 a pedido do Kaique
(molde de formato de um jogo que ele mandou; identidade, textos, desafios, arte e código 100% originais).

- **No ar:** https://decode-agent-challenge.vercel.app (projeto Vercel `decode-agent-challenge`,
  `prj_AnGBNaQG1mEaeyYBvCUulidVLZkE`, plano Hobby, sem custo)
- **Código:** esta pasta — `index.html`, `styles.css`, `data.js` (conteúdo), `game.js` (motor).
  HTML/CSS/JS estático, sem build, canvas 2D (sem WebGL).
- **Conteúdo:** prédio isométrico de 7 andares (Tecnologia, Atendimento, Financeiro, Marketing,
  Produção, Comercial, Diretoria), 21 desafios originais de pequenos negócios/IA (3 por andar),
  investigação com 6 pistas por desafio (3 NPCs + 3 objetos, mínimo 4 para decidir),
  3 abordagens (certa 100 / parcial 40 / errada 0, bônus +30 com as 6 pistas),
  tela de arquitetura da solução, insígnia por andar, tela final, caderno de investigação,
  modo apresentador (botão ou tecla P), progresso em localStorage com reiniciar.
- **Prova:** `node tests/prova.mjs` joga o fluxo completo em viewport iPhone 390×844 + desktop
  (screenshots em `~/workspace/your_files/decode-agent-challenge-2026-12-27/`).
  Headless não alcança a URL externa (proxy); produção conferida por SHA1 idêntico aos arquivos testados.
- **Republicar:** subir os 4 arquivos com `upload_file` (xVercelDigest = SHA1) e
  `create_deployment` target production referenciando sha/size.
- **Pendente:** confirmação do Kaique no iPhone físico (toque, fluidez).
