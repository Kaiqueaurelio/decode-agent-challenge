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
  scene.fog = new THREE.Fog(0xbfe6ea, 70, 140);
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
      g.add(box(0.62, 0.85, 0.16, hair, 0, 1.28, -0.24));
    // cabeça grande
    const head = sph(0.36, skin, 0, 1.52, 0); head.scale.set(0.94, 1.05, 0.92); g.add(head);
    // cabelo
    if (ch.hairStyle === "curto" || ch.hairStyle === "longo" || ch.hairStyle === "trancas") {
      const cap = sph(0.375, hair, 0, 1.60, -0.03); cap.scale.set(0.97, 0.82, 0.95); g.add(cap);
      const face = sph(0.345, skin, 0, 1.47, 0.07); face.scale.set(0.90, 0.98, 0.88); g.add(face);
    }
    if (ch.hairStyle === "raspado") {
      const cap = sph(0.365, hair, 0, 1.58, -0.02); cap.scale.set(0.96, 0.78, 0.94); g.add(cap);
      const face = sph(0.345, skin, 0, 1.46, 0.07); face.scale.set(0.90, 0.98, 0.88); g.add(face);
    }
    if (ch.hairStyle === "cacheado") {
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        g.add(sph(0.15, hair, -Math.cos(a) * 0.28, 1.66 + Math.sin(a) * 0.20, -0.02 + (i % 2) * 0.10));
      }
      g.add(sph(0.16, hair, 0, 1.86, 0));
    }
    if (ch.hairStyle === "trancas")
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
        g.add(sph(0.09, hair, s * 0.36, 1.38 - i * 0.20, 0.06));
    if (ch.beard) {
      const b = sph(0.30, hair, 0, 1.30, 0.13); b.scale.set(0.92, 0.72, 0.72); g.add(b);
      const mouth = sph(0.16, skin, 0, 1.38, 0.26); mouth.scale.set(1, 0.62, 0.6); g.add(mouth);
    }
    // olhos + bochechas
    for (const s of [-1, 1]) {
      g.add(sph(0.038, "#2b2b2b", s * 0.13, 1.54, 0.325));
      const cheek = sph(0.055, "#e88a8a", s * 0.22, 1.43, 0.28); cheek.scale.z = 0.4; g.add(cheek);
    }
    if (ch.glasses) {
      const gm = mat("#1d2b3a", 0.4);
      for (const s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 8, 24), gm);
        ring.position.set(s * 0.14, 1.55, 0.34); g.add(ring);
      }
      g.add(box(0.10, 0.03, 0.03, "#1d2b3a", 0, 1.57, 0.34));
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
  const floorGlass = [], floorBalloons = [], floorSeals = [];
  let evolvedGroup, roofGroup;
  const movers = { cars: [], clouds: [], walkers: [] };

  function buildSurroundings() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 52), mat("#93d68f", 1));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0,-0.32,2); ground.receiveShadow = true; hub.add(ground);
    const plaza = box(17, 0.3, 13, "#e9e2d2", 0, -0.16, 0.6); plaza.castShadow = false; hub.add(plaza);
    // rua frontal + lateral
    const road = box(90, 0.06, 3.6, "#4a5560", 0, -0.28, 10.2); road.castShadow = false; hub.add(road);
    for (let i = -8; i <= 8; i++) hub.add(box(1.6, 0.03, 0.22, "#f5d76e", i * 4.4, -0.24, 10.2));
    const road2 = box(3.6, 0.06, 70, "#4a5560", 13.5, -0.28, 0); road2.castShadow = false; hub.add(road2);
    for (let i = -6; i <= 6; i++) hub.add(box(0.22, 0.03, 1.6, "#f5d76e", 13.5, -0.24, i * 4.4));
    const walk = box(90, 0.1, 1.3, "#d8dee4", 0, -0.25, 7.9); walk.castShadow = false; hub.add(walk);
    // vizinhos pastel com janelas
    const winTex = canvasTex(128, 192, (c) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, 128, 192);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
        c.fillStyle = (i + j) % 3 ? "#bfe3f2" : "#ffe9a8";
        c.fillRect(12 + i * 29, 14 + j * 30, 19, 21);
      }
    });
    const neighbors = [
      [-13.5, -4, 6, 9, 6, "#eef4f2"], [-12, 4.5, 5, 6.5, 5, "#f6ead9"],
      [11, -7.5, 6.5, 11, 6, "#e8f0f6"], [17.5, -1, 5.5, 8, 5.5, "#f3e9e2"], [-7, -11, 7, 12, 6, "#eef4f2"],
    ];
    for (const [x, z, w, h, d, col] of neighbors) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ color: col, map: winTex }));
      m.position.set(x, h / 2 - 0.3, z); m.castShadow = true; m.receiveShadow = true; hub.add(m);
      hub.add(box(w + 0.3, 0.35, d + 0.3, "#ffffff", x, h - 0.12, z));
    }
    for (const [x, z, s] of [[-8.6, 6.4, 1.1], [8.8, 6.2, 1], [-9.4, 1.5, 0.9], [9.6, -3.4, 1.15], [-6.8, 8.6, 0.85], [7.2, 8.8, 0.9], [16.8, 6.8, 1], [-15, 8.4, 1.05]])
      { const t = tree3D(s); t.position.set(x, -0.3, z); hub.add(t); }
    for (const x of [-9, 9]) { // postes
      hub.add(cyl(0.06, 0.06, 3.4, "#3a4a5a", x, 1.4, 7.9));
      hub.add(sph(0.17, "#ffe9a8", x, 3.2, 7.9));
    }
    // carros
    const carCols = ["#c65d5d", "#4a7fa5", "#e8c766", "#7a9e7e"];
    for (let i = 0; i < 4; i++) {
      const car = new THREE.Group();
      car.add(box(2.2, 0.5, 1.05, carCols[i], 0, 0.42, 0));
      car.add(box(1.25, 0.48, 0.95, carCols[i], -0.1, 0.88, 0));
      car.add(box(1.1, 0.36, 0.97, "#cfeaf5", -0.1, 0.9, 0));
      for (const [x, z] of [[-0.75, 0.52], [0.75, 0.52], [-0.75, -0.52], [0.75, -0.52]]) {
        const w = cyl(0.24, 0.24, 0.14, "#222222", x, 0.24, z); w.rotation.x = Math.PI / 2; car.add(w);
      }
      const lane = i % 2;
      car.position.set(-26 + i * 15, -0.25, lane ? 11.1 : 9.3);
      if (lane) car.rotation.y = Math.PI;
      car.userData.dynamic = true; hub.add(car);
      movers.cars.push({ g: car, v: (lane ? -1 : 1) * (3.2 + i * 0.7) });
    }
    for (let i = 0; i < 5; i++) {
      const cl = new THREE.Group();
      const cm = new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.94 });
      for (const [x, y, r] of [[0, 0, 1.5], [1.5, -0.25, 1.1], [-1.5, -0.3, 1.05], [0.5, 0.55, 1.15]]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), cm);
        s.position.set(x, y, 0); s.scale.y = 0.62; cl.add(s);
      }
      cl.position.set(-26 + i * 13, 21 + (i % 3) * 2.4, -16 - (i % 2) * 7);
      cl.userData.dynamic = true; hub.add(cl); movers.clouds.push({ g: cl, v: 0.35 + i * 0.09 });
    }
    for (let i = 0; i < 4; i++) {
      const w = character3D(G.CHARACTERS[i % 6], 0.72);
      w.position.set(-18 + i * 10, -0.2, 7.9);
      w.userData.dynamic = true; hub.add(w); movers.walkers.push({ g: w, v: (i % 2 ? -1 : 1) * 0.9, ph: i * 2 });
    }
  }

  function buildBuilding() {
    buildSurroundings();
    for (let f = 0; f < 7; f++) {
      const fl = G.FLOORS[f], y0 = f * FH;
      const grp = new THREE.Group(); hub.add(grp);
      // laje com borda colorida do departamento
      grp.add(box(BW + 0.5, 0.30, BD + 0.5, fl.color, 0, y0 - 0.15, 0));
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
      floorBalloons[f] = [];
      for (let i = 0; i < 3; i++) {
        const ch = character3D(G.npcCharacter(f, i), 0.90);
        ch.position.set(-2.1 + i * 2.4, y0, 1.7 + ((i + f) % 2) * 0.8);
        ch.rotation.y = 0.5 - i * 0.35;
        grp.add(ch);
        const bal = balloonSprite("!", "#f2c230", "#10233d");
        bal.position.set(ch.position.x + 0.42, y0 + 1.95, ch.position.z);
        bal.scale.set(0.55, 0.55, 1); grp.add(bal);
        floorBalloons[f].push(bal);
      }
      const seal = balloonSprite("✓", "#3d9970", "#ffffff");
      seal.position.set(BW / 2 - 0.55, y0 + FH - 0.55, BD / 2 + 0.25);
      seal.scale.set(0.72, 0.72, 1); seal.visible = false; grp.add(seal);
      floorSeals.push(seal);
    }
    // telhado / terraço
    roofGroup = new THREE.Group(); hub.add(roofGroup);
    const yR = 7 * FH;
    roofGroup.add(box(BW + 0.6, 0.34, BD + 0.6, "#10233d", 0, yR + 0.17, 0));
    const terrace = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD),
      new THREE.MeshLambertMaterial({ map: floorTex("#e6e2d8", "azulejo") }));
    terrace.rotation.x = -Math.PI / 2; terrace.position.y = yR + 0.35;
    terrace.receiveShadow = true; roofGroup.add(terrace);
    // letras DECODE amarelas
    const letters = textSprite("DECODE", { size: 92, fg: "#f2c230", bg: "rgba(0,0,0,0)", pad: 8 });
    letters.material.depthTest = true;
    letters.scale.set(4.6, 1.15, 1);
    letters.position.set(-2.4, yR + 1.25, -2.5);
    roofGroup.add(letters);
    roofGroup.add(box(0.16, 0.9, 0.16, "#5b6b7a", -4.2, yR + 0.75, -2.5));
    roofGroup.add(box(0.16, 0.9, 0.16, "#5b6b7a", -0.6, yR + 0.75, -2.5));
    // heliponto
    const heli = cyl(1.55, 1.55, 0.07, "#3a4a5a", 2.9, yR + 0.39, 0.9, 36); roofGroup.add(heli);
    const hTex = canvasTex(128, 128, (c) => {
      c.strokeStyle = "#e8c766"; c.lineWidth = 7;
      c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke();
      c.fillStyle = "#ffffff"; c.font = "800 64px 'Baloo 2',sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("H", 64, 68);
    });
    const hTop = new THREE.Mesh(new THREE.CircleGeometry(1.5, 36),
      new THREE.MeshBasicMaterial({ map: hTex, transparent: true }));
    hTop.rotation.x = -Math.PI / 2; hTop.position.set(2.9, yR + 0.435, 0.9); roofGroup.add(hTop);
    // gramado + banco + árvores + ar-condicionado
    roofGroup.add(box(3.4, 0.14, 2.2, "#7cc47f", -2.9, yR + 0.42, 1.6));
    roofGroup.add(box(1.3, 0.1, 0.42, "#b08968", -2.9, yR + 0.72, 1.6));
    roofGroup.add(box(1.3, 0.42, 0.09, "#b08968", -2.9, yR + 0.92, 1.38));
    const t1 = tree3D(0.85); t1.position.set(-4.2, yR + 0.48, 2.2); roofGroup.add(t1);
    const t2 = tree3D(0.7); t2.position.set(-1.7, yR + 0.48, 1.0); roofGroup.add(t2);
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
        const rack = box(0.95, 2.5, 0.8, "#22344a", 5.2 + i * 1.1, 1.25, -4.6); g.add(rack);
        for (let j = 0; j < 6; j++) {
          g.add(box(0.78, 0.3, 0.05, "#31465e", 5.2 + i * 1.1, 0.35 + j * 0.38, -4.18));
          const led = sph(0.035, j % 3 ? "#7be0ae" : "#e8c766", 4.92 + i * 1.1, 0.35 + j * 0.38, -4.14);
          led.castShadow = false; g.add(led);
        }
      }
    } else if (f === 1) { // RH: mesa de entrevista + quadro de treinamento
      g.add(box(2.6, 0.1, 1.2, "#e8dcc8", 4.6, 0.78, 3.4));
      for (const [x, z] of [[3.6, 2.6], [5.6, 2.6], [3.6, 4.2], [5.6, 4.2]])
        g.add(box(0.55, 0.75, 0.55, fl.color, x, 0.38, z));
      const tb = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, "Treinamento") }));
      tb.position.set(6.2, 2.7, -RD / 2 + 0.15); g.add(tb);
    } else if (f === 2) { // Financeiro: impressora + arquivos
      g.add(box(1.15, 0.75, 0.9, "#e8edf2", 6.6, 0.62, 1.8));
      g.add(box(0.85, 0.08, 0.6, "#ffffff", 6.6, 1.04, 1.8));
      g.add(box(0.5, 0.16, 0.05, "#22344a", 6.6, 0.82, 2.27));
      for (let i = 0; i < 3; i++) {
        g.add(box(0.95, 1.9, 0.6, "#9db4c6", -6.9 + i * 0.05, 0.95, -0.6 + i * 1.05));
        for (let j = 0; j < 4; j++) g.add(box(0.7, 0.06, 0.05, "#5b6b7a", -6.9 + i * 0.05, 0.35 + j * 0.45, -0.28 + i * 1.05));
      }
    } else if (f === 3) { // Marketing: amostras de cor + telas de campanha
      const cols = ["#c65d5d", "#e07b39", "#e8c766", "#7a9e7e", "#4a7fa5", "#8d7ba8"];
      cols.forEach((col, i) => g.add(box(0.62, 0.95, 0.06, col, -6.4 + i * 0.72, 2.9, -RD / 2 + 0.16)));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(5.9, 2.8, -RD / 2 + 0.15); g.add(scr);
    } else if (f === 4) { // Pré-vendas: telão de demonstração + quadro de arquitetura
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(0.5, 2.85, -RD / 2 + 0.15); g.add(scr);
      g.add(box(4.6, 0.12, 0.5, "#22344a", 0.5, 1.45, -RD / 2 + 0.4));
      const ab = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.9),
        new THREE.MeshBasicMaterial({ map: boardTex(fl.color, "Arquitetura") }));
      ab.position.set(-6.1, 2.75, -RD / 2 + 0.15); g.add(ab);
    } else if (f === 5) { // Comercial: tela de CRM + gráfico de metas
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4),
        new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
      scr.position.set(-4.4, 2.85, -RD / 2 + 0.15); g.add(scr);
      for (let i = 0; i < 4; i++)
        g.add(cyl(0.34, 0.34, 0.7 + i * 0.55, ["#c65d5d", "#e8c766", "#7a9e7e", "#2e6da4"][i], 5.4 + i * 0.85, (0.7 + i * 0.55) / 2, -4.4, 20));
    } else { // Diretoria: mesa de reunião + janelas panorâmicas
      g.add(box(5.2, 0.14, 1.9, "#8a6a48", 0.6, 0.82, 1.2));
      for (const x of [-1.6, 0.6, 2.8]) for (const z of [0.05, 2.35])
        g.add(box(0.62, 0.85, 0.62, "#22344a", x, 0.43, z));
      for (let i = 0; i < 4; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1),
          new THREE.MeshBasicMaterial({ color: 0xbfe6f2 }));
        win.position.set(-5.7 + i * 3.8, 2.55, -RD / 2 + 0.13); g.add(win);
        g.add(box(0.09, 3.1, 0.06, "#ffffff", -5.7 + i * 3.8, 2.55, -RD / 2 + 0.16));
      }
    }
    return g;
  }

  // ---------- sala do andar ----------
  const RW = 16, RD = 11, RH = 4.4;
  const room = new THREE.Group(); room.visible = false; scene.add(room);
  let roomFloor = -1, roomFocus = -1, roomDyn = null;
  const roomPos = (u, v) => new THREE.Vector3((u - 0.5) * RW * 0.88, 0, (0.5 - v) * RD * 0.86);

  function buildRoom(f) {
    while (room.children.length) room.remove(room.children[0]);
    const fl = G.FLOORS[f];
    roomDyn = { balloons: [], magnifiers: [], npcPos: [], objPos: [] };
    // chão da cena + laje da sala
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 44), mat("#93d68f", 1));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0,-0.85,2); ground.receiveShadow = true; room.add(ground);
    room.add(box(RW + 0.7, 0.55, RD + 0.7, fl.color, 0, -0.28, 0));
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD),
      new THREE.MeshLambertMaterial({ map: checkerTex(G.shade(fl.floor, 0.92)) }));
    floorPlane.rotation.x = -Math.PI / 2; floorPlane.position.y = 0.012;
    floorPlane.receiveShadow = true; room.add(floorPlane);
    // paredes fundo + esquerda
    room.add(box(RW, RH, 0.24, fl.floor, 0, RH / 2, -RD / 2));
    room.add(box(RW, RH * 0.26, 0.08, G.shade(fl.floor, 0.8), 0, RH * 0.13, -RD / 2 + 0.17));
    room.add(box(RW, 0.30, 0.08, fl.color, 0, RH - 0.42, -RD / 2 + 0.17));
    room.add(box(0.24, RH, RD, G.shade(fl.floor, 0.84), -RW / 2, RH / 2, 0));
    room.add(box(0.08, 0.30, RD, fl.dark, -RW / 2 + 0.17, RH - 0.42, 0));
    // telão + quadro + relógio na parede de fundos
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7),
      new THREE.MeshBasicMaterial({ map: screenTex(fl.color) }));
    screen.position.set(3.6, RH * 0.62, -RD / 2 + 0.14); room.add(screen);
    room.add(box(4.8, 2.9, 0.1, "#22344a", 3.6, RH * 0.62, -RD / 2 + 0.07));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4),
      new THREE.MeshBasicMaterial({ map: boardTex(fl.color, fl.name) }));
    board.position.set(-4.6, RH * 0.62, -RD / 2 + 0.14); room.add(board);
    const clock = cyl(0.42, 0.42, 0.09, "#ffffff", -0.6, RH * 0.78, -RD / 2 + 0.16, 28);
    clock.rotation.x = Math.PI / 2; room.add(clock);
    room.add(box(0.05, 0.3, 0.04, "#2b2b2b", -0.6, RH * 0.78 + 0.1, -RD / 2 + 0.22));
    const winL = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0),
      new THREE.MeshBasicMaterial({ color: 0xcfeaf5 }));
    winL.rotation.y = Math.PI / 2; winL.position.set(-RW / 2 + 0.14, RH * 0.62, -1.5); room.add(winL);
    room.add(themeProps(f, fl));
    // mobiliário
    const shelf = shelf3D(1.25); shelf.position.set(6.9, 0, -4.4); shelf.rotation.y = -0.12; room.add(shelf);
    const shelf2 = shelf3D(1.1); shelf2.position.set(-7.2, 0, -3.2); shelf2.rotation.y = Math.PI / 2; room.add(shelf2);
    const dA = desk3D(fl.color, 1.15); dA.position.set(-2.6, 0, -3.6); room.add(dA);
    const dB = desk3D(fl.color, 1.15); dB.position.set(1.2, 0, -3.9); dB.rotation.y = 0.12; room.add(dB);
    const sofa = sofa3D(fl.color, 1.1); sofa.position.set(-5.6, 0, 2.6); sofa.rotation.y = 0.5; room.add(sofa);
    const table = cyl(0.85, 0.85, 0.09, "#ffffff", -3.2, 0.78, 0.6, 26); room.add(table);
    room.add(cyl(0.09, 0.13, 0.75, "#8a9aa8", -3.2, 0.38, 0.6));
    for (const [x, z, col] of [[-1.6, 2.9, "#e8c766"], [-0.4, 3.6, "#2a9d8f"]]) {
      const bean = sph(0.62, col, x, 0.34, z); bean.scale.y = 0.62; room.add(bean);
    }
    const rug = box(4.6, 0.04, 2.6, "#f2c230", 2.6, 0.03, 2.4); rug.castShadow = false; room.add(rug);
    const p1 = plant3D(1.3); p1.position.set(7.3, 0, 3.9); room.add(p1);
    const p2 = plant3D(1.1); p2.position.set(-7.4, 0, 4.4); room.add(p2);
    const p3 = plant3D(0.95); p3.position.set(5.6, 0, -4.7); room.add(p3);
    // objetos investigáveis do desafio em foco
    const focusIdx = G.challenge ? G.challenge.idx
      : f * 3 + ([0, 1, 2].find(i => !G.effDone(f * 3 + i)) ?? 0);
    roomFocus = focusIdx;
    const focus = G.CHALLENGES[focusIdx];
    G.OBJ_POS.forEach((pos, i) => {
      const p = roomPos(pos.u, pos.v); roomDyn.objPos.push(p);
      let obj;
      if (i === 0) { obj = desk3D(fl.color, 1.05); obj.rotation.y = 0.4; }
      else if (i === 1) {
        obj = new THREE.Group();
        obj.add(box(1.5, 0.85, 1.1, "#c9a877", 0, 0.43, 0));
        obj.add(box(1.1, 0.7, 0.9, "#dbbc8f", 0.1, 1.2, 0));
        obj.add(box(1.52, 0.1, 0.24, "#a98f68", 0, 0.86, 0));
      } else obj = plant3D(1.5);
      obj.position.copy(p); room.add(obj);
      const label = textSprite(focus.objects[i], { size: 40 });
      label.position.set(p.x, 2.05, p.z); label.scale.multiplyScalar(0.8); room.add(label);
      const mag = balloonSprite("🔎", "#ffffff", "#10233d");
      mag.position.set(p.x + 0.75, 2.75, p.z); mag.scale.set(0.8, 0.8, 1);
      mag.visible = false; room.add(mag);
      roomDyn.magnifiers.push(mag);
    });
    // NPCs com nome + balão (vivos: trabalham, caminham, interagem)
    roomDyn.actors = [];
    G.NPC_POS.forEach((pos, i) => {
      const p = roomPos(pos.u, pos.v); roomDyn.npcPos.push(p);
      const ch = character3D(G.npcCharacter(f, i), 1.34);
      ch.userData.dynamic = true;
      ch.position.copy(p); ch.rotation.y = 0.45 - i * 0.3; room.add(ch);
      roomDyn.actors.push({ g: ch, home: p.clone(), state: "working", timer: 2 + i * 2.3,
        target: p.clone(), phase: i * 1.7, main: i });
      const name = textSprite(fl.npcs[i].name, { size: 42 });
      name.position.set(p.x, 2.85, p.z); name.scale.multiplyScalar(0.95); room.add(name);
      const done = G.effDone(f * 3 + i);
      const bal = balloonSprite(done ? "✓" : "!", done ? "#3d9970" : "#ffffff", done ? "#ffffff" : "#c9a227");
      bal.position.set(p.x + 0.72, 3.65, p.z); room.add(bal);
      roomDyn.balloons.push(bal);
    });
    const AMBIENT = [
      { skin:"#e8b98d", hair:"#3a2a1a", hairStyle:"curto", top:"#5b7a99", topStyle:"camiseta", bottom:"#3a4a5a", shoes:"#fff", glasses:false, beard:false },
      { skin:"#8a5a3b", hair:"#141414", hairStyle:"cacheado", top:"#99a86b", topStyle:"camiseta", bottom:"#2b2b2b", shoes:"#fff", glasses:true, beard:false },
    ];
    AMBIENT.forEach((look, i) => {
      const p = roomPos(0.14 + i * 0.68, 0.55);
      const ch = character3D(look, 1.28);
      ch.userData.dynamic = true; ch.position.copy(p); room.add(ch);
      roomDyn.actors.push({ g: ch, home: p.clone(), state: "walking", timer: 0,
        target: roomPos(0.82 - i * 0.64, 0.42), phase: i * 3.1, main: -1 });
    });
    // jogador (reconstruído a cada frame de posição; grupo persistente)
    roomDyn.player = new THREE.Group(); roomDyn.player.userData.dynamic = true; room.add(roomDyn.player);
    roomDyn.playerBody = null; roomDyn.playerAvatar = -1;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.66, 36),
      new THREE.MeshBasicMaterial({ color: 0xe8c766, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
    roomDyn.ring = ring; roomDyn.player.add(ring);
    roomDyn.playerLabel = null; roomDyn.playerLabelText = "";
    // árvores fora da sala
    for (const [x, z, s] of [[-11, 4, 1.2], [11.5, 3, 1.1], [10, -6, 1.25], [-11.5, -5, 1]])
      { const t = tree3D(s); t.position.set(x, -0.85, z); room.add(t); }
    mergeStatic(room);
    roomFloor = f;
  }

  // ---------- câmera / projeção ----------
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener("resize", resize); resize();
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
      target = new THREE.Vector3(mobile ? 0 : (panel ? 2.6 : 0), mobile && panel ? -2.6 : 0.4, 0);
      halfH = mobile ? 13.4 : Math.max(7.6, 11.6 / aspect * 0.62);
      if (mobile && panel) halfH = 11.8;
    } else if (S.view === "splash" && !mobile) {
      target = new THREE.Vector3(-4.6, 8.4, 0); halfH = Math.max(11.8, 13.5 / aspect);
    } else {
      target = new THREE.Vector3(mobile ? 2.4 : 1.4, 8.6, 0);
      halfH = mobile ? Math.max(16.8, 8.2 / aspect) : Math.max(11.9, 16.5 / aspect);
    }
    camGoal.target.copy(target); camGoal.halfH = halfH * zoomMul;
    const k = G.reduced() || camTarget.distanceTo(camGoal.target) < 0.01 ? 1 : Math.min(1, dt * 3.2);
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
    if (!inRoom) {
      const evolved = G.effDoneCount() >= 21;
      evolvedGroup.visible = evolved;
      for (let f = 0; f < 7; f++) {
        const doneN = [0, 1, 2].filter(i => G.effDone(f * 3 + i)).length;
        floorGlass[f].opacity = evolved ? 0.30 : doneN === 3 ? 0.24 : 0.10 + doneN * 0.035;
        floorSeals[f].visible = doneN === 3;
        floorBalloons[f].forEach((b, i) => {
          b.visible = !G.effDone(f * 3 + i);
          const s = 0.55 * (G.reduced() ? 1 : 1 + Math.sin(t * 4 + i + f) * 0.13);
          b.scale.set(s, s, 1);
        });
      }
      if (!G.reduced()) {
        for (const c of movers.cars) { c.g.position.x += c.v * dt; if (c.g.position.x > 34) c.g.position.x = -34; if (c.g.position.x < -34) c.g.position.x = 34; }
        for (const c of movers.clouds) { c.g.position.x += c.v * dt; if (c.g.position.x > 38) c.g.position.x = -38; }
        for (const w of movers.walkers) {
          w.g.position.x += w.v * dt;
          w.g.position.y = -0.2 + Math.abs(Math.sin(t * 6 + w.ph)) * 0.07;
          w.g.rotation.y = w.v > 0 ? Math.PI / 2.6 : -Math.PI / 2.6;
          if (w.g.position.x > 26) w.g.position.x = -26;
          if (w.g.position.x < -26) w.g.position.x = 26;
        }
      }
      // etiquetas + áreas clicáveis dos andares
      S.hubFloors = [];
      for (let f = 0; f < 7; f++) {
        const y0 = f * FH;
        const c1 = project(new THREE.Vector3(-BW / 2, y0 + FH, BD / 2));
        const c2 = project(new THREE.Vector3(BW / 2, y0, -BD / 2));
        const right = project(new THREE.Vector3(BW / 2, y0 + FH / 2, BD / 2));
        const center = project(new THREE.Vector3(0, y0 + FH / 2, 0));
        S.hubFloors.push({
          f, x: Math.min(c1.x, c2.x), y: Math.min(c1.y, c2.y),
          w: Math.abs(c2.x - c1.x), h: Math.abs(c2.y - c1.y),
          cy: center.y, labelX: right.x + 14,
        });
      }
    } else {
      const focusIdx = G.challenge ? G.challenge.idx : -1;
      if (roomFloor !== S.floor || (focusIdx >= 0 && roomFocus !== focusIdx)) buildRoom(S.floor);
      // jogador
      const pl = S.player, p = roomPos(pl.u, pl.v);
      if (roomDyn.playerAvatar !== G.S.avatar) { /* avatar fica no save */ }
      const avatarIdx = (window.__dac2 ? window.__dac2.state().avatar : 0);
      if (roomDyn.playerAvatar !== avatarIdx) {
        if (roomDyn.playerBody) roomDyn.player.remove(roomDyn.playerBody);
        roomDyn.playerBody = character3D(G.playerCharacter(), 1.38);
        roomDyn.player.add(roomDyn.playerBody);
        roomDyn.playerAvatar = avatarIdx;
      }
      roomDyn.player.position.set(p.x, pl.moving && !G.reduced() ? Math.abs(Math.sin(t * 9)) * 0.09 : 0, p.z);
      roomDyn.playerBody.rotation.y = 0.35;
      const labelText = G.displayName();
      if (roomDyn.playerLabelText !== labelText) {
        if (roomDyn.playerLabel) roomDyn.player.remove(roomDyn.playerLabel);
        roomDyn.playerLabel = textSprite(labelText, { size: 42, fg: "#e8c766", bg: "rgba(16,35,61,.94)" });
        roomDyn.playerLabel.position.set(0, 2.62, 0);
        roomDyn.playerLabel.scale.multiplyScalar(0.82);
        roomDyn.player.add(roomDyn.playerLabel);
        roomDyn.playerLabelText = labelText;
      }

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
        const s = 0.85 * (G.reduced() ? 1 : 1 + Math.sin(t * 4 + i * 1.3) * 0.12);
        b.scale.set(s, s, 1);
        const actor = (roomDyn.actors || []).find(a => a.main === i);
        if (actor) b.position.set(actor.g.position.x + 0.72, 3.65, actor.g.position.z);
      });
      // lupas nas pistas ainda não coletadas (fase investigar)
      const ses = G.challenge;
      const investigating = ses && ses.phase === "investigar";
      const prog = ses ? G.challengeProgress(ses.idx) : null;
      roomDyn.magnifiers.forEach((m, i) => {
        m.visible = !!investigating && !prog.clues.includes(i + 3);
        if (m.visible && !G.reduced()) m.position.y = 2.75 + Math.sin(t * 3.4 + i) * 0.12;
      });
      S.roomHits = [
        ...roomDyn.npcPos.map((p, i) => { const actor = (roomDyn.actors || []).find(a => a.main === i); const base = actor ? actor.g.position : p; const s = project(base.clone().setY(1.6)); return { kind: "npc", i, x: s.x, y: s.y, r: 58 }; }),
        ...roomDyn.objPos.map((p, i) => { const s = project(p.clone().setY(0.9)); return { kind: "obj", i, x: s.x, y: s.y, r: 50 }; }),
      ];
    }
    if (S.view !== lastView || t - lastShadow > 2.5) {
      renderer.shadowMap.needsUpdate = true; lastShadow = t; lastView = S.view;
    }
    renderer.render(scene, camera);
  }
  window.__world3d = { active: true, frame, debug: { renderer, scene, camera } };
}
