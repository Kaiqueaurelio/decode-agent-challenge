// Prova jogada do Decode Agent Challenge v2 (iPhone 390x844 + desktop).
// Uso: node tests/prova.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "/home/hatch/workspace/ella-office-iso/node_modules/playwright-core/index.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SHOTS = "/home/hatch/workspace/your_files/decode-agent-challenge-v2-2026-12-27";
fs.mkdirSync(SHOTS, { recursive: true });
const types = { ".html":"text/html", ".css":"text/css", ".js":"text/javascript" };
const server = http.createServer((req,res)=>{
  const rel = req.url.split("?")[0]; const p = path.join(ROOT, rel === "/" ? "index.html" : rel);
  fs.readFile(p,(e,d)=>{ if(e){res.writeHead(404);res.end();return;}
    res.writeHead(200,{"Content-Type":types[path.extname(p)]||"text/plain"});res.end(d); });
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base = "http://127.0.0.1:" + server.address().port + "/";
console.log("URL:", base);

let failures = 0;
const check = (name, ok, extra="") => { console.log((ok?"PASS":"FAIL")+" · "+name+(extra?" · "+extra:"")); if(!ok) failures++; };
const browser = await chromium.launch({
  executablePath: "/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome",
  args: ["--no-sandbox"]
});
const errors = [];
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true,
  userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
const page = await ctx.newPage();
page.on("console", m => { if (m.type()==="error") errors.push(m.text()); });
page.on("pageerror", e => errors.push(String(e)));
// force: headless WebGL (SwiftShader) tem rAF lento; o clique real no centro é exercitado
const click = (sel, opts={}) => page.click(sel, { force:true, timeout:30000, ...opts });
const dclick = (sel, opts={}) => dpage.click(sel, { force:true, timeout:30000, ...opts });
const shot = n => page.screenshot({ path: path.join(SHOTS,n), animations:"disabled", timeout:60000 });
const state = () => page.evaluate(() => window.__dac2.state());
const visible = sel => page.evaluate(s => { const e=document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length>0; }, sel);
const waitState = (fn, timeout=8000) => page.waitForFunction(fn, null, { timeout });

await page.goto(base, { waitUntil:"networkidle" });
await page.waitForTimeout(1400);
check("tela inicial sobre o prédio", await visible("#splash"));
check("6 avatares nossos com nome", await page.locator(".avatar-opt").count()===6 &&
  (await page.locator(".avatar-opt .avatar-name").allTextContents()).join(",").includes("Ella Ribeiro,Miguel Costa,Kaique,Sara,Ivo,Bia"),
  (await page.locator(".avatar-opt .avatar-name").allTextContents()).join(" | "));
await shot("01-tela-inicial-iphone.png");

// selecionar avatar nosso (Ella) sem digitar nome
await click('.avatar-opt[data-avatar="0"]');
await page.waitForTimeout(200);
check("avatar Ella selecionado e destacado", await page.evaluate(() =>
  document.querySelector('.avatar-opt[data-avatar="0"]').classList.contains("selected")));
const saveBeforePresenter = await page.evaluate(() => localStorage.getItem("decode-agent-challenge-v2"));

// Apresentar direto da tela inicial (sem nome/pontos)
await click("#btn-present", {force:true});
await page.waitForTimeout(600);
let st = await state();
check("apresentar direto: painel + HUD Apresentando", st.presenter && await visible("#presenter-panel") && await visible("#presenter-badge"));
await shot("02-apresentador-iphone.png");
// pular direto a um desafio pelo painel + atalhos D/R/A/B
await click(".pp-ch >> nth=0", {force:true});
await page.waitForTimeout(500);
check("apresentador pulou ao desafio (conversar)", (await state()).challenge?.phase==="conversar");
await page.keyboard.press("d"); await page.waitForTimeout(300);
check("atalho D = alternativas (decidir)", (await state()).challenge?.phase==="decidir");
await page.keyboard.press("r"); await page.waitForTimeout(400);
check("atalho R = revelar (aprender)", (await state()).challenge?.phase==="aprender");
await page.keyboard.press("a"); await page.waitForTimeout(300);
check("atalho A = arquitetura", (await state()).challenge?.phase==="arquitetura" &&
  await page.locator(".arch-box").count()===4);
await page.keyboard.press("b"); await page.waitForTimeout(400);
check("atalho B = prédio", (await state()).view==="hub");
// Evoluída: prévia 21/21 sem afetar save
await click('label.switch-row:has(#pp-evolved)');
await page.waitForTimeout(700);
st = await state();
check("Evoluída: prévia 21/21", st.evolved && (await page.textContent("#hud-progress")).includes("21 de 21"));
await shot("03-predio-evoluido-iphone.png");
await page.keyboard.press("z"); await page.waitForTimeout(400);
check("atalho Z reinicia apresentação", !(await state()).evolved && (await state()).presenterDone===0);
const saveAfterPresenter = await page.evaluate(() => localStorage.getItem("decode-agent-challenge-v2"));
check("apresentador não afetou o save", saveBeforePresenter===saveAfterPresenter);
await click("#pp-exit");
await page.waitForTimeout(400);
check("sair do apresentador volta à tela inicial", await visible("#splash"));

// Entrar na empresa: HUD com nome/visual da Ella
await click("#btn-enter", {force:true});
await page.waitForTimeout(700);
st = await state();
check("hub: HUD mostra Ella Ribeiro", (await page.textContent("#player-name")).trim()==="Ella Ribeiro" && st.name==="Ella Ribeiro");
check("mundo 3D (Three.js) ativo", await page.evaluate(() => window.__dac2.world3d()));
check("hub: 7 etiquetas de andar", await page.locator(".floor-label").count()===7);
await shot("04-hub-predio-iphone.png");

// Andar 1: sala, tocar no Ivo, conversar
await click('.floor-label[data-floor="0"]', {force:true});
await page.waitForTimeout(600);
check("sala do 1º andar", (await state()).view==="floor");
await shot("05-andar-tecnologia-iphone.png");
async function tapNpc(i){
  const hits = await page.evaluate(() => window.__dac2.hits());
  const h = hits.find(x=>x.kind==="npc"&&x.i===i);
  await page.touchscreen.tap(h.x, h.y);
  await waitState(() => window.__dac2.state().challenge !== null, 25000);
  await page.waitForTimeout(300);
}
await tapNpc(0);
check("conversar com Ivo (suporte) + opções do prompt", (await state()).challenge?.phase==="conversar" &&
  (await page.textContent("#ch-body")).includes("Ivo") && (await page.textContent("#ch-body")).includes("Coordenador de suporte") &&
  (await page.textContent("#ch-body")).includes("Conhecer o processo atual") && (await page.textContent("#ch-body")).includes("Propor solução"));
await shot("06-conversar-iphone.png");

// Investigar as 6 pistas
await click("#cv-investigate");
await page.waitForTimeout(300);
for (let k=0;k<6;k++){
  await click(".clue-card:not(.found)");
  await page.waitForFunction(n => window.__dac2.state().clues>=n, k+1, {timeout:25000});
  await page.waitForTimeout(250);
}
check("investigou 6 pistas", (await state()).clues===6 &&
  (await page.textContent(".notebook-head")).includes("6/6"));
await shot("07-investigar-iphone.png");

// Decidir: errar (desabilita + explicação), acertar na 2ª valendo 50
await click("#inv-decide");
await page.waitForTimeout(300);
check("3 propostas com título e selos", await page.locator(".option-card").count()===3 &&
  await page.locator(".option-card .tag").count()>=6);
await shot("08-decidir-iphone.png");
await click('.option-card[data-kind="parcial"]');
await page.waitForTimeout(200);
check("selecionar destaca e libera confirmação", await page.evaluate(() =>
  document.querySelector(".option-card.selected") && !document.getElementById("dec-confirm").disabled));
await click("#dec-confirm");
await page.waitForTimeout(400);
check("errar desabilita + explicação, sem travar", await page.evaluate(() => {
  const w=document.querySelector(".option-card.wrong");
  return !!w && w.disabled && !!w.querySelector(".wrong-why") && window.__dac2.state().points===0;
}));
await shot("09-errou-iphone.png");
await click('.option-card[data-kind="certa"]');
await click("#dec-confirm");
await page.waitForTimeout(600);
st = await state();
check("acertar na 2ª vale 50", st.points===50 && st.challenge?.phase==="aprender", JSON.stringify(st));
check("aprender: comparação das 3", await page.locator(".compare-card").count()===3);
await shot("10-aprender-iphone.png");
await click("#learn-arch");
await page.waitForTimeout(400);
check("arquitetura Microsoft: produtos + governança + referência", await page.locator(".arch-box").count()===4 &&
  (await page.textContent("#ch-body")).includes("Copilot Studio") && (await page.textContent("#ch-body")).includes("Segurança e governança") &&
  (await page.textContent("#ch-body")).includes("Microsoft Learn"));
await shot("11-arquitetura-iphone.png");
await click("#arch-continue");
await page.waitForTimeout(500);

// 2º desafio (Sara): decidir sem todas as pistas, acertar de primeira = 100
await tapNpc(1);
await click("#cv-investigate"); await page.waitForTimeout(300);
await click("#inv-decide"); await page.waitForTimeout(300);
await click('.option-card[data-kind="certa"]');
await click("#dec-confirm"); await page.waitForTimeout(600);
st = await state();
check("acertar de primeira vale 100 (total 150)", st.points===150, JSON.stringify(st));
await click("#learn-continue"); await page.waitForTimeout(500);

// 3º desafio (Pedro): fecha o andar (+150, conquista, missão)
await tapNpc(2);
await click("#cv-investigate"); await page.waitForTimeout(250);
await click("#inv-decide"); await page.waitForTimeout(300);
await click('.option-card[data-kind="certa"]');
await click("#dec-confirm"); await page.waitForTimeout(600);
await click("#learn-continue"); await page.waitForTimeout(700);
st = await state();
check("andar concluído: +150 de bônus (total 400)", st.points===400 && st.done===3, JSON.stringify(st));
check("modal Missão cumprida + conquista", await visible("#mission") &&
  (await page.textContent("#mission-ach")).includes("Guardião da Infraestrutura"));
await shot("12-missao-cumprida-iphone.png");
await click("#mission-continue"); await page.waitForTimeout(600);
check("prédio evoluiu: etiqueta TI com ✓", (await page.textContent('.floor-label[data-floor="0"]')).includes("✓") && (await page.textContent('.floor-label[data-floor="0"]')).includes("Tecnologia"));
await shot("13-hub-evoluindo-iphone.png");

// Engrenagem: 3 abas
await click("#btn-gear", {force:true}); await page.waitForTimeout(400);
check("engrenagem Progresso: rank + 13 conquistas", (await page.textContent("#gear-body")).includes("Curioso da operação") &&
  await page.locator(".ach-card").count()===13 && await page.locator(".ach-card.locked").count()>0);
await shot("14-progresso-iphone.png");
await click('#gear-tabs button[data-tab="config"]'); await page.waitForTimeout(300);
check("engrenagem Configurações", await visible("#cfg-motion") && await visible("#cfg-sound") && await visible("#cfg-reset"));
await click('#gear-tabs button[data-tab="como"]'); await page.waitForTimeout(300);
check("engrenagem Como jogar", (await page.textContent("#gear-body")).includes("Como jogar"));
await shot("15-como-jogar-iphone.png");
await click("#gear-close"); await page.waitForTimeout(300);

// Salvar/recarregar: nome, avatar e progresso restaurados
await page.reload({ waitUntil:"networkidle" });
await page.waitForTimeout(1400);
check("recarregar restaura avatar Ella + progresso", await page.evaluate(() =>
  document.querySelector('.avatar-opt[data-avatar="0"]').classList.contains("selected")) &&
  (await page.textContent("#splash-progress")).includes("3 de 21"));
await click("#btn-enter", {force:true}); await page.waitForTimeout(600);
st = await state();
check("recarregar restaura nome/pontos no HUD", st.name==="Ella Ribeiro" && st.points===400 && st.done===3, JSON.stringify(st));

// Desktop: hub, diretoria (Ella NPC mesmo visual), evoluído
const dctx = await browser.newContext({ viewport:{width:1440,height:900} });
const dpage = await dctx.newPage();
dpage.on("console", m => { if (m.type()==="error") errors.push("desktop: "+m.text()); });
dpage.on("pageerror", e => errors.push("desktop: "+String(e)));
await dpage.goto(base, { waitUntil:"networkidle" });
await dpage.waitForTimeout(1400);
await dpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"16-tela-inicial-desktop.png") });
await dclick("#btn-enter", {force:true}); await dpage.waitForTimeout(700);
await dpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"17-hub-predio-desktop.png") });
await dclick('.floor-label[data-floor="6"]', {force:true}); await dpage.waitForTimeout(600);
await dpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"18-andar-diretoria-desktop.png") });
const dhits = await dpage.evaluate(() => window.__dac2.hits());
const ella = dhits.find(x=>x.kind==="npc"&&x.i===0);
await dpage.mouse.click(ella.x, ella.y);
await dpage.waitForFunction(() => window.__dac2.state().challenge !== null, null, {timeout:8000});
await dpage.waitForTimeout(400);
check("desktop: diálogo da Ella (Diretoria)", (await dpage.textContent("#ch-body")).includes("Ella Ribeiro") &&
  (await dpage.textContent("#ch-body")).includes("Diretora de Inovação"));
await dpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"19-dialogo-ella-desktop.png") });
await dclick("#ch-close"); await dpage.waitForTimeout(300);
await dclick("#btn-back", {force:true}); await dpage.waitForTimeout(400);
await dclick("#btn-presenter", {force:true}); await dpage.waitForTimeout(500);
await dclick('label.switch-row:has(#pp-evolved)'); await dpage.waitForTimeout(800);
await dpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"20-predio-evoluido-desktop.png") });
check("desktop: evoluído 21/21 no HUD", (await dpage.textContent("#hud-progress")).includes("21 de 21"));

// Fallback Canvas 2D sem WebGL (?canvas=1): nunca tela azul muda
const fctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true });
const fpage = await fctx.newPage();
fpage.on("console", m => { if (m.type()==="error") errors.push("fallback: "+m.text()); });
fpage.on("pageerror", e => errors.push("fallback: "+String(e)));
await fpage.goto(base + "?canvas=1", { waitUntil:"networkidle" });
await fpage.waitForTimeout(1500);
check("fallback 2D: sem 3D, tela inicial viva", !(await fpage.evaluate(() => window.__dac2.world3d())) &&
  await fpage.evaluate(() => !document.getElementById("splash").hidden));
await fpage.click("#btn-enter", {force:true}); await fpage.waitForTimeout(700);
check("fallback 2D: hub com etiquetas", await fpage.locator(".floor-label").count()===7);
await fpage.screenshot({ animations:"disabled", timeout:60000, path: path.join(SHOTS,"21-fallback-canvas-iphone.png") });
await fctx.close();

check("zero erro de console", errors.length===0, errors.join(" | "));
await browser.close();
server.close();
console.log(failures===0 ? "\nTODOS OS TESTES PASSARAM" : "\n"+failures+" FALHA(S)");
process.exit(failures===0?0:1);
