// Decode Agent Challenge — motor do jogo + fallback Canvas 2D (sem WebGL).
"use strict";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const SAVE_KEY = "decode-agent-challenge-v2";
const TOTAL = 21, MAX_POINTS = 3650;

// ---------- estado / save ----------
function freshSave(){ return { name:"", avatar:0, points:0, done:{}, progress:{}, achievements:[],
  deptBonus:[], companyBonus:false, archViewed:[], settings:{reduceMotion:false, sound:true} }; }
let save = freshSave();
try { const raw = localStorage.getItem(SAVE_KEY); if (raw) save = Object.assign(freshSave(), JSON.parse(raw)); } catch(e){}
if (matchMedia("(prefers-reduced-motion: reduce)").matches && !localStorage.getItem(SAVE_KEY)) save.settings.reduceMotion = true;
function persist(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch(e){} }

const S = {
  view:"boot",            // boot | splash | hub | floor | final
  floor:0,
  challenge:null,         // sessão do desafio aberto
  presenter:{ on:false, fromSplash:false, noPoints:true, evolved:false, points:0, done:new Set(), progress:{}, archViewed:new Set(), expanded:new Set([0]) },
  pendingMission:null, pendingFinal:false, ambient:null, hubFloors:[], roomHits:[],
  player:{ u:.5, v:.86, tu:.5, tv:.86, moving:false, bob:0, onArrive:null },
  time:0,
};
const reduced = () => save.settings.reduceMotion;
const doneCount = () => Object.keys(save.done).length;
const floorDoneCount = f => [0,1,2].filter(i => save.done[f*3+i]).length;
function effDone(idx){
  if (S.presenter.on) return S.presenter.evolved || S.presenter.done.has(idx);
  return !!save.done[idx];
}
function effDoneCount(){ if (S.presenter.on) return S.presenter.evolved ? 21 : S.presenter.done.size; return doneCount(); }
function effPoints(){ if (S.presenter.on) return S.presenter.noPoints ? null : S.presenter.points; return save.points; }
function rankOf(points){
  let cur = RANKS[0], next = null;
  for (let i=0;i<RANKS.length;i++){ if (points >= RANKS[i][0]) cur = RANKS[i]; else { next = RANKS[i]; break; } }
  return { name:cur[1], floor:cur[0], next: next ? { at:next[0], name:next[1] } : null };
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

// ---------- ícones de linha (SVG inline, zero emoji na UI) ----------
const ICON_PATHS = {
  star:'<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  monitor:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  check:'<path d="M4.5 12.5l5 5L19.5 7"/>',
  lock:'<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  chat:'<path d="M4 5.5h16v10H9l-5 4z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  book:'<path d="M5 4h13a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5z"/><path d="M5 4v16M9 8h6M9 12h6"/>',
  bot:'<rect x="4.5" y="8" width="15" height="10.5" rx="2.5"/><path d="M12 8V4.5M12 4.5h.01"/><circle cx="9" cy="13" r=".6" fill="currentColor"/><circle cx="15" cy="13" r=".6" fill="currentColor"/><path d="M9.5 16.2h5"/>',
  doc:'<path d="M7 3.5h7L19 8.5v12H7z"/><path d="M14 3.5v5h5M10 13h6M10 16.5h6"/>',
  bolt:'<path d="M13 2.5L4.5 13.5H11L9.8 21.5 18.5 10H12z"/>',
  shield:'<path d="M12 3l7.5 2.8v6c0 4.6-3.2 7.6-7.5 9.2-4.3-1.6-7.5-4.6-7.5-9.2v-6z"/><path d="M9 11.8l2.2 2.2 3.8-4"/>',
  layers:'<path d="M12 3.5L21 8l-9 4.5L3 8z"/><path d="M3.5 12.5L12 16.7l8.5-4.2M3.5 16.5L12 20.7l8.5-4.2"/>',
};
const icon = (name, cls="ic") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]||""}</svg>`;
const medalSVG = (size=44) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 4l7 12 7-12M14 4h7M27 4h7"/><circle cx="24" cy="31" r="13"/><path d="M24 23.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z"/></svg>`;
const trophySVG = (size=76) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5h20v9a10 10 0 0 1-20 0z"/><path d="M14 8H8a6 6 0 0 0 6.5 7M34 8h6a6 6 0 0 1-6.5 7"/><path d="M24 24v7M17 40h14M20 31h8l1.5 9h-11z"/><path d="M24 9.5l1.7 3.4 3.8.6-2.7 2.6.6 3.8-3.4-1.8-3.4 1.8.6-3.8-2.7-2.6 3.8-.6z"/></svg>`;

// NPCs comuns por andar (nossos nomes, de outros departamentos) + dono sugerido
const AMBIENT = [
  [{name:"Bia",role:"Recursos Humanos",owner:0,line:"Vim trocar minha senha de novo. Quem resolve essas filas é o Ivo — fala com ele."},
   {name:"Diego",role:"Comercial",owner:1,line:"Estou esperando um notebook novo há dias. A Sara é quem destrava as solicitações por aqui."}],
  [{name:"Sara",role:"Tecnologia da Informação",owner:0,line:"Passei para perguntar das férias. Dúvida de política interna, quem responde é a Bia."},
   {name:"Nina",role:"Marketing",owner:1,line:"Comecei semana passada e ainda estou me achando. O Rafa cuida da chegada de quem entra."}],
  [{name:"Paula",role:"Comercial",owner:0,line:"Vim conferir um reembolso. O Otto é quem enxerga o orçamento inteiro da empresa."},
   {name:"Gabi",role:"Marketing",owner:2,line:"Estou esperando o fechamento do mês. O André, da tesouraria, vive essa correria."}],
  [{name:"Camila",role:"Recursos Humanos",owner:0,line:"Passei para ver a campanha nova. Quem toca as campanhas é o Léo."},
   {name:"Igor",role:"Comercial",owner:1,line:"Quero saber se a campanha está trazendo cliente. A Nina acompanha os números de perto."}],
  [{name:"Léo",role:"Marketing",owner:0,line:"Vim alinhar uma proposta. Arquitetura de solução é com o Téo."},
   {name:"André",role:"Financeiro",owner:1,line:"Passei para ver uma demonstração. Quem prepara as demos é a Maya."}],
  [{name:"Maya",role:"Pré-vendas",owner:0,line:"Vim ajudar numa reunião de vendas. Quem conduz é o Diego."},
   {name:"Lina",role:"Financeiro",owner:2,line:"Estou cobrando um retorno de proposta. Negociação é com o Igor."}],
  [{name:"Téo",role:"Pré-vendas",owner:0,line:"Subi para apresentar um estudo. Quem puxa inovação aqui é a Ella Ribeiro."},
   {name:"Otto",role:"Financeiro",owner:2,line:"Vim trazer o fechamento para o Kaique. Ele quer o mapa de riscos na mesa."}],
];
function ambientCharacter(a){
  for (let f=0;f<7;f++){ const i=FLOORS[f].npcs.findIndex(n=>n.name===a.name);
    if (i>=0) return npcCharacter(f,i); }
  return CHARACTERS.find(c=>c.name===a.name) || CHARACTERS[0];
}

// ---------- som (WebAudio, opcional) ----------
let audioCtx = null;
function beep(freq, dur=.12, type="sine", delay=0){
  if (!save.settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + delay, o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t+dur);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t+dur);
  } catch(e){}
}
const sndClick = () => beep(660,.06,"triangle");
const sndGood  = () => { beep(659,.12,"sine"); beep(880,.16,"sine",.1); };
const sndBad   = () => beep(196,.2,"sawtooth");
const sndFanfare = () => [523,659,784,1046].forEach((f,i)=>beep(f,.18,"triangle",i*.12));

// ---------- confetes ----------
const confCanvas = $("#confetti"), confCtx = confCanvas.getContext("2d");
let confetti = [];
function burst(n=140){
  if (reduced()) return;
  const colors = ["#e8c766","#4a7fa5","#7a9e7e","#c08552","#8d7ba8","#a55a5a","#ffffff"];
  for (let i=0;i<n;i++) confetti.push({ x:Math.random()*innerWidth, y:-20-Math.random()*innerHeight*.35,
    vx:(Math.random()-.5)*2.4, vy:2+Math.random()*3.2, w:6+Math.random()*7, h:8+Math.random()*8,
    rot:Math.random()*Math.PI, vr:(Math.random()-.5)*.25, color:colors[i%colors.length] });
}
function drawConfetti(){
  confCtx.clearRect(0,0,confCanvas.width,confCanvas.height);
  if (!confetti.length) return;
  confetti = confetti.filter(p => p.y < innerHeight+30);
  for (const p of confetti){
    p.x += p.vx; p.y += p.vy; p.rot += p.vr;
    confCtx.save(); confCtx.translate(p.x,p.y); confCtx.rotate(p.rot);
    confCtx.fillStyle = p.color; confCtx.fillRect(-p.w/2,-p.h/2,p.w,p.h); confCtx.restore();
  }
}

// ---------- personagens: um visual só, em todo lugar ----------
function npcCharacter(f, i){
  const npc = FLOORS[f].npcs[i];
  const canonical = CHARACTERS.find(c => c.name === npc.name);
  if (canonical) return canonical;
  return { name:npc.name, skin:npc.skin, hair:npc.hair, hairStyle:NPC_HAIR[npc.name]||"curto",
    top:npc.shirt, topStyle:"camiseta", bottom:"#3a4a5a", shoes:"#ffffff", glasses:false, beard:false };
}
const playerCharacter = () => CHARACTERS[save.avatar] || CHARACTERS[0];
const displayName = () => (save.name || "").trim() || playerCharacter().name;

function shade(hex, f){
  const n = parseInt(hex.slice(1),16);
  const r = Math.min(255,Math.max(0,Math.round(((n>>16)&255)*f))),
        g = Math.min(255,Math.max(0,Math.round(((n>>8)&255)*f))),
        b = Math.min(255,Math.max(0,Math.round((n&255)*f)));
  return `rgb(${r},${g},${b})`;
}
// Retrato (splash, HUD, diálogo, listas) — desenhado por código, mesmo personagem.
function drawPortrait(ctx, ch, size){
  const s = size/100;
  ctx.clearRect(0,0,size,size);
  ctx.fillStyle = "#eaf2f8"; ctx.beginPath(); ctx.arc(50*s,50*s,50*s,0,7); ctx.fill();
  // cabelo longo atrás
  if (ch.hairStyle === "longo" || ch.hairStyle === "trancas"){
    ctx.fillStyle = ch.hair;
    ctx.beginPath(); ctx.ellipse(50*s,52*s,27*s,36*s,0,0,7); ctx.fill();
  }
  // tronco / roupa
  ctx.fillStyle = ch.top;
  ctx.beginPath(); ctx.ellipse(50*s,104*s,34*s,30*s,0,Math.PI,0); ctx.fill();
  if (ch.topStyle === "regata"){ // alças: ombros de pele
    ctx.fillStyle = ch.skin;
    ctx.beginPath(); ctx.ellipse(24*s,84*s,10*s,13*s,.5,0,7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(76*s,84*s,10*s,13*s,-.5,0,7); ctx.fill();
    ctx.fillStyle = ch.top; ctx.fillRect(38*s,74*s,24*s,26*s);
  }
  if (ch.topStyle === "polo"){ ctx.fillStyle = shade(ch.top,1.7); ctx.beginPath();
    ctx.moveTo(40*s,76*s); ctx.lineTo(50*s,88*s); ctx.lineTo(60*s,76*s); ctx.lineTo(54*s,74*s); ctx.lineTo(50*s,80*s); ctx.lineTo(46*s,74*s); ctx.closePath(); ctx.fill(); }
  // pescoço + cabeça
  ctx.fillStyle = shade(ch.skin,.92); ctx.fillRect(44*s,64*s,12*s,14*s);
  ctx.fillStyle = ch.skin; ctx.beginPath(); ctx.ellipse(50*s,46*s,21*s,24*s,0,0,7); ctx.fill();
  // barba
  if (ch.beard){ ctx.fillStyle = ch.hair; ctx.beginPath(); ctx.ellipse(50*s,60*s,17*s,13*s,0,0,Math.PI); ctx.fill();
    ctx.fillStyle = ch.skin; ctx.beginPath(); ctx.ellipse(50*s,57*s,9*s,6*s,0,0,7); ctx.fill(); }
  // cabelo
  ctx.fillStyle = ch.hair;
  if (ch.hairStyle === "curto"){ ctx.beginPath(); ctx.ellipse(50*s,34*s,21.5*s,15*s,0,Math.PI,0); ctx.fill(); ctx.fillRect(28.5*s,32*s,43*s,6*s); }
  if (ch.hairStyle === "raspado"){ ctx.beginPath(); ctx.ellipse(50*s,36*s,21*s,13*s,0,Math.PI,0); ctx.fill(); }
  if (ch.hairStyle === "cacheado"){ for (let i=0;i<7;i++){ const a = Math.PI*(i/6);
    ctx.beginPath(); ctx.arc((50-19*Math.cos(a))*s,(40-13*Math.sin(a))*s,8.5*s,0,7); ctx.fill(); } }
  if (ch.hairStyle === "longo"){ ctx.beginPath(); ctx.ellipse(50*s,33*s,22*s,15*s,0,Math.PI,0); ctx.fill();
    ctx.fillRect(27*s,30*s,8*s,34*s); ctx.fillRect(65*s,30*s,8*s,34*s); }
  if (ch.hairStyle === "trancas"){ ctx.beginPath(); ctx.ellipse(50*s,33*s,22*s,15*s,0,Math.PI,0); ctx.fill();
    for (const x of [28,34,66,72]){ for (let y=0;y<4;y++){ ctx.beginPath(); ctx.arc(x*s,(44+y*11)*s,4.6*s,0,7); ctx.fill(); } } }
  // rosto
  ctx.fillStyle = "#2b2b2b";
  ctx.beginPath(); ctx.arc(42*s,48*s,2.3*s,0,7); ctx.fill();
  ctx.beginPath(); ctx.arc(58*s,48*s,2.3*s,0,7); ctx.fill();
  ctx.strokeStyle = "#2b2b2b"; ctx.lineWidth = 2*s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(50*s,55*s,7*s,.25*Math.PI,.75*Math.PI); ctx.stroke();
  ctx.fillStyle = "rgba(232,130,130,.45)";
  ctx.beginPath(); ctx.ellipse(36*s,56*s,4.5*s,3*s,0,0,7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(64*s,56*s,4.5*s,3*s,0,0,7); ctx.fill();
  if (ch.glasses){ ctx.strokeStyle = "#1d2b3a"; ctx.lineWidth = 2.6*s;
    ctx.strokeRect(33*s,41*s,15*s,13*s); ctx.strokeRect(52*s,41*s,15*s,13*s);
    ctx.beginPath(); ctx.moveTo(48*s,46*s); ctx.lineTo(52*s,46*s); ctx.stroke(); }
}
// Bonequinho na sala (mesmo visual do retrato).
function drawBody(ctx, ch, x, y, h, bob=0){
  const s = h/100, yy = y - Math.abs(bob)*4*s;
  ctx.fillStyle = "rgba(16,35,61,.18)"; ctx.beginPath(); ctx.ellipse(x,y+2*s,17*s,5*s,0,0,7); ctx.fill();
  const legSwing = bob ? Math.sin(bob*10)*5*s : 0;
  // pernas (calça/jeans) + tênis
  ctx.strokeStyle = ch.bottom; ctx.lineWidth = 9*s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x-5*s,yy-34*s); ctx.lineTo(x-6*s+legSwing,yy-6*s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x+5*s,yy-34*s); ctx.lineTo(x+6*s-legSwing,yy-6*s); ctx.stroke();
  ctx.fillStyle = ch.shoes;
  ctx.beginPath(); ctx.ellipse(x-6*s+legSwing,yy-3*s,7*s,3.6*s,0,0,7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x+6*s-legSwing,yy-3*s,7*s,3.6*s,0,0,7); ctx.fill();
  // tronco
  ctx.fillStyle = ch.top;
  ctx.beginPath();
  ctx.moveTo(x-13*s,yy-66*s); ctx.lineTo(x+13*s,yy-66*s); ctx.lineTo(x+11*s,yy-32*s); ctx.lineTo(x-11*s,yy-32*s);
  ctx.closePath(); ctx.fill();
  if (ch.topStyle === "polo"){ ctx.fillStyle = shade(ch.top,1.8);
    ctx.beginPath(); ctx.moveTo(x-6*s,yy-66*s); ctx.lineTo(x,yy-58*s); ctx.lineTo(x+6*s,yy-66*s); ctx.closePath(); ctx.fill(); }
  // braços (regata = braço de pele)
  ctx.strokeStyle = ch.topStyle === "regata" ? ch.skin : ch.top; ctx.lineWidth = 7.5*s;
  ctx.beginPath(); ctx.moveTo(x-12*s,yy-62*s); ctx.lineTo(x-17*s,yy-40*s-legSwing*.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x+12*s,yy-62*s); ctx.lineTo(x+17*s,yy-40*s+legSwing*.6); ctx.stroke();
  ctx.fillStyle = ch.skin;
  ctx.beginPath(); ctx.arc(x-17*s,yy-38*s-legSwing*.6,4*s,0,7); ctx.fill();
  ctx.beginPath(); ctx.arc(x+17*s,yy-38*s+legSwing*.6,4*s,0,7); ctx.fill();
  // cabelo longo atrás da cabeça
  if (ch.hairStyle === "longo" || ch.hairStyle === "trancas"){
    ctx.fillStyle = ch.hair; ctx.beginPath(); ctx.ellipse(x,yy-76*s,15*s,20*s,0,0,7); ctx.fill();
  }
  // cabeça
  ctx.fillStyle = ch.skin; ctx.beginPath(); ctx.ellipse(x,yy-80*s,13.5*s,15*s,0,0,7); ctx.fill();
  if (ch.beard){ ctx.fillStyle = ch.hair; ctx.beginPath(); ctx.ellipse(x,yy-71*s,10.5*s,8*s,0,0,Math.PI); ctx.fill();
    ctx.fillStyle = ch.skin; ctx.beginPath(); ctx.ellipse(x,yy-74*s,5.5*s,3.6*s,0,0,7); ctx.fill(); }
  ctx.fillStyle = ch.hair;
  if (ch.hairStyle === "curto"){ ctx.beginPath(); ctx.ellipse(x,yy-88*s,13.8*s,9.5*s,0,Math.PI,0); ctx.fill(); ctx.fillRect(x-13.8*s,yy-89*s,27.6*s,4*s); }
  if (ch.hairStyle === "raspado"){ ctx.beginPath(); ctx.ellipse(x,yy-87*s,13.4*s,8*s,0,Math.PI,0); ctx.fill(); }
  if (ch.hairStyle === "cacheado"){ for (let i=0;i<6;i++){ const a = Math.PI*(i/5);
    ctx.beginPath(); ctx.arc(x-12*Math.cos(a)*s, yy-(84+8*Math.sin(a))*s, 5.6*s,0,7); ctx.fill(); } }
  if (ch.hairStyle === "longo"){ ctx.beginPath(); ctx.ellipse(x,yy-88*s,14*s,9.5*s,0,Math.PI,0); ctx.fill();
    ctx.fillRect(x-15*s,yy-88*s,5*s,22*s); ctx.fillRect(x+10*s,yy-88*s,5*s,22*s); }
  if (ch.hairStyle === "trancas"){ ctx.beginPath(); ctx.ellipse(x,yy-88*s,14*s,9.5*s,0,Math.PI,0); ctx.fill();
    for (const dx of [-14,-10,10,14]) for (let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(x+dx*s,yy-(76-i*8)*s,3*s,0,7); ctx.fill(); } }
  ctx.fillStyle = "#2b2b2b";
  ctx.beginPath(); ctx.arc(x-5*s,yy-80*s,1.6*s,0,7); ctx.fill();
  ctx.beginPath(); ctx.arc(x+5*s,yy-80*s,1.6*s,0,7); ctx.fill();
  ctx.strokeStyle = "#2b2b2b"; ctx.lineWidth = 1.5*s;
  ctx.beginPath(); ctx.arc(x,yy-76*s,4.4*s,.25*Math.PI,.75*Math.PI); ctx.stroke();
  if (ch.glasses){ ctx.strokeStyle = "#1d2b3a"; ctx.lineWidth = 1.8*s;
    ctx.strokeRect(x-11*s,yy-85*s,9.5*s,8.5*s); ctx.strokeRect(x+1.5*s,yy-85*s,9.5*s,8.5*s);
    ctx.beginPath(); ctx.moveTo(x-1.5*s,yy-81*s); ctx.lineTo(x+1.5*s,yy-81*s); ctx.stroke(); }
}

// ---------- cena isométrica (diorama em corte, texturas por código) ----------
const canvas = $("#scene"), ctx = canvas.getContext("2d");
let VW = 0, VH = 0, DPR = 1;
function resize(){
  DPR = Math.min(innerWidth<=640?1.5:2, devicePixelRatio || 1);
  VW = innerWidth; VH = innerHeight;
  for (const c of [canvas, confCanvas]){ c.width = VW*DPR; c.height = VH*DPR; }
  ctx.setTransform(DPR,0,0,DPR,0,0); confCtx.setTransform(DPR,0,0,DPR,0,0);
}
addEventListener("resize", resize);
addEventListener("orientationchange", ()=>setTimeout(resize,120));
if (window.visualViewport) visualViewport.addEventListener("resize", resize);
resize();
// teclado virtual: campo nome e botões sempre visíveis
$("#name-input").addEventListener("focus", ()=>{
  setTimeout(()=>{ $("#name-input").scrollIntoView({block:"center",behavior:"smooth"}); }, 320);
});

const FLOOR_TEX = ["madeira","carpete","azulejo","madeira","carpete","madeira","carpete"];
function poly(c, pts, fill){ c.fillStyle = fill; c.beginPath(); pts.forEach((p,i)=> i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); c.fill(); }
function rr(c,x,y,w,h,r,fill){ c.fillStyle=fill; c.beginPath(); c.roundRect(x,y,w,h,r); c.fill(); }

// textura de piso recortada no paralelogramo (FL,FR,BR,BL)
function texturedFloor(c, FL,FR,BR,BL, base, type){
  poly(c,[FL,FR,BR,BL],base);
  c.save(); c.beginPath(); [FL,FR,BR,BL].forEach((p,i)=> i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); c.clip();
  const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
  if (type==="madeira"){
    c.strokeStyle="rgba(120,78,40,.35)"; c.lineWidth=1.4;
    for(let i=1;i<7;i++){ const a=lerp(FL,BL,i/7), b=lerp(FR,BR,i/7); c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]); c.stroke(); }
    c.strokeStyle="rgba(120,78,40,.22)";
    for(let i=0;i<14;i++){ const t=(i%7)/7, u=((i*37)%10)/10, a=lerp(lerp(FL,FR,u),lerp(BL,BR,u),t), b=lerp(lerp(FL,FR,u),lerp(BL,BR,u),t+1/7);
      c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]); c.stroke(); }
  } else if (type==="azulejo"){
    for(let i=0;i<8;i++) for(let j=0;j<4;j++){ if((i+j)%2) continue;
      const p00=lerp(lerp(FL,FR,i/8),lerp(BL,BR,i/8),j/4), p10=lerp(lerp(FL,FR,(i+1)/8),lerp(BL,BR,(i+1)/8),j/4),
            p11=lerp(lerp(FL,FR,(i+1)/8),lerp(BL,BR,(i+1)/8),(j+1)/4), p01=lerp(lerp(FL,FR,i/8),lerp(BL,BR,i/8),(j+1)/4);
      poly(c,[p00,p10,p11,p01],"rgba(255,255,255,.28)"); }
  } else { // carpete: pontinhos
    c.fillStyle="rgba(60,50,90,.16)";
    for(let i=0;i<130;i++){ const u=((i*53)%97)/97, v=((i*29)%89)/89, p=lerp(lerp(FL,FR,u),lerp(BL,BR,u),v);
      c.beginPath(); c.arc(p[0],p[1],1.7,0,7); c.fill(); }
  }
  // luz quente vinda da frente
  const g=c.createLinearGradient(FL[0],FL[1],BL[0],BL[1]);
  g.addColorStop(0,"rgba(255,240,200,.20)"); g.addColorStop(1,"rgba(0,0,0,.10)");
  c.fillStyle=g; c.fillRect(Math.min(FL[0],BL[0])-4,Math.min(BL[1],BR[1])-4,Math.abs(FR[0]-FL[0])+90,Math.abs(FL[1]-BL[1])+10);
  c.restore();
}
function windowPane(c,x,y,w,h,lit){
  rr(c,x,y,w,h,3, lit? "#ffe9a8":"#bfe3f2");
  c.save(); c.beginPath(); c.roundRect(x,y,w,h,3); c.clip();
  c.fillStyle="rgba(255,255,255,.55)";
  c.beginPath(); c.moveTo(x+w*.15,y+h); c.lineTo(x+w*.5,y); c.lineTo(x+w*.72,y); c.lineTo(x+w*.37,y+h); c.closePath(); c.fill();
  c.restore();
  c.strokeStyle="rgba(255,255,255,.9)"; c.lineWidth=2; c.strokeRect(x,y,w,h);
  c.beginPath(); c.moveTo(x+w/2,y); c.lineTo(x+w/2,y+h); c.stroke();
}
function plant(c,x,y,s){
  c.fillStyle="#b56545"; c.beginPath(); c.moveTo(x-7*s,y); c.lineTo(x+7*s,y); c.lineTo(x+5*s,y-11*s); c.lineTo(x-5*s,y-11*s); c.closePath(); c.fill();
  c.fillStyle="#3d9970";
  for(const [dx,dy,r] of [[0,-24,10],[-9,-17,7.5],[9,-17,7.5],[0,-15,8]]){ c.beginPath(); c.arc(x+dx*s,y+dy*s,r*s,0,7); c.fill(); }
  c.fillStyle="#57b585"; c.beginPath(); c.arc(x-3*s,y-26*s,5.5*s,0,7); c.fill();
}
function deskUnit(c,x,y,s,accent,flip=false){
  const d = flip?-1:1;
  c.fillStyle="rgba(16,35,61,.16)"; c.beginPath(); c.ellipse(x,y+2*s,30*s,6*s,0,0,7); c.fill();
  // tampo iso
  poly(c,[[x-30*s,y-16*s],[x+26*s,y-16*s],[x+36*s,y-23*s],[x-20*s,y-23*s]],"#e8dcc8");
  poly(c,[[x-30*s,y-16*s],[x+26*s,y-16*s],[x+26*s,y-12*s],[x-30*s,y-12*s]],"#c9b18c");
  c.fillStyle="#a98f68"; c.fillRect(x-27*s,y-12*s,5*s,12*s); c.fillRect(x+20*s,y-12*s,5*s,12*s);
  // monitor
  rr(c,x-4*s+d*2*s,y-44*s,26*s,19*s,2.5*s,"#22344a");
  rr(c,x-2*s+d*2*s,y-42*s,22*s,15*s,1.5*s,"#a8d8ea");
  c.fillStyle=accent; c.fillRect(x+d*2*s,y-40*s,12*s,2.6*s); c.fillRect(x+d*2*s,y-35.5*s,17*s,2.6*s); c.fillRect(x+d*2*s,y-31*s,9*s,2.6*s);
  c.fillStyle="#22344a"; c.fillRect(x+7*s+d*2*s,y-25*s,4*s,4*s);
  // cadeira
  c.fillStyle=accent; rr(c,x-24*s,y-30*s,15*s,17*s,4*s,accent);
  rr(c,x-25*s,y-15*s,17*s,5*s,2.5*s,shade(accent.startsWith("#")?accent:"#888888",.8));
  c.strokeStyle="#5b6b7a"; c.lineWidth=2.4*s; c.beginPath(); c.moveTo(x-16*s,y-10*s); c.lineTo(x-16*s,y-1*s); c.stroke();
}
function shelfUnit(c,x,y,s,accent){
  c.fillStyle="rgba(16,35,61,.14)"; c.beginPath(); c.ellipse(x,y+2*s,22*s,5*s,0,0,7); c.fill();
  rr(c,x-20*s,y-58*s,40*s,58*s,3*s,"#8a6a48");
  const cols=["#c65d5d","#4a7fa5","#e8c766","#7a9e7e","#8d7ba8","#c08552"];
  for(let shelf=0;shelf<3;shelf++){ const sy=y-(50-shelf*18)*s;
    c.fillStyle="#6f5439"; c.fillRect(x-20*s,sy+13*s,40*s,3.4*s);
    for(let i=0;i<6;i++){ c.fillStyle=cols[(i+shelf*2)%6]; c.fillRect(x+(-17+i*6)*s,sy+(2+((i*7+shelf)%3))*s,4.6*s,(11-((i*7+shelf)%3))*s); } }
}
function sofaUnit(c,x,y,s,accent){
  c.fillStyle="rgba(16,35,61,.15)"; c.beginPath(); c.ellipse(x,y+2*s,34*s,6*s,0,0,7); c.fill();
  rr(c,x-32*s,y-34*s,64*s,24*s,8*s,accent);
  rr(c,x-36*s,y-26*s,13*s,24*s,6*s,shade(accent,.85)); rr(c,x+23*s,y-26*s,13*s,24*s,6*s,shade(accent,.85));
  rr(c,x-21*s,y-17*s,19*s,13*s,4*s,shade(accent,1.18)); rr(c,x+2*s,y-17*s,19*s,13*s,4*s,shade(accent,1.18));
}

// geometria do prédio em corte
function buildingGeom(){
  const mobile = VW <= 640;
  const splash = S.view==="splash";
  const top = mobile? (splash? VH*.36 : 150) : 104, bottom = VH - (mobile? 104 : 108);
  const fh = Math.max(48,(bottom-top)/7);
  let Wf, x0;
  if (mobile){
    Wf = Math.min(196, VW*.485);
    x0 = VW - 10 - Wf - Wf*.24;
  } else {
    const labelSpace = (S.presenter.on? 560 : 252);
    Wf = Math.min(440, Math.max(230,(VW-labelSpace-56)/1.24));
    if (splash) Wf = Math.min(Wf, (VW*.46)/1.24);
    x0 = VW - 36 - Wf - Wf*.24;
  }
  const dx = Wf*.24, dy = -fh*.34;
  return { mobile, top, bottom, fh, Wf, dx, dy, x0, labelX: x0 - (mobile?10:16) };
}
let clouds = Array.from({length:6},(_,i)=>({x:(i*197)%1000/1000,y:.04+(i%3)*.07,s:.7+(i%3)*.35,v:.004+(i%3)*.002}));
let cars = Array.from({length:4},(_,i)=>({x:(i*.31)%1, lane:i%2, v:.05+(i%3)*.02, color:["#c65d5d","#4a7fa5","#e8c766","#7a9e7e"][i]}));
let walkers = Array.from({length:5},(_,i)=>({x:(i*.23+.05)%1, v:(i%2? .018:-.015), ch:CHARACTERS[i%6]}));

function drawSkyAndStreet(c, groundY){
  const g = c.createLinearGradient(0,0,0,VH);
  g.addColorStop(0,"#5fb8c9"); g.addColorStop(.45,"#9fdcec"); g.addColorStop(1,"#dff3e4");
  c.fillStyle=g; c.fillRect(0,0,VW,VH);
  c.fillStyle="#fff3b0"; c.beginPath(); c.arc(VW-64,66,30,0,7); c.fill();
  c.fillStyle="rgba(255,243,176,.4)"; c.beginPath(); c.arc(VW-64,66,44,0,7); c.fill();
  for (const cl of clouds){
    if (!reduced()) cl.x = (cl.x + cl.v/60) % 1.25;
    const x = cl.x*VW - VW*.12, y = cl.y*VH, s = cl.s;
    c.fillStyle="rgba(255,255,255,.92)";
    for (const [ox,oy,r] of [[0,0,26],[24,4,20],[-24,5,19],[8,-11,20]]){ c.beginPath(); c.arc(x+ox*s,y+oy*s,r*s,0,7); c.fill(); }
  }
  // água ao redor da ilha
  const waterY = groundY + 4;
  const wg = c.createLinearGradient(0,waterY,0,VH);
  wg.addColorStop(0,"#3fa7c4"); wg.addColorStop(1,"#2b7ea6");
  c.fillStyle=wg; c.fillRect(0,waterY,VW,VH-waterY);
  c.strokeStyle="rgba(255,255,255,.4)"; c.lineWidth=2; c.lineCap="round";
  for (let i=0;i<26;i++){ const x=(i*137)%VW, y=waterY+12+(i*41)%Math.max(20,VH-waterY-18);
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+22+(i%3)*9,y); c.stroke(); }
  // ilha: areia + grama sob o prédio
  const G = buildingGeom(), cx = G.x0 + G.Wf/2 + G.dx/2;
  c.fillStyle="#f2dfae"; c.beginPath(); c.ellipse(cx,groundY+16,G.Wf*.78,30,0,0,7); c.fill();
  c.fillStyle="#8fce8f"; c.beginPath(); c.ellipse(cx,groundY+9,G.Wf*.72,25,0,0,7); c.fill();
  c.fillStyle="#7cc47f"; for(let i=0;i<22;i++){ c.fillRect(cx-G.Wf*.62+(i*53)%(G.Wf*1.24), groundY+2+(i*29)%16, 13,3); }
  for (const tx of [cx-G.Wf*.66, cx+G.Wf*.68]){
    c.fillStyle="#7a5230"; c.fillRect(tx-3.5,groundY-30,7,36);
    c.fillStyle="#3d9970"; for(const [ox,oy,r] of [[0,-54,25],[-18,-39,17],[18,-39,17]]){ c.beginPath(); c.arc(tx+ox,groundY+oy,r,0,7); c.fill(); }
    c.fillStyle="#57b585"; c.beginPath(); c.arc(tx-8,groundY-61,14,0,7); c.fill();
  }
}

function drawBuilding(c){
  const G = buildingGeom();
  drawSkyAndStreet(c, G.bottom + 6);
  const evolved = effDoneCount() >= 21;
  // sombra do prédio no chão
  c.fillStyle="rgba(20,50,40,.20)"; c.beginPath();
  c.ellipse(G.x0+G.Wf/2+G.dx/2, G.bottom+16, G.Wf*.62, 17, 0,0,7); c.fill();
  S.hubFloors = [];
  for (let f=0; f<7; f++){
    const fl = FLOORS[f], yBase = G.bottom - f*G.fh, yTop = yBase - G.fh;
    const FL=[G.x0,yBase], FR=[G.x0+G.Wf,yBase], BR=[G.x0+G.Wf+G.dx,yBase+G.dy], BL=[G.x0+G.dx,yBase+G.dy];
    const done = [0,1,2].every(i=>effDone(f*3+i));
    const doneN = [0,1,2].filter(i=>effDone(f*3+i)).length;
    // parede de fundos (textura: lambril + faixa do depto + janelas/quadro)
    poly(c,[BL,BR,[BR[0],yTop+G.dy],[BL[0],yTop+G.dy]], shade(fl.floor,1.06));
    c.save(); c.beginPath(); c.rect(BL[0],yTop+G.dy,G.Wf,G.fh); c.clip();
    c.fillStyle=shade(fl.floor,.82); c.fillRect(BL[0],yBase+G.dy-G.fh*.30,G.Wf,G.fh*.30);      // lambril
    c.fillStyle=fl.color; c.fillRect(BL[0],yTop+G.dy+G.fh*.10,G.Wf,Math.max(3,G.fh*.07));        // faixa
    c.fillStyle="rgba(255,255,255,.35)"; for(let i=0;i<10;i++) c.fillRect(BL[0]+8+i*G.Wf/10,yBase+G.dy-G.fh*.30,2,G.fh*.30);
    windowPane(c, BL[0]+G.Wf*.60, yTop+G.dy+G.fh*.24, G.Wf*.15, G.fh*.42, done);
    windowPane(c, BL[0]+G.Wf*.79, yTop+G.dy+G.fh*.24, G.Wf*.15, G.fh*.42, done);
    rr(c, BL[0]+G.Wf*.06, yTop+G.dy+G.fh*.24, G.Wf*.20, G.fh*.40, 3, "#ffffff");                // quadro
    c.strokeStyle=fl.color; c.lineWidth=2.4; c.strokeRect(BL[0]+G.Wf*.06,yTop+G.dy+G.fh*.24,G.Wf*.20,G.fh*.40);
    c.fillStyle=fl.color; c.fillRect(BL[0]+G.Wf*.09,yTop+G.dy+G.fh*.32,G.Wf*.14,3);
    c.fillStyle="#9db4c6"; c.fillRect(BL[0]+G.Wf*.09,yTop+G.dy+G.fh*.42,G.Wf*.11,2.6); c.fillRect(BL[0]+G.Wf*.09,yTop+G.dy+G.fh*.50,G.Wf*.13,2.6);
    if (done){ const lg=c.createRadialGradient(BL[0]+G.Wf/2,yBase+G.dy-G.fh*.4,8,BL[0]+G.Wf/2,yBase+G.dy-G.fh*.4,G.Wf*.62);
      lg.addColorStop(0,"rgba(255,214,120,.34)"); lg.addColorStop(1,"rgba(255,214,120,0)"); c.fillStyle=lg; c.fillRect(BL[0],yTop+G.dy,G.Wf,G.fh); }
    c.restore();
    // parede lateral esquerda (mais escura, com janela)
    poly(c,[FL,BL,[BL[0],yTop+G.dy],[FL[0],yTop]], shade(fl.floor,.78));
    c.save(); c.beginPath(); [FL,BL,[BL[0],yTop+G.dy],[FL[0],yTop]].forEach((p,i)=> i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); c.clip();
    c.fillStyle=fl.dark; c.fillRect(FL[0],yTop+G.fh*.10,G.dx+8,Math.max(3,G.fh*.07));
    windowPane(c, FL[0]+G.dx*.24, yTop+G.fh*.30, G.dx*.5, G.fh*.38, done);
    c.restore();
    // piso texturizado
    texturedFloor(c, FL,FR,BR,BL, fl.floor, FLOOR_TEX[f]);
    // móveis + bonequinhos dentro do andar (vista do prédio)
    const at=(u,v)=>[FL[0]+u*G.Wf+v*G.dx, FL[1]+v*G.dy];
    const ms = Math.min(1, G.fh/86);
    let p=at(.16,.62); if (f%3===0) shelfUnit(c,p[0],p[1],ms*.72,fl.color); else if (f%3===1) sofaUnit(c,p[0],p[1],ms*.8,fl.color); else deskUnit(c,p[0],p[1],ms*.8,fl.color);
    p=at(.52,.70); deskUnit(c,p[0],p[1],ms*.85,fl.color, f%2===0);
    p=at(.88,.55); plant(c,p[0],p[1],ms*.95);
    for (let i=0;i<3;i++){ const q=at(.30+i*.24,.30+((i+f)%2)*.14);
      drawBody(c, npcCharacter(f,i), q[0], q[1], G.fh*.50, 0);
    }
    // vidro frontal: concluído ganha vidro moderno; evoluído, fachada de vidro
    if (done || evolved){
      const gg=c.createLinearGradient(FL[0],yTop,FR[0],yBase);
      gg.addColorStop(0,"rgba(150,215,240,.30)"); gg.addColorStop(.5,"rgba(190,235,250,.10)"); gg.addColorStop(1,"rgba(120,190,225,.26)");
      c.fillStyle=gg; c.fillRect(FL[0],yTop,G.Wf,G.fh);
      c.fillStyle="rgba(255,255,255,.35)";
      c.beginPath(); c.moveTo(FL[0]+G.Wf*.18,yBase); c.lineTo(FL[0]+G.Wf*.44,yTop); c.lineTo(FL[0]+G.Wf*.58,yTop); c.lineTo(FL[0]+G.Wf*.32,yBase); c.closePath(); c.fill();
      c.strokeStyle="rgba(255,255,255,.55)"; c.lineWidth=1.6;
      for(let i=1;i<4;i++){ c.beginPath(); c.moveTo(FL[0]+G.Wf*i/4,yTop); c.lineTo(FL[0]+G.Wf*i/4,yBase); c.stroke(); }
    }
    // laje: borda frontal com espessura + lateral + sombra
    const th = Math.max(7,G.fh*.11);
    poly(c,[FL,FR,[FR[0],yBase+th],[FL[0],yBase+th]], shade(fl.dark,1.05));
    poly(c,[FR,BR,[BR[0],BR[1]+th],[FR[0],yBase+th]], shade(fl.dark,.8));
    c.fillStyle="rgba(16,35,61,.16)"; c.fillRect(FL[0],yBase+th,G.Wf,4);
    c.fillStyle=fl.color; c.fillRect(FL[0],yBase,G.Wf,3.2);
    // selo de concluído
    if (done){ c.fillStyle="#3d9970"; c.beginPath(); c.arc(FR[0]-15,yTop+15,12,0,7); c.fill();
      c.strokeStyle="#fff"; c.lineWidth=3; c.lineCap="round"; c.beginPath();
      c.moveTo(FR[0]-20.5,yTop+15); c.lineTo(FR[0]-16.5,yTop+19.5); c.lineTo(FR[0]-9.5,yTop+10.5); c.stroke(); }
    else if (doneN>0){ c.fillStyle="rgba(13,30,51,.85)"; c.beginPath(); c.arc(FR[0]-15,yTop+15,12,0,7); c.fill();
      c.fillStyle="#e8c766"; c.font="900 11px sans-serif"; c.textAlign="center"; c.textBaseline="middle";
      c.fillText(doneN+"/3",FR[0]-15,yTop+15.5); }
    S.hubFloors.push({f, x:FL[0], y:yTop, w:G.Wf+G.dx, h:G.fh, cy:(yTop+yBase)/2, labelX:G.labelX});
  }
  // telhado: laje, letreiro, caixa d'água / terraço evoluído
  const yRoof = G.bottom - 7*G.fh, FL=[G.x0,yRoof], FR=[G.x0+G.Wf,yRoof], BR=[G.x0+G.Wf+G.dx,yRoof+G.dy], BL=[G.x0+G.dx,yRoof+G.dy];
  texturedFloor(c, FL,FR,BR,BL, evolved? "#b9c9a8":"#cfd8de", evolved? "carpete":"azulejo");
  const th = Math.max(8,G.fh*.13);
  poly(c,[FL,FR,[FR[0],yRoof+th],[FL[0],yRoof+th]],"#33597a");
  poly(c,[FR,BR,[BR[0],BR[1]+th],[FR[0],yRoof+th]],"#26455f");
  // letreiro DECODE
  const signW = Math.min(G.Wf*.52,190);
  rr(c, G.x0+G.Wf/2-signW/2, yRoof-40, signW, 32, 9, "#10233d");
  c.fillStyle="#e8c766"; c.font=`900 ${Math.min(21,signW/7.2)}px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign="center"; c.textBaseline="middle"; c.fillText("D E C O D E", G.x0+G.Wf/2, yRoof-23);
  c.fillStyle="#5b6b7a"; c.fillRect(G.x0+G.Wf/2-signW/2+12,yRoof-8,5,8); c.fillRect(G.x0+G.Wf/2+signW/2-17,yRoof-8,5,8);
  if (evolved){
    // heliponto
    const hx=G.x0+G.Wf*.30, hy=yRoof+G.dy*.45;
    c.fillStyle="#3a4a5a"; c.beginPath(); c.ellipse(hx,hy,G.Wf*.17,G.Wf*.075,0,0,7); c.fill();
    c.strokeStyle="#e8c766"; c.lineWidth=3; c.beginPath(); c.ellipse(hx,hy,G.Wf*.145,G.Wf*.06,0,0,7); c.stroke();
    c.fillStyle="#fff"; c.font="900 17px sans-serif"; c.fillText("H",hx,hy+1);
    // painéis solares
    for(let i=0;i<3;i++){ const px=G.x0+G.Wf*.58+i*G.Wf*.13, py=yRoof+G.dy*.30;
      poly(c,[[px,py],[px+G.Wf*.11,py],[px+G.Wf*.13,py-13],[px+G.Wf*.02,py-13]],"#1d4e79");
      c.strokeStyle="rgba(150,210,245,.8)"; c.lineWidth=1.2;
      c.beginPath(); c.moveTo(px+G.Wf*.055,py); c.lineTo(px+G.Wf*.075,py-13); c.stroke();
      c.beginPath(); c.moveTo(px+G.Wf*.01,py-6.5); c.lineTo(px+G.Wf*.12,py-6.5); c.stroke(); }
    plant(c,G.x0+G.Wf*.08,yRoof-2,1); plant(c,G.x0+G.Wf*.94,yRoof+G.dy*.5,.9);
    // luzinhas do terraço
    if (!reduced() || true){ for(let i=0;i<=10;i++){ const t=i/10, x=G.x0+8+t*(G.Wf-16), y=yRoof-6+Math.sin(t*Math.PI)*7;
      c.fillStyle=["#e8c766","#ff9d9d","#9fe8c0","#9fd0ff"][i%4]; c.beginPath(); c.arc(x,y,3.2,0,7); c.fill(); } }
  } else {
    // caixa d'água + antena
    const tx=G.x0+G.Wf*.80, ty=yRoof+G.dy*.4;
    c.fillStyle="#4a7fa5"; rr(c,tx-20,ty-34,40,32,5,"#4a7fa5");
    c.fillStyle="#33597a"; c.beginPath(); c.ellipse(tx,ty-34,20,6,0,0,7); c.fill();
    c.fillStyle="rgba(255,255,255,.35)"; c.fillRect(tx-14,ty-30,6,24);
    c.strokeStyle="#5b6b7a"; c.lineWidth=3; c.beginPath(); c.moveTo(G.x0+G.Wf*.14,yRoof+G.dy*.4); c.lineTo(G.x0+G.Wf*.14,yRoof+G.dy*.4-42); c.stroke();
    c.fillStyle= (reduced()||Math.sin(S.time*3)>0)? "#e05252":"#8a3b3b";
    c.beginPath(); c.arc(G.x0+G.Wf*.14,yRoof+G.dy*.4-45,4.5,0,7); c.fill();
    if (effDoneCount()>=12) plant(c,G.x0+G.Wf*.45,yRoof-2,.95);
  }
  return G;
}

// ---------- sala do andar (iso mobiliada) ----------
const NPC_POS = [{u:.24,v:.74},{u:.52,v:.80},{u:.80,v:.74}];
const AMBIENT_POS = [{u:.37,v:.52},{u:.67,v:.47}];
const OBJ_POS = [{u:.16,v:.34},{u:.50,v:.26},{u:.84,v:.34}];
function roomGeom(){
  const mobile = VW<=640, panelOpen = !!S.challenge;
  const presenterOpen = S.presenter.on && !mobile;
  const availW = presenterOpen? VW-314 : VW;
  const left = presenterOpen? 314 : 0;
  let W = Math.min(availW*.92, mobile? VW*.96 : 860);
  let cx = left + availW/2;
  if (panelOpen && S.challenge.phase==="investigar" && !mobile) cx -= VW>1180? 150 : 60;
  let cy, depth, wallH;
  if (mobile){
    depth = panelOpen? VH*.13 : VH*.26; cy = panelOpen? VH*.32 : VH*.63;
    wallH = panelOpen? VH*.16 : VH*.26;
  } else if (panelOpen && ["conversar","investigar"].includes(S.challenge.phase)){
    depth = VH*.23; cy = VH*.52; wallH = VH*.30;
  } else { depth = VH*.29; cy = VH*.61; wallH = VH*.34; }
  const FL=[cx-W/2,cy], FR=[cx+W/2,cy], dx=W*.16, dy=-depth;
  const BL=[FL[0]+dx,cy+dy], BR=[FR[0]+dx,cy+dy];
  return {mobile,FL,FR,BL,BR,wallH,W,cx,cy};
}
const roomPoint=(G,u,v)=>[G.FL[0]+u*(G.FR[0]-G.FL[0])+v*(G.BL[0]-G.FL[0]), G.FL[1]+v*(G.BL[1]-G.FL[1])];

function drawMarker(c,x,y,s,hint){
  const bounce = reduced()?0:Math.sin(S.time*3.4)*3*s;
  const yy=y+bounce;
  if (hint && !reduced()){
    const r=(19+Math.sin(S.time*4.5)*3.5)*s;
    c.strokeStyle="rgba(46,127,217,.75)"; c.lineWidth=3*s;
    c.beginPath(); c.arc(x,yy,r,0,7); c.stroke();
  }
  c.fillStyle="rgba(16,35,61,.2)"; c.beginPath(); c.ellipse(x,yy+15*s,10*s,3.4*s,0,0,7); c.fill();
  c.fillStyle="#2e7fd9"; c.beginPath(); c.arc(x,yy,14.5*s,0,7); c.fill();
  c.strokeStyle="#ffffff"; c.lineWidth=2.6*s; c.stroke();
  // lupa desenhada
  c.strokeStyle="#ffffff"; c.lineWidth=2.7*s; c.lineCap="round";
  c.beginPath(); c.arc(x-2.4*s,yy-2.4*s,5.4*s,0,7); c.stroke();
  c.beginPath(); c.moveTo(x+1.8*s,yy+1.8*s); c.lineTo(x+6.4*s,yy+6.4*s); c.stroke();
}
function drawRoom(c){
  const f=S.floor, fl=FLOORS[f], G=roomGeom();
  // fundo pastel do departamento
  const bg=c.createLinearGradient(0,0,0,VH);
  bg.addColorStop(0,shade(fl.floor,1.13)); bg.addColorStop(.6,shade(fl.floor,1.05)); bg.addColorStop(1,"#fdfdf6");
  c.fillStyle=bg; c.fillRect(0,0,VW,VH);
  c.fillStyle=fl.color;
  for (const [ox,oy,r,a] of [[.08,.16,90,.10],[.94,.12,120,.09],[.86,.82,150,.08],[.05,.86,110,.08]]){
    c.save(); c.globalAlpha=a; c.beginPath(); c.arc(VW*ox,VH*oy,r,0,7); c.fill(); c.restore();
  }
  c.fillStyle="rgba(20,50,40,.14)"; c.beginPath(); c.ellipse(G.cx+G.W*.08,G.FL[1]+34,G.W*.56,26,0,0,7); c.fill();
  const {FL,FR,BL,BR,wallH}=G;
  // parede de fundos pastel
  poly(c,[BL,BR,[BR[0],BR[1]-wallH],[BL[0],BL[1]-wallH]],shade(fl.floor,1.10));
  c.save(); c.beginPath(); c.rect(BL[0],BL[1]-wallH,BR[0]-BL[0],wallH); c.clip();
  c.fillStyle=shade(fl.floor,.88); c.fillRect(BL[0],BL[1]-wallH*.28,BR[0]-BL[0],wallH*.28);
  c.fillStyle=fl.color; c.fillRect(BL[0],BL[1]-wallH+wallH*.07,BR[0]-BL[0],Math.max(5,wallH*.05));
  windowPane(c,BL[0]+(BR[0]-BL[0])*.66,BL[1]-wallH*.78,(BR[0]-BL[0])*.13,wallH*.44,effDone(f*3));
  windowPane(c,BL[0]+(BR[0]-BL[0])*.82,BL[1]-wallH*.78,(BR[0]-BL[0])*.13,wallH*.44,effDone(f*3+1));
  const bw=(BR[0]-BL[0])*.30, bh=wallH*.46, bx=BL[0]+(BR[0]-BL[0])*.05, by=BL[1]-wallH*.80;
  rr(c,bx,by,bw,bh,6,"#ffffff"); c.strokeStyle=fl.color; c.lineWidth=4; c.strokeRect(bx,by,bw,bh);
  c.fillStyle=fl.color; c.fillRect(bx+13,by+bh*.20,bw*.52,7);
  c.fillStyle="#b9c9d6"; c.fillRect(bx+13,by+bh*.44,bw*.72,5); c.fillRect(bx+13,by+bh*.62,bw*.55,5); c.fillRect(bx+13,by+bh*.80,bw*.64,5);
  const clockX=BL[0]+(BR[0]-BL[0])*.50, clockY=BL[1]-wallH*.68;
  c.fillStyle="#fff"; c.beginPath(); c.arc(clockX,clockY,wallH*.11,0,7); c.fill();
  c.strokeStyle=fl.dark; c.lineWidth=3.5; c.stroke();
  c.strokeStyle="#2b2b2b"; c.lineWidth=3; c.lineCap="round";
  c.beginPath(); c.moveTo(clockX,clockY); c.lineTo(clockX,clockY-wallH*.075); c.stroke();
  c.beginPath(); c.moveTo(clockX,clockY); c.lineTo(clockX+wallH*.055,clockY+wallH*.02); c.stroke();
  c.restore();
  // parede lateral
  poly(c,[FL,BL,[BL[0],BL[1]-wallH],[FL[0],FL[1]-wallH]],shade(fl.floor,.92));
  c.save(); c.beginPath(); [FL,BL,[BL[0],BL[1]-wallH],[FL[0],FL[1]-wallH]].forEach((p,i)=> i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); c.clip();
  c.fillStyle=fl.dark; c.fillRect(FL[0],FL[1]-wallH+wallH*.07,(BL[0]-FL[0])+10,Math.max(5,wallH*.05));
  windowPane(c,FL[0]+(BL[0]-FL[0])*.30,FL[1]-wallH*.76,(BL[0]-FL[0])*.42,wallH*.42,effDone(f*3+2));
  c.restore();
  texturedFloor(c,FL,FR,BR,BL,fl.floor,FLOOR_TEX[f]);
  const rugC=roomPoint(G,.52,.42);
  c.fillStyle=shade(fl.color,1.3); c.beginPath(); c.ellipse(rugC[0],rugC[1],G.W*.20,G.W*.055,0,0,7); c.fill();
  c.strokeStyle="rgba(255,255,255,.65)"; c.lineWidth=3; c.beginPath(); c.ellipse(rugC[0],rugC[1],G.W*.17,G.W*.044,0,0,7); c.stroke();
  const th=16;
  poly(c,[FL,FR,[FR[0],FR[1]+th],[FL[0],FL[1]+th]],shade(fl.dark,1.05));
  poly(c,[FR,BR,[BR[0],BR[1]+th],[FR[0],FR[1]+th]],shade(fl.dark,.8));
  c.fillStyle=fl.color; c.fillRect(FL[0],FL[1],FR[0]-FL[0],4);

  const investigating = !!(S.challenge && S.challenge.phase==="investigar");
  const clues = investigating? challengeProgress(S.challenge.idx).clues : [];
  const hintSrc = investigating? S.challenge.hintSrc : null;
  const s = (G.mobile? .95 : Math.min(1.2, G.W/720)) * (G.mobile&&S.challenge? .72:1);
  const entities=[];
  let p=roomPoint(G,.10,.88); entities.push({v:.88,draw:()=>shelfUnit(c,p[0],p[1],s*1.0,fl.color)});
  p=roomPoint(G,.93,.86); entities.push({v:.86,draw:()=>plant(c,p[0],p[1],s*1.45)});
  p=roomPoint(G,.52,.92); entities.push({v:.92,draw:()=>deskUnit(c,p[0],p[1],s*1.1,fl.color)});
  S.roomHits=[];
  // objetos investigáveis (sem etiqueta de texto)
  OBJ_POS.forEach((pos,i)=>{
    const q=roomPoint(G,pos.u,pos.v);
    entities.push({v:pos.v,draw:()=>{
      if (i===0) deskUnit(c,q[0],q[1],s,fl.color,true);
      else if (i===1){
        c.fillStyle="rgba(16,35,61,.15)"; c.beginPath(); c.ellipse(q[0],q[1]+2,30*s,6*s,0,0,7); c.fill();
        rr(c,q[0]-26*s,q[1]-24*s,52*s,24*s,3*s,"#c9a877"); rr(c,q[0]-19*s,q[1]-44*s,38*s,21*s,3*s,"#dbbc8f");
        c.strokeStyle="rgba(120,85,45,.6)"; c.lineWidth=2*s; c.strokeRect(q[0]-26*s,q[1]-24*s,52*s,24*s); c.strokeRect(q[0]-19*s,q[1]-44*s,38*s,21*s);
      } else plant(c,q[0],q[1],s*1.3);
      if (investigating && !clues.includes(i+3)) drawMarker(c,q[0],q[1]-66*s,s,hintSrc===i+3);
    }});
    S.roomHits.push({kind:"obj",i,x:q[0],y:q[1]-22*s,r:46});
  });
  // NPCs comuns (menores, sem marcador)
  AMBIENT[f].forEach((a,i)=>{
    const pos=AMBIENT_POS[i], q=roomPoint(G,pos.u,pos.v);
    entities.push({v:pos.v,draw:()=>drawBody(c,ambientCharacter(a),q[0],q[1],(G.mobile?72:88)*s,0)});
    S.roomHits.push({kind:"ambient",i,x:q[0],y:q[1]-42*s,r:46});
  });
  // NPCs donos de desafio (menores que o jogador, sem etiqueta)
  NPC_POS.forEach((pos,i)=>{
    const q=roomPoint(G,pos.u,pos.v), ch=npcCharacter(f,i), done=effDone(f*3+i);
    entities.push({v:pos.v,draw:()=>{
      const h=(G.mobile?84:102)*s;
      drawBody(c,ch,q[0],q[1],h,0);
      if (investigating && !clues.includes(i)){
        drawMarker(c,q[0]+h*.34,q[1]-h-12*s,s,hintSrc===i);
      } else if (done){
        const bx=q[0]+h*.32, by=q[1]-h-8*s;
        c.fillStyle="#2e9e63"; c.beginPath(); c.arc(bx,by,11.5*s,0,7); c.fill();
        c.strokeStyle="#fff"; c.lineWidth=2.8*s; c.lineCap="round"; c.lineJoin="round";
        c.beginPath(); c.moveTo(bx-5*s,by); c.lineTo(bx-1.6*s,by+3.8*s); c.lineTo(bx+5.4*s,by-4*s); c.stroke();
      } else if (!S.challenge){
        const bx=q[0]+h*.32, by=q[1]-h-8*s;
        c.fillStyle="#ffffff"; c.beginPath(); c.arc(bx,by,11.5*s,0,7); c.fill();
        c.strokeStyle=fl.color; c.lineWidth=2.4*s; c.stroke();
        c.fillStyle=fl.dark;
        for (const dx of [-4.6,0,4.6]){ c.beginPath(); c.arc(bx+dx*s,by,1.7*s,0,7); c.fill(); }
      }
    }});
    S.roomHits.push({kind:"npc",i,x:q[0],y:q[1]-46*s,r:50});
  });
  // jogador
  const pl=S.player, pq=roomPoint(G,pl.u,pl.v);
  entities.push({v:pl.v,draw:()=>{
    const h=(G.mobile?94:120)*s;
    c.strokeStyle="rgba(201,162,39,.95)"; c.lineWidth=3.4*s;
    c.beginPath(); c.ellipse(pq[0],pq[1]+3*s,21*s,7*s,0,0,7); c.stroke();
    drawBody(c,playerCharacter(),pq[0],pq[1],h,pl.moving&&!reduced()? S.time*2.2:0);
  }});
  entities.sort((a,b)=>b.v-a.v).forEach(e=>e.draw());
  return G;
}
function labelPill(c,x,y,text,s=1,bold=false,bg="rgba(255,255,255,.94)",fg="#10233d"){
  c.font=`${bold?900:700} ${Math.max(11,13*s)}px ${getComputedStyle(document.body).fontFamily}`;
  const w=c.measureText(text).width+18*s;
  x=Math.max(w/2+4,Math.min(VW-w/2-4,x));
  rr(c,x-w/2,y-11*s,w,22*s,11*s,bg);
  c.fillStyle=fg; c.textAlign="center"; c.textBaseline="middle"; c.fillText(text,x,y+1);
}

// movimento do jogador
function walkTo(u,v,onArrive){
  const pl=S.player; pl.tu=u; pl.tv=v; pl.onArrive=onArrive||null;
  if (reduced()){ pl.u=u; pl.v=v; pl.moving=false; if(pl.onArrive){const f=pl.onArrive;pl.onArrive=null;f();} return; }
  pl.moving=true;
}
function stepPlayer(dt){
  const pl=S.player; if(!pl.moving) return;
  const du=pl.tu-pl.u, dv=pl.tv-pl.v, dist=Math.hypot(du,dv), speed=.55*dt;
  if (dist<=speed){ pl.u=pl.tu; pl.v=pl.tv; pl.moving=false;
    if(pl.onArrive){const f=pl.onArrive;pl.onArrive=null;f();} }
  else { pl.u+=du/dist*speed; pl.v+=dv/dist*speed; }
}

// loop principal
let lastT=performance.now();
function frame(now){
  const dt=Math.min(.25,(now-lastT)/1000); lastT=now;
  if (!reduced()) S.time+=dt;
  stepPlayer(dt);
  if (window.__world3d && window.__world3d.active){
    window.__world3d.frame(dt);
    if (S.view==="hub") positionFloorLabels(null);
  } else if (S.view==="splash"||S.view==="hub"||S.view==="final"||S.view==="boot"){
    const G=drawBuilding(ctx);
    if (S.view==="hub") positionFloorLabels(G);
  } else if (S.view==="floor"){
    drawRoom(ctx);
  }
  drawConfetti();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- UI: HUD, telas, navegação ----------
const instructionEl=$("#instruction");
function setInstruction(text){
  $("#instruction-text").textContent=text||"";
  instructionEl.hidden=!text;
  instructionEl.classList.add("no-cta"); $("#instruction-cta").hidden=true;
}
let toastTimer=null;
function toast(main, sub=""){
  const t=$("#toast"); t.innerHTML=esc(main)+(sub?`<span class="toast-sub">${esc(sub)}</span>`:"");
  t.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.hidden=true,3400);
}
function nextPendingFloor(){
  for (let f=0;f<7;f++) if (![0,1,2].every(i=>effDone(f*3+i))) return f;
  return -1;
}
function refreshFooter(){
  const cta=$("#instruction-cta");
  if (S.challenge || S.ambient || !["hub","floor"].includes(S.view)){
    instructionEl.hidden=true; return;
  }
  instructionEl.hidden=false;
  if (S.view==="floor"){
    $("#instruction-text").textContent="Toque numa pessoa para conversar. Quem tem balão de conversa guarda um desafio.";
    cta.hidden=true; instructionEl.classList.add("no-cta"); return;
  }
  const f=nextPendingFloor();
  $("#instruction-text").textContent = S.presenter.on
    ? (S.presenter.evolved? "Prévia da empresa transformada: 21 de 21. Use o painel para pular a um desafio."
                          : "Apresentando: toque num andar ou escolha o desafio no painel.")
    : f<0? "Empresa transformada! Toque num andar para rever as soluções."
    : "Toque num andar para entrar — ou siga pelo próximo pendente.";
  if (f>=0){
    cta.textContent = effDoneCount()===0? `Começar pela ${FLOORS[f].short}` : `Continuar: ${FLOORS[f].short}`;
    cta.dataset.floor=f; cta.hidden=false; instructionEl.classList.remove("no-cta");
  } else { cta.hidden=true; instructionEl.classList.add("no-cta"); }
}
$("#instruction-cta").addEventListener("click",e=>{
  sndClick(); enterFloor(+e.currentTarget.dataset.floor);
});
let labelSig="";
function updateHUD(){
  const n=effDoneCount(), pts=effPoints();
  $("#hud-progress").textContent=`${n} de 21 desafios`;
  $("#points").textContent = pts===null? "—" : pts;
  $("#points-pill").title = pts===null? "Modo apresentador sem pontos" : "Pontuação";
  $("#player-name").textContent = S.presenter.on? "Apresentador" : displayName();
  $("#player-rank").textContent = pts===null? "Sem pontos" : rankOf(pts).name;
  const pc=$("#player-avatar"); drawPortrait(pc.getContext("2d"), playerCharacter(), pc.width);
  const grid=$("#mini-grid"); grid.innerHTML="";
  for(let f=6;f>=0;f--) for(let i=0;i<3;i++){
    const cell=document.createElement("i");
    cell.style.background = effDone(f*3+i)? FLOORS[f].color : FLOORS[f].floor;
    grid.appendChild(cell);
  }
  $("#presenter-badge").hidden=!S.presenter.on;
  document.body.classList.toggle("presenter-open",S.presenter.on);
  document.body.classList.toggle("challenge-open",!!S.challenge);
  document.body.classList.toggle("reduce-motion",reduced());
  if (S.view==="floor") updateRoomHead();
  if (S.view==="hub"){
    const sig=Array.from({length:21},(_,i)=>effDone(i)?1:0).join("");
    if (sig!==labelSig){ labelSig=sig; buildFloorLabels(); }
  }
  refreshFooter();
}
function updateRoomHead(){
  const f=S.floor, fl=FLOORS[f];
  const doneN=[0,1,2].filter(i=>effDone(f*3+i)).length;
  $("#room-title").textContent=`${fl.name} · ${f+1}º andar`;
  $("#room-sub").textContent=`${doneN} de 3 resolvidos${doneN===3?" · andar concluído":""}`;
  $("#room-pill").style.background=fl.color;
  $("#room-mini").innerHTML=[0,1,2].map(i=>`<i class="${effDone(f*3+i)?"on":""}"></i>`).join("");
}
function showView(view){
  S.view=view;
  $("#splash").hidden = view!=="splash";
  $("#hud").hidden = !(view==="hub"||view==="floor"||view==="final");
  $("#floor-labels").hidden = view!=="hub";
  $("#room-head").hidden = view!=="floor";
  if (view==="hub"){ labelSig=""; }
  updateHUD();
}
function goHub(){
  closeAmbient(); closeChallenge(true); showView("hub");
}
function buildFloorLabels(){
  const wrap=$("#floor-labels"); wrap.innerHTML="";
  for(let f=0;f<7;f++){
    const fl=FLOORS[f], b=document.createElement("button");
    b.type="button"; b.className="floor-label"; b.dataset.floor=f;
    const done=[0,1,2].every(i=>effDone(f*3+i));
    if (done) b.classList.add("done");
    b.innerHTML=`<span class="num" style="color:${done?"#2e9e63":fl.color}">${f+1}</span>`+
      `<span class="fl-full">${esc(fl.name)}</span>`+
      `<span class="fl-short">${esc(fl.short)}</span>`+
      `<span class="fl-dots">${[0,1,2].map(i=>`<i class="${effDone(f*3+i)?"on":""}"></i>`).join("")}</span>`;
    b.setAttribute("aria-label",`Entrar no ${f+1}º andar, ${fl.name}`);
    b.addEventListener("click",()=>{ sndClick(); enterFloor(f); });
    wrap.appendChild(b);
  }
}
function positionFloorLabels(G){
  $$("#floor-labels .floor-label").forEach(el=>{
    const f=+el.dataset.floor, info=(S.hubFloors||[]).find(h=>h.f===f);
    if(!info) return;
    // nunca cortada na borda: a etiqueta inteira fica dentro da tela
    const w=el.offsetWidth||120;
    // paisagem baixa: etiquetas alternam em duas colunas para não sobrepor
    const stagger=(innerHeight<500 && f%2===1)? -Math.min(150,w*0.72) : 0;
    const rawX=(info.labelX ?? (G?G.labelX:0)) + stagger;
    const lx=Math.round(Math.max(w+6, Math.min(innerWidth-6, rawX)))+"px";
    const ly=Math.round(Math.max(86, Math.min(innerHeight-96, info.cy)))+"px";
    if (el.style.left!==lx) el.style.left=lx;
    if (el.style.top!==ly) el.style.top=ly;
  });
}
function enterFloor(f){
  S.floor=f; closeAmbient(); closeChallenge(true); showView("floor");
  S.player.u=.5; S.player.v=.10; S.player.moving=false; S.player.onArrive=null;
  updateHUD();
}

// splash: avatares nossos, com nome
function buildSplash(){
  const grid=$("#avatar-grid"); grid.innerHTML="";
  CHARACTERS.forEach((ch,i)=>{
    const b=document.createElement("button"); b.type="button"; b.className="avatar-opt"+(i===save.avatar?" selected":"");
    b.setAttribute("role","radio"); b.setAttribute("aria-checked",i===save.avatar?"true":"false");
    b.dataset.avatar=i; b.title=`${ch.name} — ${ch.tag}`;
    const cv=document.createElement("canvas"); cv.width=cv.height=128;
    drawPortrait(cv.getContext("2d"),ch,128);
    b.appendChild(cv);
    const nm=document.createElement("span"); nm.className="avatar-name"; nm.textContent=ch.name; b.appendChild(nm);
    const tg=document.createElement("span"); tg.className="avatar-tag"; tg.textContent=ch.tag; b.appendChild(tg);
    b.addEventListener("click",()=>{ save.avatar=i; persist(); sndClick(); buildSplash(); updateHUD(); });
    grid.appendChild(b);
  });
  $("#name-input").value=save.name||"";
  const n=doneCount();
  $("#splash-progress").textContent = n>0
    ? `Progresso salvo: ${n} de 21 desafios · ${save.points} pontos. Continue de onde parou!`
    : "Seu progresso fica salvo neste aparelho.";
}
$("#btn-enter").addEventListener("click",()=>{
  save.name=$("#name-input").value.trim(); persist(); sndGood();
  S.presenter.on=false; $("#presenter-panel").hidden=true; confetti=[];
  goHub();
  toast(`Bem-vindo(a), ${displayName()}!`,"Escolha um andar para começar.");
});
$("#btn-present").addEventListener("click",()=>startPresenter(true));
$("#btn-presenter").addEventListener("click",()=>{ sndClick(); S.presenter.on? exitPresenter() : startPresenter(false); });
$("#btn-back").addEventListener("click",()=>{ sndClick(); goHub(); });
$("#btn-gear").addEventListener("click",()=>{ sndClick(); openGear("progresso"); });

// clique/toque na cena
function scenePointer(e){
  const x=e.clientX,y=e.clientY;
  if (S.view==="hub"){
    const hit=(S.hubFloors||[]).find(h=>x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h);
    if (hit){ sndClick(); enterFloor(hit.f); }
    return;
  }
  if (S.view!=="floor") return;
  if (S.challenge && ["decidir","aprender","arquitetura"].includes(S.challenge.phase)) return;
  const investigating = S.challenge && S.challenge.phase==="investigar";
  const hits=(S.roomHits||[]).filter(h=>Math.hypot(x-h.x,y-h.y)<=h.r && !(investigating && h.kind==="ambient"))
    .sort((a,b)=>{
      const pa=investigating && (a.kind==="npc"||a.kind==="obj") ? 0 : 1;
      const pb=investigating && (b.kind==="npc"||b.kind==="obj") ? 0 : 1;
      return pa-pb || Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y);
    });
  if (!hits.length) return;
  const hit=hits[0];
  if (hit.kind==="npc"){
    if (investigating){ collectClue(hit.i); return; }
    const pos=NPC_POS[hit.i];
    walkTo(pos.u,Math.max(.08,pos.v-.30),()=>openChallenge(S.floor*3+hit.i));
  } else if (hit.kind==="obj"){
    if (investigating) collectClue(hit.i+3);
    // objeto sem desafio/investigar: clique não faz nada
  } else if (hit.kind==="ambient"){
    if (S.challenge) return;
    const pos=AMBIENT_POS[hit.i];
    walkTo(pos.u,Math.max(.08,pos.v-.28),()=>openAmbient(hit.i));
  }
}
canvas.addEventListener("pointerdown",scenePointer);
document.getElementById("scene3d").addEventListener("pointerdown",scenePointer);

// ---------- NPC comum (ambient) ----------
function openAmbient(i){
  const a=AMBIENT[S.floor][i]; if(!a) return;
  S.ambient={f:S.floor,i};
  const owner=FLOORS[S.floor].npcs[a.owner];
  $("#ambient-name").textContent=a.name;
  $("#ambient-role").textContent=a.role;
  $("#ambient-line").textContent=a.line;
  const cv=$("#ambient-portrait");
  cv.style.background=FLOORS[S.floor].floor;
  drawPortrait(cv.getContext("2d"), ambientCharacter(a), cv.width);
  $("#ambient-owner").textContent=`Falar com ${owner.name}`;
  $("#ambient").hidden=false;
  sndClick(); updateHUD();
}
function closeAmbient(){
  if (!S.ambient && $("#ambient").hidden) return;
  S.ambient=null; $("#ambient").hidden=true;
}
$("#ambient-close").addEventListener("click",()=>{ sndClick(); closeAmbient(); updateHUD(); });
$("#ambient-bye").addEventListener("click",()=>{ sndClick(); closeAmbient(); updateHUD(); });
$("#ambient-owner").addEventListener("click",()=>{
  if (!S.ambient) return;
  const {f,i}=S.ambient, owner=AMBIENT[f][i].owner;
  sndClick(); closeAmbient(); openChallenge(f*3+owner);
});

// ---------- desafio: sessão e fases ----------
function challengeProgress(idx){
  if (S.presenter.on){
    S.presenter.progress[idx] = S.presenter.progress[idx] || {clues:[],wrong:[],attempts:0};
    return S.presenter.progress[idx];
  }
  save.progress[idx] = save.progress[idx] || {clues:[],wrong:[],attempts:0};
  return save.progress[idx];
}
function shuffleOrder(idx){
  const order=[0,1,2]; let seed=idx*7919+13;
  for(let i=2;i>0;i--){ seed=(seed*9301+49297)%233280; const j=Math.floor(seed/233280*(i+1)); [order[i],order[j]]=[order[j],order[i]]; }
  return order;
}
const CLUES_TO_DECIDE=4;
function canDecide(ses){
  return effDone(ses.idx) || ses.revealed || challengeProgress(ses.idx).clues.length>=CLUES_TO_DECIDE;
}
function decideLockText(ses){
  const missing=CLUES_TO_DECIDE-challengeProgress(ses.idx).clues.length;
  return `Reúna mais ${missing} pista(s) para decidir`;
}
function openChallenge(idx, phase){
  const ch=CHALLENGES[idx];
  if (S.view!=="floor" || S.floor!==ch.f) enterFloor(ch.f);
  closeAmbient();
  S.challenge={ idx, phase: phase || (effDone(idx)? "aprender":"conversar"),
    order:shuffleOrder(idx), selected:null, justWon:null, revealed:false,
    hintSrc:null, lastClue:null, expandedClue:null, archNode:null };
  $("#challenge-wrap").hidden=false;
  $("#ch-dept").textContent=`${FLOORS[ch.f].name} · ${ch.f+1}º andar · Desafio ${idx%3+1} de 3`;
  $("#ch-dept").style.color=FLOORS[ch.f].dark;
  $("#ch-title").textContent=ch.title;
  renderPhase(); updateHUD(); renderPresenterPanel();
}
function closeChallenge(silent=false){
  S.challenge=null;
  $("#challenge-wrap").hidden=true;
  $("#notebook").hidden=true;
  $("#challenge").classList.remove("modal-mode");
  updateHUD();
}
$("#ch-close").addEventListener("click",()=>{ sndClick(); closeChallenge(); });
$$("#ch-steps button").forEach(b=>b.addEventListener("click",()=>{
  const ses=S.challenge;
  if (!ses || b.disabled) return;
  if (b.dataset.phase==="decidir" && !canDecide(ses)){ toast(decideLockText(ses),"Colete pistas tocando nos marcadores azuis na sala."); return; }
  sndClick(); ses.phase=b.dataset.phase; renderPhase(); updateHUD();
}));
function renderPhase(){
  const ses=S.challenge; if(!ses) return;
  const ch=CHALLENGES[ses.idx], done=effDone(ses.idx);
  const seal=$("#ch-status");
  seal.textContent=done? "Concluído":"Em aberto";
  seal.classList.toggle("done",done);
  const order=["conversar","investigar","decidir"];
  const cur=order.indexOf(ses.phase);
  $$("#ch-steps button").forEach(b=>{
    const i=order.indexOf(b.dataset.phase);
    b.classList.toggle("active", i===cur);
    b.classList.toggle("done-step", cur<0 || i<cur || (done && i<=2 && cur<0));
    b.disabled = b.dataset.phase==="decidir" && !canDecide(ses);
    b.title = b.disabled? decideLockText(ses) : "";
  });
  $("#challenge").classList.toggle("modal-mode",
    ["decidir","aprender","arquitetura"].includes(ses.phase));
  $("#challenge-wrap").dataset.phase=ses.phase;
  $("#notebook").hidden = ses.phase!=="investigar";
  if (ses.phase==="investigar") renderNotebook(ch,ses);
  const body=$("#ch-body");
  ({conversar:renderConversar,investigar:renderInvestigar,decidir:renderDecidir,
    aprender:renderAprender,arquitetura:renderArquitetura})[ses.phase](body,ch,ses);
  body.scrollTop=0;
}
function npcOf(ch){ return FLOORS[ch.f].npcs[ch.presenter]; }
function renderConversar(body,ch,ses){
  const npc=npcOf(ch), done=effDone(ses.idx), prog=challengeProgress(ses.idx);
  const locked=!canDecide(ses);
  body.innerHTML=`
    <div class="npc-row"><canvas class="npc-portrait" width="184" height="184" style="background:${FLOORS[ch.f].floor}"></canvas>
      <div class="npc-main"><h3>${esc(npc.name)}</h3>
        <p class="npc-role">${esc(npc.role)} · ${esc(FLOORS[ch.f].name)}</p>
        <p class="speech">${esc(ch.situation)}</p></div></div>
    <div class="ch-actions">
      ${done? `<button type="button" class="btn-primary big" id="cv-learn">Ver o que aprendemos</button>
               <button type="button" class="btn-secondary big" id="cv-again">Rever as pistas</button>`
             : `<button type="button" class="btn-primary big" id="cv-investigate">Investigar problema</button>
                <button type="button" class="btn-secondary big" id="cv-process">Conhecer o processo atual</button>
                <button type="button" class="btn-secondary big" id="cv-propose" ${locked?"disabled":""}>${locked? `Propor solução — ${esc(decideLockText(ses).toLowerCase())} (${prog.clues.length}/4)` : "Propor solução"}</button>
                <button type="button" class="btn-ghost big" id="cv-later">Encerrar conversa</button>`}
    </div>`;
  drawPortrait(body.querySelector(".npc-portrait").getContext("2d"), npcCharacter(ch.f,ch.presenter), 184);
  const go=phase=>()=>{ sndClick(); ses.phase=phase; renderPhase(); updateHUD(); };
  if (done){ $("#cv-learn").addEventListener("click",go("aprender")); $("#cv-again").addEventListener("click",go("investigar")); }
  else { $("#cv-investigate").addEventListener("click",go("investigar"));
         $("#cv-process").addEventListener("click",()=>{ ses.phase="investigar"; hintClue(0); });
         $("#cv-propose").addEventListener("click",go("decidir"));
         $("#cv-later").addEventListener("click",()=>{ sndClick(); closeChallenge(); }); }
}
const SOURCE_POS=[...NPC_POS,...OBJ_POS];
function sourceName(ch,src){ return src<3? FLOORS[ch.f].npcs[src].name : ch.objects[src-3]; }
function clueOrder(){ return [0,1,2,3,4,5].sort((a,b)=>CLUE_CATS[a]-CLUE_CATS[b]); }
function renderNotebook(ch,ses){
  const prog=challengeProgress(ses.idx);
  $("#notebook-count").textContent=`${prog.clues.length}/6 pistas`;
  $("#notebook-list").innerHTML=clueOrder().map(src=>{
    const found=prog.clues.includes(src);
    const expanded=found && ses.expandedClue===src;
    return `<button type="button" class="clue-card ${found?"found":""} ${ses.hintSrc===src?"hint":""}" data-src="${src}">
      <span class="clue-cat">${esc(CATS[CLUE_CATS[src]])}
        ${found?`<span class="clue-check">${icon("check")} anotada</span>`
               :`<span class="clue-lock">${icon("search")} na sala</span>`}</span>
      <span class="clue-src">Fonte: ${esc(sourceName(ch,src))}</span>
      ${expanded?`<p class="clue-text">${esc(ch.clues[src])}</p>`:""}
    </button>`;
  }).join("");
  $$("#notebook-list .clue-card").forEach(card=>card.addEventListener("click",()=>{
    const src=+card.dataset.src;
    if (prog.clues.includes(src)){
      ses.expandedClue = ses.expandedClue===src? null : src;
      sndClick(); renderNotebook(ch,ses);
    } else hintClue(src);
  }));
}
function renderInvestigar(body,ch,ses){
  const prog=challengeProgress(ses.idx), locked=!canDecide(ses);
  const pop = ses.lastClue!==null && ses.lastClue!==undefined ? ses.lastClue : null;
  body.innerHTML=`
    <p class="inv-hint">Toque nos <strong>marcadores azuis</strong> na sala para coletar as pistas
      (${prog.clues.length}/6). Você precisa de <strong>4 pistas</strong> para decidir.</p>
    ${pop!==null?`<div class="clue-pop" id="clue-pop">
      <span class="clue-cat">${esc(CATS[CLUE_CATS[pop]])}<span class="clue-check">${icon("check")} anotada</span></span>
      <span class="clue-src">Fonte: ${esc(sourceName(ch,pop))}</span>
      <p>${esc(ch.clues[pop])}</p>
    </div>`:""}
    <div class="ch-actions">
      ${pop!==null?`<button type="button" class="btn-secondary big" id="inv-pop-ok">Anotado, continuar investigando</button>`:""}
      ${prog.clues.length<6?`<button type="button" class="btn-secondary big" id="inv-next">Próxima pista</button>`:""}
      <button type="button" class="btn-primary big" id="inv-decide" ${locked?"disabled":""}>${locked? esc(decideLockText(ses))
        : `Ir para a decisão (${prog.clues.length}/6 pistas)`}</button>
    </div>`;
  const ok=$("#inv-pop-ok");
  if (ok) ok.addEventListener("click",()=>{ ses.lastClue=null; sndClick(); renderPhase(); });
  const next=$("#inv-next");
  if (next) next.addEventListener("click",()=>{
    const src=clueOrder().find(x=>!prog.clues.includes(x));
    if (src!==undefined) hintClue(src);
  });
  $("#inv-decide").addEventListener("click",()=>{
    if (!canDecide(ses)){ toast(decideLockText(ses)); return; }
    sndClick(); ses.phase="decidir"; renderPhase(); updateHUD();
  });
}
function hintClue(src){
  const ses=S.challenge; if(!ses) return;
  const ch=CHALLENGES[ses.idx];
  ses.hintSrc=src; ses.lastClue=null;
  if (ses.phase!=="investigar") ses.phase="investigar";
  sndClick(); renderPhase(); updateHUD();
  toast("Toque no marcador azul na sala", `Fonte: ${sourceName(ch,src)}`);
}
function collectClue(src){
  const ses=S.challenge; if(!ses) return;
  const ch=CHALLENGES[ses.idx], prog=challengeProgress(ses.idx);
  const pos=SOURCE_POS[src];
  walkTo(pos.u, Math.max(.06,pos.v-.26), ()=>{
    const isNew=!prog.clues.includes(src);
    if (isNew){
      prog.clues.push(src);
      if (!S.presenter.on){
        persist();
        if (prog.clues.length===6) unlockAchievement("investigacao");
      }
    }
    if (ses.hintSrc===src) ses.hintSrc=null;
    ses.lastClue=src; ses.expandedClue=src;
    sndClick();
    toast(`Pista anotada: ${CATS[CLUE_CATS[src]]}`, `${prog.clues.length} de 6 no caderno`);
    if (ses.phase==="investigar") renderPhase();
    updateHUD();
  });
}

const ATTEMPT_POINTS=[100,50,25];
const OPTION_ICONS=["bot","doc","bolt"];
function firstSentence(t){ const i=t.indexOf(". "); return i>0? t.slice(0,i+1) : t; }
function renderDecidir(body,ch,ses){
  const prog=challengeProgress(ses.idx), done=effDone(ses.idx);
  const value=ATTEMPT_POINTS[Math.min(prog.attempts,2)];
  const objetivo = prog.clues.includes(2)? ch.clues[2]
    : `Encontrar a proposta adequada para “${ch.title.toLowerCase()}”, com governança e aprovação humana onde importa.`;
  body.innerHTML=`
    <div class="decide-head-band" style="background:${FLOORS[ch.f].color}">
      <div class="band-dept">${esc(FLOORS[ch.f].name)} · ${ch.f+1}º andar</div>
      <h3>${esc(ch.title)}</h3>
    </div>
    ${prog.wrong.length && !done?`<div class="wrong-band">Essa proposta não resolve — leia o porquê e tente outra (agora vale ${value})</div>`:""}
    <div class="problem-strip">
      <div class="ps-cell"><h4>Problema</h4><p>${esc(firstSentence(ch.situation))}</p></div>
      <div class="ps-cell goal"><h4>Objetivo</h4><p>${esc(objetivo)}</p></div>
    </div>
    <p class="decide-q">Qual proposta você recomenda?</p>
    <p class="decide-sub">${done? "Desafio já concluído — reveja as alternativas."
      : `Você coletou ${prog.clues.length} de 6 pistas. Acertar agora vale ${value} pontos${S.presenter.on&&S.presenter.noPoints?" (apresentador sem pontos)":""}.`}</p>
    <div class="options-grid">
    ${ses.order.map(oi=>{
      const [text,kind]=ch.options[oi], [title,tags]=OPTION_META[ses.idx][oi];
      const wrong=prog.wrong.includes(oi);
      return `<button type="button" class="option-card ${wrong?"wrong":""} ${done&&kind==="certa"?"right":""} ${ses.selected===oi?"selected":""}"
          data-opt="${oi}" data-kind="${kind}" ${wrong||done?"disabled":""}>
        <span class="opt-icon">${icon(OPTION_ICONS[(oi+ses.idx)%3])}</span>
        <h4>${esc(title)}</h4><p>${esc(text)}</p>
        <span class="tags">${tags.map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span>
        ${wrong?`<p class="wrong-why"><strong>Por que não funciona:</strong> ${esc(ch.options[oi][2])}</p>`:""}
      </button>`;
    }).join("")}
    </div>
    ${!done?`<div class="ch-actions">
      <button type="button" class="btn-primary big" id="dec-confirm" ${ses.selected===null?"disabled":""}>Recomendar esta proposta · vale ${value} pontos</button>
      <button type="button" class="btn-ghost big" id="dec-back">Voltar a investigar</button>
      <p class="attempt-note">${prog.attempts===0?"Primeira tentativa: vale 100 pontos. Errar não trava — você tenta de novo valendo menos."
        : prog.attempts===1?"Segunda tentativa: vale 50 pontos.":"Terceira tentativa: vale 25 pontos."}</p>
    </div>`:`<div class="ch-actions"><button type="button" class="btn-primary big" id="dec-learn">Ver o aprendizado</button></div>`}`;
  body.querySelectorAll(".option-card:not(:disabled)").forEach(card=>card.addEventListener("click",()=>{
    ses.selected=+card.dataset.opt; sndClick(); renderPhase();
  }));
  const confirm=$("#dec-confirm");
  if (confirm) confirm.addEventListener("click",()=>confirmDecision(ch,ses));
  const back=$("#dec-back");
  if (back) back.addEventListener("click",()=>{ sndClick(); ses.phase="investigar"; renderPhase(); updateHUD(); });
  const learn=$("#dec-learn");
  if (learn) learn.addEventListener("click",()=>{ ses.phase="aprender"; renderPhase(); });
}
function confirmDecision(ch,ses){
  const prog=challengeProgress(ses.idx), oi=ses.selected;
  if (oi===null || oi===undefined) return;
  const kind=ch.options[oi][1];
  if (kind!=="certa"){
    prog.wrong.push(oi); prog.attempts++; ses.selected=null; sndBad();
    if (!S.presenter.on) persist();
    toast("Essa proposta não resolve","Leia o porquê no cartão e tente outra — valendo menos pontos.");
    renderPhase(); return;
  }
  completeChallenge(ch,ses,oi);
}
function completeChallenge(ch,ses,chosenOi){
  const prog=challengeProgress(ses.idx);
  const value=ATTEMPT_POINTS[Math.min(prog.attempts,2)];
  ses.justWon={points:value, attempts:prog.attempts, chosen:chosenOi};
  ses.phase="aprender"; ses.hintSrc=null; sndGood(); burst(90);
  if (S.presenter.on){
    S.presenter.done.add(ses.idx);
    if (!S.presenter.noPoints) S.presenter.points+=value;
    renderPhase(); updateHUD(); renderPresenterPanel();
    return;
  }
  const hadWrong=prog.attempts>0;
  save.done[ses.idx]={points:value,attempts:prog.attempts,firstTry:prog.attempts===0,clues:prog.clues.length};
  save.points+=value;
  unlockAchievement("primeira",true);
  if (hadWrong) unlockAchievement("erro",true);
  if (Object.values(save.done).filter(d=>d.firstTry).length>=3) unlockAchievement("mira",true);
  // bônus de departamento
  if ([0,1,2].every(i=>save.done[ch.f*3+i]) && !save.deptBonus.includes(ch.f)){
    save.deptBonus.push(ch.f); save.points+=150;
    unlockAchievement("dept"+ch.f,true);
    S.pendingMission={floor:ch.f};
  }
  if (doneCount()>=21 && !save.companyBonus){
    save.companyBonus=true; save.points+=500;
    unlockAchievement("empresa",true);
    S.pendingFinal=true;
  }
  persist(); renderPhase(); updateHUD();
}
function unlockAchievement(id, silent=false){
  if (S.presenter.on || save.achievements.includes(id)) return;
  save.achievements.push(id); persist();
  const ach=ACHIEVEMENTS.find(a=>a.id===id);
  if (ach && !silent) toast(`Conquista: ${ach.name}`, ach.desc);
  else if (ach) setTimeout(()=>toast(`Conquista: ${ach.name}`, ach.desc), 600);
}
function refsList(ch){
  const items=ch.ms.products.filter(p=>MS_REFS[p])
    .map(p=>`<li><a href="${MS_REFS[p]}" target="_blank" rel="noopener">Microsoft Learn — ${esc(p)}</a></li>`);
  if (!items.length) items.push(`<li><a href="https://learn.microsoft.com/pt-br/" target="_blank" rel="noopener">Microsoft Learn — documentação oficial</a></li>`);
  return `<ul class="refs-list">${items.join("")}</ul>`;
}
function renderAprender(body,ch,ses){
  const prog=challengeProgress(ses.idx);
  const saved=save.done[ses.idx];
  const won=ses.justWon;
  const pointsLine = S.presenter.on
    ? (S.presenter.noPoints? "Modo apresentador — sem pontos" : `+${won?won.points:0} pontos (simulação do apresentador)`)
    : won? `+${won.points} pontos${won.attempts?` na ${won.attempts+1}ª tentativa`:" de primeira!"}`
    : saved? `Concluído valendo ${saved.points} pontos` : "";
  body.innerHTML=`
    <div class="learn-hero"><div class="medal-wrap">${medalSVG(72)}</div>
      <h3>Boa recomendação!</h3><p class="points-won">${esc(pointsLine)}</p></div>
    <div class="learn-sec"><h4>Antes e depois</h4>
      <table class="before-after">
        <tr><th class="before">Antes</th><th class="after">Depois</th></tr>
        <tr><td>${esc(firstSentence(ch.situation))}</td><td>${esc(ch.options[0][0])}</td></tr>
        <tr><td>${esc(ch.clues[1])}</td><td>${esc(ch.ms.benefits)}</td></tr>
      </table></div>
    <div class="learn-sec"><h4>Por que funciona</h4><p>${esc(ch.options[0][2])}</p></div>
    <div class="learn-sec"><h4>Comparando as propostas</h4>
      ${ses.order.map(oi=>{
        const kind=ch.options[oi][1], right=kind==="certa";
        const chosen = won? won.chosen===oi : prog.wrong.includes(oi);
        return `<div class="compare-card ${right?"is-right":""} ${chosen?"is-chosen":""}">
          <span class="mark ${right?"ok":"no"}">${right?"recomendada":"inadequada"}${chosen?" · sua escolha":""}</span>
          <strong>${esc(OPTION_META[ses.idx][oi][0])}</strong><br>${esc(ch.options[oi][2])}</div>`;
      }).join("")}
    </div>
    <div class="learn-sec"><h4>Produtos Microsoft</h4>
      <div class="ms-chips">${ch.ms.products.map(p=>`<span class="tag">${esc(p)}</span>`).join("")}</div></div>
    <div class="learn-sec"><h4>Referências oficiais</h4>${refsList(ch)}</div>
    <div class="learn-sec"><h4>Abordagem sugerida</h4>
      <p>Implante em etapas: ${ch.arch.map(a=>esc(a.charAt(0).toLowerCase()+a.slice(1))).join(" → ")}.
      Valide por uma semana com casos reais, meça o resultado e só então amplie para o restante da operação.</p></div>
    <div class="ch-actions">
      <button type="button" class="btn-primary big" id="learn-arch">Visualizar a solução</button>
      <button type="button" class="btn-secondary big" id="learn-continue">Continuar</button>
    </div>`;
  $("#learn-arch").addEventListener("click",()=>{ sndClick(); ses.phase="arquitetura"; renderPhase(); });
  $("#learn-continue").addEventListener("click",continueAfterLearn);
}
const ARCH_LANES=["Usuário","Agente","Sistemas","Governança"];
const ARCH_LANE_COLORS=["#dbeafe","#e9e2f5","#d9f0e2","#fdeeda"];
function archDetail(ch,i){
  return [
    {t:`1 · Usuário — ${ch.arch[0]}`, d:`É por aqui que a demanda entra, no canal onde a pessoa já trabalha. Nada de novo para aprender: ${ch.arch[0].charAt(0).toLowerCase()+ch.arch[0].slice(1)}.`},
    {t:`2 · Agente — ${ch.arch[1]}`, d:`${ch.ms.name}. O agente interpreta o pedido, busca nas fontes aprovadas e prepara a resposta ou a ação — sempre com registro do que fez.`},
    {t:`3 · Sistemas — ${ch.arch[2]}`, d:`Os sistemas da Decode continuam sendo a fonte da verdade (${ch.ms.products.join(", ")}). Complexidade: ${ch.ms.complexity}`},
    {t:`4 · Governança — ${ch.arch[3]}`, d:`${ch.ms.security} Cuidados: ${ch.clues[5]}`},
  ][i];
}
function renderArquitetura(body,ch,ses){
  if (S.presenter.on) S.presenter.archViewed.add(ses.idx);
  else if (!save.archViewed.includes(ses.idx)){
    save.archViewed.push(ses.idx); persist();
    if (save.archViewed.length>=7) unlockAchievement("arquiteto");
  }
  const sel=ses.archNode;
  body.innerHTML=`
    <p class="decide-q">Arquitetura da solução Microsoft</p>
    <p class="decide-sub"><strong>${esc(ch.ms.name)}</strong> — toque num nó do diagrama para ver o detalhe.</p>
    <div class="arch-lanes">
      ${ARCH_LANES.map((lane,i)=>`
        <div class="arch-lane" style="background:${ARCH_LANE_COLORS[i]}">
          <h5>${lane}</h5>
          <button type="button" class="arch-node ${sel===i?"selected":""}" data-node="${i}">
            <span class="arch-node-n">${i+1}</span><span>${esc(ch.arch[i])}</span>
          </button>
        </div>`).join("")}
    </div>
    <div class="arch-detail" id="arch-detail">
      ${sel===null||sel===undefined
        ? `<h4>Como funciona</h4><p>${ch.arch.map(a=>esc(a)).join(" → ")}. Tudo com registro do que entrou, do que o agente sugeriu e do que a pessoa aprovou. Toque num nó para detalhar cada raia.</p>`
        : `<h4>${esc(archDetail(ch,sel).t)}</h4><p>${esc(archDetail(ch,sel).d)}</p>`}
    </div>
    <div class="learn-sec"><h4>Produtos Microsoft</h4>
      <div class="ms-chips">${ch.ms.products.map(p=>`<span class="tag">${esc(p)}</span>`).join("")}</div></div>
    <div class="learn-sec"><h4>Complexidade</h4><p>${esc(ch.ms.complexity)}</p></div>
    <div class="learn-sec"><h4>Benefícios esperados</h4><p>${esc(ch.ms.benefits)}</p></div>
    <div class="learn-sec"><h4>Segurança e governança</h4><p>${esc(ch.ms.security)}</p></div>
    <div class="learn-sec"><h4>Cuidados</h4>
      <p>${esc(ch.clues[5])} Valide licenciamento e disponibilidade dos produtos no tenant antes de implantar; nenhuma integração real é feita neste jogo.</p></div>
    <div class="learn-sec"><h4>Referências oficiais</h4>${refsList(ch)}</div>
    <div class="ch-actions">
      <button type="button" class="btn-ghost big" id="arch-back">Voltar ao aprendizado</button>
      <button type="button" class="btn-primary big" id="arch-continue">Continuar</button>
    </div>`;
  body.querySelectorAll(".arch-node").forEach(n=>n.addEventListener("click",()=>{
    ses.archNode=+n.dataset.node; sndClick(); renderPhase();
  }));
  $("#arch-back").addEventListener("click",()=>{ ses.phase="aprender"; renderPhase(); });
  $("#arch-continue").addEventListener("click",continueAfterLearn);
}
function continueAfterLearn(){
  sndClick(); closeChallenge(true);
  if (S.pendingMission){ showMission(S.pendingMission.floor); S.pendingMission=null; return; }
  if (S.pendingFinal){ S.pendingFinal=false; showFinal(); return; }
  enterFloor(S.floor);
}
function showMission(f){
  const ach=ACHIEVEMENTS.find(a=>a.id==="dept"+f);
  $("#mission-icon").innerHTML=medalSVG(84);
  $("#mission-text").innerHTML=`Você concluiu os 3 desafios de <strong>${esc(FLOORS[f].name)}</strong>.<br>Bônus de departamento: <strong>+150 pontos</strong>. O andar acendeu no prédio!`;
  $("#mission-ach").textContent=`Conquista desbloqueada: ${ach.name}`;
  $("#mission").hidden=false; sndFanfare(); burst(160);
  showView("hub");
}
$("#mission-continue").addEventListener("click",()=>{
  $("#mission").hidden=true; sndClick();
  if (S.pendingFinal){ S.pendingFinal=false; showFinal(); }
  else goHub();
});
function showFinal(){
  showView("final"); $("#final").hidden=false; $("#final-icon").innerHTML=trophySVG(84);
  const firstTry=Object.values(save.done).filter(d=>d.firstTry).length;
  $("#final-summary").innerHTML=`Os 7 departamentos da Decode Analytics Corporation foram investigados e cada desafio ganhou a recomendação certa.
    O prédio virou vidro, ganhou terraço com heliponto e painéis solares — empresa transformada de verdade.`;
  $("#final-stats").innerHTML=`
    <div class="stat"><strong>${icon("star")} ${save.points}</strong><span>de ${MAX_POINTS} pontos</span></div>
    <div class="stat"><strong>${esc(rankOf(save.points).name)}</strong><span>seu título</span></div>
    <div class="stat"><strong>${save.achievements.length}/13</strong><span>conquistas · ${firstTry} de primeira</span></div>`;
  sndFanfare(); burst(260); setTimeout(()=>burst(180),700);
}
$("#final-see").addEventListener("click",()=>{ sndClick(); $("#final").hidden=true; goHub(); burst(160); });
$("#final-ach").addEventListener("click",()=>{ sndClick(); openGear("progresso"); });
$("#final-again").addEventListener("click",()=>{ sndClick(); resetProgress(); $("#final").hidden=true; goHub(); });

// ---------- engrenagem: progresso / configurações / como jogar ----------
function openGear(tab){
  $("#gear").hidden=false; $("#gear-backdrop").hidden=false;
  const ga=$("#gear-avatar"); drawPortrait(ga.getContext("2d"), playerCharacter(), ga.width);
  $("#gear-name").textContent=S.presenter.on? "Apresentador" : displayName();
  const gp=effPoints();
  $("#gear-rank").textContent=gp===null? "Modo apresentador sem pontos" : `${rankOf(gp).name} · ${gp} pontos`;
  $$("#gear-tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
  renderGear(tab);
}
function closeGear(){ $("#gear").hidden=true; $("#gear-backdrop").hidden=true; }
$("#gear-close").addEventListener("click",closeGear);
$("#gear-backdrop").addEventListener("click",closeGear);
$$("#gear-tabs button").forEach(b=>b.addEventListener("click",()=>openGear(b.dataset.tab)));
function renderGear(tab){
  const body=$("#gear-body");
  if (tab==="progresso"){
    const pts=effPoints()??0, rank=rankOf(pts);
    const pct=rank.next? Math.round((pts-rank.floor)/(rank.next.at-rank.floor)*100):100;
    body.innerHTML=`
      <div class="rank-card">
        <div class="rank-name">${esc(rank.name)}</div>
        <div class="rank-points">${icon("star")} ${pts} de ${MAX_POINTS} pontos · ${effDoneCount()} de 21 desafios</div>
        <div class="rank-bar"><i style="width:${pct}%"></i></div>
        <div class="rank-next">${rank.next? `Faltam ${rank.next.at-pts} pontos para virar <strong>${esc(rank.next.name)}</strong>.`
          : "Título máximo alcançado."}</div>
      </div>
      <div class="score-breakdown"><h3>Como a pontuação funciona</h3>
        <ul>
          <li><span>Acertar de primeira (21 desafios)</span><strong>100 cada</strong></li>
          <li><span>Acertar na segunda tentativa</span><strong>50</strong></li>
          <li><span>Acertar na terceira tentativa</span><strong>25</strong></li>
          <li><span>Bônus por departamento fechado (7)</span><strong>+150 cada</strong></li>
          <li><span>Bônus da empresa transformada</span><strong>+500</strong></li>
          <li class="score-total"><span>Máximo: 2.100 + 1.050 + 500</span><strong>3.650</strong></li>
        </ul></div>
      <div class="gear-sec"><h3>Conquistas (${save.achievements.length} de 13)</h3>
      <div class="ach-grid">${ACHIEVEMENTS.map(a=>{
        const got=save.achievements.includes(a.id);
        return `<div class="ach-card ${got?"":"locked"}"><div class="ach-icon">${medalSVG(46)}</div>
          <strong>${esc(a.name)}</strong><span>${esc(a.desc)}</span></div>`;
      }).join("")}</div></div>`;
  } else if (tab==="config"){
    body.innerHTML=`
      <div class="gear-sec"><h3>Configurações</h3>
        <label class="switch-row"><span>Reduzir animações</span>
          <input type="checkbox" id="cfg-motion" ${save.settings.reduceMotion?"checked":""}><span class="switch"></span></label>
        <label class="switch-row"><span>Sons do jogo</span>
          <input type="checkbox" id="cfg-sound" ${save.settings.sound?"checked":""}><span class="switch"></span></label>
      </div>
      <div class="danger-zone">
        <p>Reiniciar apaga pontos, desafios concluídos e conquistas. Seu nome e avatar ficam.</p>
        <button type="button" class="btn-danger" id="cfg-reset">Reiniciar o jogo</button>
        <div id="cfg-confirm" hidden>
          <p style="margin-top:12px">Tem certeza? Não dá para desfazer.</p>
          <button type="button" class="btn-danger" id="cfg-reset-yes">Sim, reiniciar tudo</button>
          <button type="button" class="btn-ghost big" id="cfg-reset-no">Cancelar</button>
        </div>
      </div>`;
    $("#cfg-motion").addEventListener("change",e=>{ save.settings.reduceMotion=e.target.checked; persist(); updateHUD(); });
    $("#cfg-sound").addEventListener("change",e=>{ save.settings.sound=e.target.checked; persist(); if(e.target.checked) sndClick(); });
    $("#cfg-reset").addEventListener("click",()=>{ $("#cfg-confirm").hidden=false; $("#cfg-reset").hidden=true; });
    $("#cfg-reset-no").addEventListener("click",()=>renderGear("config"));
    $("#cfg-reset-yes").addEventListener("click",()=>{ resetProgress(); closeGear(); goHub(); toast("Jogo reiniciado","Prédio novo em folha. Bora investigar!"); });
  } else {
    body.innerHTML=`
      <div class="gear-sec"><h3>Como jogar</h3>
      <ul>
        <li><strong>Entre no prédio</strong> e toque num andar — ou use o botão amarelo do rodapé para ir ao próximo pendente.</li>
        <li><strong>Converse</strong> com a pessoa do balão de conversa para entender a dor dela. Colegas de outros departamentos também batem papo e indicam quem procurar.</li>
        <li><strong>Investigue na sala:</strong> as 6 pistas (processo, dificuldades, sistemas, dados, restrições e objetivos) são coletadas tocando nos <strong>marcadores azuis com lupa</strong> sobre pessoas e objetos. O caderno só anota e indica onde ir — quem coleta é você, na cena.</li>
        <li><strong>Trava da decisão:</strong> só dá para propor solução com pelo menos <strong>4 das 6 pistas</strong>. Coletar todas evita cair na armadilha.</li>
        <li><strong>Decida</strong> entre 3 propostas. Acertar de primeira vale <strong>100</strong>, na segunda <strong>50</strong>, na terceira <strong>25</strong>. Errar não trava: a proposta sai de cena com a explicação.</li>
        <li><strong>Aprenda</strong> com o antes/depois e visualize a arquitetura da solução Microsoft em raias.</li>
        <li>Fechar um departamento rende <strong>+150</strong>; transformar a empresa inteira, <strong>+500</strong>. Máximo: <strong>3.650 pontos</strong> (2.100 + 1.050 + 500).</li>
        <li>O prédio evolui conforme você conclui andares — no fim, vidro, terraço e heliponto.</li>
      </ul>
      <h3>Modo apresentador</h3>
      <p>Para conduzir workshop: pule direto a qualquer desafio, sem pontos e sem mexer no progresso salvo.
      A decisão também respeita a trava de 4 pistas — <kbd>R</kbd> (Revelar) é a única forma de furar.
      Atalhos: <kbd>P</kbd> apresentador liga/desliga · <kbd>R</kbd> revelar · <kbd>A</kbd> arquitetura ·
      <kbd>D</kbd> alternativas · <kbd>Z</kbd> reiniciar · <kbd>B</kbd> prédio · <kbd>F</kbd> tela cheia.</p></div>`;
  }
}
function resetProgress(){
  const keep={name:save.name,avatar:save.avatar,settings:save.settings};
  save=Object.assign(freshSave(),keep); persist(); updateHUD();
}

// ---------- modo apresentador (não afeta o save) ----------
function syncEvolvedBtn(){
  $("#pp-evolved").setAttribute("aria-pressed", S.presenter.evolved? "true":"false");
}
function startPresenter(fromSplash){
  S.presenter.on=true; S.presenter.fromSplash=fromSplash;
  $("#presenter-panel").hidden=false;
  $("#pp-nopoints").checked=S.presenter.noPoints;
  syncEvolvedBtn();
  goHub(); renderPresenterPanel();
  toast("Modo apresentador","Sem pontos e sem mexer no progresso salvo. Tecla P sai; R revela; D mostra alternativas.");
}
function exitPresenter(){
  S.presenter.on=false; $("#presenter-panel").hidden=true; confetti=[]; closeAmbient(); closeChallenge(true);
  if (S.presenter.fromSplash){ buildSplash(); showView("splash"); }
  else goHub();
  updateHUD();
}
$("#pp-exit").addEventListener("click",()=>{ sndClick(); exitPresenter(); });
$("#pp-nopoints").addEventListener("change",e=>{ S.presenter.noPoints=e.target.checked; updateHUD(); });
function toggleEvolved(){
  S.presenter.evolved=!S.presenter.evolved;
  syncEvolvedBtn(); updateHUD(); renderPresenterPanel();
  if (S.presenter.evolved){ burst(220); sndFanfare(); toast("Prévia: empresa transformada","21 de 21 — só visual, o save não muda."); }
}
function presenterArch(){
  if (!S.challenge){ toast("Abra um desafio primeiro","Escolha no painel ou toque num andar."); return; }
  S.challenge.revealed=true; S.challenge.phase="arquitetura"; renderPhase(); updateHUD();
}
function presenterAlts(){
  if (!S.challenge){ toast("Abra um desafio primeiro","Escolha no painel ou toque num andar."); return; }
  if (!canDecide(S.challenge)){
    toast(decideLockText(S.challenge),"O apresentador também respeita a trava — R (Revelar) fura.");
    return;
  }
  S.challenge.phase="decidir"; renderPhase(); updateHUD();
}
function presenterRestart(){
  S.presenter.done.clear(); S.presenter.progress={}; S.presenter.points=0;
  S.presenter.archViewed.clear(); S.presenter.evolved=false; syncEvolvedBtn();
  goHub(); renderPresenterPanel(); toast("Apresentação reiniciada");
}
function toggleFullscreen(){
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(()=>{});
}
$("#pp-building").addEventListener("click",()=>{ sndClick(); goHub(); renderPresenterPanel(); });
$("#pp-evolved").addEventListener("click",()=>{ sndClick(); toggleEvolved(); });
$("#pp-reveal").addEventListener("click",()=>{ sndClick(); presenterReveal(); });
$("#pp-arch").addEventListener("click",()=>{ sndClick(); presenterArch(); });
$("#pp-alts").addEventListener("click",()=>{ sndClick(); presenterAlts(); });
$("#pp-restart").addEventListener("click",()=>{ sndClick(); presenterRestart(); });
$("#pp-full").addEventListener("click",()=>{ sndClick(); toggleFullscreen(); });
function renderPresenterPanel(){
  if (!S.presenter.on) return;
  const wrap=$("#pp-floors"); wrap.innerHTML="";
  for(let f=0;f<7;f++){
    const div=document.createElement("div"); div.className="pp-floor";
    const expanded=S.presenter.expanded.has(f);
    const head=document.createElement("button"); head.type="button"; head.className="pp-floor-head";
    head.innerHTML=`<span class="num" style="background:${FLOORS[f].color}">${f+1}</span>${esc(FLOORS[f].name)}
      <span class="chev">${expanded?"▾":"▸"}</span>`;
    head.addEventListener("click",()=>{ expanded? S.presenter.expanded.delete(f):S.presenter.expanded.add(f); renderPresenterPanel(); });
    div.appendChild(head);
    if (expanded) for(let i=0;i<3;i++){
      const idx=f*3+i, b=document.createElement("button"); b.type="button";
      b.className="pp-ch"+(S.challenge&&S.challenge.idx===idx?" current":"");
      b.innerHTML=`${esc(CHALLENGES[idx].title)}${effDone(idx)?'<span class="pp-check">✓</span>':""}`;
      b.addEventListener("click",()=>{ sndClick(); openChallenge(idx,"conversar"); });
      div.appendChild(b);
    }
    wrap.appendChild(div);
  }
  const talk=$("#pp-talk");
  if (S.challenge){ talk.hidden=false; talk.textContent="Ponto de conversa: "+CHALLENGES[S.challenge.idx].talk; }
  else talk.hidden=true;
}
function presenterReveal(){
  if (!S.challenge){ toast("Abra um desafio primeiro","Escolha no painel ou toque num andar."); return; }
  const ses=S.challenge;
  ses.revealed=true; ses.justWon={points:0,attempts:0,chosen:0};
  S.presenter.done.add(ses.idx);
  ses.phase="aprender"; burst(90); sndGood(); renderPhase(); updateHUD(); renderPresenterPanel();
}
document.addEventListener("keydown",e=>{
  const ae=document.activeElement;
  const typing=ae && (ae.tagName==="TEXTAREA" || (ae.tagName==="INPUT" && !/checkbox|radio|button/.test(ae.type)));
  if (e.key==="Escape"){ closeGear(); if(S.challenge) closeChallenge(); else if(S.ambient){ closeAmbient(); updateHUD(); } return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const k=e.key.toLowerCase();
  if (k==="p"){
    if (S.presenter.on) exitPresenter();
    else startPresenter(S.view==="splash");
    return;
  }
  if (!S.presenter.on) return;
  if (k==="r") presenterReveal();
  else if (k==="a") presenterArch();
  else if (k==="d") presenterAlts();
  else if (k==="z") presenterRestart();
  else if (k==="b"){ goHub(); renderPresenterPanel(); }
  else if (k==="f") toggleFullscreen();
});

// ---------- boot ----------
function boot(){
  buildSplash(); showView("splash");
  const msgs=["Acendendo as luzes dos andares…","Chamando a equipe da Decode…","Arrumando as mesas e os monitores…","Prédio pronto!"];
  let step=0;
  const fill=$("#boot-fill"), msg=$("#boot-msg");
  const tick=()=>{
    step++;
    fill.style.width=Math.min(100,step*28)+"%";
    msg.textContent=msgs[Math.min(msgs.length-1,step-1)];
    if (step<4) setTimeout(tick, reduced()?60:230);
    else setTimeout(()=>{ $("#boot").hidden=true; window.__dacReady=true; }, reduced()?40:180);
  };
  tick();
}
boot();

// API da cena para o mundo 3D (world3d.js); sem WebGL, o Canvas 2D acima assume.
window.__dacScene={ S, FLOORS, CHALLENGES, CHARACTERS, NPC_POS, OBJ_POS, AMBIENT_POS, AMBIENT, FLOOR_TEX,
  npcCharacter, playerCharacter, ambientCharacter, effDone, effDoneCount, displayName, reduced, challengeProgress,
  shade, get challenge(){ return S.challenge; },
  avatarIndex:()=>save.avatar,
  clueState:()=> S.challenge? { phase:S.challenge.phase,
    clues:[...challengeProgress(S.challenge.idx).clues],
    hintSrc:S.challenge.hintSrc??null } : null,
  ambientNames:(f)=>AMBIENT[f] };

// ganchos de prova (testes headless)
window.__dac2={
  state:()=>({ view:S.view, floor:S.floor, points:save.points, done:doneCount(),
    achievements:save.achievements.length, avatar:save.avatar, name:displayName(),
    presenter:S.presenter.on, presenterDone:S.presenter.done.size, evolved:S.presenter.evolved,
    challenge:S.challenge? {idx:S.challenge.idx,phase:S.challenge.phase}:null,
    clues:S.challenge? challengeProgress(S.challenge.idx).clues.length:0 }),
  save:()=>JSON.parse(localStorage.getItem(SAVE_KEY)||"null"),
  hits:()=>S.roomHits||[],
  hubFloors:()=>S.hubFloors||[],
  world3d:()=>!!(window.__world3d&&window.__world3d.active),
  hint:()=>S.challenge? (S.challenge.hintSrc??null) : null,
  canDecide:()=>S.challenge? canDecide(S.challenge) : null,
  ambient:()=>S.ambient? {...S.ambient} : null,
  notebook:()=>!$("#notebook").hidden,
};
