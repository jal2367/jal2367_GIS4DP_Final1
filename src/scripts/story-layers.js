// The Risk map's layers come and go with the chapters. The story library
// switches them from one frame to the next; here each group of layers has a
// presence, from 0 (away) to 1 (there), that eases between the two. The simple
// groups are drawn here; story-shift.js multiplies the presence of the others
// into the opacities that follow the scroll, and story-city.js brings the
// periods in its own way.
//
// Once the opening is over, the hexagons stay switched on for MapLibre while
// they are away, at opacity 0: a layer that is switched off keeps no tiles,
// and comes back in squares.
import { PERIODS } from "../data/palette.js";
import { reduced } from "./chart-kit.js";
import "./map-start.js";

const FADE = 700; // ms
const GROUPS = {
  growth: ["story-growth", "story-growth-line"],
  arrive: ["story-arrive", "story-arrive-line"],
  people: ["story-people"],
  drains: ["story-colector-glow", "story-colector", "story-colector-density-glow", "story-colector-density"],
  heat: ["story-pc-density"],
  points: ["story-points-glow", "story-points-bajo", "story-points-medio", "story-points-alto", "story-points-muy-alto"],
  ...Object.fromEntries(PERIODS.flatMap((p, i) => [[`city${i + 1}`, [`story-${p.id}`, `story-${p.id}-line`]], [`glow${i + 1}`, [`story-${p.id}-glow`]]])),
};
const DRAWN = ["growth", "arrive", "people", "points"]; // by this file
const KEPT = /^(growth|arrive|city|glow)/;
const OPACITY = { fill: ["fill-opacity"], line: ["line-opacity"], circle: ["circle-opacity", "circle-stroke-opacity"], heatmap: ["heatmap-opacity"] };

const taken = new WeakMap(); // story -> promise of its layers
/** The story's layers, once its map has them all. */
export function storyLayers(story) {
  if (!taken.has(story)) taken.set(story, new Promise((done) => {
    const ids = Object.values(GROUPS).flat();
    let tries = 0;
    const look = () => {
      const map = story.querySelector("ml-map")?.getMap?.();
      if (map?.style && ids.every((id) => map.getLayer(id))) done(take(story, map));
      else if (++tries < 600) setTimeout(look, 100);
    };
    look();
  }));
  return taken.get(story);
}

function take(story, map) {
  const set = map.setLayoutProperty.bind(map);
  const state = new Map(), groupOf = new Map(), full = new Map(), last = new Map();
  const put = (id, prop, value) => {
    const key = `${id} ${prop}`, was = last.get(key);
    if (was === value || (value > 0 && value < 1 && Math.abs(was - value) < 0.002)) return;
    last.set(key, value);
    map.setPaintProperty(id, prop, value);
  };
  // A heatmap at exactly 0 is skipped by MapLibre and can come back wrong.
  const nothing = (id) => (map.getLayer(id).type === "heatmap" ? 0.01 : 0);

  for (const [name, ids] of Object.entries(GROUPS)) {
    const on = map.getLayoutProperty(ids[0], "visibility") !== "none" ? 1 : 0;
    state.set(name, { now: on, to: on, from: on, start: 0, ms: 0 });
    for (const id of ids) {
      groupOf.set(id, name);
      for (const prop of OPACITY[map.getLayer(id).type]) {
        full.set(`${id} ${prop}`, map.getPaintProperty(id, prop) ?? 1);
        map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 });
        if (!on) put(id, prop, nothing(id));
      }
    }
  }
  // Not before: their tiles would hold up the first picture.
  const keep = () => { for (const [name, ids] of Object.entries(GROUPS)) if (KEPT.test(name)) for (const id of ids) set(id, "visibility", "visible"); };
  const opened = () => { if (story.classList.contains("map-ready")) map.once("idle", keep); else setTimeout(opened, 200); };
  opened();
  // Each period's share of attention: 1, or less while it steps back.
  PERIODS.forEach((_, i) => state.set(`own${i + 1}`, { now: 1, to: 1, from: 1, start: 0, ms: 0 }));

  const watchers = new Set();
  const draw = () => {
    for (const name of DRAWN) {
      const { now } = state.get(name);
      for (const id of GROUPS[name]) {
        const seen = now * (story._spot?.get(id) ?? 1); // the key's spotlight (story-key.js)
        for (const prop of OPACITY[map.getLayer(id).type]) put(id, prop, full.get(`${id} ${prop}`) * seen);
      }
    }
    watchers.forEach((fn) => fn());
  };

  let frame = 0;
  const step = () => {
    frame = 0;
    const t = performance.now();
    let moving = false;
    for (const [name, s] of state) {
      if (s.now === s.to) continue;
      const k = t < s.start ? 0 : s.ms ? Math.min(1, (t - s.start) / s.ms) : 1;
      s.now = k === 1 ? s.to : s.from + (s.to - s.from) * k * k * (3 - 2 * k);
      if (s.now !== s.to) moving = true;
      else if (!s.now && GROUPS[name] && !KEPT.test(name)) GROUPS[name].forEach((id) => set(id, "visibility", "none"));
    }
    draw();
    if (moving) frame = requestAnimationFrame(step);
  };
  /** Eases a group to a presence (0 to 1), after wait ms. */
  const go = (name, to, { ms = FADE, wait = 0 } = {}) => {
    const s = state.get(name);
    if (s.to === to) return;
    Object.assign(s, { from: s.now, to, start: performance.now() + (reduced() ? 0 : wait), ms: reduced() ? 0 : ms });
    if (to && GROUPS[name]) GROUPS[name].forEach((id) => set(id, "visibility", "visible"));
    if (!frame) frame = requestAnimationFrame(step);
  };

  /** Sets a presence at once. */
  const jump = (name, v) => { Object.assign(state.get(name), { now: v, to: v }); if (v) GROUPS[name]?.forEach((id) => set(id, "visibility", "visible")); draw(); };

  // What a chapter asks for, all of it, once per frame.
  const wanted = new Map();
  const layers = {
    map, go, jump, put,
    at: (name) => state.get(name).now,
    /** Does the chapter on screen show it? */
    wants: (name) => (wanted.get(name) ?? state.get(name).to > 0),
    full: (id, prop) => full.get(`${id} ${prop}`),
    /** The presence of one layer, for what reads the map. */
    of: (id) => state.get(groupOf.get(id))?.now ?? (map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none" ? 1 : 0),
    watch: (fn) => watchers.add(fn),
    /** (group) => true when something else brings it in (story-city.js). */
    entrance: null,
  };
  const settle = () => {
    for (const [name, show] of wanted) {
      if (state.get(name).to === (show ? 1 : 0) || (show && layers.entrance?.(name))) continue;
      go(name, show ? 1 : 0);
    }
    wanted.clear();
  };
  map.setLayoutProperty = (id, prop, value, options) => {
    const name = prop === "visibility" ? groupOf.get(id) : null;
    if (!name) return set(id, prop, value, options);
    if (!wanted.size) requestAnimationFrame(settle);
    wanted.set(name, value !== "none");
    return map;
  };
  story.addEventListener("story-spot", draw);
  draw();
  return layers;
}
