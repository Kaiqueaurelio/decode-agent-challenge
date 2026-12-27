// Prova de responsividade mobile do Decode Agent Challenge.
// Uso: node tests/mobile.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "/home/hatch/workspace/ella-office-iso/node_modules/playwright-core/index.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SHOTS = "/home/hatch/workspace/your_files/decode-agent-challenge-mobile-2026-12-27";
fs.mkdirSync(SHOTS, { recursive: true });
const types = { ".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".woff2":"font/woff2" };
const server = http.createServer((req,res)=>{
  const rel = req.url.split("?")[0]; const p = path.join(ROOT, rel === "/" ? "index.html" : rel);
  fs.readFile(p,(e,d)=>{ if(e){res.writeHead(404);res.end();return;}
    res.writeHead(200,{"Content-Type":types[path.extname(p)]||"text/plain"});res.end(d); });
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base = "http://127.0.0.1:" + server.address().port + "/";
let failures = 0;
const check = (name, ok, extra="") => { console.log((ok?"PASS":"FAIL")+" · "+name+(extra?" · "+extra:"")); if(!ok) failures++; };
const browser = await chromium.launch({
  executablePath: "/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome",
  args: ["--no-sandbox"]
});
const errors = [];

async function audit(page, label){
  return page.evaluate((label)=>{
    const vw=innerWidth, vh=innerHeight, out={label, overflowX:document.documentElement.scrollWidth-vw, out:[], small:[]};
    const sels=[".splash-card",".splash-title",".hud-left",".hud-right","#instruction","#room-head",
      "#challenge","#notebook","#ambient","#presenter-panel","#gear","#mission",".final-card",".floor-label"];
    for(const s of sels) for(const e of document.querySelectorAll(s)){
      if(e.hidden||!e.getClientRects().length) continue;
      const r=e.getBoundingClientRect(), cs=getComputedStyle(e);
      if(cs.display==="none"||cs.visibility==="hidden") continue;
      if(r.left<-1||r.right>vw+1||r.top<-1||r.bottom>vh+1)
        out.out.push(`${s} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    }
    for(const e of document.querySelectorAll("button,input")){
      if(e.hidden||e.disabled||!e.getClientRects().length) continue;
      const r=e.getBoundingClientRect(), cs=getComputedStyle(e);
      if(cs.display==="none"||cs.visibility==="hidden"||r.width===0) continue;
      if(r.height<44) out.small.push(`${e.id||e.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    out.small=[...new Set(out.small)];
    return out;
  }, label);
}
async function newPage(w,h){
  const ctx = await browser.newContext({ viewport:{width:w,height:h}, hasTouch:true, isMobile:w<900,
    userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
  const page = await ctx.newPage();
  page.on("console", m=>{ if(m.type()==="error") errors.push(`${w}x${h}: ${m.text()}`); });
  page.on("pageerror", e=>errors.push(`${w}x${h}: ${e}`));
  await page.addInitScript(()=>{ try{ localStorage.setItem("decode-agent-challenge-v2",
    JSON.stringify({settings:{reduceMotion:true,sound:false}})); }catch(e){} });
  await page.goto(base,{waitUntil:"networkidle"});
  await page.waitForTimeout(1000);
  return {ctx,page};
}
const shot=(page,n)=>page.screenshot({path:path.join(SHOTS,n),animations:"disabled",timeout:60000});

// todas as viewports: inicial, hub, sala sem corte/overflow, alvos >=44
for(const [w,h] of [[320,568],[360,640],[375,667],[390,844],[393,852],[414,896],[430,932],[844,390],[1440,900]]){
  const {ctx,page} = await newPage(w,h);
  let a = await audit(page,"splash");
  check(`${w}x${h} inicial dentro da tela`, a.overflowX<=0 && a.out.length===0, JSON.stringify(a.out));
  check(`${w}x${h} inicial alvos >=44px`, a.small.length===0, a.small.join(", "));
  if(w===390||w===414) await shot(page,`01-inicial-${w}x${h}.png`);
  await page.click("#btn-enter",{force:true}); await page.waitForTimeout(650);
  a = await audit(page,"hub");
  check(`${w}x${h} hub dentro da tela (etiquetas/HUD)`, a.overflowX<=0 && a.out.length===0, JSON.stringify(a.out));
  check(`${w}x${h} hub alvos >=44px`, a.small.length===0, a.small.join(", "));
  if(w===390||w===414||w===320||w===844) await shot(page,`02-hub-${w}x${h}.png`);
  await page.click('.floor-label[data-floor="0"]',{force:true}); await page.waitForTimeout(600);
  a = await audit(page,"sala");
  check(`${w}x${h} sala dentro da tela`, a.overflowX<=0 && a.out.length===0, JSON.stringify(a.out));
  if(w===390||w===414) await shot(page,`03-sala-${w}x${h}.png`);
  await ctx.close();
}

// fluxo profundo no iPhone 11 (414x896) e 390x844: conversar→investigar→decidir→erro→aprender→arquitetura→engrenagem→apresentador
for(const [w,h] of [[414,896],[390,844]]){
  const {ctx,page} = await newPage(w,h);
  await page.click("#btn-enter",{force:true}); await page.waitForTimeout(600);
  await page.click('.floor-label[data-floor="0"]',{force:true}); await page.waitForTimeout(600);
  for(let att=0;att<5;att++){
    const hits=await page.evaluate(()=>window.__dac2.hits());
    const hit=hits.find(x=>x.kind==="npc"&&x.i===0);
    if(hit) await page.touchscreen.tap(hit.x,hit.y);
    const ok=await page.waitForFunction(()=>window.__dac2.state().challenge!==null,null,{timeout:6000}).then(()=>1).catch(()=>0);
    if(ok) break; await page.waitForTimeout(400);
  }
  let a=await audit(page,"conversar");
  check(`${w}x${h} conversar dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`04-conversar-${w}x${h}.png`);
  await page.click("#cv-investigate",{force:true}); await page.waitForTimeout(400);
  a=await audit(page,"investigar");
  check(`${w}x${h} investigar dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`05-investigar-${w}x${h}.png`);
  for(let k=0;k<4;k++){
    let tr=0;
    while(tr<4){
      if(await page.evaluate(()=>window.__dac2.state().clues)>k) break;
      const hits=await page.evaluate(()=>window.__dac2.hits());
      const hit=k<3?hits.find(x=>x.kind==="npc"&&x.i===k):hits.find(x=>x.kind==="obj"&&x.i===k-3);
      if(hit) await page.touchscreen.tap(hit.x,hit.y);
      tr++;
      await page.waitForFunction(n=>window.__dac2.state().clues>=n,k+1,{timeout:9000}).catch(()=>{});
      await page.waitForTimeout(250);
    }
    const b=page.locator("#inv-pop-ok");
    if(await b.count()) await page.click("#inv-pop-ok",{force:true}).catch(()=>{});
    await page.waitForTimeout(150);
  }
  check(`${w}x${h} coletou 4 pistas tocando na cena`, await page.evaluate(()=>window.__dac2.state().clues)>=4);
  await page.click("#inv-decide",{force:true}); await page.waitForTimeout(400);
  a=await audit(page,"decidir");
  check(`${w}x${h} decidir dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`06-decidir-${w}x${h}.png`);
  await page.click('.option-card[data-kind="parcial"]',{force:true});
  await page.click("#dec-confirm",{force:true}); await page.waitForTimeout(400);
  a=await audit(page,"erro");
  check(`${w}x${h} erro dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await page.click('.option-card[data-kind="certa"]',{force:true});
  await page.click("#dec-confirm",{force:true}); await page.waitForTimeout(600);
  a=await audit(page,"aprender");
  check(`${w}x${h} aprender dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`07-aprender-${w}x${h}.png`);
  await page.click("#learn-arch",{force:true}); await page.waitForTimeout(400);
  a=await audit(page,"arquitetura");
  check(`${w}x${h} arquitetura dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`08-arquitetura-${w}x${h}.png`);
  await page.click("#arch-continue",{force:true}); await page.waitForTimeout(500);
  await page.click("#btn-back",{force:true}).catch(()=>{}); await page.waitForTimeout(400);
  await page.click("#btn-gear",{force:true}); await page.waitForTimeout(400);
  a=await audit(page,"engrenagem");
  check(`${w}x${h} engrenagem dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`09-engrenagem-${w}x${h}.png`);
  await page.click("#gear-close",{force:true}); await page.waitForTimeout(300);
  await page.click("#btn-presenter",{force:true}); await page.waitForTimeout(500);
  a=await audit(page,"apresentador");
  check(`${w}x${h} apresentador dentro da tela`, a.out.length===0, JSON.stringify(a.out));
  await shot(page,`10-apresentador-${w}x${h}.png`);
  await ctx.close();
}

// girar o aparelho: retrato -> paisagem -> retrato sem quebrar
{
  const {ctx,page} = await newPage(414,896);
  await page.click("#btn-enter",{force:true}); await page.waitForTimeout(600);
  await page.setViewportSize({width:896,height:414}); await page.waitForTimeout(900);
  let a=await audit(page,"paisagem");
  check("girar p/ paisagem: hub dentro da tela", a.out.length===0, JSON.stringify(a.out));
  await shot(page,"11-hub-paisagem-896x414.png");
  await page.setViewportSize({width:414,height:896}); await page.waitForTimeout(900);
  a=await audit(page,"retrato");
  check("voltar p/ retrato: hub dentro da tela", a.out.length===0, JSON.stringify(a.out));
  await ctx.close();
}

check("zero erro de console", errors.length===0, errors.join(" | "));
await browser.close(); server.close();
console.log(failures===0 ? "\nTODOS OS TESTES MOBILE PASSARAM" : "\n"+failures+" FALHA(S)");
process.exit(failures===0?0:1);
