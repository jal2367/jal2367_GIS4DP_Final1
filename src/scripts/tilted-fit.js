// The camera that shows a set of places as large as they fit in the open part
// of a tilted, turned map. (MapLibre's own fitBounds reckons with a flat map:
// tilted, the nearest places end up behind whatever stands at the window's
// foot.)
const RAD = Math.PI / 180;
const EYE = 0.5 / Math.tan((36.87 * RAD) / 2); // eye to centre, in map heights (MapLibre's field of view)

/** places: [[lon, lat], …]. size: the map's [width, height] in px. clear: the
 *  px to keep clear at each side, which is also the padding to give the map.
 *  Returns { center, zoom }. */
export function tiltedFit(places, [width, height], clear, { pitch, bearing, min = 0, max = 20 }) {
  const wide = Math.max(80, width - clear.left - clear.right), tall = Math.max(80, height - clear.top - clear.bottom);
  const cos = Math.cos(bearing * RAD), sin = Math.sin(bearing * RAD), flat = Math.cos(pitch * RAD), lean = Math.sin(pitch * RAD), eye = EYE * height;
  // The places on the turned plane, in px at zoom 0.
  const pts = places.map(([lon, lat]) => {
    const x = (512 * (lon + 180)) / 360, y = 256 * (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI);
    return [x * cos + y * sin, y * cos - x * sin];
  });
  // The box they fill on the screen around the point (cx, cy) at scale k.
  const seen = (cx, cy, k) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) {
      const dy = (y - cy) * k, near = eye / Math.max(eye * 0.1, eye - dy * lean);
      const sx = (x - cx) * k * near, sy = dy * flat * near;
      box[0] = Math.min(box[0], sx); box[1] = Math.min(box[1], sy); box[2] = Math.max(box[2], sx); box[3] = Math.max(box[3], sy);
    }
    return box;
  };
  const middle = (i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2;
  // Centred on the screen at a zoom, and whether they fit there.
  const at = (zoom) => {
    const k = 2 ** zoom;
    let cx = middle(0), cy = middle(1), b = seen(cx, cy, k);
    for (let i = 0; i < 12; i++) { cx += (b[0] + b[2]) / 2 / k; cy += (b[1] + b[3]) / 2 / k / flat; b = seen(cx, cy, k); }
    return { cx, cy, zoom, fits: b[2] - b[0] <= wide && b[3] - b[1] <= tall };
  };
  let best = at(min), low = min, high = max;
  for (let step = 0; step < 16; step++) {
    const c = at((low + high) / 2);
    if (c.fits) { best = c; low = c.zoom; } else high = c.zoom;
  }
  const { cx, cy, zoom } = best, x = cx * cos - cy * sin, y = cx * sin + cy * cos;
  return { center: [(x / 512) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - y / 256))) / RAD], zoom };
}
