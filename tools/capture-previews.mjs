// Draws the main page's preview images into public/img/preview/ from the
// site's own data, so they can be redrawn whenever the data or the palette
// (src/data/palette.js) changes:
//   - stack-*.webp: the five tilted planes of the Explore stack (transparent)
//   - deck-*.webp:  the research cards' maps (840×1050, transparent), all in
//                   one frame and at the title screen's angle (bearing 34°,
//                   the city entering from the right edge), hexagons drawn
//                   as on the title screen (src/scripts/title-hexes.js)
//   - share.jpg:    the title screen at 1200×630, the picture that shows when
//                   a link to the site is shared (src/components/Head.astro)
// The live maps open exactly where these pictures are, so it also checks the
// pictures' geometry against PLANE and CARD in src/data/stack.js.
//
// Needs the dev server running (npm run dev) and Playwright with Chromium:
//   npm i -g playwright && npx playwright install chromium
//   NODE_PATH="$(npm root -g)" node tools/capture-previews.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DRAINS, PEOPLE, PERIODS, RISK, WATER } from "../src/data/palette.js";
import { CARD, PLANE } from "../src/data/stack.js";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright not found. See the comment at the top of this file.");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public/img/preview");
mkdirSync(out, { recursive: true });
const BASE = process.env.SITE_URL || "http://localhost:4321/jal2367_GIS4DP_Final1/";

const browser = await chromium.launch({ args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE, { waitUntil: "domcontentloaded" });

// Everything below runs in the page, so data and tiles load from the site.
const { images, geo } = await page.evaluate(async ({ base, palette }) => {
  const ISMT = palette.PEOPLE; // poorest fifth first
  const WATER = { Rivers: [palette.WATER.river, 1.6], Streams: [palette.WATER.stream, 0.9], Ravines: [palette.WATER.ravine + "80", 0.5] };
  const COLLECTOR = palette.DRAINS.collector;
  const POINT_LEVEL = palette.RISK;
  const LEVEL = { "Muy Alto": 2.6, Alto: 1.9, Medio: 1.4, Bajo: 1.0 };
  const MESH = "rgba(181,169,152,0.5)";
  const PLANE = "rgba(236,226,214,0.24)";

  // Frame of the stack: the basin around the city.
  const BBOX_STACK = [-70.93, -33.66, -70.38, -33.16];
  let X0, X1, Y0, Y1, SPAN;
  const frame = (b) => { X0 = mercX(b[0]); X1 = mercX(b[2]); Y0 = mercY(b[3]); Y1 = mercY(b[1]); SPAN = Math.max(X1 - X0, Y1 - Y0); };
  const THETA = (20 * Math.PI) / 180; // the maps' bearing of -20°, clockwise on screen
  const mercX = (lon) => (lon + 180) / 360;
  const mercY = (lat) => { const r = (lat * Math.PI) / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };

  // Projects lon/lat onto a W×H canvas: rotated by the bearing, squashed
  // vertically by `squash` (1 = flat map seen from above), fit with `pad`.
  function projector(W, H, squash, pad) {
    const flat = (mx, my) => {
      const x = (mx - (X0 + X1) / 2) / SPAN, y = (my - (Y0 + Y1) / 2) / SPAN;
      return [x * Math.cos(THETA) - y * Math.sin(THETA), (x * Math.sin(THETA) + y * Math.cos(THETA)) * squash];
    };
    const c = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].map(([a, b]) => flat(a, b));
    const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
    const s = Math.min((W - 2 * pad) / (Math.max(...xs) - Math.min(...xs)), (H - 2 * pad) / (Math.max(...ys) - Math.min(...ys)));
    const cx = W / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * s;
    const cy = H / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2) * s;
    const merc = (mx, my, lift = 0) => { const [x, y] = flat(mx, my); return [cx + x * s, cy + y * s - lift]; };
    return { merc, ll: (lon, lat) => merc(mercX(lon), mercY(lat)), corners: c.map(([x, y]) => [cx + x * s, cy + y * s]), s };
  }

  const cache = {};
  const json = (u) => (cache[u] ||= fetch(u).then((r) => r.json()));
  const data = (name) => json(base + "data/" + name);

  function trace(ctx, P, geom) {
    const ring = (coords) => coords.forEach(([lon, lat], i) => { const [x, y] = P.ll(lon, lat); ctx[i ? "lineTo" : "moveTo"](x, y); });
    const t = geom && geom.type;
    if (t === "LineString") ring(geom.coordinates);
    else if (t === "MultiLineString" || t === "Polygon") geom.coordinates.forEach(ring);
    else if (t === "MultiPolygon") geom.coordinates.forEach((p) => p.forEach(ring));
  }
  async function lines(ctx, P, file, style) {
    const d = await data(file);
    const groups = new Map();
    for (const f of d.features) {
      const st = style(f.properties || {});
      if (!st) continue;
      const k = st.join("|");
      if (!groups.has(k)) groups.set(k, { st, path: new Path2D() });
      trace(groups.get(k).path, P, f.geometry);
    }
    ctx.lineJoin = ctx.lineCap = "round";
    // Neon: a wide faint stroke under each line, like the map's -glow layers.
    for (const { st: [color, width], path } of groups.values()) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.22; ctx.lineWidth = width * 3.5; ctx.stroke(path);
      ctx.globalAlpha = 1; ctx.lineWidth = width; ctx.stroke(path);
    }
  }
  async function fills(ctx, P, file, color) {
    const d = await data(file);
    const groups = new Map();
    for (const f of d.features) {
      const c = color(f.properties || {});
      if (!c) continue;
      if (!groups.has(c)) groups.set(c, new Path2D());
      trace(groups.get(c), P, f.geometry);
    }
    for (const [c, path] of groups) { ctx.fillStyle = c; ctx.fill(path); }
  }
  async function points(ctx, P, file, k) {
    const d = await data(file);
    const order = ["Bajo", "Medio", "Alto", "Muy Alto"];
    const fs = [...d.features].sort((a, b) => order.indexOf(a.properties.nivel) - order.indexOf(b.properties.nivel));
    for (const f of fs) {
      const [x, y] = P.ll(...f.geometry.coordinates);
      ctx.fillStyle = POINT_LEVEL[f.properties.nivel] || POINT_LEVEL.Medio;
      ctx.globalAlpha = f.properties.nivel === "Muy Alto" ? 1 : 0.85;
      ctx.beginPath(); ctx.arc(x, y, (LEVEL[f.properties.nivel] || 1) * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  async function terrain(ctx, P, rows, cols, liftPx) {
    const style = await json(base + "data/Basemap.GIS4DP.json");
    const tj = await json(style.sources.terrain.url);
    const z = 9, size = 512, n = 2 ** z;
    const tx0 = Math.floor(X0 * n), tx1 = Math.floor(X1 * n), ty0 = Math.floor(Y0 * n), ty1 = Math.floor(Y1 * n);
    const cv = document.createElement("canvas");
    cv.width = (tx1 - tx0 + 1) * size; cv.height = (ty1 - ty0 + 1) * size;
    const c2 = cv.getContext("2d", { willReadFrequently: true });
    const jobs = [];
    for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
      jobs.push(new Promise((res) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { c2.drawImage(im, (x - tx0) * size, (y - ty0) * size, size, size); res(); }; im.onerror = res; im.src = tj.tiles[0].replace("{z}", z).replace("{x}", x).replace("{y}", y); }));
    }
    await Promise.all(jobs);
    const px = c2.getImageData(0, 0, cv.width, cv.height).data;
    const elev = (mx, my) => {
      const i = (Math.floor(((my - ty0 / n) * n) * size) * cv.width + Math.floor(((mx - tx0 / n) * n) * size)) * 4;
      return -10000 + (px[i] * 65536 + px[i + 1] * 256 + px[i + 2]) * 0.1;
    };
    const pts = [];
    for (let r = 0; r <= rows; r++) {
      pts.push([]);
      for (let c = 0; c <= cols; c++) {
        const mx = X0 + (c / cols) * (X1 - X0), my = Y0 + (r / rows) * (Y1 - Y0);
        pts[r].push(P.merc(mx, my, Math.max(0, elev(mx, my) - 450) * liftPx / 4000));
      }
    }
    ctx.strokeStyle = MESH; ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const row of pts) row.forEach(([x, y], c) => (c ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let c = 0; c <= cols; c++) pts.forEach((row, r) => { const [x, y] = row[c]; ctx[r ? "lineTo" : "moveTo"](x, y); });
    ctx.stroke();
  }

  const period = (y) => (palette.PERIODS.find((p) => y < p.to) || palette.PERIODS.at(-1)).color;
  const water = (p) => WATER[p.TIPO] || null;

  // Each drawing: what goes on a plane (or a card face).
  const draw = {
    basin: async (ctx, P, k) => { await terrain(ctx, P, 40, 56, 26 * k); await lines(ctx, P, "hidrografia.geojson", (p) => water(p) && [water(p)[0], water(p)[1] * k]); },
    collectors: (ctx, P, k) => lines(ctx, P, "sistema_colector.geojson", () => [COLLECTOR, 1.4 * k]),
    urban: (ctx, P) => fills(ctx, P, "Hexa_sized.geojson", (p) => period(p.Year_Mean)),
    social: (ctx, P) => fills(ctx, P, "Hexa_ismt.geojson", (p) => ISMT[p.ISMT_q - 1]),
    points: (ctx, P, k) => points(ctx, P, "puntos_criticos_invierno.geojson", k),
    rivers: (ctx, P, k) => lines(ctx, P, "hidrografia.geojson", (p) => water(p) && [water(p)[0], water(p)[1] * k * 1.2]),
  };

  const result = {}, geo = {};
  frame(BBOX_STACK);
  geo.PLANE = { scale: projector(1000, 360, 0.42, 24).s / SPAN };
  // Stack planes: 1000×360 px (up to 500×180 CSS px at 2×), transparent.
  for (const name of ["basin", "collectors", "urban", "social", "points"]) {
    const cv = document.createElement("canvas");
    cv.width = 1000; cv.height = 360;
    const ctx = cv.getContext("2d");
    const P = projector(1000, 360, 0.42, 24);
    // the plane
    ctx.strokeStyle = PLANE; ctx.lineWidth = 2;
    ctx.beginPath(); P.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = "rgba(21,17,13,0.6)"; ctx.fill(); ctx.stroke();
    if (name === "basin") {
      await terrain(ctx, P, 40, 56, 72);
      ctx.save(); ctx.clip();
      await lines(ctx, P, "hidrografia.geojson", (p) => water(p) && [water(p)[0], water(p)[1] * 2.2]);
      ctx.restore();
    } else {
      ctx.save(); ctx.clip();
      await draw[name](ctx, P, name === "points" ? 1.5 : 2.4);
      ctx.restore();
    }
    result["stack-" + name] = cv.toDataURL("image/webp", 0.9);
  }
  // Research card maps. One frame for all four, fitted to the hexagon
  // layer: like the title screen but less cropped, so the whole city reads
  // at card size.
  {
    const W = 840, H = 1050;
    const B = ((20 + 14) * Math.PI) / 180; // the title screen's bearing
    const rot = (mx, my) => [mx * Math.cos(B) - my * Math.sin(B), mx * Math.sin(B) + my * Math.cos(B)];
    const { radius, hexes } = await json(base + "data/title_hexes.json");
    const rh = hexes.map(([lon, lat]) => rot(mercX(lon), mercY(lat)));
    const xs = rh.map((p) => p[0]), ys = rh.map((p) => p[1]);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const sc = Math.max((H * 0.98) / (box.y1 - box.y0), (W * 1.02) / (box.x1 - box.x0));
    const ox = W * 1.06 - box.x1 * sc, oy = H * 0.44 - ((box.y0 + box.y1) / 2) * sc;
    geo.CARD = { scale: sc, x: ox, y: oy };
    const P = { ll: (lon, lat) => { const [x, y] = rot(mercX(lon), mercY(lat)); return [ox + x * sc, oy + y * sc]; } };
    const R = (radius / 360) * sc * 0.92;
    const hex = (ctx, x, y, r) => { for (let k = 0; k < 6; k++) { const a = B + (Math.PI / 3) * k; const px = x + r * Math.cos(a), py = y + r * Math.sin(a); ctx[k ? "lineTo" : "moveTo"](px, py); } ctx.closePath(); };
    const hexFill = (ctx, items) => {
      const groups = new Map();
      for (const [x, y, c] of items) { if (!groups.has(c)) groups.set(c, new Path2D()); hex(groups.get(c), x, y, R); }
      for (const [c, path] of groups) { ctx.fillStyle = c; ctx.fill(path); }
    };
    const faces = {
      risk: async (ctx) => hexFill(ctx, hexes.map(([lon, lat, , yMean]) => [...P.ll(lon, lat), period(yMean)])),
      social: async (ctx) => {
        const d = await data("Hexa_ismt.geojson");
        hexFill(ctx, d.features.filter((f) => f.properties.ISMT_q).map((f) => {
          const ring = f.geometry.coordinates[0].slice(0, -1);
          const lon = ring.reduce((a, p) => a + p[0], 0) / ring.length, lat = ring.reduce((a, p) => a + p[1], 0) / ring.length;
          return [...P.ll(lon, lat), ISMT[f.properties.ISMT_q - 1]];
        }));
      },
      collectors: (ctx) => lines(ctx, P, "sistema_colector.geojson", () => [COLLECTOR, 2.4]),
      trigger: (ctx) => lines(ctx, P, "hidrografia.geojson", (p) => water(p) && [water(p)[0], water(p)[1] * 2]),
    };
    for (const [name, fn] of Object.entries(faces)) {
      const cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const ctx = cv.getContext("2d");
      await fn(ctx);
      result["deck-" + name] = cv.toDataURL("image/webp", 0.9);
    }
  }
  return { images: result, geo };
}, { base: BASE, palette: { DRAINS, PEOPLE, PERIODS, RISK, WATER } });

for (const [name, url] of Object.entries(images)) {
  writeFileSync(join(out, name + ".webp"), Buffer.from(url.split(",")[1], "base64"));
  console.log(name + ".webp");
}
for (const [name, used] of Object.entries({ PLANE, CARD })) for (const [k, now] of Object.entries(geo[name])) {
  if (Math.abs(now - used[k]) > 0.01) console.warn(`${name}.${k} in src/data/stack.js is ${used[k]}, but the new pictures have ${now.toFixed(3)}: change it there`);
}

// The title screen, without what only makes sense on the page.
await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(BASE, { waitUntil: "load" });
await page.waitForSelector(".title-screen.is-lit");
await page.addStyleTag({ content: ".title-cue, .title-key { display: none !important; }" });
await page.waitForTimeout(500);
await page.screenshot({ path: join(out, "share.jpg"), type: "jpeg", quality: 88 });
console.log("share.jpg");

await browser.close();
