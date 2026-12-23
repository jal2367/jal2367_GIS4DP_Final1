// Three hexagons taken apart, for the step-by-step figure on Methodology
// (src/scripts/method-hexagon.js): the ground around each, the pieces of it
// by the date they were first built, what was left out as road, and the
// hexagon's own numbers. Writes src/data/hexagon-examples.json.
//
//   node tools/build-hexagon-examples.mjs
//
// Needs the original layers in public/data (Historic Growth.geojson and
// Built_Only_*.geojson), which stay on the author's computer: they are too
// large to publish (.gitignore). The shares, dates and sizes are the ones on
// the map (hexa_growth.json, Hexa_sized.geojson), not measured again here.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Rows of Hexa_wgs84.geojson.
const EXAMPLES = [3326, 1226, 675];
const DATES = [1541, 1600, 1900, 1920, 1940, 1952, 1960, 1970, 1982, 1996, 1998, 2000, 2005, 2010, 2015, 2020, 2024];
const REACH = 1150; // metres shown on each side of the hexagon's centre
const PIXEL = 25; // the ground around it, in squares of this many metres

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => JSON.parse(readFileSync(join(root, "public/data", name), "utf8"));

// Longitude and latitude to UTM zone 19S, in metres.
function utm(lon, lat) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2), r = Math.PI / 180;
  const phi = lat * r, lam = (lon + 69) * r;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep * Math.cos(phi) ** 2, A = Math.cos(phi) * lam;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi
    - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi)
    - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  return [
    500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120),
    1e7 + k0 * (M + N * Math.tan(phi) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)),
  ];
}

// A ring cut to a convex window, counter-clockwise (Sutherland–Hodgman).
function cut(ring, win) {
  let out = ring;
  for (let i = 0; i < win.length && out.length; i++) {
    const A = win[i], B = win[(i + 1) % win.length];
    const side = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]);
    const inp = out;
    out = [];
    inp.forEach((P, j) => {
      const Q = inp[(j + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if (sp >= 0 !== sq >= 0) { const t = sp / (sp - sq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    });
  }
  return out;
}

const hexes = read("Hexa_wgs84.geojson").features, sized = read("Hexa_sized.geojson").features;
const clipped = read("Hexa_clip.geojson").features, growth = read("hexa_growth.json").p;
const centres = hexes.map((f) => {
  const ring = f.geometry.coordinates[0].slice(0, -1).map(([x, y]) => utm(x, y));
  return [ring.reduce((s, p) => s + p[0], 0) / 6, ring.reduce((s, p) => s + p[1], 0) / 6];
});

const layers = [
  ...read("Historic Growth.geojson").features.map((f) => [f.properties.crecimient, f.geometry]),
  ...[2000, 2005, 2010, 2015, 2020, 2024].flatMap((y) => read(`Built_Only_${y}.geojson`).features.map((f) => [y, f.geometry])),
].flatMap(([date, g]) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((rings) => {
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
  const span = (v) => v.reduce(([lo, hi], n) => [Math.min(lo, n), Math.max(hi, n)], [Infinity, -Infinity]);
  return { date, rings, x: span(xs), y: span(ys) };
}));

const examples = EXAMPLES.map((row) => {
  const [cx, cy] = centres[row], p = hexes[row].properties;
  const near = layers.filter((l) => l.x[0] < cx + REACH && l.x[1] > cx - REACH && l.y[0] < cy + REACH && l.y[1] > cy - REACH);
  // Local metres, east and south of the centre.
  const local = ([x, y]) => [Math.round(x - cx), Math.round(cy - y)];
  const path = (ring) => {
    const pts = ring.map(local).filter((q, i, all) => { const b = all[(i + all.length - 1) % all.length]; return q[0] !== b[0] || q[1] !== b[1]; });
    const kept = pts.filter((q, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 60; });
    return kept.length > 2 ? `M${kept.map((q) => q.join(" ")).join("L")}Z` : "";
  };

  // Everything built by 2024, roads too, as squares: rows of on and off.
  const squares = (reach, size) => Array.from({ length: Math.ceil((2 * reach) / size) }, (_, r) => {
    const n = Math.ceil((2 * reach) / size), y = cy + reach - (r + 0.5) * size, on = new Uint8Array(n);
    for (const l of near) {
      if (y < l.y[0] || y > l.y[1]) continue;
      const xs = [];
      for (const ring of l.rings) for (let i = 1; i < ring.length; i++) {
        const [xa, ya] = ring[i - 1], [xb, yb] = ring[i];
        if (ya > y !== yb > y) xs.push(xa + ((xb - xa) * (y - ya)) / (yb - ya));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let c = 0; c < n; c++) { const x = cx - reach + (c + 0.5) * size; if (x >= xs[i] && x <= xs[i + 1]) on[c] = 1; }
    }
    return on;
  });
  // The ground around it, and how much of the hexagon is built with its roads.
  const runs = [];
  squares(REACH, PIXEL).forEach((on, r) => {
    for (let c = 0; c < on.length; c++) if (on[c]) { let e = c; while (on[e + 1]) e++; runs.push([c, r, e - c + 1]); c = e; }
  });
  const ground = runs.map(([c, r, w]) => `M${c * PIXEL - REACH} ${r * PIXEL - REACH}h${w * PIXEL}v${PIXEL}h${-w * PIXEL}z`).join("");
  let cells = 0, built = 0;
  squares(290, 5).forEach((on, r) => on.forEach((v, c) => {
    const x = Math.abs(c * 5 - 287.5), y = Math.abs(r * 5 - 287.5);
    if (y > 250 || x > 500 / Math.sqrt(3) - y / Math.sqrt(3)) return;
    cells++; built += v;
  }));

  const window6 = [0, 1, 2, 3, 4, 5].map((k) => [cx + (500 / Math.sqrt(3)) * Math.cos((k * Math.PI) / 3), cy + (500 / Math.sqrt(3)) * Math.sin((k * Math.PI) / 3)]);
  const pieces = DATES.map((date) => [date, near.filter((l) => l.date === date).flatMap((l) => l.rings.map((ring) => path(cut(ring.slice(0, -1), window6)))).join("")]).filter(([, d]) => d);
  const kept = clipped[row].geometry.coordinates.flat().map((ring) => path(ring.slice(0, -1).map(([x, y]) => utm(x, y)))).join("");

  // Each date's share of the hexagon, as on the map (roads out).
  const shares = {};
  for (const [, end, part] of growth[row]) { const d = DATES.find((y) => y >= end - 0.01); shares[d] = (shares[d] || 0) + part * 100; }

  // The hexagons around it: where they are, how large, how old.
  const around = centres.flatMap(([x, y], i) => (i !== row && Math.abs(x - cx) < REACH + 290 && Math.abs(y - cy) < REACH + 250
    ? [[...local([x, y]), sized[i].properties.Size_pct, hexes[i].properties.Year_Mean]] : []));

  return {
    comuna: p.COMUNA, first: p.Year_Min, last: p.Year_Max, mean: p.Year_Mean, ha: p.Built_ha, pct: p.Built_pct,
    withRoads: Number(((built / cells) * 100).toFixed(1)), years: p.Build_years, rate: p.Urb_rate, size: sized[row].properties.Size_pct,
    shares: Object.entries(shares).map(([d, v]) => [Number(d), Number(v.toFixed(1))]).filter(([, v]) => v >= 0.05),
    ground, pieces, kept, around,
  };
});

const out = join(root, "src/data/hexagon-examples.json");
writeFileSync(out, JSON.stringify(examples));
for (const e of examples) console.log(e.comuna, e.first, e.last, "mean", e.mean, `${e.pct}% (${e.withRoads}% with roads)`, `${e.rate} ha/yr`, "size", e.size, e.shares.map((s) => s.join(":")).join(" "), "around", e.around.length, "ground", e.ground.length, "pieces", e.pieces.map(([d, q]) => `${d}:${q.length}`).join(" "));
console.log(Math.round(readFileSync(out).length / 1024), "KB");
