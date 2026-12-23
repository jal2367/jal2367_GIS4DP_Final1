// The hexagons, loaded once for everything on the Risk page that moves them:
// the growing city (story-growth.js), and the periods and households of the
// later chapters (story-city.js).
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const json = async (name) => {
  const r = await fetch(`${BASE}/data/${name}`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
};

let loading = null;
/** [{ ring, x, y, year, size, grew, about }]: a hexagon's full outline and
 *  its middle; its mean year built; its size on the map, from 0.2 to 1 of full
 *  width by how fast it was built (as in Hexa_sized.geojson); when it was
 *  built, as [from, to, share] steps; and its other columns. */
export function hexagons() {
  loading ||= Promise.all([json("Hexa_wgs84.geojson"), json("hexa_growth.json")]).then(([hex, growth]) =>
    hex.features.map(({ geometry, properties: about }, i) => {
      const ring = geometry.coordinates[0], n = ring.length - 1;
      let x = 0, y = 0;
      for (let j = 0; j < n; j++) { x += ring[j][0]; y += ring[j][1]; }
      return { ring, x: x / n, y: y / n, year: about.Year_Mean, size: 0.2 + 0.8 * Math.min(1, (about.Urb_rate ?? 0) / 1.8), grew: growth.p[i], about };
    }));
  return loading;
}

/** A hexagon as a map feature, k times its full width, around its middle. */
export const feature = (c, k, properties) => ({
  type: "Feature",
  properties,
  geometry: { type: "Polygon", coordinates: [c.ring.map(([x, y]) => [c.x + (x - c.x) * k, c.y + (y - c.y) * k])] },
});
export const collection = (features) => ({ type: "FeatureCollection", features });
