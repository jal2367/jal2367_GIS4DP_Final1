// Shrinks public/data/Hexa_sized.geojson into public/data/title_hexes.json
// for the main page: each hexagon's centre, its years, the risk-weighted
// kernel density of the 2026 winter critical points
// (public/data/puntos_criticos_invierno.geojson) at that centre, which the
// title screen's torch shows, and the fifth of its households by the
// socio-material index (Hexa_wgs84.geojson, the same hexagons in the same
// order), which the "Who lives with the risk" card plays.
// Run again whenever the hexagon layer changes:
//   node tools/build-title-hexes.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "public/data/Hexa_sized.geojson"), "utf8"));
const people = JSON.parse(readFileSync(join(root, "public/data/Hexa_wgs84.geojson"), "utf8")).features;

// Hexagons are regular, so one radius (centre to corner, in degrees of
// longitude) describes them all; take it from the first full-size one.
let radius = 0;
const hexes = [];
for (const [i, f] of src.features.entries()) {
  const ring = f.geometry.coordinates[0].slice(0, -1);
  const lon = ring.reduce((a, p) => a + p[0], 0) / ring.length;
  const lat = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  if (!radius && f.properties.Size_pct === 100) radius = Math.max(...ring.map((p) => Math.abs(p[0] - lon)));
  const p = f.properties;
  if (people[i].properties.Year_Mean !== p.Year_Mean) throw new Error(`hexagon ${i} differs between the two files`);
  hexes.push([+lon.toFixed(5), +lat.toFixed(5), p.Year_Min, Math.round(p.Year_Mean), people[i].properties.ISMT_q ?? 0]);
}
// Risk-weighted kernel density, weighted as on the Explore map's heatmap
// (src/maps/full-page.yaml, pc-density): Bajo 0.5, Medio 1, Alto 3, Muy Alto
// 8. A quartic kernel of 1.5 km, scaled so the 99th percentile is 1.
const WEIGHT = { "Muy Alto": 8, Alto: 3, Medio: 1, Bajo: 0.5 };
const BANDWIDTH = 1.5; // km
const pc = JSON.parse(readFileSync(join(root, "public/data/puntos_criticos_invierno.geojson"), "utf8"))
  .features.map((f) => [...f.geometry.coordinates, WEIGHT[f.properties.nivel] ?? 0.5]);
const KM_LAT = 110.57, KM_LON = 111.32 * Math.cos((-33.45 * Math.PI) / 180);
const density = hexes.map(([lon, lat]) => {
  let d = 0;
  for (const [plon, plat, w] of pc) {
    const dx = (lon - plon) * KM_LON, dy = (lat - plat) * KM_LAT;
    const u = (dx * dx + dy * dy) / (BANDWIDTH * BANDWIDTH);
    if (u < 1) d += w * (1 - u) * (1 - u);
  }
  return d;
});
const p99 = [...density].sort((a, b) => a - b)[Math.floor(density.length * 0.99)] || 1;
hexes.forEach((h, i) => h.splice(4, 0, +Math.min(1, density[i] / p99).toFixed(2)));

// Oldest first, so the title screen can light them in build order.
hexes.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
const out = {
  note: "Main page hexagons from Hexa_sized.geojson: [lon, lat, first year built, mean year built, risk-weighted kernel density of the 2026 winter critical points (0-1), fifth of households by ISMT (1 poorest, 0 no households)]. Built by tools/build-title-hexes.mjs.",
  radius: +radius.toFixed(5),
  hexes,
};
writeFileSync(join(root, "public/data/title_hexes.json"), JSON.stringify(out));
console.log(`${hexes.length} hexagons, radius ${out.radius}°, ${hexes.filter((h) => h[4] > 0.15).length} with risk density over 0.15`);
