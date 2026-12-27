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
  pendingMission:null, pendingFinal:false,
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
  DPR = Math.min(2, devicePixelRatio || 1);
  VW = innerWidth; VH = innerHeight;
  for (const c of [canvas, confCanvas]){ c.width = VW*DPR; c.height = VH*DPR; }
  ctx.setTransform(DPR,0,0,DPR,0,0); confCtx.setTransform(DPR,0,0,DPR,0,0);
}
addEventListener("resize", resize); resize();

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
  const top = mobile? 148 : 104, bottom = VH - (mobile? 118 : 96);
  const fh = Math.max(52,(bottom-top)/7);
  const Wf = mobile? Math.min(188, VW*.482) : Math.min(430, VW*.40);
  const dx = Wf*.24, dy = -fh*.34;
  const x0 = mobile? 10 : Math.max(40, VW*.16);
  return { mobile, top, bottom, fh, Wf, dx, dy, x0, labelX: x0+Wf+dx+16 };
}
let clouds = Array.from({length:6},(_,i)=>({x:(i*197)%1000/1000,y:.04+(i%3)*.07,s:.7+(i%3)*.35,v:.004+(i%3)*.002}));
let cars = Array.from({length:4},(_,i)=>({x:(i*.31)%1, lane:i%2, v:.05+(i%3)*.02, color:["#c65d5d","#4a7fa5","#e8c766","#7a9e7e"][i]}));
let walkers = Array.from({length:5},(_,i)=>({x:(i*.23+.05)%1, v:(i%2? .018:-.015), ch:CHARACTERS[i%6]}));

function drawSkyAndStreet(c, groundY){
  const g = c.createLinearGradient(0,0,0,VH);
  g.addColorStop(0,"#5fb8c9"); g.addColorStop(.45,"#9fdcec"); g.addColorStop(1,"#dff3e4");
  c.fillStyle=g; c.fillRect(0,0,VW,VH);
  // sol
  c.fillStyle="#fff3b0"; c.beginPath(); c.arc(VW-64,66,30,0,7); c.fill();
  c.fillStyle="rgba(255,243,176,.4)"; c.beginPath(); c.arc(VW-64,66,44,0,7); c.fill();
  // nuvens fofas
  for (const cl of clouds){
    if (!reduced()) cl.x = (cl.x + cl.v/60) % 1.25;
    const x = cl.x*VW - VW*.12, y = cl.y*VH, s = cl.s;
    c.fillStyle="rgba(255,255,255,.92)";
    for (const [ox,oy,r] of [[0,0,26],[24,4,20],[-24,5,19],[8,-11,20]]){ c.beginPath(); c.arc(x+ox*s,y+oy*s,r*s,0,7); c.fill(); }
  }
  // grama + calçada + rua
  c.fillStyle="#8fce8f"; c.fillRect(0,groundY,VW,VH-groundY);
  c.fillStyle="#7cc47f"; for(let i=0;i<40;i++){ c.fillRect((i*97)%VW, groundY+8+(i*37)%26, 14,3); }
  const walkY = VH-64;
  c.fillStyle="#d8dee4"; c.fillRect(0,walkY,VW,20);
  c.strokeStyle="rgba(120,135,150,.5)"; c.lineWidth=1.5;
  for(let x=0;x<VW;x+=54){ c.beginPath(); c.moveTo(x,walkY); c.lineTo(x-8,walkY+20); c.stroke(); }
  c.fillStyle="#4a5560"; c.fillRect(0,VH-44,VW,44);
  c.fillStyle="#f5d76e"; for(let x=8;x<VW;x+=64) c.fillRect(x,VH-24,34,4.5);
  // árvores e postes
  for (const tx of [VW*.06, VW*.93]){ if (VW<=640 && tx>VW*.5) continue;
    c.fillStyle="#7a5230"; c.fillRect(tx-3.5,groundY-34,7,38);
    c.fillStyle="#3d9970"; for(const [ox,oy,r] of [[0,-58,27],[-19,-42,19],[19,-42,19]]){ c.beginPath(); c.arc(tx+ox,groundY+oy,r,0,7); c.fill(); }
    c.fillStyle="#57b585"; c.beginPath(); c.arc(tx-8,groundY-66,15,0,7); c.fill();
  }
  for (const px of [VW*.30, VW*.72]){ if (VW<=640) continue;
    c.strokeStyle="#3a4a5a"; c.lineWidth=4; c.beginPath(); c.moveTo(px,walkY+16); c.lineTo(px,walkY-64); c.lineTo(px+20,walkY-64); c.stroke();
    c.fillStyle="#ffe9a8"; c.beginPath(); c.arc(px+23,walkY-61,6,0,7); c.fill();
  }
  // pessoas na calçada
  for (const w of walkers){
    if (!reduced()){ w.x += w.v/60; if (w.x>1.06) w.x=-.06; if (w.x<-.06) w.x=1.06; }
    drawBody(c, w.ch, w.x*VW, walkY+17, 40, reduced()?0:S.time*2+w.x*9);
  }
  // carros
  for (const car of cars){
    if (!reduced()){ car.x += (car.lane? -car.v:car.v)/60; if (car.x>1.25) car.x=-.25; if (car.x<-.25) car.x=1.25; }
    const x=car.x*VW, y=car.lane? VH-38 : VH-17, dir=car.lane?-1:1;
    c.save(); c.translate(x,y); c.scale(dir,1);
    c.fillStyle="rgba(0,0,0,.22)"; c.beginPath(); c.ellipse(0,3,40,5,0,0,7); c.fill();
    rr(c,-40,-17,80,16,7,car.color); rr(c,-24,-29,46,15,7,shade(car.color,1.12));
    rr(c,-20,-27,17,11,3,"#cfeaf5"); rr(c,1,-27,17,11,3,"#cfeaf5");
    c.fillStyle="#ffe9a8"; c.beginPath(); c.arc(38,-10,3.6,0,7); c.fill();
    c.fillStyle="#222"; for(const wx of [-25,25]){ c.beginPath(); c.arc(wx,-1,8,0,7); c.fill();
      c.fillStyle="#cfd8e0"; c.beginPath(); c.arc(wx,-1,3.6,0,7); c.fill(); c.fillStyle="#222"; }
    c.restore();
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
      drawBody(c, npcCharacter(f,i), q[0], q[1], G.fh*.60, 0);
      if (!effDone(f*3+i)){ const pulse = reduced()?1:1+Math.sin(S.time*4+i)*.13;
        c.fillStyle="#e8c766"; c.beginPath(); c.arc(q[0]+11*ms,q[1]-G.fh*.60-4,8.5*ms*pulse,0,7); c.fill();
        c.fillStyle="#10233d"; c.font=`900 ${12*ms*pulse}px ${getComputedStyle(document.body).fontFamily}`;
        c.textAlign="center"; c.textBaseline="middle"; c.fillText("!",q[0]+11*ms,q[1]-G.fh*.60-3.5); }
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
    S.hubFloors.push({f, x:FL[0], y:yTop, w:G.Wf+G.dx, h:G.fh, cy:(yTop+yBase)/2});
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
const OBJ_POS = [{u:.16,v:.34},{u:.50,v:.26},{u:.84,v:.34}];
function roomGeom(){
  const mobile = VW<=640, panelOpen = !!S.challenge;
  const presenterOpen = S.presenter.on && !mobile;
  const availW = presenterOpen? VW-330 : VW;
  const left = presenterOpen? 330 : 0;
  let W = Math.min(availW*.94, mobile? VW*.96 : 880);
  let cx = left + availW/2 - (panelOpen && !mobile? 215:0);
  let cy, depth;
  if (mobile){ depth = panelOpen? VH*.15 : VH*.27; cy = panelOpen? VH*.335 : VH*.64; }
  else { depth = VH*.30; cy = VH*.60; }
  const FL=[cx-W/2,cy], FR=[cx+W/2,cy], dx=W*.16, dy=-depth;
  const BL=[FL[0]+dx,cy+dy], BR=[FR[0]+dx,cy+dy];
  const wallH = mobile? (panelOpen? VH*.17:VH*.27) : VH*.34;
  return {mobile,FL,FR,BL,BR,wallH,W,cx,cy};
}
const roomPoint=(G,u,v)=>[G.FL[0]+u*(G.FR[0]-G.FL[0])+v*(G.BL[0]-G.FL[0]), G.FL[1]+v*(G.BL[1]-G.FL[1])];

function drawRoom(c){
  const f=S.floor, fl=FLOORS[f], G=roomGeom();
  drawSkyAndStreet(c, G.FL[1]+30);
  // sombra da sala
  c.fillStyle="rgba(20,50,40,.18)"; c.beginPath(); c.ellipse(G.cx+G.W*.08,G.FL[1]+34,G.W*.56,26,0,0,7); c.fill();
  const {FL,FR,BL,BR,wallH}=G;
  // parede de fundos
  poly(c,[BL,BR,[BR[0],BR[1]-wallH],[BL[0],BL[1]-wallH]],shade(fl.floor,1.08));
  c.save(); c.beginPath(); c.rect(BL[0],BL[1]-wallH,BR[0]-BL[0],wallH); c.clip();
  c.fillStyle=shade(fl.floor,.82); c.fillRect(BL[0],BL[1]-wallH*.30,BR[0]-BL[0],wallH*.30);
  c.fillStyle="rgba(255,255,255,.35)"; for(let i=0;i<16;i++) c.fillRect(BL[0]+10+i*(BR[0]-BL[0])/16,BL[1]-wallH*.30,2.5,wallH*.30);
  c.fillStyle=fl.color; c.fillRect(BL[0],BL[1]-wallH+wallH*.08,BR[0]-BL[0],Math.max(5,wallH*.055));
  windowPane(c,BL[0]+(BR[0]-BL[0])*.66,BL[1]-wallH*.78,(BR[0]-BL[0])*.13,wallH*.44,effDone(f*3));
  windowPane(c,BL[0]+(BR[0]-BL[0])*.82,BL[1]-wallH*.78,(BR[0]-BL[0])*.13,wallH*.44,effDone(f*3+1));
  // quadro do departamento
  const bw=(BR[0]-BL[0])*.30, bh=wallH*.46, bx=BL[0]+(BR[0]-BL[0])*.05, by=BL[1]-wallH*.80;
  rr(c,bx,by,bw,bh,6,"#ffffff"); c.strokeStyle=fl.color; c.lineWidth=4; c.strokeRect(bx,by,bw,bh);
  c.fillStyle=fl.dark; c.font=`900 ${Math.max(13,bh*.20)}px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign="left"; c.textBaseline="middle"; c.fillText(fl.name.toUpperCase(),bx+12,by+bh*.24);
  c.fillStyle="#9db4c6"; c.fillRect(bx+12,by+bh*.44,bw*.72,5); c.fillRect(bx+12,by+bh*.62,bw*.55,5); c.fillRect(bx+12,by+bh*.80,bw*.64,5);
  // relógio
  const clockX=BL[0]+(BR[0]-BL[0])*.50, clockY=BL[1]-wallH*.68;
  c.fillStyle="#fff"; c.beginPath(); c.arc(clockX,clockY,wallH*.11,0,7); c.fill();
  c.strokeStyle=fl.dark; c.lineWidth=3.5; c.stroke();
  c.strokeStyle="#2b2b2b"; c.lineWidth=3; c.lineCap="round";
  c.beginPath(); c.moveTo(clockX,clockY); c.lineTo(clockX,clockY-wallH*.075); c.stroke();
  c.beginPath(); c.moveTo(clockX,clockY); c.lineTo(clockX+wallH*.055,clockY+wallH*.02); c.stroke();
  c.restore();
  // parede lateral
  poly(c,[FL,BL,[BL[0],BL[1]-wallH],[FL[0],FL[1]-wallH]],shade(fl.floor,.76));
  c.save(); c.beginPath(); [FL,BL,[BL[0],BL[1]-wallH],[FL[0],FL[1]-wallH]].forEach((p,i)=> i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); c.clip();
  c.fillStyle=fl.dark; c.fillRect(FL[0],FL[1]-wallH+wallH*.08,(BL[0]-FL[0])+10,Math.max(5,wallH*.055));
  windowPane(c,FL[0]+(BL[0]-FL[0])*.30,FL[1]-wallH*.76,(BL[0]-FL[0])*.42,wallH*.42,effDone(f*3+2));
  c.restore();
  // piso + tapete
  texturedFloor(c,FL,FR,BR,BL,fl.floor,FLOOR_TEX[f]);
  const rugC=roomPoint(G,.52,.42);
  c.fillStyle=shade(fl.color,1.25); c.beginPath(); c.ellipse(rugC[0],rugC[1],G.W*.20,G.W*.055,0,0,7); c.fill();
  c.strokeStyle="rgba(255,255,255,.6)"; c.lineWidth=3; c.beginPath(); c.ellipse(rugC[0],rugC[1],G.W*.17,G.W*.044,0,0,7); c.stroke();
  // laje frontal
  const th=16;
  poly(c,[FL,FR,[FR[0],FR[1]+th],[FL[0],FL[1]+th]],shade(fl.dark,1.05));
  poly(c,[FR,BR,[BR[0],BR[1]+th],[FR[0],FR[1]+th]],shade(fl.dark,.8));
  c.fillStyle=fl.color; c.fillRect(FL[0],FL[1],FR[0]-FL[0],4);
  // entidades ordenadas por profundidade
  const s = (G.mobile? .98 : Math.min(1.25, G.W/720)) * (G.mobile&&S.challenge? .70:1);
  const entities=[];
  // móveis de fundo
  let p=roomPoint(G,.10,.88); entities.push({v:.88,draw:()=>shelfUnit(c,p[0],p[1],s*1.05,fl.color)});
  p=roomPoint(G,.93,.86); entities.push({v:.86,draw:()=>plant(c,p[0],p[1],s*1.5)});
  p=roomPoint(G,.52,.92); entities.push({v:.92,draw:()=>deskUnit(c,p[0],p[1],s*1.15,fl.color)});
  // objetos investigáveis do desafio aberto (ou do 1º não concluído do andar)
  const focusIdx = S.challenge? S.challenge.idx : (f*3 + [0,1,2].find(i=>!effDone(f*3+i)) ?? f*3);
  const focus = CHALLENGES[focusIdx];
  S.roomHits=[];
  OBJ_POS.forEach((pos,i)=>{
    const q=roomPoint(G,pos.u,pos.v);
    entities.push({v:pos.v,draw:()=>{
      if (i===0) deskUnit(c,q[0],q[1],s,fl.color,true);
      else if (i===1){ // caixas / pilha
        c.fillStyle="rgba(16,35,61,.15)"; c.beginPath(); c.ellipse(q[0],q[1]+2,30*s,6*s,0,0,7); c.fill();
        rr(c,q[0]-26*s,q[1]-24*s,52*s,24*s,3*s,"#c9a877"); rr(c,q[0]-19*s,q[1]-44*s,38*s,21*s,3*s,"#dbbc8f");
        c.strokeStyle="rgba(120,85,45,.6)"; c.lineWidth=2*s; c.strokeRect(q[0]-26*s,q[1]-24*s,52*s,24*s); c.strokeRect(q[0]-19*s,q[1]-44*s,38*s,21*s);
      } else plant(c,q[0],q[1],s*1.35);
      labelPill(c,q[0],q[1]+16*s,focus.objects[i],s);
    }});
    S.roomHits.push({kind:"obj",i,x:q[0],y:q[1]-22*s,r:44});
  });
  // NPCs
  NPC_POS.forEach((pos,i)=>{
    const q=roomPoint(G,pos.u,pos.v), ch=npcCharacter(f,i), done=effDone(f*3+i);
    entities.push({v:pos.v,draw:()=>{
      const h=(G.mobile? 92:118)*s;
      drawBody(c,ch,q[0],q[1],h,0);
      labelPill(c,q[0],q[1]+15*s,fl.npcs[i].name,s,true);
      const bx=q[0]+h*.30, by=q[1]-h-10*s, pulse=reduced()?1:1+Math.sin(S.time*4+i*1.3)*.12;
      c.fillStyle=done? "#3d9970":"#ffffff"; c.beginPath(); c.arc(bx,by,13*s*pulse,0,7); c.fill();
      c.strokeStyle=done? "#2c7a57":"#e8c766"; c.lineWidth=2.6*s; c.stroke();
      c.beginPath(); c.moveTo(bx-6*s,by+10*s); c.lineTo(bx-11*s,by+18*s); c.lineTo(bx+1*s,by+12*s); c.closePath();
      c.fillStyle=done? "#3d9970":"#ffffff"; c.fill();
      c.fillStyle=done? "#fff":"#c9a227"; c.font=`900 ${17*s*pulse}px ${getComputedStyle(document.body).fontFamily}`;
      c.textAlign="center"; c.textBaseline="middle"; c.fillText(done?"✓":"!",bx,by+1);
    }});
    S.roomHits.push({kind:"npc",i,x:q[0],y:q[1]-50*s,r:52});
  });
  // jogador
  const pl=S.player, pq=roomPoint(G,pl.u,pl.v);
  entities.push({v:pl.v,draw:()=>{
    const h=(G.mobile? 96:124)*s;
    // anel do jogador
    c.strokeStyle="rgba(232,199,102,.95)"; c.lineWidth=3.4*s;
    c.beginPath(); c.ellipse(pq[0],pq[1]+3*s,21*s,7*s,0,0,7); c.stroke();
    drawBody(c,playerCharacter(),pq[0],pq[1],h,pl.moving&&!reduced()? S.time*2.2:0);
    labelPill(c,pq[0],pq[1]+16*s,displayName(),s,true,"#10233d","#e8c766");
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
function setInstruction(text){ instructionEl.textContent=text||""; instructionEl.hidden=!text; }
let toastTimer=null;
function toast(main, sub=""){
  const t=$("#toast"); t.innerHTML=esc(main)+(sub?`<span class="toast-sub">${esc(sub)}</span>`:"");
  t.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.hidden=true,3400);
}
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
    cell.style.background = effDone(f*3+i)? FLOORS[f].color : "#dbe4ec";
    grid.appendChild(cell);
  }
  $("#presenter-badge").hidden=!S.presenter.on;
  document.body.classList.toggle("presenter-open",S.presenter.on);
  document.body.classList.toggle("challenge-open",!!S.challenge);
  document.body.classList.toggle("reduce-motion",reduced());
}
function showView(view){
  S.view=view;
  $("#splash").hidden = view!=="splash";
  $("#hud").hidden = !(view==="hub"||view==="floor"||view==="final");
  $("#floor-labels").hidden = view!=="hub";
  $("#room-head").hidden = view!=="floor";
  if (view==="hub") buildFloorLabels();
  updateHUD();
}
function goHub(){
  closeChallenge(true); showView("hub");
  setInstruction(S.presenter.on
    ? (S.presenter.evolved? "Prévia da empresa transformada: 21 de 21. Use o painel para pular a um desafio."
                          : "Apresentando: toque num andar ou escolha o desafio no painel.")
    : effDoneCount()>=21? "Empresa transformada! Toque num andar para rever as soluções."
    : "Toque num andar para entrar.");
  updateHUD();
}
function buildFloorLabels(){
  const wrap=$("#floor-labels"); wrap.innerHTML="";
  for(let f=0;f<7;f++){
    const b=document.createElement("button"); b.type="button"; b.className="floor-label"; b.dataset.floor=f;
    const done=[0,1,2].every(i=>effDone(f*3+i));
    b.innerHTML=`<span class="num" style="background:${FLOORS[f].color}">${f+1}</span>${esc(FLOORS[f].name)}${done?'<span class="done-check">✓</span>':""}`;
    b.addEventListener("click",()=>{ sndClick(); enterFloor(f); });
    wrap.appendChild(b);
  }
}
function positionFloorLabels(G){
  $$("#floor-labels .floor-label").forEach(el=>{
    const f=+el.dataset.floor, info=(S.hubFloors||[]).find(h=>h.f===f);
    if(!info) return;
    const lx=Math.round(Math.min(info.labelX ?? G.labelX, VW-el.offsetWidth-6))+"px";
    const ly=Math.round(info.cy)+"px";
    if (el.style.left!==lx) el.style.left=lx;
    if (el.style.top!==ly) el.style.top=ly;
  });
}
function enterFloor(f){
  S.floor=f; closeChallenge(true); showView("floor");
  $("#room-title").textContent=`${f+1}º andar · ${FLOORS[f].name}`;
  const doneN=[0,1,2].filter(i=>effDone(f*3+i)).length;
  $("#room-sub").textContent= doneN===3? "Andar concluído ✓ — toque para rever" : `${doneN} de 3 desafios concluídos`;
  S.player.u=.5; S.player.v=.10; S.player.moving=false;
  setInstruction("Toque numa pessoa com balão ! para conversar.");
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
    ? `Progresso salvo: ${n} de 21 desafios · ⭐ ${save.points} pontos. Continue de onde parou!`
    : "Seu progresso fica salvo neste aparelho.";
}
$("#btn-enter").addEventListener("click",()=>{
  save.name=$("#name-input").value.trim(); persist(); sndGood();
  S.presenter.on=false; $("#presenter-panel").hidden=true; confetti=[];
  goHub();
  toast(`Bem-vindo(a), ${displayName()}!`,"Escolha um andar para começar.");
});
$("#btn-present").addEventListener("click",()=>startPresenter(true));
$("#btn-presenter").addEventListener("click",()=>{ sndClick(); startPresenter(false); });
$("#btn-back").addEventListener("click",()=>{ sndClick(); goHub(); });
$("#btn-gear").addEventListener("click",()=>{ sndClick(); openGear("progresso"); });

// clique/toque na cena
function scenePointer(e){
  const x=e.clientX,y=e.clientY;
  if (S.view==="hub"){
    const hit=(S.hubFloors||[]).find(h=>x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h);
    if (hit){ sndClick(); enterFloor(hit.f); }
  } else if (S.view==="floor"){
    const hits=(S.roomHits||[]).filter(h=>Math.hypot(x-h.x,y-h.y)<=h.r)
      .sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y));
    if (!hits.length) return;
    const hit=hits[0];
    if (hit.kind==="npc"){
      const pos=NPC_POS[hit.i];
      walkTo(pos.u,Math.max(.08,pos.v-.30),()=>openChallenge(S.floor*3+hit.i));
    } else if (S.challenge){
      revealClue(hit.i+3,true);
    } else {
      const pos=OBJ_POS[hit.i];
      walkTo(pos.u,Math.max(.06,pos.v-.22),()=>toast("Investigue com a equipe primeiro","Converse com uma pessoa e colete as pistas na sala."));
    }
  }
}
canvas.addEventListener("pointerdown",scenePointer);
document.getElementById("scene3d").addEventListener("pointerdown",scenePointer);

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
function openChallenge(idx, phase){
  const ch=CHALLENGES[idx];
  if (S.view!=="floor" || S.floor!==ch.f) enterFloor(ch.f);
  const prog=challengeProgress(idx);
  S.challenge={ idx, phase: phase || (effDone(idx)? "aprender":"conversar"),
    order:shuffleOrder(idx), selected:null, justWon:null, revealed:false };
  $("#challenge").hidden=false;
  $("#ch-dept").textContent=`${FLOORS[ch.f].name} · Desafio ${idx%3+1} de 3`;
  $("#ch-dept").style.color=FLOORS[ch.f].dark;
  $("#ch-title").textContent=ch.title;
  setInstruction("");
  renderPhase(); updateHUD(); renderPresenterPanel();
}
function closeChallenge(silent=false){
  if (!S.challenge) { $("#challenge").hidden=true; return; }
  S.challenge=null; $("#challenge").hidden=true; updateHUD();
  if (!silent && S.view==="floor") setInstruction("Toque numa pessoa com balão ! para conversar.");
}
$("#ch-close").addEventListener("click",()=>{ sndClick(); closeChallenge(); });
$$("#ch-tabs button").forEach(b=>b.addEventListener("click",()=>{
  if (!S.challenge || b.disabled) return;
  sndClick(); S.challenge.phase=b.dataset.phase; renderPhase();
}));
function renderPhase(){
  const ses=S.challenge; if(!ses) return;
  const ch=CHALLENGES[ses.idx], done=effDone(ses.idx);
  $$("#ch-tabs button").forEach(b=>{
    b.classList.toggle("active", b.dataset.phase===ses.phase || (ses.phase==="arquitetura"&&b.dataset.phase==="aprender"));
    b.disabled = b.dataset.phase==="aprender" && !done && !ses.revealed;
  });
  const body=$("#ch-body");
  ({conversar:renderConversar,investigar:renderInvestigar,decidir:renderDecidir,
    aprender:renderAprender,arquitetura:renderArquitetura})[ses.phase](body,ch,ses);
  body.scrollTop=0;
}
function npcOf(ch){ return FLOORS[ch.f].npcs[ch.presenter]; }
function renderConversar(body,ch,ses){
  const npc=npcOf(ch), done=effDone(ses.idx);
  body.innerHTML=`
    <div class="npc-row"><canvas class="npc-portrait" width="156" height="156"></canvas>
      <div><h3>${esc(npc.name)}</h3><p>${esc(npc.role)} · ${esc(FLOORS[ch.f].name)}</p></div></div>
    <div class="speech">${esc(ch.situation)}</div>
    <div class="ch-actions">
      ${done? `<button type="button" class="btn-primary big" id="cv-learn">🎓 Ver o que aprendemos</button>
               <button type="button" class="btn-secondary big" id="cv-again">🔎 Rever as pistas</button>`
             : `<button type="button" class="btn-primary big" id="cv-investigate">🔎 Investigar problema</button>
                <button type="button" class="btn-secondary big" id="cv-process">🧭 Conhecer o processo atual</button>
                <button type="button" class="btn-secondary big" id="cv-propose">💡 Propor solução</button>
                <button type="button" class="btn-ghost big" id="cv-later">Encerrar conversa</button>`}
    </div>`;
  drawPortrait(body.querySelector(".npc-portrait").getContext("2d"), npcCharacter(ch.f,ch.presenter), 156);
  const go=phase=>()=>{ sndClick(); ses.phase=phase; renderPhase(); };
  if (done){ $("#cv-learn").addEventListener("click",go("aprender")); $("#cv-again").addEventListener("click",go("investigar")); }
  else { $("#cv-investigate").addEventListener("click",go("investigar"));
         $("#cv-process").addEventListener("click",()=>{ ses.phase="investigar"; renderPhase(); revealClue(0,false); });
         $("#cv-propose").addEventListener("click",go("decidir"));
         $("#cv-later").addEventListener("click",()=>{ sndClick(); closeChallenge(); }); }
}
const SOURCE_POS=[...NPC_POS,...OBJ_POS];
function sourceName(ch,src){ return src<3? FLOORS[ch.f].npcs[src].name : ch.objects[src-3]; }
function renderInvestigar(body,ch,ses){
  const prog=challengeProgress(ses.idx);
  const order=[0,1,2,3,4,5].sort((a,b)=>CLUE_CATS[a]-CLUE_CATS[b]);
  body.innerHTML=`
    <div class="notebook-head"><strong>📓 Caderno de investigação</strong><span>${prog.clues.length}/6 pistas</span></div>
    <p class="decide-sub">Toque num cartão para ir até a fonte na sala. Você pode decidir sem todas, mas pista completa evita armadilha.</p>
    ${order.map(src=>{
      const found=prog.clues.includes(src);
      return `<button type="button" class="clue-card ${found?"found":""}" data-src="${src}">
        <span class="clue-cat">${esc(CATS[CLUE_CATS[src]])} ${found?'<span class="clue-check">✓ anotada</span>':'<span class="clue-lock">🔎 investigar</span>'}</span>
        <span class="clue-src">Fonte: ${esc(sourceName(ch,src))}</span>
        ${found?`<p class="clue-text">${esc(ch.clues[src])}</p>`:""}
      </button>`;
    }).join("")}
    <div class="ch-actions">
      ${prog.clues.length<6?`<button type="button" class="btn-secondary big" id="inv-next">Próxima pista</button>`:""}
      <button type="button" class="btn-primary big" id="inv-decide">🧭 Ir para a decisão${prog.clues.length<6?` (${prog.clues.length}/6 pistas)`:""}</button>
    </div>`;
  body.querySelectorAll(".clue-card").forEach(card=>card.addEventListener("click",()=>{
    revealClue(+card.dataset.src,false);
  }));
  const next=$("#inv-next");
  if (next) next.addEventListener("click",()=>{
    const src=order.find(s=>!prog.clues.includes(s));
    if (src!==undefined) revealClue(src,false);
  });
  $("#inv-decide").addEventListener("click",()=>{ sndClick(); ses.phase="decidir"; renderPhase(); });
}
function revealClue(src, fromRoom){
  const ses=S.challenge; if(!ses) return;
  const ch=CHALLENGES[ses.idx], prog=challengeProgress(ses.idx);
  const pos=SOURCE_POS[src];
  const finish=()=>{
    if (!prog.clues.includes(src)){
      prog.clues.push(src); sndClick();
      if (!S.presenter.on){
        persist();
        if (prog.clues.length===6) unlockAchievement("investigacao");
      }
      toast(`Pista anotada: ${CATS[CLUE_CATS[src]]}`, `${prog.clues.length} de 6 no caderno`);
    }
    if (ses.phase==="investigar") renderPhase();
  };
  walkTo(pos.u, Math.max(.06,pos.v-.26), finish);
  if (reduced()) return; // walkTo já chamou finish
  if (fromRoom && ses.phase!=="investigar"){ ses.phase="investigar"; renderPhase(); }
}

const ATTEMPT_POINTS=[100,50,25];
function renderDecidir(body,ch,ses){
  const prog=challengeProgress(ses.idx), done=effDone(ses.idx);
  const value=ATTEMPT_POINTS[Math.min(prog.attempts,2)];
  body.innerHTML=`
    <p class="decide-q">Qual proposta você recomenda?</p>
    <p class="decide-sub">${done? "Desafio já concluído — reveja as alternativas."
      : `Você coletou ${prog.clues.length} de 6 pistas. Acertar agora vale ⭐ ${value}${S.presenter.on&&S.presenter.noPoints?" (apresentador sem pontos)":""}.`}</p>
    ${ses.order.map(oi=>{
      const [text,kind]=ch.options[oi], [title,tags]=OPTION_META[ses.idx][oi];
      const wrong=prog.wrong.includes(oi);
      return `<button type="button" class="option-card ${wrong?"wrong":""} ${ses.selected===oi?"selected":""}"
          data-opt="${oi}" data-kind="${kind}" ${wrong||done?"disabled":""}>
        <h4>${wrong?"✕ ":""}${esc(title)}</h4><p>${esc(text)}</p>
        <span class="tags">${tags.map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span>
        ${wrong?`<p class="wrong-why"><strong>Por que não funciona:</strong> ${esc(ch.options[oi][2])}</p>`:""}
      </button>`;
    }).join("")}
    ${!done?`<div class="ch-actions">
      <button type="button" class="btn-primary big" id="dec-confirm" ${ses.selected===null?"disabled":""}>Recomendar esta proposta</button>
      <p class="attempt-note">${prog.attempts===0?"Primeira tentativa: vale 100 pontos. Errar não trava — você tenta de novo valendo menos."
        : prog.attempts===1?"Segunda tentativa: vale 50 pontos.":"Terceira tentativa: vale 25 pontos."}</p>
    </div>`:`<div class="ch-actions"><button type="button" class="btn-primary big" id="dec-learn">🎓 Ver o aprendizado</button></div>`}`;
  body.querySelectorAll(".option-card:not(:disabled)").forEach(card=>card.addEventListener("click",()=>{
    ses.selected=+card.dataset.opt; sndClick(); renderPhase();
  }));
  const confirm=$("#dec-confirm");
  if (confirm) confirm.addEventListener("click",()=>confirmDecision(ch,ses));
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
    toast("Essa proposta não resolve…","Leia o porquê no cartão e tente outra — valendo menos pontos.");
    renderPhase(); return;
  }
  completeChallenge(ch,ses,oi);
}
function completeChallenge(ch,ses,chosenOi){
  const prog=challengeProgress(ses.idx);
  const value=ATTEMPT_POINTS[Math.min(prog.attempts,2)];
  ses.justWon={points:value, attempts:prog.attempts, chosen:chosenOi};
  ses.phase="aprender"; sndGood(); burst(90);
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
  if (ach && !silent) toast(`${ach.icon} Conquista: ${ach.name}`, ach.desc);
  else if (ach) setTimeout(()=>toast(`${ach.icon} Conquista: ${ach.name}`, ach.desc), 600);
}
function renderAprender(body,ch,ses){
  const prog=challengeProgress(ses.idx);
  const saved=save.done[ses.idx];
  const won=ses.justWon;
  const pointsLine = S.presenter.on
    ? (S.presenter.noPoints? "Modo apresentador — sem pontos" : `+${won?won.points:0} pontos (simulação do apresentador)`)
    : won? `+${won.points} pontos${won.attempts?` na ${won.attempts+1}ª tentativa`:" de primeira! 🎯"}`
    : saved? `Concluído valendo ${saved.points} pontos` : "";
  body.innerHTML=`
    <div class="learn-hero"><div class="big-emoji">🎉</div>
      <h3>Boa recomendação!</h3><p class="points-won">⭐ ${esc(pointsLine)}</p></div>
    <div class="learn-sec"><h4>Por que funciona</h4><p>${esc(ch.options[0][2])}</p></div>
    <div class="learn-sec"><h4>Comparando as propostas</h4>
      ${ses.order.map(oi=>{
        const kind=ch.options[oi][1], right=kind==="certa";
        const chosen = won? won.chosen===oi : prog.wrong.includes(oi);
        return `<div class="compare-card ${right?"is-right":""} ${chosen?"is-chosen":""}">
          <span class="mark ${right?"ok":"no"}">${right?"✓ recomendada":"✕ inadequada"}${chosen?" · sua escolha":""}</span>
          <strong>${esc(OPTION_META[ses.idx][oi][0])}</strong><br>${esc(ch.options[oi][2])}</div>`;
      }).join("")}
    </div>
    <div class="learn-sec"><h4>Abordagem sugerida</h4>
      <p>Implante em etapas: ${ch.arch.map(a=>esc(a.charAt(0).toLowerCase()+a.slice(1))).join(" → ")}.
      Valide por uma semana com casos reais, meça o resultado e só então amplie para o restante da operação.</p></div>
    <div class="ch-actions">
      <button type="button" class="btn-secondary big" id="learn-arch">🏛️ Visualizar solução Microsoft</button>
      <button type="button" class="btn-primary big" id="learn-continue">Continuar</button>
    </div>`;
  $("#learn-arch").addEventListener("click",()=>{ sndClick(); ses.phase="arquitetura"; renderPhase(); });
  $("#learn-continue").addEventListener("click",continueAfterLearn);
}
const ARCH_STEPS=["Entrada · fontes","Agente / processo","Saída · canais","Aprovação humana"];
const ARCH_COLORS=["#4a7fa5","#7a5aa0","#3d9970","#c08552"];
function renderArquitetura(body,ch,ses){
  // registra visualização (conquista olhar de arquiteto)
  if (S.presenter.on) S.presenter.archViewed.add(ses.idx);
  else if (!save.archViewed.includes(ses.idx)){
    save.archViewed.push(ses.idx); persist();
    if (save.archViewed.length>=7) unlockAchievement("arquiteto");
  }
  body.innerHTML=`
    <p class="decide-q">Arquitetura da solução Microsoft</p>
    <p class="decide-sub"><strong>${esc(ch.ms.name)}</strong> — fontes → agente → canais → aprovação.</p>
    <div class="learn-sec"><h4>Produtos Microsoft</h4>
      <p>${ch.ms.products.map(p=>`<span class="tag" style="background:#e8f1f8;color:#1f4e75;font-size:12.5px;font-weight:800;border-radius:99px;padding:4px 11px;display:inline-block;margin:0 4px 5px 0">${esc(p)}</span>`).join("")}</p></div>
    <div class="arch-flow">
      ${ch.arch.map((step,i)=>`
        ${i?'<div class="arch-arrow">↓</div>':""}
        <div class="arch-box" style="background:${ARCH_COLORS[i]}">
          <div class="arch-step">${ARCH_STEPS[i]}</div><div class="arch-text">${esc(step)}</div></div>`).join("")}
    </div>
    <div class="learn-sec"><h4>Como funciona</h4>
      <p>${ch.arch.map(a=>esc(a)).join(" · ")}. Tudo com registro do que entrou, do que o agente sugeriu e do que a pessoa aprovou.</p></div>
    <div class="learn-sec"><h4>Complexidade</h4><p>${esc(ch.ms.complexity)}</p></div>
    <div class="learn-sec"><h4>Benefícios esperados</h4><p>${esc(ch.ms.benefits)}</p></div>
    <div class="learn-sec"><h4>Segurança e governança</h4><p>${esc(ch.ms.security)}</p></div>
    <div class="learn-sec"><h4>Cuidados</h4>
      <p>${esc(ch.clues[5])} Valide licenciamento e disponibilidade dos produtos no tenant antes de implantar; nenhuma integração real é feita neste jogo.</p></div>
    <div class="learn-sec"><h4>Referências oficiais</h4>
      <p>${ch.ms.products.filter(p=>MS_REFS[p]).map(p=>`<a href="${MS_REFS[p]}" target="_blank" rel="noopener" style="color:#1f4e75;font-weight:800">Microsoft Learn — ${esc(p)}</a>`).join("<br>")}</p></div>
    <div class="ch-actions">
      <button type="button" class="btn-ghost big" id="arch-back">← Voltar ao aprendizado</button>
      <button type="button" class="btn-primary big" id="arch-continue">Continuar</button>
    </div>`;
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
  $("#mission-icon").textContent=ach.icon;
  $("#mission-text").innerHTML=`Você concluiu os 3 desafios de <strong>${esc(FLOORS[f].name)}</strong>.<br>Bônus de departamento: <strong>⭐ +150 pontos</strong>. O andar acendeu no prédio!`;
  $("#mission-ach").textContent=`Conquista desbloqueada: ${ach.icon} ${ach.name}`;
  $("#mission").hidden=false; sndFanfare(); burst(160);
  showView("hub");
}
$("#mission-continue").addEventListener("click",()=>{
  $("#mission").hidden=true; sndClick();
  if (S.pendingFinal){ S.pendingFinal=false; showFinal(); }
  else goHub();
});
function showFinal(){
  showView("final"); $("#final").hidden=false;
  const firstTry=Object.values(save.done).filter(d=>d.firstTry).length;
  $("#final-summary").innerHTML=`Os 7 departamentos da Decode Analytics Corporation foram investigados e cada desafio ganhou a recomendação certa.
    O prédio virou vidro, ganhou terraço com heliponto e painéis solares — empresa transformada de verdade.`;
  $("#final-stats").innerHTML=`
    <div class="stat"><strong>⭐ ${save.points}</strong><span>de ${MAX_POINTS} pontos</span></div>
    <div class="stat"><strong>${esc(rankOf(save.points).name)}</strong><span>seu título</span></div>
    <div class="stat"><strong>${save.achievements.length}/13</strong><span>conquistas · ${firstTry} de primeira</span></div>`;
  setInstruction("");
  sndFanfare(); burst(260); setTimeout(()=>burst(180),700);
}
$("#final-see").addEventListener("click",()=>{ sndClick(); $("#final").hidden=true; goHub(); burst(160); });
$("#final-ach").addEventListener("click",()=>{ sndClick(); openGear("progresso"); });
$("#final-again").addEventListener("click",()=>{ sndClick(); resetProgress(); $("#final").hidden=true; goHub(); });

// ---------- engrenagem: progresso / configurações / como jogar ----------
function openGear(tab){
  $("#gear").hidden=false; $("#gear-backdrop").hidden=false;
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
        <div class="rank-points">⭐ ${pts} de ${MAX_POINTS} pontos · ${effDoneCount()} de 21 desafios</div>
        <div class="rank-bar"><i style="width:${pct}%"></i></div>
        <div class="rank-next">${rank.next? `Faltam ${rank.next.at-pts} pontos para virar <strong>${esc(rank.next.name)}</strong>.`
          : "Título máximo alcançado. 🏆"}</div>
      </div>
      <div class="gear-sec"><h3>Conquistas (${save.achievements.length} de 13)</h3>
      <div class="ach-grid">${ACHIEVEMENTS.map(a=>{
        const got=save.achievements.includes(a.id);
        return `<div class="ach-card ${got?"":"locked"}"><div class="ach-icon">${a.icon}</div>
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
        <li><strong>Entre no prédio</strong> e toque num andar (ou na etiqueta ao lado dele).</li>
        <li><strong>Converse</strong> com a pessoa do balão <strong>!</strong> para entender a dor dela.</li>
        <li><strong>Investigue</strong> as 6 pistas no caderno: processo, dificuldades, sistemas, dados, restrições e objetivos. Dá para decidir sem todas — mas a armadilha mora no detalhe.</li>
        <li><strong>Decida</strong> entre 3 propostas. Acertar de primeira vale <strong>100</strong>, na segunda <strong>50</strong>, na terceira <strong>25</strong>. Errar não trava: a proposta sai de cena com a explicação.</li>
        <li><strong>Aprenda</strong> por que a recomendada funciona e visualize a arquitetura da solução.</li>
        <li>Fechar um departamento rende <strong>+150</strong>; transformar a empresa inteira, <strong>+500</strong>. Máximo: <strong>${MAX_POINTS} pontos</strong>.</li>
        <li>O prédio evolui conforme você conclui andares — no fim, vidro, terraço e heliponto.</li>
      </ul>
      <h3>Modo apresentador</h3>
      <p>Para conduzir workshop: pule direto a qualquer desafio, sem pontos e sem mexer no progresso salvo.
      Atalhos: <kbd>R</kbd> revelar · <kbd>A</kbd> arquitetura · <kbd>D</kbd> alternativas · <kbd>Z</kbd> reiniciar ·
      <kbd>B</kbd> prédio · <kbd>F</kbd> tela cheia.</p></div>`;
  }
}
function resetProgress(){
  const keep={name:save.name,avatar:save.avatar,settings:save.settings};
  save=Object.assign(freshSave(),keep); persist(); updateHUD();
}

// ---------- modo apresentador (não afeta o save) ----------
function startPresenter(fromSplash){
  S.presenter.on=true; S.presenter.fromSplash=fromSplash;
  $("#presenter-panel").hidden=false;
  $("#pp-nopoints").checked=S.presenter.noPoints;
  $("#pp-evolved").checked=S.presenter.evolved;
  goHub(); renderPresenterPanel();
  toast("Modo apresentador","Sem pontos e sem mexer no progresso salvo. Atalhos: R, A, D, Z, B, F.");
}
function exitPresenter(){
  S.presenter.on=false; $("#presenter-panel").hidden=true; confetti=[]; closeChallenge(true);
  if (S.presenter.fromSplash){ buildSplash(); showView("splash"); setInstruction(""); }
  else goHub();
  updateHUD();
}
$("#pp-exit").addEventListener("click",()=>{ sndClick(); exitPresenter(); });
$("#pp-nopoints").addEventListener("change",e=>{ S.presenter.noPoints=e.target.checked; updateHUD(); });
$("#pp-evolved").addEventListener("change",e=>{
  S.presenter.evolved=e.target.checked; updateHUD(); buildFloorLabels(); renderPresenterPanel();
  if (S.presenter.evolved){ burst(220); sndFanfare(); toast("Prévia: empresa transformada","21 de 21 — só visual, o save não muda."); }
  if (S.view==="hub") goHub();
});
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
  if (S.challenge){ talk.hidden=false; talk.textContent="💬 Ponto de conversa: "+CHALLENGES[S.challenge.idx].talk; }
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
  if (e.key==="Escape"){ closeGear(); if(S.challenge) closeChallenge(); return; }
  if (!S.presenter.on || typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const k=e.key.toLowerCase();
  if (k==="r") presenterReveal();
  else if (k==="a"){ if(S.challenge){ S.challenge.revealed=true; S.challenge.phase="arquitetura"; renderPhase(); } }
  else if (k==="d"){ if(S.challenge){ S.challenge.phase="decidir"; renderPhase(); } }
  else if (k==="z"){ S.presenter.done.clear(); S.presenter.progress={}; S.presenter.points=0;
    S.presenter.archViewed.clear(); S.presenter.evolved=false; $("#pp-evolved").checked=false;
    goHub(); renderPresenterPanel(); toast("Apresentação reiniciada"); }
  else if (k==="b"){ goHub(); renderPresenterPanel(); }
  else if (k==="f"){ document.fullscreenElement? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(()=>{}); }
});

// ---------- boot ----------
function boot(){
  buildSplash(); showView("splash"); setInstruction("");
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
window.__dacScene={ S, FLOORS, CHALLENGES, CHARACTERS, NPC_POS, OBJ_POS, FLOOR_TEX,
  npcCharacter, playerCharacter, effDone, effDoneCount, displayName, reduced, challengeProgress,
  shade, get challenge(){ return S.challenge; } };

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
};
