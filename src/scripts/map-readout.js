// The readout: a small label beside the pointer that says what is there. On
// the story's map and on Explore. It reads the layers that are showing: the
// hexagon (when it was built, how fast, in which comuna; or who lives there),
// the line of water or drain under the pointer, and the puntos críticos
// around it. Touch: a tap shows it for a few seconds.
import { PEOPLE, periodOf, RISK } from "../data/palette.js";
import { h, num } from "./chart-kit.js";

const REACH = 400; // metres around the pointer whose puntos críticos count as "here"
const HALF = 290; // metres from a hexagon's centre to its corner at full size
const FIFTHS = ["Poorest fifth of households", "Second-poorest fifth of households", "Middle fifth of households", "Second-richest fifth of households", "Richest fifth of households"];
const LEVELS = [["Muy Alto", "very high risk"], ["Alto", "high risk"]];

const title = (t) => String(t).toLowerCase().replace(/(^|[\s.(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

/**
 * @param {object} o
 * @param {any} o.map the MapLibre map
 * @param {HTMLElement} o.host the element the label is drawn in
 * @param {() => string[]} o.hexagons hexagon layers now visible
 * @param {() => [string, string][]} [o.lines] line layers now visible, with what to call them
 * @param {() => { source: string, keep?: (properties: any) => boolean } | null} [o.points] the puntos críticos, while they show: their source, and which of them
 * @param {() => boolean} [o.active] whether to answer at all
 * @param {(x: number, y: number) => { more?: string, hint?: string } | null} [o.place] more about the place, and what a click does there
 */
export function mapReadout({ map, host, hexagons, lines = () => [], points = () => null, active = () => true, place = () => null }) {
  if (!host || host.querySelector(":scope > .map-read")) return;
  const lead = h("b", {}), more = h("span", {}), swatch = h("i", {});
  const near = h("span", { class: "mr-near" }), hint = h("span", { class: "mr-hint" });
  const box = h("div", { class: "map-read", "aria-hidden": "true" }, h("div", {}, swatch, lead), more, near, hint);
  host.append(box);
  const canvas = map.getCanvas();
  const data = new Map(); // source -> its points
  let frame = 0, last = null, timer = 0;
  const hide = () => { cancelAnimationFrame(frame); box.classList.remove("is-on"); };

  const around = (at) => {
    const which = points();
    if (!which) return null;
    const { source, keep } = which;
    if (!data.has(source)) { data.set(source, null); map.getSource(source)?.getData?.().then((d) => data.set(source, d.features)); }
    const all = data.get(source);
    if (!all) return null;
    const kx = 111320 * Math.cos((at.lat * Math.PI) / 180), ky = 110570;
    const found = all.filter((f) => { if (keep && !keep(f.properties)) return false; const [x, y] = f.geometry.coordinates; return Math.hypot((x - at.lng) * kx, (y - at.lat) * ky) <= REACH; });
    return found.map((f) => f.properties.nivel);
  };

  // The hexagon the pointer is in. They are drawn smaller than their ground
  // where the city grew slowly, so the nearest centre within reach counts.
  const hexagonAt = (x, y) => {
    const ids = hexagons();
    if (!ids.length) return null;
    const on = map.queryRenderedFeatures([x, y], { layers: ids })[0];
    if (on) return on;
    const at = map.unproject([x, y]);
    const kx = 111320 * Math.cos((at.lat * Math.PI) / 180), ky = 110570;
    const r = Math.max(4, Math.abs(map.project([at.lng + HALF / kx, at.lat]).x - x), Math.abs(map.project([at.lng, at.lat + HALF / ky]).y - y));
    let best = null, near = HALF;
    for (const f of map.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ids })) {
      const ring = f.geometry.coordinates[0], n = ring.length - 1;
      if (!Array.isArray(ring[0])) continue;
      const cx = ring.slice(0, n).reduce((t, p) => t + p[0], 0) / n, cy = ring.slice(0, n).reduce((t, p) => t + p[1], 0) / n;
      const d = Math.hypot((cx - at.lng) * kx, (cy - at.lat) * ky);
      if (d < near) { near = d; best = f; }
    }
    return best;
  };

  const read = () => {
    const { x, y } = last;
    const hex = hexagonAt(x, y);
    const drawn = lines();
    const line = drawn.length ? map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers: drawn.map(([id]) => id) })[0] : null;
    const levels = around(map.unproject([x, y]));
    const here = place(x, y);
    if (!hex && !line && !levels?.length && !here?.more) { hide(); return; }
    let color, first, second = "";
    if (line) {
      const what = drawn.find(([id]) => id === line.layer.id)[1];
      const p = line.properties;
      color = map.getPaintProperty(line.layer.id, "line-color");
      first = p.NOMBRE ? title(p.NOMBRE) : what;
      second = p.NOMBRE ? `${what}, ${num(p.LONG_M / 1000, 1)} km` : hex ? `Under a place built around ${Math.round(hex.properties.Year_Mean)}` : "";
    } else if (hex) {
      const p = hex.properties;
      if (/^ismt-|people/.test(hex.layer.id)) {
        color = PEOPLE[p.ISMT_q - 1];
        first = FIFTHS[p.ISMT_q - 1];
        second = `Built around ${Math.round(p.Year_Mean)}, ${num(100 * p.Bottom40)}% in the national poorest 40%`;
      } else {
        color = periodOf(p.Year_Mean).color;
        first = `Built around ${Math.round(p.Year_Mean)}`;
        second = [p.COMUNA, p.Urb_rate != null && `${num(p.Urb_rate, 1)} hectares a year`].filter(Boolean).join(", ");
      }
    } else { color = levels?.length ? RISK.Alto : "transparent"; first = "Outside the built city"; }
    if (here?.more) second = here.more;
    hint.textContent = here?.hint ?? "";
    hint.hidden = !here?.hint;
    swatch.style.background = color;
    lead.textContent = first;
    more.textContent = second;
    more.hidden = !second;
    near.hidden = !levels;
    if (levels) {
      const worst = LEVELS.map(([k, t]) => [levels.filter((l) => l === k).length, t]).find(([n]) => n);
      near.textContent = levels.length ? `${levels.length} ${levels.length === 1 ? "punto crítico" : "puntos críticos"} within ${REACH} m${worst ? `, ${worst[0]} at ${worst[1]}` : ""}` : `No puntos críticos within ${REACH} m`;
    }
    box.classList.add("is-on");
    const a = canvas.getBoundingClientRect(), b = host.getBoundingClientRect();
    const px = a.left - b.left + x, py = a.top - b.top + y, w = box.offsetWidth, hgt = box.offsetHeight;
    const flip = a.left + x + 18 + w > innerWidth - 12;
    box.style.transform = `translate3d(${Math.round(flip ? px - 18 - w : px + 18)}px, ${Math.round(Math.min(py + 14, b.height - hgt - 12))}px, 0)`;
  };
  const at = (e) => {
    if (!active()) { hide(); return; }
    const r = canvas.getBoundingClientRect();
    last = { x: e.clientX - r.left, y: e.clientY - r.top };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(read);
  };
  const pane = map.getCanvasContainer();
  let inside = false;
  pane.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") { inside = true; at(e); } });
  pane.addEventListener("pointerleave", () => { inside = false; hide(); });
  pane.addEventListener("click", (e) => {
    if (!window.matchMedia("(hover: none)").matches) return;
    at(e);
    clearTimeout(timer);
    timer = setTimeout(hide, 4000);
  });
  // The place under the pointer changes when the map moves or scrolls by.
  map.on("movestart", hide);
  map.on("moveend", () => { if (inside && last && active()) read(); });
  window.addEventListener("scroll", hide, { passive: true });
}
