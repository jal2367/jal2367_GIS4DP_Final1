// Layer rail (Santiago Map): a dark frosted panel on the far left with the
// site name and page links on top, then the map's layers drawn as a tilted,
// exploded stack, data on top and the basemap at the bottom. Each card draws
// that layer's real geometry; clicking a card shows or hides the layer on the
// map. Styled in src/styles/global.css (.layer-rail), set up by
// src/scripts/map-panels.js.

import { DRAINS, PEOPLE, periodOf, PERIODS as GROWTH, RISK, WATER } from "../data/palette.js";

// Common footprint for every card, so the planes line up like one stack.
const BBOX = [-70.97, -33.645, -70.16, -33.08]; // west, south, east, north: the Province of Santiago (32 comunas)
const BEARING = -20; // the maps' bearing, so the drawings face the same way
const SQUASH = 0.42; // vertical squash of the tilted plane
const CARD_H = 104; // CSS px per card (drawn size; collapsed cards show the middle 74 px)
// Every card draws the province at the same scale: the plane fits this height
// (inside the 74 px a collapsed card shows), whatever the card's state.
const PLANE_H = 72;

// Colours: src/data/palette.js, the same as the map layers.
const periodColor = (y) => periodOf(y).color;
// ISMT fifths (1 = poorest), as the ismt-q* layers in src/maps/full-page.yaml.
const ISMT_FIFTHS = ["Poorest fifth", "Second", "Middle", "Fourth", "Richest fifth"].map((label, i) => [label, PEOPLE[i]]);

// The cards for each map, top to bottom. `layers` are map layer ids (a
// function for layers found by name); `draw` says what to draw and how.
const SATELLITE = { label: "Satellite", swatch: "#bfc3c8", section: "base", layers: ["satellite"], startOff: true, draw: { kind: "satellite" } };
const TERRAIN = { label: "Terrain", swatch: "#8fb0c8", section: "base", layers: ["hillshade"], terrain: true, draw: { kind: "terrain" } };
// Santiago Map (src/maps/full-page.yaml): growth, then hydrography, then
// the base layers. Hydrography colours as in the map file: aquamarines for
// natural water (deepest for rivers to palest for ravines), electric blues
// for engineered water (deepest for the collector network to palest for
// reservoirs). Cards with `parts` get a pill per part (in the side panel).
// `section` ties a card to a side-panel section (growth, hydro or base):
// its on/off switch and its colour.
// No card uses it today; it is exported so it stays at hand for the planned
// layer (see the note in STACK).
export function placeholderGroup(section, count, swatch, color) {
  return Array.from({ length: count }, (_, i) => ({
    label: `Layer ${i + 1}`, swatch, section, placeholder: true, layers: [],
    draw: { kind: "placeholder", color },
  }));
}
const STACK = [
  // Placeholders for layers still to come: no data yet, so each card shows
  // an empty grid plane and its switch changes nothing on the map. Each
  // placeholder group has its own sub-layer cards ("Layer 1"...),
  // stacked closer together like Hydrography's two cards. To make one real,
  // give it a name, `layers` (map layer ids) and a `draw` like the others.
  // Socio-material index (ISMT, 2017 Census) per hexagon, by fifth city-wide:
  // a pill per fifth, poorest brightest, as the map layers ismt-q1...q5.
  {
    label: "Socio-material (ISMT)", swatch: [PEOPLE[3], PEOPLE[0]], section: "social",
    parts: ISMT_FIFTHS.map(([label, color], i) => ({
      label, color, layers: [`ismt-q${i + 1}`, ...(i ? [] : ["ismt-q1-glow"])], drawLayer: `ismt-q${i + 1}`, where: (p) => p.ISMT_q === i + 1, width: 0.5,
    })),
  },
  // ...placeholderGroup("criticos", 1, "#ffa31a", "#ffa31a"), hidden until
  // the critical points layer it stands for has data.
  // Puntos críticos de invierno (SENAPRED 2026): graduated magenta by nivel
  // de riesgo, white-hot for the worst, a pill per level.
  {
    label: "Puntos críticos, winter 2026", swatch: [RISK.Medio, RISK["Muy Alto"]], section: "hash",
    parts: [
      { label: "Very high", color: RISK["Muy Alto"], layers: ["pc-muy-alto", "pc-muy-alto-glow"], drawLayer: "pc-muy-alto", where: (p) => p.nivel === "Muy Alto", width: 1.6 },
      { label: "High", color: RISK.Alto, layers: ["pc-alto"], drawLayer: "pc-alto", where: (p) => p.nivel === "Alto", width: 1.3 },
      { label: "Medium", color: RISK.Medio, layers: ["pc-medio"], drawLayer: "pc-medio", where: (p) => p.nivel === "Medio", width: 1.1 },
      { label: "Low", color: RISK.Bajo, layers: ["pc-bajo"], drawLayer: "pc-bajo", where: (p) => p.nivel === "Bajo", width: 0.9 },
    ],
  },
  // Risk hotspots: risk-weighted kernel density of the puntos críticos (map
  // layer pc-density), its own card in the same group.
  {
    label: "Risk hotspots", swatch: [RISK.Medio, RISK["Muy Alto"]], section: "hash",
    parts: [
      { label: "Risk-weighted density", color: RISK.Alto, layers: ["pc-density"], drawLayer: "pc-density", heat: true },
    ],
  },
  {
    label: "Urbanization", swatch: [GROWTH[0].color, GROWTH[4].color], section: "growth",
    layers: (map) => map.getLayersOrder().filter((id) => id.startsWith("hexa-")),
    draw: { kind: "vector", layer: "hexa-sized-1576-1751", width: 0.6, glow: true, color: (p) => periodColor(p.Year_Mean) },
  },
  {
    label: "Natural features", swatch: [WATER.river, WATER.ravine], section: "hydro",
    parts: [
      { label: "Rivers", color: WATER.river, layers: ["hydro-rivers", "hydro-rivers-glow"], drawLayer: "hydro-rivers", where: (p) => p.TIPO === "Rivers", width: 0.9 },
      { label: "Streams", color: WATER.stream, layers: ["hydro-streams", "hydro-streams-glow"], drawLayer: "hydro-streams", where: (p) => p.TIPO === "Streams", width: 0.7 },
      { label: "Ravines", color: WATER.ravine, layers: ["hydro-ravines", "hydro-ravines-glow"], drawLayer: "hydro-ravines", where: (p) => p.TIPO === "Ravines", width: 0.4, alpha: 0.5 },
    ],
  },
  {
    label: "Engineered features", swatch: [DRAINS.collector, DRAINS.reservoir], section: "hydro",
    parts: [
      { label: "Collector", color: DRAINS.collector, layers: ["sistema-colector", "sistema-colector-glow"], drawLayer: "sistema-colector", width: 0.8 },
      { label: "Canals", color: DRAINS.canal, layers: ["hydro-canals", "hydro-canals-glow"], drawLayer: "hydro-canals", where: (p) => p.TIPO === "Canals", width: 0.6 },
      { label: "Reservoirs", color: DRAINS.reservoir, layers: ["hydro-reservoirs", "hydro-reservoirs-glow"], drawLayer: "hydro-reservoirs", where: (p) => p.TIPO === "Reservoirs and ponds", width: 0.7 },
    ],
  },
  // Collector density per comuna (km of collector per km2 built): glowing
  // circles in the collectors' blue, area proportional to the density.
  {
    label: "Collector density", swatch: DRAINS.collector, section: "hydro",
    parts: [
      { label: "km per km² built", color: DRAINS.collector, layers: ["colector-density", "colector-density-glow"], drawLayer: "colector-density", bubbles: true },
    ],
  },
  {
    label: "Comunas", swatch: "#9aa4ac", section: "base",
    layers: ["comunas-fill", "comunas-shadow", "comunas-outline", "comunas-labels", "comunas-metro-outline", "comunas-metro-labels"],
    draw: { kind: "vector", layer: "comunas-outline", width: 0.7, color: () => "#b8c0c6" },
  },
  SATELLITE,
  TERRAIN,
];

// ---- geometry: lon/lat -> point on the tilted plane of a card ----

const mercX = (lon) => (lon + 180) / 360;
const mercY = (lat) => {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
};
const X0 = mercX(BBOX[0]), X1 = mercX(BBOX[2]);
const Y0 = mercY(BBOX[3]), Y1 = mercY(BBOX[1]);
const THETA = (-BEARING * Math.PI) / 180; // clockwise on screen

// Every plane is the same rectangle as the Explore preview on the main page
// (tools/capture-previews.mjs BBOX_STACK: the basin around the city), with
// the same tilt (bearing -20°, squash 0.42).
const FRAME = [-70.93, -33.66, -70.38, -33.16]; // west, south, east, north
const CITY = [(mercX(FRAME[0]) + mercX(FRAME[2])) / 2, (mercY(FRAME[1]) + mercY(FRAME[3])) / 2];
const FSPAN = Math.max(mercX(FRAME[2]) - mercX(FRAME[0]), mercY(FRAME[1]) - mercY(FRAME[3]));
function footprint() {
  return [[FRAME[0], FRAME[3]], [FRAME[2], FRAME[3]], [FRAME[2], FRAME[1]], [FRAME[0], FRAME[1]]]
    .map(([lon, lat]) => [mercX(lon), mercY(lat)]);
}
// Convex hull (monotone chain) of screen points.
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half([...p].reverse())];
}
function makeProjector(W, H) {
  const flat = (mx, my) => {
    const x = (mx - CITY[0]) / FSPAN;
    const y = (my - CITY[1]) / FSPAN;
    return [x * Math.cos(THETA) - y * Math.sin(THETA), (x * Math.sin(THETA) + y * Math.cos(THETA)) * SQUASH];
  };
  const corners = footprint().map(([a, b]) => flat(a, b));
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const scale = Math.min((W - 8) / (Math.max(...xs) - Math.min(...xs)), PLANE_H / (Math.max(...ys) - Math.min(...ys)));
  // Pushed to the right: the layer's name sits over the plane's left side.
  const cx = W - 6 - Math.max(...xs) * scale;
  const cy = H / 2 + 4 - ((Math.max(...ys) + Math.min(...ys)) / 2) * scale;
  const fromMerc = (mx, my, lift = 0) => {
    const [x, y] = flat(mx, my);
    return [cx + x * scale, cy + y * scale - lift];
  };
  return {
    lonLat: (lon, lat, lift) => fromMerc(mercX(lon), mercY(lat), lift),
    merc: fromMerc,
    corners: corners.map(([x, y]) => [cx + x * scale, cy + y * scale]),
  };
}

// The plane every card sits on: a dark, see-through sheet with a hairline
// edge, as on the main page, so the planes above hide the ones below.
function drawPlane(ctx, proj) {
  const c = proj.corners;
  ctx.save();
  ctx.beginPath();
  c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = "rgba(21,17,13,0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(236,226,214,0.24)";
  ctx.lineWidth = 0.75;
  ctx.stroke();
  ctx.restore();
}

// ---- data ----

const jsonCache = new Map();
function getJSON(url) {
  if (!jsonCache.has(url)) jsonCache.set(url, fetch(url).then((r) => r.json()));
  return jsonCache.get(url);
}
function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
// The GeoJSON behind a map layer (the map library passes it in as data).
async function layerData(map, layerId) {
  const layer = map.getLayer(layerId);
  const src = layer && map.getSource(layer.source);
  if (!src) return null;
  if (src.getData) return src.getData();
  return typeof src._data === "string" ? getJSON(src._data) : src._data || null;
}
// Tiles covering the footprint at zoom z, drawn onto one canvas in web
// mercator; returns the canvas and its mercator extent.
async function mosaic(template, z, size) {
  const n = 2 ** z;
  const tx0 = Math.floor(X0 * n), tx1 = Math.floor(X1 * n);
  const ty0 = Math.floor(Y0 * n), ty1 = Math.floor(Y1 * n);
  const canvas = document.createElement("canvas");
  canvas.width = (tx1 - tx0 + 1) * size;
  canvas.height = (ty1 - ty0 + 1) * size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const jobs = [];
  for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
    const url = template.replace("{z}", z).replace("{x}", x).replace("{y}", y);
    jobs.push(loadImage(url).then((img) => img && ctx.drawImage(img, (x - tx0) * size, (y - ty0) * size, size, size)));
  }
  await Promise.all(jobs);
  return { ctx, canvas, mx0: tx0 / n, my0: ty0 / n, mspan: (tx1 - tx0 + 1) / n, myspan: (ty1 - ty0 + 1) / n };
}
function sampler(m) {
  const data = m.ctx.getImageData(0, 0, m.canvas.width, m.canvas.height).data;
  return (mx, my) => {
    const px = Math.floor(((mx - m.mx0) / m.mspan) * m.canvas.width);
    const py = Math.floor(((my - m.my0) / m.myspan) * m.canvas.height);
    const i = (py * m.canvas.width + px) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
}

// ---- drawings ----

// Points closer than about half a pixel on the card are skipped: a card is
// ~200 px across, so the 24,000 hydrography lines need only a fraction of
// their points, which keeps drawing fast.
function strokeGeometry(ctx, proj, geom) {
  const line = (coords) => {
    let px = Infinity, py = Infinity;
    coords.forEach(([lon, lat], i) => {
      const [x, y] = proj.lonLat(lon, lat);
      if (!i) { ctx.moveTo(x, y); px = x; py = y; return; }
      if (Math.abs(x - px) + Math.abs(y - py) < 0.6 && i < coords.length - 1) return;
      ctx.lineTo(x, y); px = x; py = y;
    });
  };
  const t = geom && geom.type;
  if (t === "LineString") line(geom.coordinates);
  else if (t === "MultiLineString" || t === "Polygon") geom.coordinates.forEach(line);
  else if (t === "MultiPolygon") geom.coordinates.forEach((poly) => poly.forEach(line));
  else if (t === "Point") {
    const [x, y] = proj.lonLat(geom.coordinates[0], geom.coordinates[1]);
    ctx.moveTo(x + 0.7, y);
    ctx.arc(x, y, 0.7, 0, Math.PI * 2);
  }
}

const groupCache = new WeakMap(); // data -> Map(key -> Map(colour -> geometries))
function groupedGeometries(data, spec) {
  let perData = groupCache.get(data);
  if (!perData) { perData = new Map(); groupCache.set(data, perData); }
  const key = `${spec.layer}|${spec.where}|${spec.color}`;
  let byColor = perData.get(key);
  if (byColor) return byColor;
  byColor = new Map();
  for (const f of data.features) {
    const p = f.properties || {};
    if (spec.where && !spec.where(p)) continue;
    const c = spec.color(p);
    if (!byColor.has(c)) byColor.set(c, []);
    byColor.get(c).push(f.geometry);
  }
  perData.set(key, byColor);
  return byColor;
}

async function drawVector(ctx, proj, map, spec) {
  const data = await layerData(map, spec.layer);
  if (!data || !data.features || !data.features.length) return false;
  ctx.lineWidth = spec.width;
  ctx.lineJoin = "round";
  // Group by colour so each colour is one path (sorted once per layer and
  // filter, then reused on every redraw).
  const byColor = groupedGeometries(data, spec);
  for (const [color, geoms] of byColor) {
    const path = new Path2D();
    geoms.forEach((g) => strokeGeometry(path, proj, g));
    // Neon glow, like the map's "-glow" layers: a wider, faint stroke under
    // the line (much cheaper than a canvas blur on thousands of lines).
    if (spec.glow) {
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = spec.width * 3.5;
      ctx.strokeStyle = color;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = spec.width;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  }
  return true;
}

// Density preview: every point as a soft, faint blob (stronger for higher
// risk) added on top of the others, so clusters build up into a glow like
// the map's risk-weighted heatmap.
async function drawHeat(ctx, proj, map, part) {
  const data = await layerData(map, part.drawLayer);
  if (!data || !data.features || !data.features.length) return false;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = part.color;
  // Same risk weights as the map's heatmap (Bajo 0.5 ... Muy Alto 8).
  const W = { "Muy Alto": 8, Alto: 3, Medio: 1, Bajo: 0.5 };
  for (const f of data.features) {
    if (!f.geometry || f.geometry.type !== "Point") continue;
    ctx.globalAlpha = Math.min(0.5, 0.03 * (W[f.properties && f.properties.nivel] || 0.5));
    const [x, y] = proj.lonLat(f.geometry.coordinates[0], f.geometry.coordinates[1]);
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return true;
}

// Bubble preview: a feathered circle per point, area proportional to its
// collector density, like the map layer.
async function drawBubbles(ctx, proj, map, part) {
  const data = await layerData(map, part.drawLayer);
  if (!data || !data.features || !data.features.length) return false;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const f of data.features) {
    const [x, y] = proj.lonLat(f.geometry.coordinates[0], f.geometry.coordinates[1]);
    const r = 2.6 * Math.sqrt(f.properties.Density_km_per_km2 || 0);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8);
    g.addColorStop(0, part.color);
    g.addColorStop(0.45, part.color + "aa");
    g.addColorStop(1, part.color + "00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return true;
}

// A card with parts draws only the parts switched on, each in its colour.
async function drawParts(ctx, proj, map, parts) {
  let ok = true;
  for (const part of parts) {
    if (!part.on) continue;
    if (part.bubbles) { const drew = await drawBubbles(ctx, proj, map, part); ok = ok && drew !== false; continue; }
    if (part.heat) { const drew = await drawHeat(ctx, proj, map, part); ok = ok && drew !== false; continue; }
    const color = part.alpha ? hexAlpha(part.color, part.alpha) : part.color;
    const drew = await drawVector(ctx, proj, map, {
      layer: part.drawLayer, where: part.where, width: part.width, glow: true, color: () => color,
    });
    ok = ok && drew !== false;
  }
  return ok;
}
function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Placeholder card: a faint grid on the plane in the layer's colour.
function drawPlaceholder(ctx, proj, color) {
  const N = 8;
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.6;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const a = proj.merc(X0 + t * (X1 - X0), Y0), b = proj.merc(X0 + t * (X1 - X0), Y1);
    const c = proj.merc(X0, Y0 + t * (Y1 - Y0)), d = proj.merc(X1, Y0 + t * (Y1 - Y0));
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

async function drawSatellite(ctx, proj, map) {
  const src = map.getSource("satellite");
  if (!src) return;
  // Tiles listed in the style, or a TileJSON link (MapTiler) to look them up.
  const template = src.tiles ? src.tiles[0] : src.url ? ((await getJSON(src.url)).tiles || [])[0] : null;
  if (!template) return;
  const m = await mosaic(template, 10, src.tileSize || 256);
  const sample = sampler(m);
  // Halftone: a dot per grid cell, sized by how bright the image is there.
  const COLS = 70, ROWS = 50;
  ctx.fillStyle = "rgba(201,205,210,0.8)";
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const mx = X0 + ((c + 0.5) / COLS) * (X1 - X0);
    const my = Y0 + ((r + 0.5) / ROWS) * (Y1 - Y0);
    const [R, G, B] = sample(mx, my);
    const lum = (0.3 * R + 0.59 * G + 0.11 * B) / 255;
    const rad = Math.min(0.9, lum * lum * 1.8);
    if (rad < 0.2) continue;
    const [x, y] = proj.merc(mx, my);
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

async function drawTerrain(ctx, proj, map) {
  const src = map.getSource("terrain");
  if (!src || !src.url) return;
  const tilejson = await getJSON(src.url);
  const template = tilejson.tiles && tilejson.tiles[0];
  if (!template) return;
  const m = await mosaic(template, 9, 512);
  const sample = sampler(m);
  const elev = (mx, my) => {
    const [R, G, B] = sample(mx, my);
    return -10000 + (R * 65536 + G * 256 + B) * 0.1;
  };
  // Wireframe mesh lifted by elevation.
  const COLS = 46, ROWS = 32, LIFT = 24 / 4000;
  const pts = [];
  for (let r = 0; r <= ROWS; r++) {
    pts.push([]);
    for (let c = 0; c <= COLS; c++) {
      const mx = X0 + (c / COLS) * (X1 - X0);
      const my = Y0 + (r / ROWS) * (Y1 - Y0);
      pts[r].push(proj.merc(mx, my, Math.max(0, elev(mx, my) - 400) * LIFT));
    }
  }
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = "rgba(143,176,200,0.75)";
  ctx.beginPath();
  for (let r = 0; r <= ROWS; r++) pts[r].forEach(([x, y], c) => (c ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  for (let c = 0; c <= COLS; c++) pts.forEach((row, r) => { const [x, y] = row[c]; ctx[r ? "lineTo" : "moveTo"](x, y); });
  ctx.stroke();
}

// Draws one card; resolves true once its layer's data was there to draw
// (false means "try again later", e.g. data still loading, rail not laid out).
async function drawCard(canvas, map, spec) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = CARD_H;
  if (!W) return false;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const proj = makeProjector(W, H);
  drawPlane(ctx, proj);
  // Keep each drawing on its plane (terrain may rise above it).
  // (Terrain's mountains may rise above the plane, but stay inside the
  // outline swept straight up.)
  const outline = spec.kind === "terrain"
    ? hull([...proj.corners, ...proj.corners.map(([x, y]) => [x, y - 30])])
    : proj.corners;
  ctx.save();
  ctx.beginPath();
  outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  let ok = true;
  try {
    if (spec.kind === "vector") ok = await drawVector(ctx, proj, map, spec);
    else if (spec.kind === "parts") ok = await drawParts(ctx, proj, map, spec.parts);
    else if (spec.kind === "satellite") await drawSatellite(ctx, proj, map);
    else if (spec.kind === "terrain") await drawTerrain(ctx, proj, map);
    else if (spec.kind === "placeholder") drawPlaceholder(ctx, proj, spec.color);
  } catch (err) {
    console.warn("Layer rail: could not draw", spec, err);
    ok = false;
  }
  ctx.restore();
  return ok !== false;
}

// ---- switching layers ----

function layerIds(map, group) {
  const ids = group.parts ? group.parts.flatMap((p) => p.layers)
    : typeof group.layers === "function" ? group.layers(map) : group.layers;
  return ids.filter((id) => map.getLayer(id));
}
function setGroupVisible(map, group, visible, savedTerrain) {
  for (const id of layerIds(map, group)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  // (The dark lines between the people hexagons: on with any fifth.)
  if (map.getLayer("ismt-gap") && layerIds(map, group).some((id) => id.startsWith("ismt-q"))) {
    const any = [1, 2, 3, 4, 5].some((i) => map.getLayoutProperty(`ismt-q${i}`, "visibility") !== "none");
    map.setLayoutProperty("ismt-gap", "visibility", any ? "visible" : "none");
  }
  if (group.terrain) map.setTerrain(visible ? savedTerrain : null);
}

// ---- spotlight: hovering a card dims the other layers on the map ----

const OPACITY = {
  line: "line-opacity", fill: "fill-opacity", circle: "circle-opacity", heatmap: "heatmap-opacity",
  raster: "raster-opacity", symbol: "text-opacity", "fill-extrusion": "fill-extrusion-opacity",
};
let dimmed = null; // layer id -> [paint property, original value]
// Over 3D terrain, MapLibre keeps the draped layers as cached textures and
// redraws them only when the camera, the data or the set of visible layers
// changes, not when a paint value does. Flipping an empty helper layer on or
// off changes that set, so the textures are redrawn with the new opacity.
export function redrape(map) {
  const id = "rail-redrape";
  if (!map.getLayer(id)) {
    const order = map.getLayersOrder();
    map.addLayer({ id, type: "background", paint: { "background-opacity": 0 } }, order[1]);
    return;
  }
  const vis = map.getLayoutProperty(id, "visibility") === "none" ? "visible" : "none";
  map.setLayoutProperty(id, "visibility", vis);
}
function setOpacity(map, id, prop, value) {
  map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 }); // textures don't animate
  map.setPaintProperty(id, prop, value);
}
// Draws a layer fainter than the map file has it, so another reads over it
// (k = 1 puts it back). Zoom-based opacities keep their shape.
const written = new Map(); // layer id -> the opacity in the map file
function fainter(value, k) {
  if (value == null) return k;
  if (typeof value === "number") return value * k;
  if (Array.isArray(value) && value[0] === "interpolate") return value.map((v, i) => (i > 3 && i % 2 === 0 && typeof v === "number" ? v * k : v));
  return value;
}
export function quiet(map, group, k) {
  for (const id of layerIds(map, group)) {
    const prop = OPACITY[map.getLayer(id).type];
    if (!prop) continue;
    if (!written.has(id)) written.set(id, map.getPaintProperty(id, prop));
    setOpacity(map, id, prop, fainter(written.get(id), k));
  }
  redrape(map);
}
// Over 3D terrain a layer can only pop on or off, so a change of layers is
// covered by a picture of the map as it was, which then fades away.
export function dissolve(map, change) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { change(); return; }
  let begun = false;
  const begin = () => {
    if (begun) return;
    begun = true;
    const canvas = map.getCanvas(), holder = map.getCanvasContainer();
    const was = document.createElement("canvas");
    was.className = "map-dissolve";
    was.width = canvas.width;
    was.height = canvas.height;
    was.getContext("2d")?.drawImage(canvas, 0, 0);
    holder.querySelectorAll(".map-dissolve").forEach((c) => c.remove());
    holder.append(was);
    change();
    let over = false;
    const fade = () => {
      if (over) return;
      over = true;
      was.classList.add("is-gone");
      setTimeout(() => was.remove(), 500);
    };
    // (After this frame, so the map has begun to load what the change needs.)
    requestAnimationFrame(() => { map.once("idle", fade); map.once("movestart", fade); });
    setTimeout(fade, 1500);
  };
  map.once("render", begin);
  map.triggerRepaint();
  setTimeout(begin, 200); // no frame drawn (a hidden tab)
}
function unspot(map) {
  if (!dimmed) return;
  for (const [id, [prop, value]] of dimmed) if (map.getLayer(id)) setOpacity(map, id, prop, value);
  dimmed = null;
  redrape(map);
}
function spot(map, groups, focus) {
  unspot(map);
  const keep = new Set(layerIds(map, focus));
  dimmed = new Map();
  for (const g of groups) {
    if (g === focus || !g.isOn()) continue;
    for (const id of layerIds(map, g)) {
      const prop = OPACITY[map.getLayer(id).type];
      if (keep.has(id) || !prop || map.getLayoutProperty(id, "visibility") === "none") continue;
      const value = map.getPaintProperty(id, prop);
      dimmed.set(id, [prop, value]);
      // (A zoom-based opacity can't be scaled, so it gets a flat low value.)
      setOpacity(map, id, prop, typeof value === "number" ? value * 0.2 : 0.15);
    }
  }
  redrape(map);
}

// ---- the rail ----

/**
 * Builds the rail once for this map. `onLayout` is called once the rail
 * opens or closes, so the side panel and map centre can follow it.
 */
export function buildLayerRail(root, onLayout) {
  const map = root.getMap ? root.getMap() : null;
  if (!map || root.querySelector(".layer-rail")) return null;
  const stack = map.getLayer("comunas-fill") ? STACK : null;
  if (!stack) return null;
  const savedTerrain = map.getTerrain ? map.getTerrain() : null;

  const rail = document.createElement("aside");
  rail.className = "layer-rail";
  rail.id = "map-layer-rail";
  rail.setAttribute("aria-label", "Map layers");

  // The page's name, for screen readers only.
  const brand = document.createElement("h1");
  brand.className = "sr-only";
  brand.textContent = "Explore";

  const list = document.createElement("div");
  list.className = "layer-rail-list";

  rail.append(brand, list);
  // First in the map element, so Home and the layers come before the
  // canvas and the map controls for the keyboard.
  root.prepend(rail);

  const cards = [];
  // Every card's group, with isOn()/setOn() for the side panel's switches;
  // any change fires "rail-change" on the map element.
  rail.groups = [];
  const changed = () => root.dispatchEvent(new CustomEvent("rail-change"));
  // Sub-layer pills for the side panel (see mapPills below).
  const pillSection = document.createElement("div");
  pillSection.className = "rail-pill-section";
  rail.pillSection = pillSection;
  const isOn = (ids) => !ids.length || ids.some((id) => map.getLayoutProperty(id, "visibility") !== "none");
  for (const entry of stack) {
    // The group gains isOn(), reset(), setOn() and, with parts, setParts()
    // below, for the side panel and the questions (explore.js).
    const group = /** @type {typeof entry & { isOn: () => boolean, reset: () => void, setOn: (on: boolean) => void, setParts?: (test: (label: string) => boolean) => void }} */ (entry);
    // A card: the drawing (a button that switches the whole group), and for
    // groups with parts, a row of pills that switch each part on its own.
    const card = document.createElement("div");
    card.className = "rail-card";
    // Top of the stack paints over the planes below (as on the main page);
    // --i drives the hover spread (global.css).
    card.style.setProperty("--i", String(list.children.length));
    card.style.zIndex = String(stack.length - list.children.length);
    // Colours the label like its side-panel section (global.css).
    if (group.section) card.dataset.section = group.section;
    if (group.label === "Engineered features") card.dataset.group = "engineered";
    const main = document.createElement("button");
    main.type = "button";
    main.className = "rail-card-main";
    main.title = `Show or hide: ${group.label}`;
    const label = document.createElement("span");
    label.className = "rail-card-label";
    const sw = document.createElement("i");
    // One colour, or two side by side for a card with two kinds of line.
    sw.style.background = Array.isArray(group.swatch)
      ? `linear-gradient(90deg, ${group.swatch[0]} 50%, ${group.swatch[1]} 50%)`
      : group.swatch;
    label.append(sw, document.createTextNode(group.label));
    const canvas = document.createElement("canvas");
    canvas.style.height = `${CARD_H}px`;
    canvas.setAttribute("aria-hidden", "true");
    main.append(label, canvas);
    card.appendChild(main);
    list.appendChild(card);
    // Layers that start hidden on this page (the style shares them with the story).
    if (group.startOff) setGroupVisible(map, group, false, savedTerrain);
    // On unless its layers are hidden (layers still loading count as on).
    main.setAttribute("aria-pressed", String(isOn(layerIds(map, group))));
    rail.groups.push(group);

    if (group.parts) {
      group.draw = { kind: "parts", parts: group.parts };
      const pills = document.createElement("div");
      pills.className = "rail-pills";
      pills.setAttribute("role", "group");
      pills.setAttribute("aria-label", group.label);
      const pillFor = new Map();
      for (const part of group.parts) {
        part.on = isOn(part.layers.filter((id) => map.getLayer(id)));
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "rail-pill";
        pill.setAttribute("aria-pressed", String(part.on));
        const dot = document.createElement("i");
        dot.style.background = part.color;
        pill.append(dot, document.createTextNode(part.label));
        pills.appendChild(pill);
        pillFor.set(part, pill);
        pill.addEventListener("click", () => {
          part.on = !part.on;
          setGroupVisible(map, { layers: part.layers }, part.on);
          sync();
          changed();
        });
      }
      // The pills live in the side panel (map-panels.js moves the section
      // there), under a heading per group.
      const head = document.createElement("div");
      head.className = "rail-pills-head";
      const hsw = document.createElement("i");
      hsw.style.background = sw.style.background;
      head.append(hsw, document.createTextNode(group.label));
      // One block per group, tagged with its section so the side panel can
      // put it in the right place (map-panels.js).
      const block = document.createElement("div");
      block.className = "rail-pill-block";
      block.dataset.section = group.section;
      block.append(head, pills);
      pillSection.append(block);
      const sync = () => {
        for (const [part, pill] of pillFor) pill.setAttribute("aria-pressed", String(part.on));
        main.setAttribute("aria-pressed", String(group.parts.some((p) => p.on)));
        drawCard(canvas, map, group.draw);
      };
      group.isOn = () => group.parts.some((p) => p.on);
      // Back to how the page opened (each part as it started).
      for (const part of group.parts) part.initial = part.on;
      group.reset = () => {
        for (const part of group.parts) { part.on = part.initial; setGroupVisible(map, { layers: part.layers }, part.on); }
        sync();
        changed();
      };
      group.setOn = (on) => group.setParts?.(() => on);
      // Only the parts whose label passes the test.
      group.setParts = (test) => {
        for (const part of group.parts) {
          const on = test(part.label);
          if (on !== part.on) setGroupVisible(map, { layers: part.layers }, on);
          part.on = on;
        }
        sync();
        changed();
      };
    } else {
      group.isOn = () => main.getAttribute("aria-pressed") === "true";
      const initial = group.isOn();
      group.reset = () => group.setOn(initial);
      group.setOn = (on) => {
        main.setAttribute("aria-pressed", String(on));
        setGroupVisible(map, group, on, savedTerrain);
        changed();
      };
    }
    // Clicking a card whose layer is off shows the layer, and its settings
    // in the side panel. With the layer on, the first click opens its
    // settings and the next one switches it off.
    main.title = `${group.label}: show it on the map, or open its settings`;
    // Hover (or keyboard focus) a layer that is on: the other layers dim on
    // the map for a moment, so its drawing is easy to find.
    let spotTimer = 0;
    const enter = () => {
      clearTimeout(spotTimer);
      spotTimer = setTimeout(() => { if (group.isOn()) spot(map, rail.groups, group); }, 120);
    };
    const leave = () => { clearTimeout(spotTimer); unspot(map); };
    if (window.matchMedia("(hover: hover)").matches) {
      main.addEventListener("mouseenter", enter);
      main.addEventListener("mouseleave", leave);
    }
    main.addEventListener("focus", enter);
    main.addEventListener("blur", leave);
    main.addEventListener("click", () => {
      leave();
      const open = root.dataset.activeSection === group.section && !root.classList.contains("side-hidden");
      if (!group.isOn()) dissolve(map, () => group.setOn(true));
      else if (open) { dissolve(map, () => group.setOn(false)); return; }
      selectSection(root, group.section);
    });
    cards.push([canvas, group]);
  }
  list.style.setProperty("--mid", String((list.children.length - 1) / 2));
  // Draw once the rail is laid out (each canvas needs its width). Redraw when
  // the rail's width or the screen's pixel density changes, and retry any
  // card whose data was still loading each time the map settles.
  const drawn = new Set();
  let lastKey = "";
  // Cards are drawn one at a time, each when the browser is idle, so drawing
  // never freezes the page or the map while it loads.
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 50));
  let running = false;
  const drawAll = (force) => {
    const key = `${list.clientWidth}x${window.devicePixelRatio || 1}`;
    if (force || key !== lastKey) { drawn.clear(); lastKey = key; }
    if (running) return;
    running = true;
    const next = () => {
      const item = cards.find(([canvas]) => !drawn.has(canvas));
      if (!item) { running = false; return; }
      const [canvas, group] = item;
      drawn.add(canvas);
      drawCard(canvas, map, group.draw).then((ok) => {
        if (!ok) { drawn.delete(canvas); running = false; return; } // retry when the map settles
        canvas.closest(".rail-card")?.classList.add("is-drawn");
        idle(next);
      });
    };
    idle(next);
  };
  new ResizeObserver(() => drawAll(false)).observe(list);
  map.on("idle", () => { if (drawn.size < cards.length) drawAll(false); });
  drawAll(true);

  root.classList.add("has-layer-rail");
  selectSection(root, "growth"); // Urbanization active when the page opens
  onLayout?.();
  return rail;
}

/** Make one group (section key) the active one: its rail cards open at full
 *  size and brightness, the others stay collapsed and dimmed; fires
 *  "rail-select" on the map element so the side panel can follow. */
export function selectSection(root, key) {
  if (!key) return;
  root.dataset.activeSection = key;
  for (const card of root.querySelectorAll(".rail-card")) {
    const active = card.dataset.section === key;
    card.classList.toggle("is-active", active);
    card.querySelector(".rail-card-main")?.setAttribute("aria-current", active ? "true" : "false");
  }
  root.dispatchEvent(new CustomEvent("rail-select", { detail: { key } }));
}

/** The rail's groups (each with label, section, isOn(), setOn()). */
export function railGroups(root) {
  const rail = root.querySelector(".layer-rail");
  return (rail && rail.groups) || [];
}

/** The sub-layer pill section built with the rail, to put in the side panel. */
export function railPills(root) {
  const rail = root.querySelector(".layer-rail");
  const section = rail && rail.pillSection;
  return section && section.childElementCount ? section : null;
}

/** How much of the map's left edge the rail covers right now (px). */
export function railWidth(root) {
  const rail = root.querySelector(".layer-rail");
  if (!rail) return 0;
  return rail.offsetLeft + rail.offsetWidth; // a floating card: its right edge
}
