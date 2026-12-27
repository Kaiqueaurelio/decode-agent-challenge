// Decode Agent Challenge — mundo 3D isométrico (Three.js, MIT).
// Personagens nossos (Ella Office). Sem WebGL, o Canvas 2D do game.js assume.
import * as THREE from "./vendor/three.module.min.js";

const G = window.__dacScene;
const forceCanvas = /[?&]canvas=1/.test(location.search);
let renderer = null;
try {
  if (forceCanvas) throw new Error("fallback forçado");
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("scene3d"), antialias: true, alpha: true });
  if (!renderer.getContext()) throw new Error("sem WebGL");
} catch (e) {
  document.body.classList.add("fallback-2d");
  window.__world3d = { active: false, fallback: true };
}
if (renderer) init();

function init() {
  const canvas3d = document.getElementById("scene3d");
  document.getElementById("scene").hidden = true;
  canvas3d.hidden = false;
  renderer.setPixelRatio(Math.min(innerWidth <= 640 ? 1.35 : 1.6, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // sombra sob demanda (performance no iPhone)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const SKY = new THREE.Color(0xbfe3f7);
  const ROOM_BG = ["#bfe8e2", "#f6d9c8", "#cdeeda", "#f6d3dd", "#cfe2f6", "#fbe0c3", "#e4d9f6"]
    .map(c => new THREE.Color(c));
  scene.background = SKY;
  scene.fog = new THREE.Fog(0xcfeaf8, 78, 165);
  const camera = new THREE.OrthographicCamera(-20, 20, 12.5, -12.5, 0.1, 220);
  const camTarget = new THREE.Vector3(0, 8, 0);
  const camGoal = { target: new THREE.Vector3(0, 8, 0), halfH: 13 };

  scene.add(new THREE.HemisphereLight(0xeaf7ff, 0x8fce8f, 1.05));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.0);
  sun.position.set(22, 34, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -14;
  sun.shadow.camera.far = 90; sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));

  // ---------- materiais / texturas por código ----------
  const matCache = new Map();
  const mat = (color, rough = 0.85) => {
    const k = color + "|" + rough;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color }));
    return matCache.get(k);
  };
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const floorTex = (base, type) => canvasTex(256, 256, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, 256, 256);
    if (type === "madeira") {
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? "rgba(140,95,50,.13)" : "rgba(255,240,210,.13)";
        c.fillRect(0, i * 43, 256, 43);
        c.fillStyle = "rgba(110,72,36,.55)"; c.fillRect(0, i * 43, 256, 2.5);
        c.fillRect(((i * 97) % 200) + 20, i * 43, 2.5, 43);
      }
    } else if (type === "azulejo") {
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        if ((i + j) % 2) { c.fillStyle = "rgba(255,255,255,.38)"; c.fillRect(i * 43, j * 43, 43, 43); }
        c.strokeStyle = "rgba(90,110,130,.35)"; c.strokeRect(i * 43, j * 43, 43, 43);
      }
    } else {
      for (let i = 0; i < 900; i++) {
        c.fillStyle = i % 3 ? "rgba(60,50,90,.15)" : "rgba(255,255,255,.16)";
        c.fillRect((i * 53) % 256, (i * 29) % 256, 2.4, 2.4);
      }
    }
  });
  const checkerTex = (tint) => canvasTex(256, 256, (c) => {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      c.fillStyle = (i + j) % 2 ? tint : "#f4f8f7";
      c.fillRect(i * 43, j * 43, 43, 43);
    }
  });
  const screenTex = (accent) => canvasTex(256, 160, (c) => {
    c.fillStyle = "#16324a"; c.fillRect(0, 0, 256, 160);
    c.fillStyle = "#e8c766"; c.fillRect(16, 14, 90, 10);
    const cols = [accent, "#e8c766", "#7be0ae", "#9fd0ff", "#ff9d9d"];
    for (let i = 0; i < 5; i++) { c.fillStyle = cols[i]; const h = 34 + ((i * 37) % 62); c.fillRect(24 + i * 44, 138 - h, 28, h); }
    c.strokeStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.moveTo(16, 138); c.lineTo(240, 138); c.stroke();
  });
  const boardTex = (accent, name) => canvasTex(256, 170, (c) => {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, 256, 170);
    c.strokeStyle = accent; c.lineWidth = 10; c.strokeRect(5, 5, 246, 160);
    c.fillStyle = "#10233d"; c.font = "800 30px 'Baloo 2',sans-serif";
    c.fillText(name.toUpperCase(), 20, 48);
    c.fillStyle = "#9db4c6";
    c.fillRect(20, 72, 180, 11); c.fillRect(20, 98, 140, 11); c.fillRect(20, 124, 165, 11);
    c.fillStyle = accent; c.beginPath(); c.arc(218, 122, 24, 0, 7); c.fill();
    c.fillStyle = "#fff"; c.font = "800 19px 'Baloo 2',sans-serif"; c.textAlign = "center"; c.fillText("DAC", 218, 131);
  });
  function textSprite(text, { size = 44, fg = "#10233d", bg = "rgba(255,255,255,.95)", pad = 16 } = {}) {
    const c = document.createElement("canvas"); const ctx = c.getContext("2d");
    ctx.font = `800 ${size}px 'Baloo 2',sans-serif`;
    c.width = Math.ceil(ctx.measureText(text).width) + pad * 2; c.height = size + pad * 1.5;
    const x = c.getContext("2d");
    x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, c.width, c.height, c.height / 2); x.fill();
    x.font = `800 ${size}px 'Baloo 2',sans-serif`; x.fillStyle = fg;
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, c.width / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    sp.scale.set(c.width / 110, c.height / 110, 1); sp.renderOrder = 20;
    return sp;
  }
  function balloonSprite(symbol, bg, fg) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = bg; x.beginPath(); x.arc(58, 54, 44, 0, 7); x.fill();
    x.beginPath(); x.moveTo(38, 88); x.lineTo(26, 116); x.lineTo(58, 94); x.closePath(); x.fill();
    x.strokeStyle = "rgba(16,35,61,.18)"; x.lineWidth = 4; x.beginPath(); x.arc(58, 54, 42, 0, 7); x.stroke();
    x.fillStyle = fg; x.font = "800 62px 'Baloo 2',sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(symbol, 58, 58);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    sp.scale.set(0.85, 0.85, 1); sp.renderOrder = 21;
    return sp;
  }
  // Janela com skyline desenhado por código (sem assets de terceiros).
  const skylineTex = (seed = 0) => canvasTex(256, 192, (c) => {
    c.fillStyle = "#cfeaf8"; c.fillRect(0, 0, 256, 192);
    c.fillStyle = "#fff3b0"; c.beginPath(); c.arc(208 - seed * 40, 38, 20, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,.9)";
    for (const [x, y] of [[46, 36], [128, 26], [180, 58]]) {
      c.beginPath(); c.ellipse(x, y, 30, 10, 0, 0, 7); c.fill();
      c.beginPath(); c.ellipse(x + 18, y + 3, 22, 8, 0, 0, 7); c.fill();
    }
    const cols = ["#9db8cc", "#b7c9d9", "#8aa6bd", "#c3d2de"];
    let x = -6;
    for (let i = 0; x < 256; i++) {
      const w = 30 + ((i * 37 + seed * 19) % 26), h = 62 + ((i * 53 + seed * 29) % 78);
      c.fillStyle = cols[(i + seed) % 4]; c.fillRect(x, 192 - h, w, h);
      c.fillStyle = "rgba(255,243,176,.95)";
      for (let wy = 192 - h + 10; wy < 180; wy += 17)
        for (let wx = x + 6; wx < x + w - 8; wx += 13)
          if ((wx + wy + i) % 3) c.fillRect(wx, wy, 7, 9);
      x += w + 5;
    }
    c.fillStyle = "#7cc47f"; c.fillRect(0, 182, 256, 10);
  });
  // Marcador de pista: círculo azul com lupa branca desenhada (zero emoji).
  function magnifierSprite() {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#2e7fd9"; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill();
    x.strokeStyle = "#ffffff"; x.lineWidth = 7;
    x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke();
    x.lineWidth = 11; x.lineCap = "round";
    x.beginPath(); x.arc(56, 54, 25, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(74, 73); x.lineTo(96, 96); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    sp.scale.set(0.42, 0.42, 1); sp.renderOrder = 22;
    return sp;
  }
  const box = (w, h, d, color, x = 0, y = 0, z = 0, rough) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === "string" ? mat(color, rough) : color);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const cyl = (rt, rb, h, color, x = 0, y = 0, z = 0, seg = 18) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const sph = (r, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), mat(color));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // ---------- cabeçudo 3D (mesmo visual do retrato) ----------
  function character3D(ch, scale = 1) {
    const g = new THREE.Group();
    const skin = ch.skin, hair = ch.hair;
    // pernas + tênis
    for (const s of [-1, 1]) {
      g.add(box(0.17, 0.52, 0.19, ch.bottom, s * 0.13, 0.30, 0));
      g.add(box(0.19, 0.11, 0.32, ch.shoes, s * 0.13, 0.055, 0.05));
    }
    // tronco
    const torsoW = ch.topStyle === "regata" ? 0.46 : 0.56;
    g.add(box(torsoW, 0.62, 0.34, ch.top, 0, 0.87, 0));
    if (ch.topStyle === "polo") g.add(box(0.30, 0.12, 0.05, "#3d3d3d", 0, 1.16, 0.17));
    // braços
    g.userData.arms = [];
    for (const s of [-1, 1]) {
      const arm = box(0.15, 0.52, 0.17, ch.topStyle === "regata" ? skin : ch.top, s * (torsoW / 2 + 0.10), 0.88, 0);
      arm.rotation.z = s * 0.10; arm.geometry.translate(0, -0.2, 0); arm.position.y = 1.08;
      g.add(arm); g.userData.arms.push(arm);
      g.add(sph(0.085, skin, s * (torsoW / 2 + 0.15), 0.60, 0));
    }
    // cabelo longo atrás
    if (ch.hairStyle === "longo" || ch.hairStyle === "trancas")
      g.add(box(0.48, 0.80, 0.14, hair, 0, 1.22, -0.19));
    // cabeça ~1/3 do corpo
    const head = sph(0.27, skin, 0, 1.47, 0); head.scale.set(0.94, 1.05, 0.92); g.add(head);
    if (ch.hairStyle === "curto" || ch.hairStyle === "longo" || ch.hairStyle === "trancas") {
      const cap = sph(0.283, hair, 0, 1.545, -0.025); cap.scale.set(0.97, 0.82, 0.95); g.add(cap);
      const face = sph(0.258, skin, 0, 1.43, 0.055); face.scale.set(0.90, 0.98, 0.88); g.add(face);
    }
    if (ch.hairStyle === "raspado") {
      const cap = sph(0.275, hair, 0, 1.53, -0.015); cap.scale.set(0.96, 0.78, 0.94); g.add(cap);
      const face = sph(0.258, skin, 0, 1.42, 0.055); face.scale.set(0.90, 0.98, 0.88); g.add(face);
    }
    if (ch.hairStyle === "cacheado") {
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        g.add(sph(0.115, hair, -Math.cos(a) * 0.21, 1.585 + Math.sin(a) * 0.15, -0.015 + (i % 2) * 0.08));
      }
      g.add(sph(0.12, hair, 0, 1.73, 0));
    }
    if (ch.hairStyle === "trancas")
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
        g.add(sph(0.07, hair, s * 0.27, 1.30 - i * 0.18, 0.05));
    if (ch.beard) {
      const b = sph(0.23, hair, 0, 1.26, 0.10); b.scale.set(0.92, 0.72, 0.72); g.add(b);
      const mouth = sph(0.12, skin, 0, 1.33, 0.20); mouth.scale.set(1, 0.62, 0.6); g.add(mouth);
    }
    for (const s of [-1, 1]) {
      g.add(sph(0.030, "#2b2b2b", s * 0.10, 1.50, 0.245));
      const cheek = sph(0.042, "#e88a8a", s * 0.17, 1.40, 0.21); cheek.scale.z = 0.4; g.add(cheek);
    }
    if (ch.glasses) {
      const gm = mat("#1d2b3a", 0.4);
      for (const s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 8, 24), gm);
        ring.position.set(s * 0.105, 1.51, 0.26); g.add(ring);
      }
      g.add(box(0.08, 0.025, 0.025, "#1d2b3a", 0, 1.53, 0.26));
    }
    g.scale.setScalar(scale);
    return g;
  }

  // ---------- mobiliário ----------
  function desk3D(accent, s = 1) {
    const g = new THREE.Group();
    g.add(box(1.7, 0.09, 0.8, "#e8dcc8", 0, 0.72, 0));
    for (const [x, z] of [[-0.78, -0.32], [0.78, -0.32], [-0.78, 0.32], [0.78, 0.32]])
      g.add(box(0.07, 0.7, 0.07, "#a98f68", x, 0.35, z));
    const mon = box(0.78, 0.5, 0.05, "#22344a", -0.25, 1.12, -0.18); g.add(mon);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42),
      new THREE.MeshBasicMaterial({ map: screenTex(accent) }));
    scr.position.set(-0.25, 1.12, -0.15); g.add(scr);
    g.add(box(0.08, 0.22, 0.08, "#22344a", -0.25, 0.85, -0.18));
    g.add(box(0.55, 0.04, 0.2, "#3a4a5a", -0.2, 0.78, 0.12));
    // cadeira
    g.add(box(0.52, 0.09, 0.5, accent, 0.45, 0.48, 0.55));
    g.add(box(0.52, 0.62, 0.09, accent, 0.45, 0.85, 0.80));
    g.add(cyl(0.04, 0.04, 0.46, "#5b6b7a", 0.45, 0.23, 0.55));
    g.scale.setScalar(s);
    return g;
  }
  function plant3D(s = 1) {
    const g = new THREE.Group();
    g.add(cyl(0.20, 0.15, 0.34, "#b56545", 0, 0.17, 0));
    g.add(cyl(0.035, 0.045, 0.4, "#6f5439", 0, 0.5, 0));
    g.add(sph(0.34, "#3d9970", 0, 0.92, 0));
    g.add(sph(0.24, "#57b585", -0.22, 0.74, 0.1));
    g.add(sph(0.24, "#2c7a57", 0.22, 0.76, -0.08));
    g.scale.setScalar(s);
    return g;
  }
  function shelf3D(s = 1) {
    const g = new THREE.Group();
    g.add(box(1.5, 2.0, 0.36, "#8a6a48", 0, 1.0, 0));
    const cols = ["#c65d5d", "#4a7fa5", "#e8c766", "#7a9e7e", "#8d7ba8", "#c08552"];
    for (let shelf = 0; shelf < 3; shelf++) {
      g.add(box(1.42, 0.06, 0.4, "#6f5439", 0, 0.42 + shelf * 0.58, 0.02));
      for (let i = 0; i < 8; i++)
        g.add(box(0.13, 0.4 + ((i * 7 + shelf) % 3) * 0.05, 0.26, cols[(i + shelf * 2) % 6],
          -0.6 + i * 0.17, 0.66 + shelf * 0.58, 0.04));
    }
    g.scale.setScalar(s);
    return g;
  }
  function sofa3D(accent, s = 1) {
    const g = new THREE.Group();
    g.add(box(1.9, 0.55, 0.85, accent, 0, 0.42, 0));
    g.add(box(1.9, 0.75, 0.24, accent, 0, 0.85, -0.34));
    g.add(box(0.28, 0.62, 0.85, accent, -0.95, 0.62, 0));
    g.add(box(0.28, 0.62, 0.85, accent, 0.95, 0.62, 0));
    g.add(box(0.8, 0.16, 0.7, "#ffffff", -0.45, 0.72, 0.04));
    g.add(box(0.8, 0.16, 0.7, "#fdf6dd", 0.45, 0.72, 0.04));
    g.scale.setScalar(s);
    return g;
  }
  function tree3D(s = 1) {
    const g = new THREE.Group();
    g.add(cyl(0.09, 0.13, 0.8, "#7a5230", 0, 0.4, 0));
    g.add(sph(0.62, "#3d9970", 0, 1.35, 0));
    g.add(sph(0.44, "#57b585", -0.4, 1.05, 0.15));
    g.add(sph(0.44, "#2c7a57", 0.4, 1.08, -0.12));
    g.scale.setScalar(s);
    return g;
  }


  // Funde meshes estáticos por material (menos draw calls, iPhone agradece).
  function mergeStatic(root) {
    root.updateMatrixWorld(true);
    const buckets = new Map(), remove = [];
    const walk = (obj, dynamic) => {
      const dyn = dynamic || obj.userData.dynamic;
      if (!dyn && obj.isMesh && obj.material && !obj.material.transparent && obj.geometry.attributes.uv) {
        const key = obj.material.uuid + "|" + (obj.castShadow ? 1 : 0) + (obj.receiveShadow ? 1 : 0);
        if (!buckets.has(key)) buckets.set(key, { material: obj.material, cast: obj.castShadow, recv: obj.receiveShadow, geos: [] });
        const g = obj.geometry.clone().applyMatrix4(obj.matrixWorld);
        buckets.get(key).geos.push(g);
        remove.push(obj);
      }
      [...obj.children].forEach(c => walk(c, dyn));
    };
    walk(root, false);
    remove.forEach(o => o.parent && o.parent.remove(o));
    for (const b of buckets.values()) {
      if (b.geos.length < 2) { // devolve como mesh único fundido mesmo assim
      }
      let vCount = 0, iCount = 0;
      for (const g of b.geos) { vCount += g.attributes.position.count; iCount += g.index.count; }
      const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
      const idx = new (vCount > 65535 ? Uint32Array : Uint16Array)(iCount);
      let vo = 0, io = 0;
      for (const g of b.geos) {
        pos.set(g.attributes.position.array, vo * 3);
        nor.set(g.attributes.normal.array, vo * 3);
        uv.set(g.attributes.uv.array, vo * 2);
        const gi = g.index.array;
        for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
        vo += g.attributes.position.count; io += gi.length;
        g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(geo, b.material);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      root.add(mesh);
    }
  }

  // ---------- prédio em corte ----------
  const BW = 10, BD = 7, FH = 2.55;
  const hub = new THREE.Group(); scene.add(hub);
  const floorGlass = [], floorBalloons = [], floorSeals = [], floorProps = [];
  let evolvedGroup, roofGroup;
  const movers = { cars: [], clouds: [], walkers: [] };

  function buildSurroundings() {
    // ILHA flutuando sobre o céu: topo verde, borda de terra marrom, ponta embaixo.
    const islandTop = box(32, 0.4, 22, "#8fd07f", 0, -0.52, 0); islandTop.castShadow = false; hub.add(islandTop);
    const islandSide = box(31.2, 1.0, 21.2, "#8a5a3b", 0, -1.15, 0); islandSide.castShadow = false; hub.add(islandSide);
    const islandTip = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.16, 2.9, 4, 1), mat("#6f4527"));
    islandTip.rotation.y = Math.PI / 4;
    islandTip.scale.set(21.8, 1, 14.7);
    islandTip.position.set(0, -3.05, 0);
    hub.add(islandTip);
    // sombra suave sob a ilha, sobre o céu
    const islandShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40),
      new THREE.MeshBasicMaterial({ color: 0x5b8fc4, transparent: true, opacity: 0.20, depthWrite: false }));
    islandShadow.rotation.x = -Math.PI / 2;
    islandShadow.scale.set(17, 11.5, 1);
    islandShadow.position.set(1.5, -5.9, 1.5);
    hub.add(islandShadow);
    const plaza = box(15, 0.24, 11.5, "#f0e9da", 0, -0.20, 0.6); plaza.castShadow = false; hub.add(plaza);
    // ruas diagonais finas sobre a ilha
    const roadAngle = 0.45;
    const roadDir = new THREE.Vector2(Math.cos(roadAngle), -Math.sin(roadAngle));
    const roadPerp = new THREE.Vector2(Math.sin(roadAngle), Math.cos(roadAngle));
    const roadCenter = new THREE.Vector2(0, 8.6);
    const road = box(22, 0.06, 1.9, "#55606b", roadCenter.x, -0.29, roadCenter.y);
    road.rotation.y = roadAngle; road.castShadow = false; hub.add(road);
    for (let i = -5; i <= 5; i++) {
      const dash = box(1.1, 0.03, 0.16, "#f5d76e",
        roadCenter.x + roadDir.x * i * 2.1, -0.25, roadCenter.y + roadDir.y * i * 2.1);
      dash.rotation.y = roadAngle; dash.castShadow = false; hub.add(dash);
    }
    const road2 = box(15, 0.06, 1.6, "#5d6873", -9.5, -0.29, -3.5);
    road2.rotation.y = -0.62; road2.castShadow = false; hub.add(road2);
    const walk = box(21, 0.08, 0.9, "#e2e8ee",
      roadCenter.x + roadPerp.x * -1.45, -0.27, roadCenter.y + roadPerp.y * -1.45);
    walk.rotation.y = roadAngle; walk.castShadow = false; hub.add(walk);
    // vizinhos pastel ~60% do tamanho anterior, mais afastados
    const winTex = canvasTex(128, 192, (c) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, 128, 192);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
        c.fillStyle = (i + j) % 3 ? "#bfe3f2" : "#ffe9a8";
        c.fillRect(12 + i * 29, 14 + j * 30, 19, 21);
      }
    });
    const neighbors = [
      [-13.8, -5.5, 3.6, 5.4, 3.6, "#eef4f2"], [-13, 4.8, 3, 3.9, 3, "#f6ead9"],
      [12.4, -7.6, 3.9, 6.6, 3.6, "#e8f0f6"], [14.1, -0.5, 3.3, 4.8, 3.3, "#f3e9e2"],
      [-7.5, -9.1, 4.2, 7.2, 3.6, "#eef4f2"], [8.5, -9.2, 3.4, 4.6, 3.2, "#f6e9ee"],
    ];
    for (const [x, z, w, h, d, col] of neighbors) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ color: col, map: winTex }));
      m.position.set(x, h / 2 - 0.32, z); m.castShadow = true; m.receiveShadow = true; hub.add(m);
      hub.add(box(w + 0.24, 0.26, d + 0.24, "#ffffff", x, h - 0.2, z));
    }
    for (const [x, z, sc] of [[-8.8, 5.6, 0.85], [9.2, 5.2, 0.8], [-10.2, 0.5, 0.72], [10.4, -3.6, 0.9], [-6.4, 7.6, 0.66], [7.6, 7.4, 0.7], [14.6, 5.2, 0.8], [-14.4, 7.2, 0.82], [-14.2, -9.2, 0.75], [14.4, -9.4, 0.7]])
      { const tr = tree3D(sc); tr.position.set(x, -0.32, z); hub.add(tr); }
    for (const x of [-8.2, 8.2]) { // postes
      hub.add(cyl(0.05, 0.05, 2.7, "#3a4a5a", x, 1.05, 6.9));
      hub.add(sph(0.14, "#ffe9a8", x, 2.5, 6.9));
    }
    // carros ≈ altura de 1 andar, andando na rua diagonal
    const carCols = ["#c65d5d", "#4a7fa5", "#e8c766", "#7a9e7e"];
    for (let i = 0; i < 4; i++) {
      const car = new THREE.Group();
      car.add(box(2.2, 0.5, 1.05, carCols[i], 0, 0.42, 0));
      car.add(box(1.25, 0.48, 0.95, carCols[i], -0.1, 0.88, 0));
      car.add(box(1.1, 0.36, 0.97, "#cfeaf5", -0.1, 0.9, 0));
      for (const [x, z] of [[-0.75, 0.52], [0.75, 0.52], [-0.75, -0.52], [0.75, -0.52]]) {
        const w = cyl(0.24, 0.24, 0.14, "#222222", x, 0.24, z); w.rotation.x = Math.PI / 2; car.add(w);
      }
      car.scale.setScalar(1.85); // ~2,1 de altura ≈ 1 andar (FH=2,55)
      const lane = i % 2, s0 = -9 + i * 6;
      car.scale.setScalar(0.68); car.userData.dynamic = true; hub.add(car);
      movers.cars.push({ g: car, s: s0, lane: lane ? 0.48 : -0.48,
        v: (lane ? -1 : 1) * (2.6 + i * 0.55), angle: roadAngle, dir: roadDir, perp: roadPerp, center: roadCenter });
    }
    // nuvens achatadas no topo
    for (let i = 0; i < 6; i++) {
      const cl = new THREE.Group();
      const cm = new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.95 });
      for (const [x, y, r] of [[0, 0, 1.7], [1.8, -0.18, 1.25], [-1.8, -0.22, 1.2], [0.6, 0.32, 1.3]]) {
        const sm = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), cm);
        sm.position.set(x, y, 0); sm.scale.y = 0.34; cl.add(sm);
      }
      const cloudPos = [[-20, 15, 5], [-12, 16.5, 0], [-4, 18, -5], [12, 21, -10], [20, 19.5, -6], [-26, 14, 9]];
      cl.position.set(...cloudPos[i % cloudPos.length]);
      cl.userData.dynamic = true; hub.add(cl); movers.clouds.push({ g: cl, v: 0.3 + i * 0.08 });
    }
    for (let i = 0; i < 4; i++) {
      const w = character3D(G.CHARACTERS[i % 6], 0.5);
      w.position.set(-11 + i * 7, -0.08, 6.4);
      w.userData.dynamic = true; hub.add(w); movers.walkers.push({ g: w, v: (i % 2 ? -1 : 1) * 0.75, ph: i * 2 });
    }
  }

  function buildBuilding() {
    buildSurroundings();
    for (let f = 0; f < 7; f++) {
      const fl = G.FLOORS[f], y0 = f * FH;
      const grp = new THREE.Group(); hub.add(grp);
      // laje fina branca, só a borda frontal fina na cor do departamento
      grp.add(box(BW + 0.5, 0.14, BD + 0.5, "#ffffff", 0, y0 - 0.07, 0));
      grp.add(box(BW + 0.5, 0.14, 0.09, fl.color, 0, y0 - 0.07, BD / 2 + 0.26));
      const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD),
        new THREE.MeshLambertMaterial({ map: floorTex(fl.floor, G.FLOOR_TEX[f]) }));
      floorPlane.rotation.x = -Math.PI / 2; floorPlane.position.y = y0 + 0.012;
      floorPlane.receiveShadow = true; grp.add(floorPlane);
      // parede de fundos + lambril + faixa + janelas + quadro
      const back = box(BW, FH, 0.18, fl.floor, 0, y0 + FH / 2, -BD / 2); grp.add(back);
      grp.add(box(BW, FH * 0.30, 0.06, G.shade(fl.floor, 0.8), 0, y0 + FH * 0.15, -BD / 2 + 0.13));
      grp.add(box(BW, 0.20, 0.06, fl.color, 0, y0 + FH - 0.32, -BD / 2 + 0.13));
      for (const wx of [2.2, 3.9]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.45),
          new THREE.MeshBasicMaterial({ color: 0xcfeaf5 }));
        win.position.set(wx, y0 + FH * 0.58, -BD / 2 + 0.11); grp.add(win);
        grp.add(box(1.45, 0.08, 0.05, "#ffffff", wx, y0 + FH * 0.58 + 0.76, -BD / 2 + 0.12));
      }
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.65),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, fl.name) }));
      board.position.set(-3.1, y0 + FH * 0.58, -BD / 2 + 0.11); grp.add(board);
      // parede lateral esquerda
      grp.add(box(0.18, FH, BD, G.shade(fl.floor, 0.82), -BW / 2, y0 + FH / 2, 0));
      grp.add(box(0.06, 0.20, BD, fl.dark, -BW / 2 + 0.13, y0 + FH - 0.32, 0));
      // vidro frontal + lateral direita (evolui com a conclusão)
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xafe0f2, transparent: true, opacity: 0.13, roughness: 0.08,
        metalness: 0.1, depthWrite: false, side: THREE.DoubleSide,
      });
      const glassF = new THREE.Mesh(new THREE.PlaneGeometry(BW, FH), glassMat);
      glassF.position.set(0, y0 + FH / 2, BD / 2); glassF.renderOrder = 5; grp.add(glassF);
      const glassR = new THREE.Mesh(new THREE.PlaneGeometry(BD, FH), glassMat);
      glassR.rotation.y = -Math.PI / 2; glassR.position.set(BW / 2, y0 + FH / 2, 0);
      glassR.renderOrder = 5; grp.add(glassR);
      for (let i = 0; i <= 4; i++)
        grp.add(box(0.07, FH, 0.07, "#eaf4f8", -BW / 2 + i * BW / 4, y0 + FH / 2, BD / 2));
      floorGlass.push(glassMat);
      // mobiliário + equipe dentro do andar
      const items = [];
      const shelf = shelf3D(0.78); shelf.position.set(-4.1, y0, -2.6); items.push(shelf);
      const d1 = desk3D(fl.color, 0.82); d1.position.set(0.4, y0, -1.5); items.push(d1);
      const d2 = desk3D(fl.color, 0.82); d2.position.set(3.4, y0, -0.7); d2.rotation.y = -0.5; items.push(d2);
      const sofa = sofa3D(fl.color, 0.8); sofa.position.set(-3.4, y0, 1.9); sofa.rotation.y = 0.35; items.push(sofa);
      const pl = plant3D(0.95); pl.position.set(4.35, y0, 2.5); items.push(pl);
      const rug = cyl(1.5, 1.5, 0.035, G.shade(fl.color, 1.3), 0.8, y0 + 0.03, 1.3, 28);
      rug.castShadow = false; items.push(rug);
      items.forEach(i => grp.add(i));
      // equipe dentro do andar (menor; NENHUM balão "!" no hub/inicial)
      for (let i = 0; i < 3; i++) {
        const ch = character3D(G.npcCharacter(f, i), 0.62);
        ch.position.set(-2.1 + i * 2.4, y0, 1.7 + ((i + f) % 2) * 0.8);
        ch.rotation.y = 0.5 - i * 0.35;
        grp.add(ch);
      }
      floorBalloons[f] = [];
      const seal = balloonSprite("✓", "#3d9970", "#ffffff");
      seal.position.set(BW / 2 - 0.5, y0 + FH - 0.5, BD / 2 + 0.22);
      seal.scale.set(0.46, 0.46, 1); seal.visible = false; grp.add(seal);
      floorSeals.push(seal);
      // props do andar concluído/evoluído: robô, gráfico 3D, luz verde
      const evo = new THREE.Group(); evo.visible = false; evo.userData.dynamic = true; grp.add(evo);
      const robot = new THREE.Group();
      robot.add(box(0.42, 0.5, 0.34, "#e8edf2", 0, 0.42, 0));
      robot.add(box(0.46, 0.36, 0.36, "#ffffff", 0, 0.86, 0));
      robot.add(box(0.34, 0.2, 0.04, "#16324a", 0, 0.88, 0.19));
      robot.add(sph(0.045, "#7be0ae", -0.09, 0.9, 0.22));
      robot.add(sph(0.045, "#7be0ae", 0.09, 0.9, 0.22));
      robot.add(cyl(0.02, 0.02, 0.24, "#8a9aa8", 0, 1.16, 0));
      robot.add(sph(0.06, fl.color, 0, 1.3, 0));
      for (const sd of [-1, 1]) {
        robot.add(box(0.12, 0.4, 0.14, "#c9d6e2", sd * 0.3, 0.45, 0));
        robot.add(cyl(0.11, 0.11, 0.08, "#3a4a5a", sd * 0.14, 0.11, 0));
      }
      robot.position.set(-4.15, y0, 2.45); robot.rotation.y = 0.5; evo.add(robot);
      const chart = new THREE.Group();
      chart.add(box(1.25, 0.08, 0.5, "#ffffff", 0, 0.04, 0));
      [0.45, 0.8, 0.62, 1.1].forEach((h, i) =>
        chart.add(box(0.2, h, 0.2, [fl.color, "#e8c766", "#7be0ae", fl.dark][i], -0.45 + i * 0.3, 0.08 + h / 2, 0)));
      chart.position.set(3.15, y0, 2.75); evo.add(chart);
      const greenLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x35e07a }));
      greenLight.position.set(4.45, y0 + FH - 0.42, BD / 2 - 0.35); evo.add(greenLight);
      evo.add(box(0.07, 0.34, 0.07, "#5b6b7a", 4.45, y0 + FH - 0.18, BD / 2 - 0.35));
      evo.userData.dynamic = false; mergeStatic(evo); evo.userData.dynamic = true;
      floorProps.push(evo);
    }
    // telhado / terraço
    roofGroup = new THREE.Group(); hub.add(roofGroup);
    const yR = 7 * FH;
    roofGroup.add(box(BW + 0.6, 0.2, BD + 0.6, "#ffffff", 0, yR + 0.1, 0));
    roofGroup.add(box(BW + 0.6, 0.2, 0.1, "#10233d", 0, yR + 0.1, BD / 2 + 0.31));
    const terrace = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD),
      new THREE.MeshLambertMaterial({ map: floorTex("#e6e2d8", "azulejo") }));
    terrace.rotation.x = -Math.PI / 2; terrace.position.y = yR + 0.21;
    terrace.receiveShadow = true; roofGroup.add(terrace);
    // letras DECODE amarelas
    const letters = textSprite("DECODE", { size: 92, fg: "#f2c230", bg: "rgba(0,0,0,0)", pad: 8 });
    letters.material.depthTest = true;
    letters.scale.set(5.4, 1.35, 1);
    letters.position.set(-1.9, yR + 1.45, -2.25);
    roofGroup.add(letters);
    roofGroup.add(box(0.16, 1.1, 0.16, "#5b6b7a", -4.2, yR + 0.75, -2.95));
    roofGroup.add(box(0.16, 1.1, 0.16, "#5b6b7a", 0.4, yR + 0.75, -2.95));
    // heliponto
    const heli = cyl(1.55, 1.55, 0.07, "#3a4a5a", 2.9, yR + 0.25, 0.9, 36); roofGroup.add(heli);
    const hTex = canvasTex(128, 128, (c) => {
      c.strokeStyle = "#e8c766"; c.lineWidth = 7;
      c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke();
      c.fillStyle = "#ffffff"; c.font = "800 64px 'Baloo 2',sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("H", 64, 68);
    });
    const hTop = new THREE.Mesh(new THREE.CircleGeometry(1.5, 36),
      new THREE.MeshBasicMaterial({ map: hTex, transparent: true }));
    hTop.rotation.x = -Math.PI / 2; hTop.position.set(2.9, yR + 0.295, 0.9); roofGroup.add(hTop);
    // gramado + banco + árvores + ar-condicionado
    roofGroup.add(box(3.4, 0.14, 2.2, "#7cc47f", -2.9, yR + 0.28, 1.6));
    roofGroup.add(box(1.3, 0.1, 0.42, "#b08968", -2.9, yR + 0.72, 1.6));
    roofGroup.add(box(1.3, 0.42, 0.09, "#b08968", -2.9, yR + 0.92, 1.38));
    const t1 = tree3D(0.85); t1.position.set(-4.2, yR + 0.34, 2.2); roofGroup.add(t1);
    const t2 = tree3D(0.7); t2.position.set(-1.7, yR + 0.34, 1.0); roofGroup.add(t2);
    for (let i = 0; i < 3; i++) {
      roofGroup.add(box(0.95, 0.62, 0.95, "#cfd8e0", 3.4 + (i % 2) * 1.15, yR + 0.66, -2.6 + Math.floor(i / 2) * 1.15));
      roofGroup.add(cyl(0.3, 0.3, 0.08, "#8a9aa8", 3.4 + (i % 2) * 1.15, yR + 1.0, -2.6 + Math.floor(i / 2) * 1.15));
    }
    // entrada com marquise e tapete vermelho
    hub.add(box(3.2, 0.16, 1.7, "#10233d", 0, 2.15, BD / 2 + 0.95));
    hub.add(box(2.2, 0.05, 2.6, "#c0392b", 0, 0.03, BD / 2 + 1.5));
    hub.add(box(1.7, 2.05, 0.14, "#9fd8ea", 0, 1.02, BD / 2 + 0.06));
    for (const x of [-2.6, 2.6]) {
      hub.add(box(1.5, 0.4, 0.55, "#e9e2d2", x, 0.2, BD / 2 + 1.7));
      for (let i = 0; i < 5; i++)
        hub.add(sph(0.14, ["#e88a8a", "#e8c766", "#ffffff", "#c65d5d", "#f2a7c3"][i], x - 0.55 + i * 0.28, 0.5, BD / 2 + 1.7));
    }
    // evoluído: painéis solares + luzinhas
    evolvedGroup = new THREE.Group(); evolvedGroup.visible = false; evolvedGroup.userData.dynamic = true; roofGroup.add(evolvedGroup);
    for (let i = 0; i < 3; i++) {
      const panel = box(1.7, 0.08, 1.15, "#1d4e79", 0.6 + i * 0.4, yR + 0.85 + i * 0.02, -2.7 + i * 0.1, 0.25);
      panel.rotation.x = -0.5; panel.position.x = -0.4 + i * 1.95;
      evolvedGroup.add(panel);
      evolvedGroup.add(box(0.1, 0.6, 0.1, "#5b6b7a", panel.position.x, yR + 0.6, -2.5));
    }
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const bulb = sph(0.09, ["#e8c766", "#ff9d9d", "#9fe8c0", "#9fd0ff"][i % 4],
        -BW / 2 + 0.4 + t * (BW - 0.8), yR + 0.95 - Math.sin(t * Math.PI) * 0.35, BD / 2 - 0.2);
      bulb.castShadow = false; evolvedGroup.add(bulb);
    }
  }
  buildBuilding();
  mergeStatic(hub);


  function themeProps(f, fl) {
    const g = new THREE.Group();
    if (f === 0) { // TI: racks de servidores
      for (let i = 0; i < 3; i++) {
        const rack = box(0.95, 2.5, 0.8, "#22344a", 4.2 + i * 1.05, 1.25, -4.85); g.add(rack);
        for (let j = 0; j < 6; j++) {
          g.add(box(0.78, 0.3, 0.05, "#31465e", 4.2 + i * 1.05, 0.35 + j * 0.38, -4.43));
          const led = sph(0.035, j % 3 ? "#7be0ae" : "#e8c766", 3.92 + i * 1.05, 0.35 + j * 0.38, -4.39);
          led.castShadow = false; g.add(led);
        }
      }
    } else if (f === 1) { // RH: mesa de entrevista + quadro de treinamento
      g.add(box(2.6, 0.1, 1.2, "#e8dcc8", 4.0, 0.78, 3.3));
      for (const [x, z] of [[3.0, 2.5], [5.0, 2.5], [3.0, 4.1], [5.0, 4.1]])
        g.add(box(0.55, 0.75, 0.55, fl.color, x, 0.38, z));
      const tb = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, "Treinamento") }));
      tb.position.set(5.1, 2.65, -RD / 2 + 0.15); g.add(tb);
    } else if (f === 2) { // Financeiro: impressora + arquivos
      g.add(box(1.15, 0.75, 0.9, "#e8edf2", 6.15, 0.62, 1.8));
      g.add(box(0.85, 0.08, 0.6, "#ffffff", 6.15, 1.04, 1.8));
      g.add(box(0.5, 0.16, 0.05, "#22344a", 6.15, 0.82, 2.27));
      for (let i = 0; i < 3; i++) {
        g.add(box(0.95, 1.9, 0.6, "#9db4c6", -6.45, 0.95, -0.6 + i * 1.05));
        for (let j = 0; j < 4; j++) g.add(box(0.7, 0.06, 0.05, "#5b6b7a", -6.45, 0.35 + j * 0.45, -0.28 + i * 1.05));
      }
    } else if (f === 3) { // Marketing: amostras de cor + telas de campanha
      const cols = ["#c65d5d", "#e07b39", "#e8c766", "#7a9e7e", "#4a7fa5", "#8d7ba8"];
      cols.forEach((col, i) => g.add(box(0.62, 0.95, 0.06, col, -6.15 + i * 0.72, 2.85, -RD / 2 + 0.16)));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(4.55, 2.7, -RD / 2 + 0.15); g.add(scr);
    } else if (f === 4) { // Pré-vendas: telão de demonstração + quadro de arquitetura
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(1.3, 2.7, -RD / 2 + 0.15); g.add(scr);
      g.add(box(4.6, 0.12, 0.5, "#22344a", 1.3, 1.35, -RD / 2 + 0.4));
      const ab = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.9),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, "Arquitetura") }));
      ab.position.set(-5.0, 2.65, -RD / 2 + 0.15); g.add(ab);
    } else if (f === 5) { // Comercial: tela de CRM + gráfico de metas
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(-4.2, 2.7, -RD / 2 + 0.15); g.add(scr);
      for (let i = 0; i < 4; i++)
        g.add(cyl(0.32, 0.32, 0.7 + i * 0.55, ["#c65d5d", "#e8c766", "#7a9e7e", "#2e6da4"][i], 4.35 + i * 0.78, (0.7 + i * 0.55) / 2, -4.65, 20));
    } else { // Diretoria: mesa de reunião + janelas panorâmicas
      g.add(box(5.2, 0.14, 1.9, "#8a6a48", 0.6, 0.82, 1.2));
      for (const x of [-1.6, 0.6, 2.8]) for (const z of [0.05, 2.35])
        g.add(box(0.62, 0.85, 0.62, "#22344a", x, 0.43, z));
      for (let i = 0; i < 4; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.0),
          new THREE.MeshBasicMaterial({ map: skylineTex(i) }));
        win.position.set(-5.1 + i * 3.4, 2.5, -RD / 2 + 0.13); g.add(win);
        g.add(box(0.09, 3.0, 0.06, "#ffffff", -5.1 + i * 3.4, 2.5, -RD / 2 + 0.16));
      }
    }
    return g;
  }

  // ---------- sala do andar ----------
  const RW = 14, RD = 11.2, RH = 4.4; // planta ~1,25:1, losango quase quadrado
  const room = new THREE.Group(); room.visible = false; scene.add(room);
  let roomFloor = -1, roomFocus = -1, roomDyn = null;
  const roomPos = (u, v) => new THREE.Vector3((u - 0.5) * RW * 0.88, 0, (0.5 - v) * RD * 0.86);

  function buildRoom(f) {
    while (room.children.length) room.remove(room.children[0]);
    const fl = G.FLOORS[f];
    roomDyn = { balloons: [], markers: [], npcPos: [], objPos: [], actors: [], ambientActors: [] };
    // sombra suave sob a laje, sobre o fundo pastel (sem terreno/árvores externas)
    const softShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40),
      new THREE.MeshBasicMaterial({ color: 0x4a5a6a, transparent: true, opacity: 0.16, depthWrite: false }));
    softShadow.rotation.x = -Math.PI / 2; softShadow.scale.set(9.5, 7.5, 1);
    softShadow.position.set(0.8, -1.35, 0.8); room.add(softShadow);
    // laje branca fina com moldura branca e borda frontal na cor do departamento
    room.add(box(RW + 0.6, 0.34, RD + 0.6, "#ffffff", 0, -0.18, 0));
    room.add(box(RW + 0.6, 0.34, 0.1, fl.color, 0, -0.18, RD / 2 + 0.31));
    const floorTexture = floorTex(fl.floor, G.FLOOR_TEX[f]);
    floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(3, 2.4);
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD),
      new THREE.MeshLambertMaterial({ map: floorTexture }));
    floorPlane.rotation.x = -Math.PI / 2; floorPlane.position.y = 0.012;
    floorPlane.receiveShadow = true; room.add(floorPlane);
    // moldura branca fina sobre o piso
    room.add(box(RW, 0.05, 0.14, "#ffffff", 0, 0.035, RD / 2 - 0.07));
    room.add(box(0.14, 0.05, RD, "#ffffff", RW / 2 - 0.07, 0.035, 0));
    // paredes fundo + esquerda com painéis
    room.add(box(RW, RH, 0.24, fl.floor, 0, RH / 2, -RD / 2));
    room.add(box(RW, RH * 0.26, 0.08, G.shade(fl.floor, 0.8), 0, RH * 0.13, -RD / 2 + 0.17));
    room.add(box(RW, 0.3, 0.08, fl.color, 0, RH - 0.42, -RD / 2 + 0.17));
    for (let i = 1; i < 8; i++)
      room.add(box(0.07, RH * 0.62, 0.05, G.shade(fl.floor, 0.86), -RW / 2 + i * RW / 8, RH * 0.55, -RD / 2 + 0.15));
    room.add(box(0.24, RH, RD, G.shade(fl.floor, 0.84), -RW / 2, RH / 2, 0));
    room.add(box(0.08, RH * 0.26, RD, G.shade(fl.floor, 0.72), -RW / 2 + 0.17, RH * 0.13, 0));
    room.add(box(0.08, 0.3, RD, fl.dark, -RW / 2 + 0.17, RH - 0.42, 0));
    for (let i = 1; i < 6; i++)
      room.add(box(0.05, RH * 0.62, 0.07, G.shade(fl.floor, 0.76), -RW / 2 + 0.15, RH * 0.55, -RD / 2 + i * RD / 6));
    // janelas com skyline na parede esquerda
    for (let i = 0; i < 2; i++) {
      const wz = -2.9 + i * 3.4;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.05),
        new THREE.MeshBasicMaterial({ map: skylineTex(f + i) }));
      win.rotation.y = Math.PI / 2; win.position.set(-RW / 2 + 0.14, RH * 0.63, wz); room.add(win);
      room.add(box(0.06, 2.17, 0.09, "#ffffff", -RW / 2 + 0.16, RH * 0.63, wz));
      room.add(box(0.06, 0.09, 2.82, "#ffffff", -RW / 2 + 0.16, RH * 0.63 + 1.06, wz));
      room.add(box(0.06, 0.09, 2.82, "#ffffff", -RW / 2 + 0.16, RH * 0.63 - 1.06, wz));
    }
    // poster na parede esquerda (inteiro, sem corte)
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3),
      new THREE.MeshBasicMaterial({ map: boardTex(fl.dark, "Decode") }));
    poster.rotation.y = Math.PI / 2; poster.position.set(-RW / 2 + 0.14, RH * 0.62, 3.9); room.add(poster);
    // quadro + telão genéricos só onde o tema não traz os seus
    if (f !== 1 && f !== 4 && f !== 6) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.2),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, fl.name) }));
      board.position.set(-4.55, RH * 0.62, -RD / 2 + 0.14); room.add(board);
      room.add(box(3.44, 2.34, 0.07, "#ffffff", -4.55, RH * 0.62, -RD / 2 + 0.09));
    }
    if (f <= 2) {
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.2),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      screen.position.set(0.55, RH * 0.64, -RD / 2 + 0.15); room.add(screen);
      room.add(box(3.86, 2.36, 0.09, "#22344a", 0.55, RH * 0.64, -RD / 2 + 0.08));
    }
    // relógio com ponteiros completos
    const clockY = RH * 0.82, clockX = f <= 2 ? 3.1 : 0.1;
    const clock = cyl(0.42, 0.42, 0.09, "#ffffff", clockX, clockY, -RD / 2 + 0.16, 28);
    clock.rotation.x = Math.PI / 2; room.add(clock);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 32), mat(fl.dark));
    rim.position.set(clockX, clockY, -RD / 2 + 0.2); room.add(rim);
    for (const [len, wid, ang, col] of [[0.24, 0.055, -1.9, "#2b2b2b"], [0.34, 0.04, 0.7, "#2b2b2b"], [0.36, 0.018, 2.6, "#c0392b"]]) {
      const hand = box(wid, len, 0.03, col, 0, len / 2 - 0.05, 0);
      const pivot = new THREE.Group();
      pivot.position.set(clockX, clockY, -RD / 2 + 0.23);
      pivot.rotation.z = ang; pivot.add(hand); room.add(pivot);
    }
    room.add(sph(0.05, "#2b2b2b", clockX, clockY, -RD / 2 + 0.24));
    room.add(themeProps(f, fl));
    // divisória de vidro num canto (frente-direita)
    const dividerMat = new THREE.MeshStandardMaterial({
      color: 0xafe0f2, transparent: true, opacity: 0.22, roughness: 0.08,
      metalness: 0.1, depthWrite: false, side: THREE.DoubleSide,
    });
    const divA = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.7), dividerMat);
    divA.rotation.y = Math.PI / 2; divA.position.set(5.6, 1.35, 4.0); divA.renderOrder = 5; room.add(divA);
    const divB = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.7), dividerMat);
    divB.position.set(6.3, 1.35, 2.4); divB.renderOrder = 5; room.add(divB);
    for (const [x, z] of [[5.6, 2.4], [5.6, 5.55], [6.95, 2.4]])
      room.add(box(0.09, 2.78, 0.09, "#ffffff", x, 1.39, z));
    room.add(box(0.09, 0.09, 3.25, "#ffffff", 5.6, 2.74, 4.0));
    room.add(box(1.45, 0.09, 0.09, "#ffffff", 6.3, 2.74, 2.4));
    // mobiliário + props pequenos dobrados, encostados em paredes/cantos
    const addAt = (obj, x, z, ry = 0) => { obj.position.set(x, 0, z); obj.rotation.y = ry; room.add(obj); return obj; };
    addAt(shelf3D(1.15), 6.35, -4.55, -0.1);
    addAt(shelf3D(1.0), -6.45, -4.3, Math.PI / 2);
    addAt(shelf3D(0.85), 6.5, -1.4, -Math.PI / 2);
    addAt(desk3D(fl.color, 1.05), -2.7, -4.35);
    addAt(desk3D(fl.color, 1.05), 0.6, -4.55, 0.1);
    addAt(desk3D(fl.color, 0.95), -6.1, 0.9, Math.PI / 2);
    addAt(desk3D(fl.color, 0.9), 3.1, -4.5, -0.08);
    addAt(sofa3D(fl.color, 1.0), -4.9, 3.4, 0.45);
    addAt(sofa3D(G.shade(fl.color, 1.25), 0.8), 1.9, 4.75, Math.PI);
    const table = cyl(0.8, 0.8, 0.09, "#ffffff", -2.9, 0.72, 1.1, 26); room.add(table);
    room.add(cyl(0.09, 0.13, 0.7, "#8a9aa8", -2.9, 0.35, 1.1));
    const sideTable = cyl(0.45, 0.45, 0.08, "#e8dcc8", 4.15, 0.6, 4.85, 22); room.add(sideTable);
    room.add(cyl(0.06, 0.09, 0.58, "#8a9aa8", 4.15, 0.29, 4.85));
    for (const [x, z, col] of [[-1.4, 3.6, "#e8c766"], [-0.2, 4.25, "#2a9d8f"], [3.6, 3.3, fl.color], [-5.9, 1.9, "#f2a7c3"]]) {
      const bean = sph(0.56, col, x, 0.31, z); bean.scale.y = 0.62; room.add(bean);
    }
    const rug = box(4.2, 0.04, 2.4, G.shade(fl.color, 1.35), 2.2, 0.03, 2.5); rug.castShadow = false; room.add(rug);
    const rug2 = cyl(1.25, 1.25, 0.035, "#fdf6dd", -3.6, 0.03, 2.9, 30); rug2.castShadow = false; room.add(rug2);
    addAt(plant3D(1.2), 6.55, 4.85);
    addAt(plant3D(1.0), -6.55, 4.95);
    addAt(plant3D(0.85), 5.35, -4.95);
    addAt(plant3D(0.8), -6.6, -1.9);
    addAt(plant3D(0.7), 6.6, 0.9);
    addAt(plant3D(0.65), -1.15, -5.0);
    // armários / arquivos / caixas nos cantos
    for (const [x, z, ry] of [[-6.5, -2.9, Math.PI / 2], [6.55, -3.1, -Math.PI / 2]]) {
      const cab = new THREE.Group();
      cab.add(box(1.1, 1.85, 0.55, "#c9d6e2", 0, 0.93, 0));
      for (let j = 0; j < 4; j++) cab.add(box(0.86, 0.05, 0.05, "#5b6b7a", 0, 0.32 + j * 0.44, 0.29));
      addAt(cab, x, z, ry);
    }
    const crates = new THREE.Group();
    crates.add(box(0.95, 0.7, 0.8, "#c9a877", 0, 0.35, 0));
    crates.add(box(0.75, 0.55, 0.65, "#dbbc8f", 0.08, 0.98, 0));
    crates.add(box(0.7, 0.6, 0.7, "#b98f5e", 0.95, 0.3, 0.15));
    addAt(crates, -6.15, 5.0, 0.3);
    // bebedouro + luminária de chão + pilha de livros
    const cooler = new THREE.Group();
    cooler.add(box(0.42, 1.0, 0.42, "#e8edf2", 0, 0.5, 0));
    cooler.add(cyl(0.17, 0.19, 0.42, "#9fd8ea", 0, 1.22, 0));
    addAt(cooler, 6.6, 2.9);
    const lamp = new THREE.Group();
    lamp.add(cyl(0.2, 0.24, 0.06, "#3a4a5a", 0, 0.03, 0));
    lamp.add(cyl(0.03, 0.03, 1.55, "#3a4a5a", 0, 0.82, 0));
    lamp.add(cyl(0.2, 0.3, 0.36, "#ffe9a8", 0, 1.72, 0));
    addAt(lamp, -6.5, 3.6);
    const books = new THREE.Group();
    ["#c65d5d", "#4a7fa5", "#e8c766", "#7a9e7e"].forEach((col, i) =>
      books.add(box(0.52 - i * 0.05, 0.09, 0.38, col, 0, 0.05 + i * 0.095, 0)));
    addAt(books, -2.9, 1.1); books.position.y = 0.77;
    // quadros pequenos na parede de fundos (sem texto)
    for (const [x, col] of [[-6.35, fl.color], [6.35, fl.dark]]) {
      room.add(box(0.85, 1.1, 0.06, "#ffffff", x, 2.9, -RD / 2 + 0.15));
      room.add(box(0.68, 0.92, 0.04, col, x, 2.9, -RD / 2 + 0.18));
      room.add(sph(0.16, "#ffffff", x, 3.08, -RD / 2 + 0.21));
    }
    // objetos investigáveis do desafio em foco (sem etiqueta de texto)
    const focusIdx = G.challenge ? G.challenge.idx
      : f * 3 + ([0, 1, 2].find(i => !G.effDone(f * 3 + i)) ?? 0);
    roomFocus = focusIdx;
    G.OBJ_POS.forEach((pos, i) => {
      const p = roomPos(pos.u, pos.v); roomDyn.objPos.push(p);
      let obj;
      if (i === 0) { obj = desk3D(fl.color, 0.95); obj.rotation.y = 0.4; }
      else if (i === 1) {
        obj = new THREE.Group();
        obj.add(box(1.35, 0.78, 1.0, "#c9a877", 0, 0.39, 0));
        obj.add(box(1.0, 0.62, 0.82, "#dbbc8f", 0.08, 1.09, 0));
        obj.add(box(1.37, 0.09, 0.22, "#a98f68", 0, 0.79, 0));
      } else obj = plant3D(1.35);
      obj.position.copy(p); room.add(obj);
    });
    // NPCs donos de desafio: escala ~0,95, "!" pequeno, sem nome sobre a cabeça
    G.NPC_POS.forEach((pos, i) => {
      const p = roomPos(pos.u, pos.v); roomDyn.npcPos.push(p);
      const ch = character3D(G.npcCharacter(f, i), 0.95);
      ch.userData.dynamic = true;
      ch.position.copy(p); ch.rotation.y = 0.45 - i * 0.3; room.add(ch);
      roomDyn.actors.push({ g: ch, home: p.clone(), state: "working", timer: 2 + i * 2.3,
        target: p.clone(), phase: i * 1.7, main: i });
      const done = G.effDone(f * 3 + i);
      const bal = balloonSprite(done ? "✓" : "!", done ? "#3d9970" : "#f2c230", done ? "#ffffff" : "#10233d");
      bal.position.set(p.x + 0.48, 2.05, p.z); bal.scale.set(0.5, 0.5, 1); room.add(bal);
      roomDyn.balloons.push(bal);
    });
    // NPCs comuns clicáveis (ambient), sem "!", roupas variadas
    const AMBIENT = [
      { skin:"#e8b98d", hair:"#3a2a1a", hairStyle:"curto", top:"#5b7a99", topStyle:"camiseta", bottom:"#3a4a5a", shoes:"#ffffff", glasses:false, beard:false },
      { skin:"#8a5a3b", hair:"#141414", hairStyle:"cacheado", top:"#99a86b", topStyle:"camiseta", bottom:"#2b2b2b", shoes:"#ffffff", glasses:true, beard:false },
      { skin:"#c98a5e", hair:"#6b3a1f", hairStyle:"longo", top:"#c65d7b", topStyle:"camiseta", bottom:"#31465e", shoes:"#ffffff", glasses:false, beard:false },
      { skin:"#f0c8a0", hair:"#222222", hairStyle:"raspado", top:"#e07b39", topStyle:"polo", bottom:"#3a4a5a", shoes:"#ffffff", glasses:false, beard:true },
    ];
    const ambientList = typeof G.ambientNames === "function" ? G.ambientNames(f) : null;
    const ambientCount = ambientList && ambientList.length ? Math.min(ambientList.length, 4) : 2;
    for (let i = 0; i < ambientCount; i++) {
      const look = AMBIENT[(f * 2 + i) % AMBIENT.length];
      const ambSpots = [[0.14, 0.55], [0.82, 0.55], [0.3, 0.3], [0.68, 0.72]];
      const p = roomPos(ambSpots[i][0], ambSpots[i][1]);
      const ch = character3D(look, 0.92);
      ch.userData.dynamic = true; ch.position.copy(p); room.add(ch);
      const actor = { g: ch, home: p.clone(), state: "walking", timer: 0,
        target: roomPos(1 - ambSpots[i][0], 0.42), phase: i * 3.1, main: -1, ambient: i };
      roomDyn.actors.push(actor);
      roomDyn.ambientActors.push(actor);
    }
    // marcadores de pista (lupa desenhada) p/ os 6 alvos + anel do alvo indicado
    for (let src = 0; src < 6; src++) {
      const marker = magnifierSprite();
      marker.visible = false; room.add(marker);
      roomDyn.markers.push(marker);
    }
    const hintRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40),
      new THREE.MeshBasicMaterial({ color: 0xf2c230, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }));
    hintRing.rotation.x = -Math.PI / 2; hintRing.position.y = 0.05;
    hintRing.visible = false; hintRing.renderOrder = 6; room.add(hintRing);
    roomDyn.hintRing = hintRing;
    // jogador (avatar escolhido; reconstruído ao trocar)
    roomDyn.player = new THREE.Group(); roomDyn.player.userData.dynamic = true; room.add(roomDyn.player);
    roomDyn.playerBody = null; roomDyn.playerAvatar = -1; roomDyn.playerKey = "";
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 36),
      new THREE.MeshBasicMaterial({ color: 0xf2c230, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.renderOrder = 6;
    roomDyn.ring = ring; roomDyn.player.add(ring);
    mergeStatic(room);
    roomFloor = f;
  }

  // ---------- câmera / projeção ----------
  function resize() {
    renderer.setPixelRatio(Math.min(innerWidth <= 640 ? 1.35 : 1.6, devicePixelRatio || 1));
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener("resize", resize);
  addEventListener("orientationchange", () => setTimeout(resize, 120));
  if (window.visualViewport) visualViewport.addEventListener("resize", resize);
  resize();
  const projV = new THREE.Vector3();
  function project(v) {
    projV.copy(v).project(camera);
    return { x: (projV.x * 0.5 + 0.5) * innerWidth, y: (-projV.y * 0.5 + 0.5) * innerHeight };
  }
  function frameCamera(dt) {
    const S = G.S, mobile = innerWidth <= 640, aspect = innerWidth / innerHeight;
    let target, halfH;
    if (S.view === "floor") {
      const panel = !!G.challenge;
      // sala centrada (~65% da largura no desktop); com painel, desloca um pouco
      target = new THREE.Vector3(mobile ? 0 : (panel ? 1.9 : 0), mobile ? (panel ? -4.6 : 1.7) : 1.85, 0);
      halfH = mobile ? Math.max(17.6, 8.9 / aspect) : Math.max(8.6, 15.5 / aspect);
      if (mobile && panel) halfH = Math.max(19.6, 9.6 / aspect);
      if (innerHeight < 500) { target.y = panel ? -2.4 : 1.2; halfH = Math.max(10.5, 8.9 / aspect); }
    } else if (S.view === "splash" && !mobile) {
      // prédio à direita, letreiro DECODE inteiro com respiro, céu dominando
      target = new THREE.Vector3(-4.4, 9.0, 0); halfH = Math.max(13.3, 19.5 / aspect);
    } else {
      // hub: prédio ~85% da altura, centrado levemente à direita (etiquetas à esquerda)
      target = new THREE.Vector3(mobile ? -3.8 : -2.1, mobile ? 8.4 : 9.0, 0);
      halfH = mobile ? Math.max(20.8, 10.1 / aspect) : Math.max(13.1, 19 / aspect);
      if (innerHeight < 500) { target.set(-2.6, 8.7, 0); halfH = Math.max(15.2, 10.1 / aspect); }
    }
    camGoal.target.copy(target); camGoal.halfH = halfH * zoomMul;
    // transição suave de ~300–450 ms
    const k = G.reduced() || dt > 1 ? 1 : 1 - Math.exp(-dt / 0.13);
    camTarget.lerp(camGoal.target, k);
    camera.top += (camGoal.halfH - camera.top) * k;
    camera.bottom = -camera.top;
    camera.left = -camera.top * aspect; camera.right = camera.top * aspect;
    camera.position.set(camTarget.x + 34, camTarget.y + 30, camTarget.z + 34);
    camera.lookAt(camTarget);
    camera.updateProjectionMatrix();
  }

  let t = 0, snapped = false, lastNow = performance.now(), lastShadow = -9, lastView = "", lastRender = 0;
  let zoomMul = 1;
  canvas3d.addEventListener("wheel", e => {
    e.preventDefault();
    zoomMul = Math.max(0.72, Math.min(1.35, zoomMul * (e.deltaY > 0 ? 1.07 : 0.93)));
  }, { passive: false });
  let pinchDist = 0;
  canvas3d.addEventListener("touchmove", e => {
    if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist) zoomMul = Math.max(0.72, Math.min(1.35, zoomMul * pinchDist / d));
      pinchDist = d;
    }
  }, { passive: true });
  canvas3d.addEventListener("touchend", () => pinchDist = 0);
  canvas3d.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    window.__world3d.active = false;
    canvas3d.hidden = true;
    document.getElementById("scene").hidden = false;
    document.body.classList.add("fallback-2d");
  });
  function frame(dt) {
    const nowMs = performance.now();
    if (nowMs - lastRender < 24) return; // teto ~40fps
    lastRender = nowMs;
    const realDt = Math.min(0.25, (nowMs - lastNow) / 1000); lastNow = nowMs;
    if (!snapped) { snapped = true; frameCamera(10); }
    else frameCamera(realDt);
    const S = G.S;
    if (!G.reduced()) t += dt;
    const inRoom = S.view === "floor";
    hub.visible = !inRoom; room.visible = inRoom;
    scene.background = inRoom ? (ROOM_BG[S.floor] || SKY) : SKY;
    scene.fog = inRoom ? null : scene.fog || new THREE.Fog(0xcfeaf8, 78, 165);
    if (!inRoom) {
      const evolved = G.effDoneCount() >= 21;
      evolvedGroup.visible = evolved;
      for (let f = 0; f < 7; f++) {
        const doneN = [0, 1, 2].filter(i => G.effDone(f * 3 + i)).length;
        floorGlass[f].opacity = evolved ? 0.30 : doneN === 3 ? 0.24 : 0.10 + doneN * 0.035;
        floorSeals[f].visible = doneN === 3;
        if (floorProps[f]) floorProps[f].visible = evolved || doneN === 3;
      }
      for (const c of movers.cars) {
        c.g.position.set(
          c.center.x + c.dir.x * c.s + c.perp.x * c.lane, -0.26,
          c.center.y + c.dir.y * c.s + c.perp.y * c.lane);
        c.g.rotation.y = c.angle + (c.v < 0 ? Math.PI : 0);
      }
      if (!G.reduced()) {
        for (const c of movers.cars) {
          c.s += c.v * dt;
          if (c.s > 10.5) c.s = -10.5;
          if (c.s < -10.5) c.s = 10.5;
          c.g.position.set(
            c.center.x + c.dir.x * c.s + c.perp.x * c.lane, -0.26,
            c.center.y + c.dir.y * c.s + c.perp.y * c.lane);
          c.g.rotation.y = c.angle + (c.v < 0 ? Math.PI : 0);
        }
        for (const c of movers.clouds) { c.g.position.x += c.v * dt; if (c.g.position.x > 30) c.g.position.x -= 56; }
        for (const w of movers.walkers) {
          w.g.position.x += w.v * dt;
          w.g.position.y = -0.08 + Math.abs(Math.sin(t * 6 + w.ph)) * 0.05;
          w.g.rotation.y = w.v > 0 ? Math.PI / 2.6 : -Math.PI / 2.6;
          if (w.g.position.x > 13) w.g.position.x = -13;
          if (w.g.position.x < -13) w.g.position.x = 13;
        }
      }
      // etiquetas + áreas clicáveis dos andares
      S.hubFloors = [];
      for (let f = 0; f < 7; f++) {
        const y0 = f * FH;
        const c1 = project(new THREE.Vector3(-BW / 2, y0 + FH, BD / 2));
        const c2 = project(new THREE.Vector3(BW / 2, y0, -BD / 2));
        const left = project(new THREE.Vector3(-BW / 2, y0 + FH / 2, BD / 2));
        const center = project(new THREE.Vector3(0, y0 + FH / 2, 0));
        S.hubFloors.push({
          f, x: Math.min(c1.x, c2.x), y: Math.min(c1.y, c2.y),
          w: Math.abs(c2.x - c1.x), h: Math.abs(c2.y - c1.y),
          cy: center.y, labelX: left.x - 14,
        });
      }
    } else {
      const focusIdx = G.challenge ? G.challenge.idx : -1;
      if (roomFloor !== S.floor || (focusIdx >= 0 && roomFocus !== focusIdx)) buildRoom(S.floor);
      // jogador = avatar ESCOLHIDO (avatarIndex > state), sem etiqueta de nome
      const pl = S.player, p = roomPos(pl.u, pl.v);
      const avatarIdx = typeof G.avatarIndex === "function" ? G.avatarIndex()
        : (window.__dac2 ? window.__dac2.state().avatar : 0);
      const playerKey = avatarIdx + "|" + G.displayName();
      if (roomDyn.playerKey !== playerKey) {
        if (roomDyn.playerBody) roomDyn.player.remove(roomDyn.playerBody);
        roomDyn.playerBody = character3D(G.playerCharacter(), 1.0);
        roomDyn.player.add(roomDyn.playerBody);
        roomDyn.playerAvatar = avatarIdx;
        roomDyn.playerKey = playerKey;
      }
      roomDyn.player.position.set(p.x, pl.moving && !G.reduced() ? Math.abs(Math.sin(t * 9)) * 0.07 : 0, p.z);
      roomDyn.playerBody.rotation.y = 0.35;

      // rotinas dos NPCs: Idle/Walking/Working/Talking/Interacting/Thinking
      const sesNow = G.challenge;
      for (const a of roomDyn.actors || []) {
        const talking = sesNow && a.main === G.CHALLENGES[sesNow.idx].presenter;
        if (talking) {
          a.state = "talking";
          const pp = roomPos(S.player.u, S.player.v);
          a.g.rotation.y = Math.atan2(pp.x - a.g.position.x, pp.z - a.g.position.z);
          a.g.position.y = G.reduced() ? 0 : Math.abs(Math.sin(t * 3.2 + a.phase)) * 0.035;
          a.g.userData.arms?.forEach((arm, i) => arm.rotation.x = G.reduced() ? 0 : Math.sin(t * 3.2 + a.phase + i * 2) * 0.35);
          continue;
        }
        if (a.state === "talking") { a.state = "walking"; a.target.copy(a.home); }
        a.timer -= dt;
        if (a.state === "walking") {
          const d = a.target.clone().sub(a.g.position); d.y = 0;
          const dist = d.length();
          if (dist < 0.12) {
            a.state = a.main >= 0 && a.target.distanceTo(a.home) < 0.2 ? "working" : "interacting";
            a.timer = 2.2 + (a.phase % 3);
          } else {
            d.normalize();
            a.g.position.addScaledVector(d, Math.min(dist, dt * 1.55));
            a.g.rotation.y = Math.atan2(d.x, d.z);
            a.g.position.y = G.reduced() ? 0 : Math.abs(Math.sin(t * 8 + a.phase)) * 0.07;
            a.g.userData.arms?.forEach((arm, i) => arm.rotation.x = G.reduced() ? 0 : Math.sin(t * 8 + a.phase + (i ? Math.PI : 0)) * 0.55);
          }
        } else { // working / interacting / thinking / idle
          a.g.position.y = G.reduced() ? 0 : Math.abs(Math.sin(t * 2.4 + a.phase)) * 0.025;
          a.g.userData.arms?.forEach((arm, i) => arm.rotation.x = G.reduced() ? 0 : -0.55 + Math.sin(t * 5 + a.phase + i * 2.4) * 0.22);
          if (a.state === "working") a.g.rotation.y += ((a.main >= 0 ? Math.PI : 0.6) - a.g.rotation.y) * Math.min(1, dt * 3);
          if (a.timer <= 0 && !G.reduced()) {
            if (a.state === "working") {
              const spots = [roomPos(0.5, 0.30), roomPos(0.16, 0.38), roomPos(0.84, 0.38), roomPos(0.5, 0.62)];
              a.target.copy(spots[Math.floor((t + a.phase * 7) % spots.length)]);
              a.state = "walking";
            } else if (a.state === "interacting") { a.state = "thinking"; a.timer = 1.6; }
            else { a.target.copy(a.home); a.state = "walking"; }
          }
        }
      }
      roomDyn.balloons.forEach((b, i) => {
        const s = 0.5 * (G.reduced() ? 1 : 1 + Math.sin(t * 4 + i * 1.3) * 0.1);
        b.scale.set(s, s, 1);
        const actor = (roomDyn.actors || []).find(a => a.main === i);
        if (actor) b.position.set(actor.g.position.x + 0.48, 2.05, actor.g.position.z);
      });
      // marcadores de pista: lupa azul ~28px sobre os 6 alvos não coletados
      const ses = G.challenge;
      let clue = typeof G.clueState === "function" ? G.clueState() : null;
      if (!clue && ses) {
        const prog = G.challengeProgress(ses.idx);
        clue = { phase: ses.phase, clues: prog.clues || [], hintSrc: null };
      }
      const investigating = !!(clue && (clue.phase === "investigar" || clue.phase == null));
      const collected = new Set(investigating ? (clue.clues || []) : []);
      const hintSrc = investigating && clue.hintSrc != null ? clue.hintSrc : -1;
      const targetPos = (src) => {
        if (src < 3) {
          const actor = (roomDyn.actors || []).find(a => a.main === src);
          return actor ? actor.g.position : roomDyn.npcPos[src];
        }
        return roomDyn.objPos[src - 3];
      };
      const markerBase = (innerWidth <= 640 ? 38 : 28) * (2 * camera.top) / Math.max(1, innerHeight); // ~38px no celular
      roomDyn.markers.forEach((m, src) => {
        m.visible = investigating && !collected.has(src);
        if (!m.visible) return;
        const base = targetPos(src);
        const pulse = G.reduced() ? 1 : 1 + Math.sin(t * 3.4 + src) * 0.09;
        const sc = markerBase * pulse * (src === hintSrc ? 1.4 : 1);
        m.scale.set(sc, sc, 1);
        m.position.set(base.x, (src < 3 ? 2.58 : 2.05) + (G.reduced() ? 0 : Math.sin(t * 3.4 + src) * 0.06), base.z);
      });
      if (roomDyn.hintRing) {
        roomDyn.hintRing.visible = hintSrc >= 0 && !collected.has(hintSrc);
        if (roomDyn.hintRing.visible) {
          const base = targetPos(hintSrc);
          roomDyn.hintRing.position.set(base.x, 0.05, base.z);
          const rp = G.reduced() ? 1 : 1 + Math.sin(t * 3.4) * 0.1;
          roomDyn.hintRing.scale.set(rp, rp, 1);
        }
      }
      S.roomHits = [
        ...roomDyn.npcPos.map((p, i) => { const actor = (roomDyn.actors || []).find(a => a.main === i); const base = actor ? actor.g.position : p; const s = project(base.clone().setY(1.05)); return { kind: "npc", i, x: s.x, y: s.y, r: 46 }; }),
        ...roomDyn.objPos.map((p, i) => { const s = project(p.clone().setY(0.75)); return { kind: "obj", i, x: s.x, y: s.y, r: 44 }; }),
        ...(roomDyn.ambientActors || []).map((a, i) => { const s = project(a.g.position.clone().setY(1.0)); return { kind: "ambient", i, x: s.x, y: s.y, r: 44 }; }),
      ];
    }
    if (S.view !== lastView || t - lastShadow > 2.5) {
      renderer.shadowMap.needsUpdate = true; lastShadow = t; lastView = S.view;
    }
    renderer.render(scene, camera);
  }
  window.__world3d = { active: true, frame, debug: { renderer, scene, camera } };
}
