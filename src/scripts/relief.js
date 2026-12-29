// Explore's ground. The map lies on a 3D relief, which brings three things with
// it, all here: its files outweigh the rest of the page (bringRelief,
// showRelief), and MapLibre keeps the layers on it as finished textures, which
// it redraws only when asked to (redrape) and can only swap at once (dissolve).
import { reduced } from "./chart-kit.js";

// ---- the relief ----

// The page opens on a flat plan, so the map starts without the relief:
// src/pages/data/Map.Explore.json.ts keeps its description in the style's
// metadata. It comes in behind the opening. Once every file in view is there
// and the map lies still, the mountains rise out of the flat ground.

// Map -> the description, with
//   on: whether the reader wants it
//   height: how high the ground stands, from flat (0) to as described (1)
const reliefs = new WeakMap();
function reliefOf(map) {
  let r = reliefs.get(map);
  if (!r) { r = { ...map.getStyle().metadata.relief, on: true, height: 0 }; reliefs.set(map, r); }
  return r;
}

/** Fetches the relief, and lets it rise once it is there and nothing else is
 *  going on. */
export function bringRelief(map, busy) {
  const r = reliefOf(map);
  map.addSource("terrain", r.sources.terrain);
  showRelief(map, r.on);
  const look = () => {
    if (!r.on || busy() || map.isMoving() || !map.isSourceLoaded("terrain")) return;
    map.off("render", look);
    lift(map, r);
  };
  map.on("render", look);
}

/** Puts the 3D ground on the map, or takes it off (its shading is a layer
 *  like the others, which the list switches). */
export function showRelief(map, on) {
  const r = reliefOf(map);
  r.on = on;
  if (!map.getSource("terrain")) return; // still to come
  map.setTerrain(on ? r.ground : null);
  stand(map, r.height);
}

// The shading reads the same files as the ground, so by now it draws at once.
async function lift(map, r) {
  // While the map is still hidden, the ground is simply there.
  const still = reduced() || !!map.getContainer().closest(".is-rising");
  await dissolve(map, () => {
    map.addSource("hillshade", r.sources.hillshade);
    map.addLayer(r.shading, r.before);
    if (still) stand(map, r.height = 1);
  });
  if (still) return;
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - began) / 2000));
    stand(map, r.height = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Sets the ground's height. MapLibre takes a new height only as a new terrain,
// and draws every layer on it again. Set from here, the ground moves under the
// layers as they are.
function stand(map, height) {
  const ground = map.terrain;
  if (!ground?.coverage) return; // (another MapLibre: the ground comes in at its full height)
  const exaggeration = reliefOf(map).ground.exaggeration * height;
  Object.assign(ground, { exaggeration });
  Object.assign(ground.coverage, { exaggeration });
  ground.resetElevationCache();
  map.painter.markTerrainDepthDirty();
  map.triggerRepaint();
}

// ---- the layers on it ----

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

// Over 3D terrain a layer can only pop on or off, so a change of layers is
// covered by a picture of the map as it was, which fades once the map has drawn
// the change, or at once when the map moves. Resolves when it starts to go;
// until then, what would move the map waits (covered).
const covers = new WeakMap(); // map -> what dissolve() returned last, until it resolves
export const covered = (map) => covers.get(map);
export function dissolve(map, change) {
  if (reduced()) { change(); return Promise.resolve(); }
  const cover = new Promise((resolve) => {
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
      const fade = () => {
        map.off("render", look);
        map.off("movestart", fade);
        was.classList.add("is-gone");
        setTimeout(() => was.remove(), 500);
        resolve();
      };
      const look = () => { if (map.loaded()) fade(); };
      map.on("movestart", fade);
      // (After this frame, so the map has begun to load what the change needs.)
      requestAnimationFrame(() => { if (map.isMoving()) fade(); else map.on("render", look); });
      setTimeout(fade, 1500);
    };
    map.once("render", begin);
    map.triggerRepaint();
    setTimeout(begin, 200); // no frame drawn (a hidden tab)
  });
  covers.set(map, cover);
  cover.then(() => { if (covers.get(map) === cover) covers.delete(map); });
  return cover;
}
