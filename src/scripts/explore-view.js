// What Explore's map frames: the 32 comunas when the page opens, then the
// comuna picked. Either is fitted to the part of the window that the panels
// leave open, and fitted again when a panel opens or closes or the window
// changes, until the reader moves the map. From then on only its middle keeps
// clear of the panels.
//
// Outlines: src/data/frames.json (made by tools/build-findings.mjs).
import frames from "../data/frames.json";
import { reduced } from "./chart-kit.js";
import { covered as coverOf } from "./relief.js";
import { tiltedFit } from "./tilted-fit.js";

const GAP = 24; // px kept free around what is framed
const NEAREST = 13.2; // the smallest comunas don't come closer than this
export const TILT = { pitch: 55, bearing: -20 }; // as in src/maps/full-page.yaml

// Map element -> its view.
//   name: the comuna framed, "" for the city
//   free: the reader has moved the map
//   next: a new subject waits for the panels to be in place, then flies in
//   busy: a flight is on, which changes of the panels don't cut short
//   covered: how much of the map the panels hide at each side (px)
//   to: the camera last asked for
const views = new WeakMap();
export function viewOf(root) {
  let v = views.get(root);
  if (v) return v;
  v = { name: "", free: false, next: null, busy: false, flight: 0, covered: { left: 0, top: 0, right: 0, bottom: 0 }, to: null };
  views.set(root, v);
  root.getMap().on("movestart", (e) => { if (e.originalEvent) v.free = true; });
  // The library's buttons: + and - are the reader moving the map; the third
  // goes back to what is framed, not to the camera the page was written with.
  root.addEventListener("click", (e) => {
    const action = e.target instanceof Element ? e.target.closest("[data-action]")?.getAttribute("data-action") : null;
    if (action === "zoom-in" || action === "zoom-out") v.free = true;
    if (action !== "reset") return;
    e.stopPropagation();
    aim(root, v.name, TILT);
    settle(root);
  }, true);
  return v;
}

/** The camera for what is framed now, turned and tilted as the map is, or as
 *  asked. */
export function framed(root, tilt) {
  const map = root.getMap(), v = viewOf(root), box = map.getContainer(), c = v.covered;
  const { pitch, bearing } = tilt ?? (v.busy && v.to ? v.to : { pitch: map.getPitch(), bearing: map.getBearing() });
  const padding = clear(c);
  // A window too small for the whole city may go further out than the rest.
  if (!v.name) map.setMinZoom(Math.min(9.7, tiltedFit(frames.city, [box.clientWidth, box.clientHeight], padding, { pitch, bearing, min: 7.5 }).zoom));
  return { ...tiltedFit(frames.comunas[v.name] ?? frames.city, [box.clientWidth, box.clientHeight], padding, { pitch, bearing, min: map.getMinZoom(), max: NEAREST }), pitch, bearing, padding };
}

/** What to frame from now on: a comuna, or the city (""). settle() flies there. */
export function aim(root, name, tilt = null) {
  Object.assign(viewOf(root), { name, free: false, next: { tilt } });
}

/** Back to a view the reader had left: the map stays as they had it. */
export function leaveAt(root, camera) {
  const v = viewOf(root);
  Object.assign(v, { free: true, next: null, busy: false, flight: v.flight + 1 });
  root.getMap().jumpTo(camera);
}

const clear = (c) => ({ left: c.left + GAP, top: c.top + GAP, right: c.right + GAP, bottom: c.bottom + GAP });
const same = (a, b) => a && Math.abs(a.zoom - b.zoom) < 0.005 && a.center.every((c, i) => Math.abs(c - b.center[i]) < 0.0004) && Object.keys(b.padding).every((k) => a.padding[k] === b.padding[k]);

/** Brings the map in line with the panels, or on to what aim() asked for.
 *  covered: how much of the map the panels hide now at each side (px). */
export function settle(root, covered = null, animate = true) {
  const map = root.getMap(), v = viewOf(root);
  if (covered) {
    // A line more or less in the answer at the foot is not worth a move.
    const steady = !v.next && covered.left === v.covered.left && Math.abs(covered.bottom - v.covered.bottom) < 26;
    v.covered = { ...covered, bottom: steady ? v.covered.bottom : covered.bottom };
  }
  // A change of layers is shown first, then the map moves.
  const cover = coverOf(map);
  if (cover) { cover.then(() => settle(root, null, animate)); return; }
  if (v.next) { fly(root); return; }
  if (v.busy) return;
  const duration = animate && !reduced() ? 500 : 0;
  if (v.free) {
    const padding = clear(v.covered), now = map.getPadding();
    if (Object.keys(padding).some((k) => now[k] !== padding[k])) map.easeTo({ padding, duration });
    return;
  }
  const to = framed(root);
  if (same(v.to, to)) return;
  v.to = to;
  map.easeTo({ ...to, duration });
}

function fly(root) {
  const v = viewOf(root), to = framed(root, v.next.tilt);
  v.next = null;
  flight(root, reduced() ? 0 : 1500, (map, duration) => map.flyTo({ ...to, duration, curve: 1.2 }), to);
}

/** Runs one move of the map that the panels don't cut short. Stopped on the
 *  way, it was the reader taking hold of the map, and it is theirs from then. */
export function flight(root, duration, move, to) {
  const map = root.getMap(), v = viewOf(root), mine = ++v.flight, began = performance.now();
  Object.assign(v, { to, busy: true });
  move(map, duration);
  const land = () => {
    if (v.flight !== mine) return;
    v.busy = false;
    if (performance.now() - began < duration - 50) v.free = true;
    settle(root);
  };
  if (map.isMoving()) map.once("moveend", land); else land();
}
