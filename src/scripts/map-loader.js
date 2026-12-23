// Explore while it loads (src/components/MapLoader.astro): the five layers
// light up as their data arrives. When the map is drawn, the two it opens on
// stand up from the stack and lie down exactly where the flat map is, which
// then takes over (explore.js).
import { PLANE } from "../data/stack.js";
import { reduced } from "./chart-kit.js";

const box = document.querySelector("[data-map-loader]");
const stack = box?.querySelector(".stack");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The map exists before it is loaded, and is asked what it has.
if (box) {
  const parts = [...box.querySelectorAll("[data-source]")];
  const look = setInterval(() => {
    const map = document.querySelector("ml-map")?.getMap?.();
    for (const el of parts) if (map?.getSource(el.dataset.source) && map.isSourceLoaded(el.dataset.source)) el.classList.add("is-in");
    if (!box.isConnected || parts.every((el) => el.classList.contains("is-in"))) clearInterval(look);
  }, 120);
}

// The map has its own dark ground from here on (explore.css).
const done = () => { box.remove(); document.body.classList.add("map-in"); };

function leave() {
  if (!box?.isConnected) return;
  box.classList.add("is-gone");
  setTimeout(done, 700);
}

// Without the opening flight: it only fades.
export const dismiss = leave;

// Lays the stack on the ground of a flat map turned like it, and lets go.
export async function land(map) {
  if (!box?.isConnected) return;
  if (reduced()) return leave();
  const at = map.getContainer().getBoundingClientRect(), to = map.project(PLANE.center), now = stack.getBoundingClientRect();
  const k = (512 * 2 ** map.getZoom() * PLANE.w) / PLANE.scale / now.width;
  const dx = at.left + to.x - (now.left + now.width / 2), dy = at.top + to.y - (now.top + now.height / 2);
  stack.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${k.toFixed(4)}, ${(k / PLANE.squash).toFixed(4)})`;
  box.classList.add("is-landing");
  await wait(780);
  setTimeout(done, 600); // the map has faded in over it
}
