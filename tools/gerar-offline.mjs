// Gera decode-agent-challenge-offline.html: arquivo único, sem rede.
// Inline: CSS (+ fontes OFL em base64), dados, jogo, mundo 3D e Three.js (MIT).
// Uso: node tools/gerar-offline.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const b64 = p => fs.readFileSync(path.join(ROOT, p)).toString("base64");

let css = read("styles.css").replace(/url\("fonts\/([^"]+)"\)/g,
  (_, f) => `url("data:font/woff2;base64,${b64("fonts/" + f)}")`);

// Three.js oficial (MIT): módulo importa o core; no arquivo único os dois
// viram data: URLs ligadas por import map (especificador reescrito).
const coreUrl = "data:text/javascript;base64," + b64("vendor/three.core.min.js");
const moduleSrc = read("vendor/three.module.min.js").replaceAll('"./three.core.min.js"', '"three-core"');
const moduleUrl = "data:text/javascript;base64," + Buffer.from(moduleSrc).toString("base64");
const worldSrc = read("world3d.js").replace('"./vendor/three.module.min.js"', '"three"');

const importMap = JSON.stringify({ imports: { "three": moduleUrl, "three-core": coreUrl } });

let html = read("index.html");
html = html.replace('<link rel="stylesheet" href="styles.css">', `<style>\n${css}\n</style>`);
html = html.replace('<script src="data.js"></script>', `<script>\n${read("data.js")}\n</script>`);
html = html.replace('<script src="game.js"></script>', `<script>\n${read("game.js")}\n</script>`);
html = html.replace('<script type="module" src="world3d.js"></script>',
  `<script type="importmap">${importMap}</script>\n<script type="module">\n${worldSrc}\n</script>`);

const out = path.join(ROOT, "decode-agent-challenge-offline.html");
fs.writeFileSync(out, html);
console.log("gerado:", out, (html.length / 1024).toFixed(0) + " KB");
