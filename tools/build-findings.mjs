// Works out the numbers behind the Risk page's charts and "Find your comuna"
// from the map data, and writes them to src/data/findings.json. Also writes
// public/data/puntos_por_periodo.geojson: the puntos críticos inside the
// hexagons, each with the growth period (1 to 5) of the hexagon it falls in,
// which light up on the map in the period chapters; and src/data/frames.json:
// what Explore's map frames, the built ground of the 32 comunas and of each.
//
//   node tools/build-findings.mjs
//
// Read from public/data/:
//   comunas.geojson                  the 32 comunas and their summaries
//   Hexa_wgs84.geojson               the urbanization hexagons
//   puntos_criticos_invierno.geojson SENAPRED's puntos críticos (2026)
//   hexa_growth.json                 when each hexagon was built, and the
//                                    built km² at each map date
//
// Risk is always the risk-weighted puntos críticos per km² built, weights as
// on the maps: Bajo 0.5, Medio 1, Alto 3, Muy Alto 8.
import { readFileSync, writeFileSync } from "node:fs";

const file = (name) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const read = (name) => file(name).features;
const comunas = read("comunas.geojson");
const hexagons = read("Hexa_wgs84.geojson");
const points = read("puntos_criticos_invierno.geojson");

const WEIGHT = { Bajo: 0.5, Medio: 1, Alto: 3, "Muy Alto": 8 };
const LEVELS = ["Muy Alto", "Alto", "Medio", "Bajo"];
// SENAPRED's eleven causes in five groups.
const CAUSES = ["collector", "road", "river", "slope", "other"];
const causeOf = (c) =>
  /^Colapso colectores/.test(c) ? "collector"
    : /^Anegamiento/.test(c) ? "road"
      : /^Inundación por desborde/.test(c) ? "river"
        : /^(Activación de quebradas|Flujos de barro|Deslizamiento)/.test(c) ? "slope" : "other";

const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const inGeom = (x, y, g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
  .some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
const sum = (list, f) => list.reduce((s, v) => s + f(v), 0);
const round = (v, d = 2) => Number(v.toFixed(d));
const weight = (pts) => sum(pts, (p) => WEIGHT[p.nivel] || 0.5);
const tally = (pts, key, names) => names.map((n) => pts.filter((p) => key(p) === n).length);

// The hexagon and the comuna each point falls in.
const cells = hexagons.map((f) => {
  const ring = f.geometry.coordinates[0], xs = ring.map((c) => c[0]), ys = ring.map((c) => c[1]);
  return { ...f.properties, ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), pts: [] };
});
const placed = []; // [point, hexagon] for the points inside one
const loose = []; // in the 32 comunas, outside every hexagon
const byComuna = Object.fromEntries(comunas.map((c) => [c.properties.COMUNA, []]));
for (const { geometry, properties: p } of points) {
  const [x, y] = geometry.coordinates;
  const cell = cells.find((h) => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1 && inRing(x, y, h.ring));
  const home = comunas.find((c) => inGeom(x, y, c.geometry))?.properties.COMUNA;
  if (cell) { cell.pts.push(p); placed.push([[x, y], p, cell]); }
  if (home) byComuna[home].push(p);
  if (home && !cell) loose.push(p);
}

const group = (label, period, from, to) => {
  const inside = cells.filter((h) => h.Year_Mean >= from && h.Year_Mean < to);
  const km2 = sum(inside, (h) => h.Built_ha) / 100;
  const pts = inside.flatMap((h) => h.pts);
  return { label, period, risk: round(weight(pts) / km2, 3), points: pts.length, hexagons: inside.length, km2: round(km2, 1), causes: tally(pts, (p) => causeOf(p.causa), CAUSES) };
};
const BREAKS = [[0, 1751.45], [1751.45, 1929.15], [1929.15, 1964.15], [1964.15, 1991.15], [1991.15, 3000]];
const LABELS = ["1576–1751", "1752–1929", "1930–1964", "1965–1991", "1992–2024"];
const periods = BREAKS.map(([a, b], i) => group(LABELS[i], i, a, b));
const ages = [
  group("Before 1752", 0, 0, 1751.45), group("1752–1929", 1, 1751.45, 1929.15),
  group("1930–49", 2, 1929.15, 1950), group("1950–64", 2, 1950, 1964.15),
  group("1965–79", 3, 1964.15, 1980), group("1980–91", 3, 1980, 1991.15),
  group("1992–99", 4, 1991.15, 2000), group("2000–09", 4, 2000, 2010), group("2010–24", 4, 2010, 3000),
];

// Each period's hexagons by the ISMT of the households living in them, in
// thirds that each hold a third of the city's households. The household
// counts per hexagon are not in the published layer, so these come from the
// original analysis (ISMT census zones, 2017) and are not recalculated here:
// [risk, points, hexagons, km²] for the poorest, middle and richest third.
const thirds = [
  { period: 1, groups: [[2.3, 4, 22, 4.8], [2.9, 39, 104, 22.5], [2.1, 25, 110, 23.8]] },
  { period: 2, groups: [[8.4, 152, 205, 44.3], [7.5, 118, 233, 50.3], [1.9, 72, 267, 57.4]] },
  { period: 3, groups: [[7.4, 279, 452, 96.9], [6.3, 134, 325, 69.6], [2.7, 78, 248, 52.9]] },
  { period: 4, groups: [[5.2, 233, 647, 118.7], [2.7, 117, 558, 107.6], [2.0, 108, 839, 151.6]] },
].map((t) => ({ period: t.period, groups: t.groups.map(([risk, pts, hexs, km2]) => ({ risk, points: pts, hexagons: hexs, km2 })) }));

const list = comunas.map(({ properties: c }) => {
  const own = cells.filter((h) => h.COMUNA === c.COMUNA), pts = byComuna[c.COMUNA];
  return {
    name: c.COMUNA,
    pace: round(sum(own, (h) => h.Urb_rate) / own.length), // mean ha/yr of its hexagons
    year: c.Mean_year, first: c.First_year, last: c.Last_year,
    built: c.Built_km2_2024,
    drains: c.Collector_density, // km of collector per km² built
    risk: round(weight(pts) / c.Built_km2_2024),
    points: pts.length,
    levels: tally(pts, (p) => p.nivel, LEVELS),
    causes: tally(pts, (p) => causeOf(p.causa), CAUSES),
    ismt: c.ISMT, bottom40: c.Bottom40_pct, households: c.Households,
  };
}).sort((a, b) => a.name.localeCompare(b.name, "es"));

// Built km² in every year from 1541 to 2024: the hexagons' growth, matched to
// the mapped total at each map date (as the growth slider on the Risk page).
const growth = file("hexa_growth.json");
const partAt = (p, t) => p.reduce((s, [a, b, v]) => s + (t >= b ? v : t > a ? (v * (t - a)) / (b - a) : 0), 0);
const drawn = (t) => sum(growth.p, (p) => partAt(p, t));
const atMap = growth.foot.map(([y]) => drawn(y));
const grown = Array.from({ length: 2024 - 1541 + 1 }, (_, i) => {
  const t = 1541 + i, k = Math.max(1, growth.foot.findIndex(([y]) => t <= y));
  const [ya, ka] = growth.foot[k - 1], [yb, kb] = growth.foot[k];
  const w = atMap[k] > atMap[k - 1] ? (drawn(t) - atMap[k - 1]) / (atMap[k] - atMap[k - 1]) : (t - ya) / (yb - ya);
  return round(ka + (kb - ka) * Math.max(0, Math.min(1, w)), 1);
});

// How far the city reaches in every year: the km around the Plaza de Armas
// that hold 95% of what is built by then, never less than the year before,
// eased over the years around it. The Risk page's growth is framed by it, so
// the view backs away as the city spreads (src/scripts/story-growth.js).
const PLAZA = [-70.6505, -33.4378];
const far = cells.map(({ ring }) => {
  const n = ring.length - 1, x = sum(ring.slice(0, n), (c) => c[0]) / n, y = sum(ring.slice(0, n), (c) => c[1]) / n;
  return Math.hypot((x - PLAZA[0]) * 111.32 * Math.cos((PLAZA[1] * Math.PI) / 180), (y - PLAZA[1]) * 110.57);
});
const near = far.map((_, i) => i).sort((a, b) => far[a] - far[b]);
const spread = Array.from({ length: 2024 - 1541 + 1 }, (_, i) => {
  const built = near.map((c) => partAt(growth.p[c], 1541 + i)), all = built.reduce((a, b) => a + b, 0);
  if (!all) return 0;
  let held = 0;
  return far[near[built.findIndex((b) => (held += b) >= all * 0.95)]];
}).map((_, i, list) => Math.max(...list.slice(0, i + 1)));
const reach = spread.map((_, i) => { const around = spread.slice(Math.max(0, i - 6), i + 7); return round(Math.max(0.8, sum(around, (v) => v) / around.length), 2); });

const periodAt = (year) => BREAKS.findIndex(([a, b]) => year >= a && year < b) + 1;
const inPeriods = placed.map(([[x, y], p, cell]) => ({ type: "Feature", properties: { period: periodAt(cell.Year_Mean), nivel: p.nivel }, geometry: { type: "Point", coordinates: [round(x, 5), round(y, 5)] } }));
writeFileSync(new URL("../public/data/puntos_por_periodo.geojson", import.meta.url), `${JSON.stringify({ type: "FeatureCollection", features: inPeriods })}\n`);

const out = {
  note: "Made by tools/build-findings.mjs from public/data; do not edit by hand.",
  causes: CAUSES, periods, ages, thirds,
  outside: { points: loose.length, causes: tally(loose, (p) => causeOf(p.causa), CAUSES) },
  comunas: list,
  grown, reach,
};
writeFileSync(new URL("../src/data/findings.json", import.meta.url), `${JSON.stringify(out)}\n`);

const table = (rows) => rows.map((r) => `${r.label.padEnd(12)} ${String(r.risk).padStart(5)}  ${String(r.points).padStart(4)} points  ${String(r.hexagons).padStart(4)} hexagons  ${String(r.km2).padStart(6)} km²  ${r.causes.join("/")}`).join("\n");
console.log(`${table(periods)}\n\n${table(ages)}\n\noutside the hexagons: ${loose.length} (${out.outside.causes.join("/")})\n${list.length} comunas\npoints by period: ${[1, 2, 3, 4, 5].map((n) => inPeriods.filter((f) => f.properties.period === n).length).join(", ")}`);

// What the map frames (src/scripts/explore-view.js), as convex outlines: the
// city is the hexagons of the 32 comunas; a comuna is its own hexagons and the
// part of its boundary within 1.5 km of them, so the mountains that belong to
// Lo Barnechea or La Florida don't push the built ground into a corner.
const hull = (pts) => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (points) => {
    const line = [];
    for (const q of points) { while (line.length > 1 && cross(line.at(-2), line.at(-1), q) <= 0) line.pop(); line.push(q); }
    return line.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())].map(([x, y]) => [round(x, 4), round(y, 4)]);
};
const km = (a, b) => Math.hypot((a[0] - b[0]) * 92.9, (a[1] - b[1]) * 110.9); // at 33.4° south
const frames = { city: hull(cells.filter((h) => h.COMUNA).flatMap((h) => h.ring)), comunas: {} };
for (const c of comunas) {
  const own = cells.filter((h) => h.COMUNA === c.properties.COMUNA).map((h) => h.ring[0]);
  const edge = (c.geometry.type === "Polygon" ? [c.geometry.coordinates] : c.geometry.coordinates).flatMap((p) => p[0]);
  frames.comunas[c.properties.COMUNA] = hull([...own, ...edge.filter((e) => own.some((o) => km(e, o) < 1.5))]);
}
writeFileSync(new URL("../src/data/frames.json", import.meta.url), `${JSON.stringify(frames)}\n`);
