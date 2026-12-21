// Shrinks public/data/Hexa_sized.geojson into public/data/title_hexes.json
// for the main page's title screen: each hexagon's centre and years only.
// Run again whenever the hexagon layer changes:
//   node tools/build-title-hexes.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "public/data/Hexa_sized.geojson"), "utf8"));

// Hexagons are regular, so one radius (centre to corner, in degrees of
// longitude) describes them all; take it from the first full-size one.
let radius = 0;
const hexes = [];
for (const f of src.features) {
  const ring = f.geometry.coordinates[0].slice(0, -1);
  const lon = ring.reduce((a, p) => a + p[0], 0) / ring.length;
  const lat = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  if (!radius && f.properties.Size_pct === 100) radius = Math.max(...ring.map((p) => Math.abs(p[0] - lon)));
  const p = f.properties;
  hexes.push([+lon.toFixed(5), +lat.toFixed(5), p.Year_Min, Math.round(p.Year_Mean)]);
}
// Oldest first, so the title screen can light them in build order.
hexes.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
const out = {
  note: "Title screen hexagons from Hexa_sized.geojson: [lon, lat, first year built, mean year built]. Built by tools/build-title-hexes.mjs.",
  radius: +radius.toFixed(5),
  hexes,
};
writeFileSync(join(root, "public/data/title_hexes.json"), JSON.stringify(out));
console.log(`${hexes.length} hexagons, radius ${out.radius}°`);
