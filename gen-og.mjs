#!/usr/bin/env node
// Genera las páginas estáticas /art/<id>/ /grupo/<id>/ /sm/<id>/ de
// app.lasrespuestascatolicas.com, con metadatos Open Graph por destino, para
// que WhatsApp/iMessage/Telegram muestren el TÍTULO y la pintura de la
// pregunta al compartir una liga desde la app. También escribe index.html y
// 404.html (la misma portada). Hermano chico del gen-og.mjs de
// lamisaexplicada-web: mismo contrato de URLs, sin /santo ni /pregunta.
//
//   node gen-og.mjs [ruta/al/content_bundle.json]
//
// Correr después de cambiar contenido y subir el resultado. Filtra
// `pruebas: true`. Una Sección Master `oculta: true` (Navidad) no tiene página
// propia, pero sus preguntas sí: se abren y se comparten desde Explorar.
// Requiere macOS (`sips` para las imágenes).

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://app.lasrespuestascatolicas.com";
const APP = "Las Respuestas Católicas";
const DEFAULT_DESC = "Respuestas claras a las preguntas de la fe católica.";
const APP_STORE_ID = "6836528091";
const PLAY_ID = "com.lasrespuestascatolicas.app";

const root = dirname(fileURLToPath(import.meta.url));
const bundlePath =
  process.argv[2] ??
  join(root, "../LaMisaExplicada/LasRespuestasCatolicas/Resources/content_bundle.json");
const imagesDir = join(dirname(bundlePath), "Images");
const bundle = JSON.parse(readFileSync(bundlePath, "utf8"));

const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
// Texto del editor -> texto plano: sin _cursivas_, **negritas** ni {{ligas|destino}}.
const plain = (s) =>
  String(s ?? "")
    .replace(/\{\{([^|}]*)\|[^}]*\}\}/g, "$1")
    .replaceAll("**", "")
    .replace(/(?<![\p{L}\p{N}])_([^_]+)_(?![\p{L}\p{N}])/gu, "$1")
    .trim();
const recorta = (t, n) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n)).replace(/[\s,;:.—–-]+$/u, "") + "…");

const pages = new Map();
const add = (kind, id, title, desc, image) => {
  if (!id || !title) return;
  pages.set(`${kind}/${id}`, { kind, id, title, desc: desc || DEFAULT_DESC, image: image || null });
};
const walk = (nodes) => {
  for (const node of nodes ?? []) {
    if (node.pruebas === true) continue;
    if (node.type === "article") {
      // La descripción es el «En breve» de la pregunta (su respuesta corta).
      const brief = (node.content ?? []).find((b) => b.type === "brief")?.value;
      add("art", node.id, node.title, node.subtitle || (brief ? recorta(plain(brief), 180) : ""), node.image || node.cardImage);
    }
    if (node.type === "section") {
      add("grupo", node.id, node.title, node.subtitle, node.image || node.cardImage);
      walk(node.subsections);
    }
  }
};
walk(bundle.sections);
for (const sm of bundle.masterSections ?? []) {
  if (sm.pruebas === true) continue;
  if (sm.oculta !== true) add("sm", sm.id, sm.name, sm.intro || sm.homeCard?.subtitle, sm.homeCard?.image);
  walk(sm.sections);
}

// La imagen de la vista previa va horizontal (1200x630) y ligera: las pinturas
// casi cuadradas de 500 KB o más pueden dejar la liga sin imagen en WhatsApp.
const OG_W = 1200;
const OG_H = 630;
const OG_MAX_BYTES = 250 * 1024;
// Altura del recorte por pintura: 0 = pegado arriba, 1 = pegado abajo. Sin
// entrada usa CORTE_NORMAL. Al agregar una pregunta, revisar que su og.jpg no
// corte una cara y, si la corta, ponerla aquí.
const CORTE_NORMAL = 0.3;
const CORTE = {
  "amar-a-dios-sobre-todas-las-cosas": 0.2,
  "bautismo-y-confirmacion": 0.55,
  "como-es-el-cielo": 0.05,
  "dinero-trabajo-y-pobres": 0.2,
  "dios-creo-el-mundo": 0,
  "dios-hombre-o-mujer": 0.05,
  "dios-se-enoja": 0.4,
  "dios-y-hombre-a-la-vez": 0.1,
  "distracciones-y-falta-de-tiempo": 0.1,
  "existe-el-infierno": 0,
  "jesus-fundo-la-iglesia": 0.15,
  "jesus-nacio-el-25-de-diciembre": 0.4,
  "jesus-presente-en-la-eucaristia": 0,
  "jesus-unico-camino": 0.1,
  "matrimonio-orden-uncion": 0.05,
  "matrimonio-y-divorciados": 0.12,
  "para-que-pedirle-a-dios": 0.15,
  "por-que-dios-no-se-muestra": 0,
  "por-que-dios-permite-el-mal": 0.4,
  "por-que-honramos-a-maria": 0.12,
  "que-celebramos-en-navidad": 0.5,
  "que-es-el-pecado": 0.05,
  "que-es-el-purgatorio": 0.6,
  "que-es-la-trinidad": 0,
  "que-es-rezar": 0.1,
  "que-paso-en-pentecostes": 0.75,
  "que-pide-el-cuarto-mandamiento": 0.2,
  "que-son-las-virtudes": 0.12,
  "quien-mueve-todo-lo-que-se-mueve": 0,
  "ser-cristiano-es-cumplir-reglas": 0.5,
  "sexualidad-y-castidad": 0.2,
  "sm-3355bd": 0.08,
  "sm-472a2c": 0.02,
  "sm-c84930": 0.12,
  "son-fiables-los-evangelios": 0.1,
  "todo-tiene-una-causa": 0.15,
};

const sips = (...args) => spawnSync("sips", args.map(String), { encoding: "utf8" });
const medidas = (file) => {
  const out = sips("-g", "pixelWidth", "-g", "pixelHeight", file).stdout ?? "";
  return ["pixelWidth", "pixelHeight"].map((k) => parseInt(out.match(new RegExp(`${k}: (\\d+)`))?.[1] ?? "0", 10));
};
const tmp = mkdtempSync(join(tmpdir(), "lrc-og-"));

// Devuelve { width, height, version } de la imagen escrita, o null si no hay.
const makeOgImage = (entry, dir) => {
  if (!entry.image) return null;
  const src = join(imagesDir, entry.image);
  if (!existsSync(src)) {
    console.warn(`  aviso: ${entry.kind}/${entry.id} usa una imagen que no está: "${entry.image}"`);
    return null;
  }
  const [w, h] = medidas(src);
  if (!w || !h) return null;
  const cw = Math.min(w, Math.round((h * OG_W) / OG_H));
  const ch = Math.min(h, Math.round((w * OG_H) / OG_W));
  const y = Math.round((h - ch) * (CORTE[entry.id] ?? CORTE_NORMAL));
  const x = Math.round((w - cw) / 2);
  const corte = join(tmp, "corte.png");
  // `sips` toma el desfase 0 0 como «centrado»: por eso el 1 mínimo.
  if (sips("-s", "format", "png", "-c", ch, cw, "--cropOffset", Math.max(y, 1), Math.max(x, 1), src, "--out", corte).status !== 0) return null;
  const out = join(dir, "og.jpg");
  const resize = cw > OG_W ? ["-z", OG_H, OG_W] : [];
  for (const q of [80, 72, 64, 56, 48, 40]) {
    if (sips(...resize, "-s", "format", "jpeg", "-s", "formatOptions", q, corte, "--out", out).status !== 0) return null;
    if (statSync(out).size <= OG_MAX_BYTES) break;
  }
  const [width, height] = medidas(out);
  return { width, height, version: createHash("sha256").update(readFileSync(out)).digest("hex").slice(0, 8) };
};

const STYLE = `
    :root { --bg: #F7F5F0; --ink: #1A1A18; --muted: #6B6860; --gold: #B5922A; --accent: #8B1A1A; }
    @media (prefers-color-scheme: dark) {
      :root { --bg: #17160F; --ink: #EDEAE2; --muted: #A6A296; --gold: #D8B25A; --accent: #D0645C; }
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: var(--bg); color: var(--ink);
      font-family: Georgia, "Times New Roman", serif;
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
      padding: 24px; text-align: center;
    }
    .card { max-width: 440px; }
    .hero { width: 100%; aspect-ratio: 1200 / 630; object-fit: cover; border-radius: 14px; margin-bottom: 22px; display: block; }
    .eyebrow { font-family: -apple-system, system-ui, sans-serif; font-size: 11px; letter-spacing: .18em; color: var(--gold); text-transform: uppercase; margin-bottom: 14px; }
    h1 { font-size: 30px; font-weight: 500; line-height: 1.2; text-wrap: balance; }
    .tess { display: flex; gap: 3px; justify-content: center; margin: 18px 0; }
    .tess i { width: 6px; height: 6px; background: var(--gold); }
    .tess i:nth-child(2) { background: var(--accent); }
    .brief { font-size: 17px; line-height: 1.55; font-style: italic; margin-bottom: 16px; }
    p { font-family: -apple-system, system-ui, sans-serif; font-size: 15px; line-height: 1.6; color: var(--muted); }
    p.brief { font-family: Georgia, "Times New Roman", serif; color: var(--ink); }
    .cta-row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 22px; }
    .cta { display: inline-block; padding: 13px 26px; font-family: -apple-system, system-ui, sans-serif; font-size: 15px; font-weight: 600; color: #fff; background: var(--accent); border-radius: 12px; text-decoration: none; }`;

const store = `<div class="cta-row">
      <a class="cta" href="https://apps.apple.com/app/id${APP_STORE_ID}">App&nbsp;Store</a>
      <a class="cta" href="https://play.google.com/store/apps/details?id=${PLAY_ID}">Google&nbsp;Play</a>
    </div>`;
const smartBanner = (url) =>
  `\n  <meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}, app-argument=${url}">`;

const page = ({ kind, id, title, desc }, og) => {
  const url = `${SITE}/${kind}/${encodeURIComponent(id)}`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">${smartBanner(url)}
  <title>${esc(title)} — ${APP}</title>
  <meta property="og:site_name" content="${APP}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${og ? `${url}/og.jpg?v=${og.version}` : `${SITE}/og-cover.png`}">${og ? `
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${og.width}">
  <meta property="og:image:height" content="${og.height}">
  <meta property="og:image:alt" content="${esc(title)}">` : ""}
  <meta name="twitter:card" content="${og ? "summary_large_image" : "summary"}">
  <meta name="description" content="${esc(desc)}">
  <style>${STYLE}
  </style>
</head>
<body>
  <div class="card">
${og ? `    <img class="hero" src="og.jpg?v=${og.version}" alt="">\n` : ""}    <div class="eyebrow">${APP}</div>
    <h1>${esc(title)}</h1>
    <div class="tess"><i></i><i></i><i></i></div>
${kind === "art" && desc !== DEFAULT_DESC ? `    <p class="brief">${esc(desc)}</p>\n` : ""}    <p>La respuesta completa, paso a paso y con sus fuentes, está en la app <strong>${APP}</strong>. Si ya la tienes instalada, este enlace se abre directo en ella.</p>
    ${store}
  </div>
</body>
</html>
`;
};

const home = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">${smartBanner(SITE)}
  <title>${APP}</title>
  <meta property="og:site_name" content="${APP}">
  <meta property="og:title" content="${APP}">
  <meta property="og:description" content="${DEFAULT_DESC}">
  <meta property="og:image" content="${SITE}/og-cover.png">
  <meta name="twitter:card" content="summary">
  <meta name="description" content="${DEFAULT_DESC}">
  <style>${STYLE}
  </style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">${APP}</div>
    <h1>Este contenido vive en la app</h1>
    <div class="tess"><i></i><i></i><i></i></div>
    <p>${DEFAULT_DESC} Si ya tienes <strong>${APP}</strong> instalada, el enlace se abre directo en la app.</p>
    ${store}
  </div>
</body>
</html>
`;

for (const kind of ["art", "grupo", "sm"]) rmSync(join(root, kind), { recursive: true, force: true });
let withImage = 0;
for (const entry of pages.values()) {
  const dir = join(root, entry.kind, entry.id);
  mkdirSync(dir, { recursive: true });
  const og = makeOgImage(entry, dir);
  if (og) withImage += 1;
  writeFileSync(join(dir, "index.html"), page(entry, og));
}
rmSync(tmp, { recursive: true, force: true });
writeFileSync(join(root, "index.html"), home);
writeFileSync(join(root, "404.html"), home);
console.log(`Generadas ${pages.size} páginas (${withImage} con imagen) desde ${bundlePath}`);
