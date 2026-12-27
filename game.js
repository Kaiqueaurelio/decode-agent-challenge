// Decode Agent Challenge — motor do jogo (canvas 2D, sem WebGL).
(function(){
"use strict";
const $=id=>document.getElementById(id);
const SAVE_KEY="dac-save-v1";
let save={done:{},clues:{}};
try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||"null");if(s&&s.done&&s.clues)save=s;}catch(e){}
function persist(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch(e){}}

let view="splash";           // splash | building | room
let curFloor=0, curCh=0;     // andar e desafio (índice global) atuais
let hits=[];                 // áreas clicáveis do canvas [{x,y,r|w,h,act}]
let pendingBadge=null, pendingFinal=false;
let toastTimer=null;

const chOfFloor=f=>CHALLENGES.map((c,i)=>({c,i})).filter(x=>x.c.f===f);
const cluesOf=i=>save.clues[i]||[false,false,false,false,false,false];
const clueCount=i=>cluesOf(i).filter(Boolean).length;
const isDone=i=>!!save.done[i];
const floorDone=f=>chOfFloor(f).every(x=>isDone(x.i));
const totalScore=()=>Object.values(save.done).reduce((a,d)=>a+d.score,0);
const doneCount=()=>Object.keys(save.done).length;
const badgeCount=()=>FLOORS.filter((_,f)=>floorDone(f)).length;

function shuffledOptions(i){
  const opts=CHALLENGES[i].options.map(o=>({text:o[0],kind:o[1],feedback:o[2]}));
  let seed=i*2654435761%2147483647; if(seed<=0)seed+=2147483646;
  const rnd=()=>{seed=seed*48271%2147483647;return seed/2147483647;};
  for(let k=opts.length-1;k>0;k--){const j=Math.floor(rnd()*(k+1));[opts[k],opts[j]]=[opts[j],opts[k]];}
  return opts;
}
function toast(msg){const t=$("toast");t.textContent=msg;t.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3400);}

function renderHUD(){
  $("hud-score").textContent="⭐ "+totalScore();
  $("hud-progress").textContent=doneCount()+"/21";
  $("hud-badges").textContent="🏅 "+badgeCount()+"/7";
  const sp=$("splash-progress");
  sp.textContent=doneCount()>0?("Progresso salvo: "+doneCount()+"/21 desafios · ⭐ "+totalScore()):"21 desafios · 7 insígnias · progresso salvo neste aparelho";
  renderFloorList();
}
function renderFloorList(){
  const el=$("floor-list");el.innerHTML="";
  FLOORS.forEach((fl,f)=>{
    const list=chOfFloor(f), done=list.filter(x=>isDone(x.i)).length;
    const b=document.createElement("button");b.type="button";b.className="floor-chip"+(floorDone(f)?" done":"");
    b.innerHTML='<span class="dot" style="background:'+fl.color+'"></span><span>'+(f+1)+"º · "+fl.name+
      "<small>"+(floorDone(f)?fl.badgeIcon+" "+fl.badge:done+"/3 desafios")+"</small></span>";
    b.addEventListener("click",()=>enterFloor(f));
    el.appendChild(b);
  });
  el.hidden = view!=="building";
}
function showView(v){
  view=v;
  $("splash").hidden=v!=="splash";
  $("hud").hidden=v==="splash";
  $("stage").hidden=v==="splash";
  $("room-panel").hidden=v!=="room";
  renderFloorList(); resize();
}
function enterFloor(f){
  $("toast").hidden=true;
  curFloor=f;
  const list=chOfFloor(f);
  const next=list.find(x=>!isDone(x.i))||list[0];
  selectChallenge(next.i);
  showView("room");
}
function selectChallenge(i){
  curCh=i;curFloor=CHALLENGES[i].f;
  const fl=FLOORS[curFloor], c=CHALLENGES[i];
  $("room-title").textContent=(curFloor+1)+"º andar · "+fl.name;
  $("room-sub").textContent=fl.npcs.map(n=>n.name).join(" · ");
  const chips=$("challenge-chips");chips.innerHTML="";
  chOfFloor(curFloor).forEach(({c:cc,i:ii},k)=>{
    const b=document.createElement("button");b.type="button";
    b.className="ch-chip"+(ii===i?" active":"")+(isDone(ii)?" done":"");
    b.textContent=(isDone(ii)?"✓ ":"")+(k+1)+". "+cc.title;
    b.addEventListener("click",()=>selectChallenge(ii));
    chips.appendChild(b);
  });
  $("sit-title").textContent=c.title+" — com "+fl.npcs[c.presenter].name;
  $("sit-text").textContent=c.situation;
  updateClueUI();
}
function updateClueUI(){
  const n=clueCount(curCh), done=isDone(curCh);
  $("clue-count").textContent="🔎 Pistas: "+n+"/6";
  $("clue-dots").textContent=cluesOf(curCh).map(b=>b?"●":"○").join("");
  const btn=$("btn-decide");
  if(done){btn.disabled=false;btn.textContent="Ver a solução ✓";}
  else{btn.disabled=n<4;btn.textContent=n<4?("Decidir (faltam "+(4-n)+" pistas)"):"Decidir a solução";}
  $("sit-hint").hidden=done;
}

/* ---------- folhas ---------- */
const SHEETS=["clue-sheet","decide-sheet","feedback-sheet","notebook-sheet","presenter-sheet","badge-sheet","final-sheet"];
function openSheet(id){SHEETS.forEach(s=>$(s).hidden=s!==id);$("backdrop").hidden=false;}
function closeSheets(){SHEETS.forEach(s=>$(s).hidden=true);$("backdrop").hidden=true;}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeSheets));
$("backdrop").addEventListener("click",()=>{
  if(!$("feedback-sheet").hidden||!$("badge-sheet").hidden)return; // decisão se fecha pelo Continuar
  closeSheets();
});

function sourceLabel(i,k){
  const c=CHALLENGES[i], fl=FLOORS[c.f];
  return k<3?fl.npcs[k].name+" · "+fl.npcs[k].role:c.objects[k-3];
}
function collectClue(k){
  const arr=cluesOf(curCh).slice(); const isNew=!arr[k];
  arr[k]=true; save.clues[curCh]=arr; persist();
  $("clue-cat").textContent=CATS[CLUE_CATS[k]];
  $("clue-source").textContent=(k<3?"💬 ":"🔍 ")+sourceLabel(curCh,k);
  $("clue-text").textContent=CHALLENGES[curCh].clues[k];
  openSheet("clue-sheet"); updateClueUI(); renderHUD();
  if(isNew&&clueCount(curCh)===4&&!isDone(curCh))toast("Você já pode decidir — ou colete as 6 pistas para bônus ⭐");
  if(isNew&&clueCount(curCh)===6&&!isDone(curCh))toast("Investigação completa! Bônus de +30 se decidir agora 🔎");
}

function openDecide(){
  if(isDone(curCh)){showFeedback(curCh,save.done[curCh],true);return;}
  $("decide-title").textContent=CHALLENGES[curCh].title;
  const box=$("options");box.innerHTML="";
  shuffledOptions(curCh).forEach((o,k)=>{
    const b=document.createElement("button");b.type="button";b.className="option";
    b.dataset.kind=o.kind;
    b.innerHTML='<span class="opt-letter">'+"ABC"[k]+"</span>"+o.text;
    b.addEventListener("click",()=>decide(o));
    box.appendChild(b);
  });
  openSheet("decide-sheet");
}
function decide(o){
  const i=curCh, c=CHALLENGES[i];
  const base=o.kind==="certa"?100:o.kind==="parcial"?40:0;
  const bonus=clueCount(i)===6?30:0;
  const wasFloorDone=floorDone(c.f);
  save.done[i]={kind:o.kind,score:base+bonus,base:base,bonus:bonus,feedback:o.feedback};
  persist();
  if(!wasFloorDone&&floorDone(c.f))pendingBadge=c.f;
  if(doneCount()===21)pendingFinal=true;
  renderHUD(); selectChallenge(i);
  showFeedback(i,save.done[i],false);
}
function showFeedback(i,d,replay){
  const c=CHALLENGES[i];
  const label={certa:"✅ Melhor abordagem",parcial:"🟡 Ajuda, mas não resolve",errada:"❌ Armadilha"}[d.kind];
  $("fb-tag").textContent=label;
  $("fb-title").textContent=c.title;
  $("fb-text").textContent=d.feedback;
  $("fb-score").textContent=replay?("Você fez ⭐ "+d.score+" neste desafio."):
    ("+"+d.base+" pontos"+(d.bonus?" · +"+d.bonus+" de bônus por investigar tudo 🔎":"")+" · total ⭐ "+totalScore());
  const flow=$("arch-flow");flow.innerHTML="";
  c.arch.forEach((step,k)=>{
    if(k>0){const a=document.createElement("div");a.className="arch-arrow";a.textContent="↓";flow.appendChild(a);}
    const b=document.createElement("div");b.className="arch-box"+(k===c.arch.length-1?" human":"");
    b.textContent=(k+1)+". "+step;flow.appendChild(b);
  });
  openSheet("feedback-sheet");
}
$("btn-fb-continue").addEventListener("click",()=>{
  if(pendingBadge!==null){
    const f=pendingBadge;pendingBadge=null;const fl=FLOORS[f];
    $("badge-icon").textContent=fl.badgeIcon;
    $("badge-title").textContent="Insígnia conquistada: "+fl.badge;
    $("badge-text").textContent="Você concluiu os 3 desafios do andar de "+fl.name+". Insígnias: "+badgeCount()+"/7.";
    openSheet("badge-sheet");return;
  }
  if(pendingFinal){pendingFinal=false;showFinal();return;}
  closeSheets();
  const list=chOfFloor(curFloor), next=list.find(x=>!isDone(x.i));
  if(next)selectChallenge(next.i); else showView("building");
});
$("btn-badge-continue").addEventListener("click",()=>{
  if(pendingFinal){pendingFinal=false;showFinal();return;}
  closeSheets();showView("building");
  toast("Andar concluído! Escolha o próximo andar 🏢");
});
function showFinal(){
  const s=totalScore(), max=21*130;
  const nivel=s>=2400?"Mestre dos agentes":s>=1800?"Estrategista Decode":s>=1100?"Investigador promissor":"Aprendiz do prédio";
  $("final-text").textContent="Pontuação final: ⭐ "+s+" de "+max+" · nível: "+nivel+". Você investigou os 7 andares e decidiu os 21 desafios.";
  const box=$("final-badges");box.innerHTML="";
  FLOORS.forEach(fl=>{const d=document.createElement("span");d.className="final-badge";
    d.textContent=fl.badgeIcon+" "+fl.badge;box.appendChild(d);});
  openSheet("final-sheet");
}
$("btn-again").addEventListener("click",()=>{restartGame();closeSheets();showView("building");});

function openNotebook(){
  const body=$("notebook-body");body.innerHTML="";
  let any=false;
  FLOORS.forEach((fl,f)=>{
    const items=chOfFloor(f).filter(x=>clueCount(x.i)>0);
    if(!items.length)return;any=true;
    const h=document.createElement("h4");h.className="nb-floor";
    h.textContent=(f+1)+"º andar · "+fl.name;body.appendChild(h);
    items.forEach(({c,i})=>{
      const t=document.createElement("div");t.className="nb-ch";
      t.textContent=c.title+(isDone(i)?" ✓ ⭐ "+save.done[i].score:"");body.appendChild(t);
      cluesOf(i).forEach((got,k)=>{if(!got)return;
        const d=document.createElement("div");d.className="nb-clue";
        d.innerHTML="<b>"+CATS[CLUE_CATS[k]]+" — "+sourceLabel(i,k)+"</b>"+c.clues[k];
        body.appendChild(d);});
    });
  });
  if(!any)body.innerHTML='<p class="nb-empty">Nenhuma pista ainda. Entre num andar, toque nas pessoas e nos objetos com <b>!</b> e tudo que você descobrir fica anotado aqui.</p>';
  openSheet("notebook-sheet");
}
function openPresenter(){
  let i=curCh;
  if(view==="building"||isDone(i)){
    const next=CHALLENGES.findIndex((c,k)=>!isDone(k));
    if(next>=0)i=next;
  }
  const c=CHALLENGES[i], fl=FLOORS[c.f];
  const certa=c.options.find(o=>o[1]==="certa"), parcial=c.options.find(o=>o[1]==="parcial"), errada=c.options.find(o=>o[1]==="errada");
  $("presenter-body").innerHTML=
    "<h3>"+(c.f+1)+"º andar · "+fl.name+" — "+c.title+"</h3>"+
    '<p class="sheet-sub">Apresenta: '+fl.npcs[c.presenter].name+" · pistas coletadas pela turma: "+clueCount(i)+"/6 · pontuação: certa 100 · parcial 40 · errada 0 · bônus +30 com as 6 pistas</p>"+
    '<div class="pres-answer"><b>✅ Resposta certa:</b> '+certa[0]+"</div>"+
    '<div class="pres-partial"><b>🟡 Parcial:</b> '+parcial[0]+"</div>"+
    '<div class="pres-wrong"><b>❌ Armadilha:</b> '+errada[0]+"</div>"+
    '<p style="margin-top:12px"><b>🎤 Ponto de conversa:</b> '+c.talk+"</p>"+
    '<p class="sheet-sub">Progresso geral: '+doneCount()+"/21 desafios · ⭐ "+totalScore()+" · 🏅 "+badgeCount()+"/7 insígnias</p>";
  openSheet("presenter-sheet");
}
function restartGame(){
  save={done:{},clues:{}};persist();pendingBadge=null;pendingFinal=false;
  renderHUD();selectChallenge(chOfFloor(curFloor)[0].i);
  toast("Jogo reiniciado. Prédio novinho para investigar ↺");
}

/* ---------- controles ---------- */
$("btn-start").addEventListener("click",()=>{showView("building");
  toast(doneCount()>0?"Bem-vindo de volta! Continue de onde parou 🏢":"Toque num andar para começar a investigar 🏢");});
$("btn-building").addEventListener("click",()=>showView("building"));
$("btn-back").addEventListener("click",()=>showView("building"));
$("btn-notebook").addEventListener("click",openNotebook);
$("btn-presenter").addEventListener("click",openPresenter);
$("btn-decide").addEventListener("click",openDecide);
$("btn-restart").addEventListener("click",()=>{
  if(doneCount()===0&&Object.keys(save.clues).length===0){toast("Nada para reiniciar ainda 🙂");return;}
  if(confirm("Reiniciar o jogo? Pontuação, pistas e insígnias serão apagadas.")){restartGame();showView("building");}
});
document.addEventListener("keydown",e=>{
  if(e.key.toLowerCase()==="p"&&view!=="splash"){
    if($("presenter-sheet").hidden)openPresenter();else closeSheets();
  }
  if(e.key==="Escape")closeSheets();
});

/* ---------- canvas isométrico ---------- */
const canvas=$("game"), ctx=canvas.getContext("2d");
let W=0,H=0,DPR=1;
function resize(){
  const r=canvas.getBoundingClientRect(); if(r.width<10)return;
  DPR=Math.min(window.devicePixelRatio||1,2);
  W=r.width;H=r.height;
  canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener("resize",resize);

function poly(pts,fill,stroke){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
  ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}}
function rr(x,y,w,h,r,fill){ctx.beginPath();
  if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
  ctx.fillStyle=fill;ctx.fill();}
function shade(hex,amt){const n=parseInt(hex.slice(1),16);
  let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;
  r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));
  return "#"+((r<<16)|(g<<8)|b).toString(16).padStart(6,"0");}

function drawPerson(x,y,s,npc,t,walking){
  const bob=walking?Math.abs(Math.sin(t*9+x))*2.2*s:Math.sin(t*2+x)*0.7*s;
  ctx.fillStyle="rgba(16,35,61,.25)";ctx.beginPath();
  ctx.ellipse(x,y,11*s,4*s,0,0,Math.PI*2);ctx.fill();
  const legSwing=walking?Math.sin(t*9+x)*4*s:0;
  ctx.fillStyle="#33475e";
  rr(x-6*s,y-13*s,5*s,13*s,2*s,"#33475e");rr(x+1.5*s,y-13*s,5*s,13*s,2*s,"#2a3c50");
  if(walking){ctx.fillStyle="#222";ctx.beginPath();ctx.ellipse(x-3.5*s+legSwing,y-1*s,3.4*s,1.8*s,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(x+4*s-legSwing,y-1*s,3.4*s,1.8*s,0,0,Math.PI*2);ctx.fill();}
  rr(x-8.5*s,y-30*s-bob,17*s,19*s,5*s,npc.shirt);                       // tronco
  rr(x-12*s,y-29*s-bob,4.5*s,14*s,2*s,shade(npc.shirt.startsWith("#")?npc.shirt:"#888888",-18)); // braços
  rr(x+7.5*s,y-29*s-bob,4.5*s,14*s,2*s,shade(npc.shirt.startsWith("#")?npc.shirt:"#888888",-18));
  ctx.fillStyle=npc.skin;ctx.beginPath();ctx.arc(x,y-38*s-bob,8.5*s,0,Math.PI*2);ctx.fill(); // cabeça
  ctx.fillStyle=npc.hair;ctx.beginPath();ctx.arc(x,y-40.5*s-bob,8.7*s,Math.PI*0.95,Math.PI*2.05);ctx.fill();
  rr(x-8.7*s,y-42*s-bob,17.4*s,5*s,2.5*s,npc.hair);
  ctx.fillStyle="#222";
  ctx.beginPath();ctx.arc(x-3*s,y-37*s-bob,1.1*s,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(x+3*s,y-37*s-bob,1.1*s,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#8a5a3b";ctx.lineWidth=1.2*s;ctx.beginPath();
  ctx.arc(x,y-34.5*s-bob,3*s,0.15*Math.PI,0.85*Math.PI);ctx.stroke();
}
function label(x,y,text,bg,fg,size){
  ctx.font="700 "+(size||12)+"px system-ui,sans-serif";
  const w=ctx.measureText(text).width+14;
  x=Math.max(w/2+4,Math.min(W-w/2-4,x));
  rr(x-w/2,y-11,w,22,11,bg||"rgba(16,35,61,.88)");
  ctx.fillStyle=fg||"#fff";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillText(text,x,y+0.5);
}
function marker(x,y,got,t){
  const bobY=y+Math.sin(t*3.2+x)*2.5;
  ctx.beginPath();ctx.arc(x,bobY,11,0,Math.PI*2);
  ctx.fillStyle=got?"#4c7a52":"#e8c766";ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle="#fff";ctx.stroke();
  ctx.fillStyle=got?"#fff":"#3a2c05";ctx.font="800 14px system-ui,sans-serif";
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(got?"✓":"!",x,bobY+0.5);
}

/* prédio inteiro */
function drawBuilding(t){
  hits=[];
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#cfe0ec");g.addColorStop(0.7,"#b9c9d6");g.addColorStop(1,"#a7bfae");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // nuvens e sol discreto
  ctx.fillStyle="rgba(255,255,255,.75)";
  [[W*0.14,54,34],[W*0.2,46,24],[W*0.86,70,28],[W*0.92,60,20]].forEach(c=>{
    ctx.beginPath();ctx.ellipse(c[0],c[1],c[2],c[2]*0.42,0,0,Math.PI*2);ctx.fill();});
  const mobile=W<640;
  const bw=Math.min(W*(mobile?0.80:0.52),540);
  const cx=mobile?W/2:W*0.60;
  const depth=bw*0.20, dx=depth*0.72, dy=depth*0.42;
  const topY=64, groundY=H-(mobile?96:44);
  const fh=Math.max(38,(groundY-topY-dy)/7);
  const x0=cx-bw/2;
  // praça / chão
  poly([[cx-bw*0.78,groundY+6],[cx,groundY+34],[cx+bw*0.85,groundY+6],[cx+dx,groundY-16]],"#93ad97");
  // andares de cima (7º) para baixo (1º)
  for(let f=6;f>=0;f--){
    const fl=FLOORS[f];
    const yTop=topY+dy+(6-f)*fh, yBot=yTop+fh;
    // face lateral
    poly([[x0+bw,yTop],[x0+bw+dx,yTop-dy],[x0+bw+dx,yBot-dy],[x0+bw,yBot]],shade(fl.dark,-8));
    // face frontal
    ctx.fillStyle=fl.color;ctx.fillRect(x0,yTop,bw,fh);
    ctx.fillStyle="rgba(255,255,255,.10)";ctx.fillRect(x0,yTop,bw,5);
    ctx.strokeStyle="rgba(16,35,61,.35)";ctx.lineWidth=1.5;ctx.strokeRect(x0,yTop,bw,fh);
    // janelas
    const cols=Math.max(4,Math.floor(bw/86)), ww=Math.min(52,(bw-150)/cols-10);
    for(let cI=0;cI<cols;cI++){
      const wx=x0+118+cI*((bw-132)/cols);
      rr(wx,yTop+fh*0.22,ww,fh*0.52,4,"#dcebf5");
      ctx.strokeStyle="rgba(16,35,61,.4)";ctx.lineWidth=1;ctx.strokeRect(wx,yTop+fh*0.22,ww,fh*0.52);
      // bonequinho na janela
      const npc=fl.npcs[cI%3];
      if(fh>46)drawPerson(wx+ww/2,yTop+fh*0.74,Math.min(0.62,fh/95),npc,t,false);
    }
    // placa do andar
    rr(x0+10,yTop+fh/2-15,100,30,8,"#10233d");
    ctx.fillStyle="#e8c766";ctx.font="800 12.5px system-ui,sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText((f+1)+"º · "+fl.name,x0+60,yTop+fh/2+0.5);
    // progresso
    const list=chOfFloor(f);
    list.forEach((x,k)=>{
      ctx.beginPath();ctx.arc(x0+bw-64+k*19,yTop+fh/2,7,0,Math.PI*2);
      ctx.fillStyle=isDone(x.i)?"#4c7a52":"rgba(255,255,255,.55)";ctx.fill();
      ctx.lineWidth=1.6;ctx.strokeStyle="#fff";ctx.stroke();
      if(isDone(x.i)){ctx.fillStyle="#fff";ctx.font="800 9px system-ui";ctx.fillText("✓",x0+bw-64+k*19,yTop+fh/2+0.5);}
    });
    if(floorDone(f)){ctx.font="19px system-ui";ctx.fillText(fl.badgeIcon,x0+bw+dx/2,yTop+fh/2-dy/2);}
    hits.push({x:x0,y:yTop,w:bw+dx,h:fh,act:()=>enterFloor(f)});
  }
  // telhado + letreiro
  const ry=topY+dy;
  poly([[x0,ry],[x0+dx,ry-dy],[x0+bw+dx,ry-dy],[x0+bw,ry]],"#33597a","rgba(16,35,61,.4)");
  rr(cx-96,ry-dy-40,192,34,9,"#10233d");
  ctx.fillStyle="#e8c766";ctx.font="800 19px system-ui,sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillText("D E C O D E",cx,ry-dy-22);
  // árvores e entrada
  [[cx-bw*0.66,groundY+4],[cx+bw*0.72,groundY+2]].forEach(p=>{
    ctx.fillStyle="#6b4a2f";ctx.fillRect(p[0]-3,p[1]-22,6,22);
    ctx.fillStyle="#55755a";ctx.beginPath();ctx.arc(p[0],p[1]-34,19,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#648a6a";ctx.beginPath();ctx.arc(p[0]-11,p[1]-24,12,0,Math.PI*2);ctx.fill();});
  poly([[cx-30,groundY+2],[cx,groundY+16],[cx+30,groundY+2],[cx,groundY-8]],"#10233d");
  ctx.fillStyle="#e8c766";ctx.font="800 10px system-ui";ctx.fillText("ENTRADA",cx,groundY+5);
}

/* sala do andar */
const NPC_SPOTS=[[0.24,0.30],[0.50,0.19],[0.76,0.32]];
const OBJ_SPOTS=[[0.15,0.64],[0.50,0.74],[0.85,0.64]];
let npcAnim=FLOORS.map((fl,f)=>fl.npcs.map((n,k)=>({
  u:NPC_SPOTS[k][0],v:NPC_SPOTS[k][1],tu:NPC_SPOTS[k][0],tv:NPC_SPOTS[k][1],wait:k*2+1,walking:false})));
function drawRoom(t,dt){
  hits=[];
  const fl=FLOORS[curFloor], c=CHALLENGES[curCh];
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,shade(fl.color,52));g.addColorStop(1,shade(fl.color,10));
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const panelH=$("room-panel").offsetHeight||190;
  const availH=Math.max(240,H-panelH-16);
  const wallH=Math.min(140,availH*0.30);
  const rw=Math.min(W*0.96,880);
  const rh=Math.min(rw*0.46,availH-wallH-26);
  const cx=W/2, cy=wallH+rh/2+16;
  const P=(u,v)=>[cx+(u-v)*rw/2, cy+(u+v-1)*rh/2];
  const top=P(0,0),right=P(1,0),bot=P(1,1),left=P(0,1);
  // paredes
  poly([left,top,[top[0],top[1]-wallH],[left[0],left[1]-wallH]],shade(fl.floor,14));
  poly([top,right,[right[0],right[1]-wallH],[top[0],top[1]-wallH]],shade(fl.floor,-6));
  // faixa do andar + placa
  poly([[left[0],left[1]-wallH+16],[top[0],top[1]-wallH+16],[top[0],top[1]-wallH+30],[left[0],left[1]-wallH+30]],fl.color);
  poly([[top[0],top[1]-wallH+16],[right[0],right[1]-wallH+16],[right[0],right[1]-wallH+30],[top[0],top[1]-wallH+30]],fl.dark);
  label(top[0],top[1]-wallH+23,(curFloor+1)+"º ANDAR · "+fl.name.toUpperCase(),"#10233d","#e8c766",13);
  // quadro na parede direita
  const bq=P(0.78,0.04);
  if(W>=640){
  rr(bq[0]-52,bq[1]-wallH+44,104,58,6,"#fffaf0");
  ctx.strokeStyle=fl.dark;ctx.lineWidth=3;ctx.strokeRect(bq[0]-52,bq[1]-wallH+44,104,58);
  ctx.fillStyle=fl.dark;ctx.font="700 10.5px system-ui";ctx.textAlign="center";
  ctx.fillText("DESAFIO",bq[0],bq[1]-wallH+60);
  ctx.fillStyle="#5b6b7d";ctx.font="600 9.5px system-ui";
  wrapText(c.title,bq[0],bq[1]-wallH+76,96,12);
  }
  // piso xadrez suave
  const N=8;
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    poly([P(i/N,j/N),P((i+1)/N,j/N),P((i+1)/N,(j+1)/N),P(i/N,(j+1)/N)],
      (i+j)%2?fl.floor:shade(fl.floor,10));
  }
  poly([top,right,bot,left],null,"rgba(16,35,61,.35)");
  // tapete central
  poly([P(0.34,0.42),P(0.66,0.42),P(0.66,0.74),P(0.34,0.74)],shade(fl.color,26));
  // mesas com monitor
  NPC_SPOTS.forEach((s,k)=>{
    const [x,y]=P(s[0],s[1]+0.10), dw=Math.min(96,rw*0.15);
    poly([[x-dw/2,y],[x,y-dw*0.22],[x+dw/2,y],[x,y+dw*0.22]],"#a98a68");
    poly([[x-dw/2,y],[x,y+dw*0.22],[x,y+dw*0.22+13],[x-dw/2,y+13]],"#85664a");
    poly([[x+dw/2,y],[x,y+dw*0.22],[x,y+dw*0.22+13],[x+dw/2,y+13]],"#96755a");
    rr(x-17,y-dw*0.22-26,34,23,3,"#10233d");
    rr(x-14,y-dw*0.22-23,28,17,2,k===c.presenter?"#ffe9a8":"#dcebf5");
  });
  // planta
  const [px,py]=P(0.08,0.16);
  rr(px-11,py-14,22,18,4,"#b06a45");
  ctx.fillStyle="#55755a";
  [[0,-30,15],[-12,-20,10],[12,-20,10]].forEach(o=>{ctx.beginPath();ctx.arc(px+o[0],py+o[1],o[2],0,Math.PI*2);ctx.fill();});
  // objetos investigáveis
  const got=cluesOf(curCh), done=isDone(curCh);
  OBJ_SPOTS.forEach((s,k)=>{
    const [x,y]=P(s[0],s[1]);
    drawObject(x,y,k,fl);
    label(x,y+26,c.objects[k],"rgba(255,250,240,.94)","#16283f",11.5);
    if(!done||got[3+k])marker(x+30,y-44,got[3+k],t);
    hits.push({x:x,y:y-14,r:42,act:()=>collectClue(3+k)});
  });
  // NPCs andando
  const scale=Math.max(0.85,Math.min(1.25,rw/640));
  const drawOrder=fl.npcs.map((npc,k)=>({npc,k,a:npcAnim[curFloor][k]}))
    .sort((a,b)=>(a.a.u+a.a.v)-(b.a.u+b.a.v));
  drawOrder.forEach(({npc,k,a})=>{
    a.wait-=dt;
    if(a.wait<=0&&!a.walking){
      a.tu=Math.max(0.14,Math.min(0.86,NPC_SPOTS[k][0]+(Math.random()-0.5)*0.15));
      a.tv=Math.max(0.14,Math.min(0.55,NPC_SPOTS[k][1]+(Math.random()-0.5)*0.14));
      a.walking=true;
    }
    if(a.walking){
      const du=a.tu-a.u,dv=a.tv-a.v,d=Math.hypot(du,dv),step=dt*0.055;
      if(d<step){a.u=a.tu;a.v=a.tv;a.walking=false;a.wait=2.5+Math.random()*4;}
      else{a.u+=du/d*step;a.v+=dv/d*step;}
    }
    const [x,y]=P(a.u,a.v);
    drawPerson(x,y,scale,npc,t,a.walking);
    label(x,y-56*scale,(k===c.presenter?"⭐ ":"")+npc.name,"rgba(16,35,61,.88)","#fff",12);
    if(!done||got[k])marker(x+26*scale,y-66*scale,got[k],t);
    hits.push({x:x,y:y-26*scale,r:44,act:()=>collectClue(k)});
  });
}
function drawObject(x,y,k,fl){
  ctx.fillStyle="rgba(16,35,61,.22)";ctx.beginPath();ctx.ellipse(x,y+8,30,8,0,0,Math.PI*2);ctx.fill();
  if(k===0){ // mesa com computador / celular
    rr(x-30,y-8,60,12,3,"#85664a");rr(x-26,y+4,6,14,2,"#6e543c");rr(x+20,y+4,6,14,2,"#6e543c");
    rr(x-19,y-38,38,27,4,"#10233d");rr(x-16,y-35,32,21,2,"#dcebf5");
    ctx.fillStyle=fl.color;ctx.fillRect(x-16,y-35,32,6);
    ctx.fillStyle="#5b6b7d";[0,1,2].forEach(i=>ctx.fillRect(x-13,y-25+i*5,20-i*4,2.4));
  }else if(k===1){ // quadro / pilha de papéis
    rr(x-28,y-46,56,50,5,"#fffaf0");ctx.strokeStyle=fl.dark;ctx.lineWidth=3;ctx.strokeRect(x-28,y-46,56,50);
    ctx.fillStyle="#c9b896";[0,1,2,3].forEach(i=>ctx.fillRect(x-20,y-36+i*10,40-(i%2)*12,4));
    ctx.fillStyle=fl.color;ctx.beginPath();ctx.arc(x+18,y-38,5,0,Math.PI*2);ctx.fill();
  }else{ // caixa / prateleira
    poly([[x-28,y-16],[x,y-30],[x+28,y-16],[x,y-2]],"#c9a876");
    poly([[x-28,y-16],[x,y-2],[x,y+16],[x-28,y+2]],"#a98a68");
    poly([[x+28,y-16],[x,y-2],[x,y+16],[x+28,y+2]],"#96755a");
    ctx.strokeStyle="rgba(90,64,40,.6)";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(x,y-30);ctx.lineTo(x,y+16);ctx.stroke();
  }
}
function wrapText(text,x,y,maxW,lh){
  const words=text.split(" ");let line="",yy=y;
  words.forEach(w=>{const test=line?line+" "+w:w;
    if(ctx.measureText(test).width>maxW&&line){ctx.fillText(line,x,yy);line=w;yy+=lh;}
    else line=test;});
  if(line)ctx.fillText(line,x,yy);
}

canvas.addEventListener("pointerdown",e=>{
  const r=canvas.getBoundingClientRect();
  const mx=e.clientX-r.left,my=e.clientY-r.top;
  let best=null,bestD=1e9;
  for(const h of hits){
    if(h.r){const d=Math.hypot(mx-h.x,my-h.y);if(d<=h.r&&d<bestD){best=h;bestD=d;}}
    else if(mx>=h.x&&mx<=h.x+h.w&&my>=h.y&&my<=h.y+h.h){best=h;bestD=0;}
  }
  if(best)best.act();
});

let lastT=performance.now(), firstFrame=false;
function loop(now){
  const dt=Math.min(0.05,(now-lastT)/1000);lastT=now;
  const t=now/1000;
  if(W>0){
    if(view==="room")drawRoom(t,dt);else drawBuilding(t);
  }
  if(!firstFrame){firstFrame=true;window.__dacReady=true;
    const b=$("boot");if(b)b.hidden=true;}
  requestAnimationFrame(loop);
}
renderHUD();selectChallenge(0);showView("splash");resize();
requestAnimationFrame(loop);
window.addEventListener("load",resize);
setTimeout(resize,300);

// gancho de teste (prova automatizada joga pela interface de verdade)
window.__dac={get view(){return view;},get curCh(){return curCh;},get curFloor(){return curFloor;},
  hits:()=>hits.map(h=>({x:h.x+(h.w?h.w/2:0),y:h.y+(h.h?h.h/2:0)})),
  state:()=>({done:doneCount(),score:totalScore(),badges:badgeCount(),clues:clueCount(curCh)})};
})();
