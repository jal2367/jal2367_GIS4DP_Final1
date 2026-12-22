// Risk page motion (src/pages/scrollytelling.mdx):
// - Layers cross-fade when a chapter changes, instead of switching at once.
//   The map has no 3D terrain here, so paint transitions really animate
//   (over terrain, MapLibre keeps draped layers as cached textures).
// - Long full-width chapters are solid pages that push the map off the
//   screen as they scroll in, and let it back in from below as they leave.
// - Cards fade in and rise a little the first time they come into view.
// - A thin progress line in the rail fills as the story is read.
// All of it stands still under prefers-reduced-motion.

const FADE = 600; // ms
const OPACITY = {
  fill: ["fill-opacity"], line: ["line-opacity"], circle: ["circle-opacity", "circle-stroke-opacity"],
  symbol: ["text-opacity", "icon-opacity"], heatmap: ["heatmap-opacity"], raster: ["raster-opacity"],
  "fill-extrusion": ["fill-extrusion-opacity"],
};
// Layers whose opacity other scripts drive (story-growth.js, story-shift.js).
const SKIP = /^story-(growth|colector|pc-density|\d)/;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function crossFade(map) {
  if (map._storyFade) return;
  map._storyFade = true;
  const set = map.setLayoutProperty.bind(map);
  const pending = new Map(); // id -> timer of a fade-out in progress
  map.setLayoutProperty = (id, prop, value, options) => {
    const layer = prop === "visibility" && !SKIP.test(id) && !reduced() ? map.getLayer(id) : null;
    const props = layer && OPACITY[layer.type];
    if (!props) return set(id, prop, value, options);
    const was = map.getLayoutProperty(id, "visibility") !== "none";
    const show = value !== "none";
    clearTimeout(pending.get(id));
    if (show && pending.has(id)) {
      // Shown again mid fade-out: fade back up.
      pending.delete(id);
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, layer._full?.[p]); }
      return;
    }
    if (show === was) return set(id, prop, value, options);
    layer._full ||= Object.fromEntries(props.map((p) => [p, map.getPaintProperty(id, p)]));
    if (show) {
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: 0, delay: 0 }); map.setPaintProperty(id, p, 0); }
      set(id, prop, value, options);
      requestAnimationFrame(() => {
        for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, layer._full[p]); }
      });
    } else {
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, 0); }
      pending.set(id, setTimeout(() => {
        pending.delete(id);
        set(id, prop, value, options);
        for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: 0, delay: 0 }); map.setPaintProperty(id, p, layer._full[p]); }
      }, FADE));
    }
  };
}

function scrollAway(story) {
  const mapBox = story.querySelector(":scope > .scrolly-map-container");
  const pages = [...story.querySelectorAll('.scrolly-chapter.align-full:not([data-chapter-id="intro"]) .chapter-content')];
  const legend = () => story.querySelector(":scope > .story-panel-foot");
  const fill = story.querySelector(".story-progress-fill");
  let queued = false;
  const update = () => {
    queued = false;
    const vh = window.innerHeight;
    let offset = 0;
    for (const page of pages) {
      const r = page.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh) continue;
      offset = r.top > 0 ? r.top - vh : r.bottom < vh ? r.bottom : -vh;
      break;
    }
    const t = offset ? `translate3d(0, ${offset}px, 0)` : "";
    if (mapBox) { mapBox.style.transform = t; mapBox.style.visibility = offset === -vh ? "hidden" : ""; }
    const lg = legend();
    if (lg) lg.style.transform = t;
    const bar = story.querySelector(".story-progress-fill");
    if (bar) {
      const max = document.documentElement.scrollHeight - vh;
      bar.style.transform = `scaleY(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
  void fill;
}

function reveal(story) {
  const cards = story.querySelectorAll(".scrolly-chapter .chapter-content");
  if (reduced() || !("IntersectionObserver" in window)) { cards.forEach((c) => c.classList.add("is-seen")); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-seen"); io.unobserve(e.target); }
  }, { threshold: 0.12 });
  cards.forEach((c) => io.observe(c));
}

function progressLine(story) {
  const panel = story.querySelector(".story-panel");
  if (!panel || panel.querySelector(".story-progress-line")) return !!panel;
  const line = document.createElement("div");
  line.className = "story-progress-line";
  line.setAttribute("aria-hidden", "true");
  line.innerHTML = '<span class="story-progress-fill"></span>';
  panel.appendChild(line);
  return true;
}

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  if (!map || story.dataset.motion) return;
  story.dataset.motion = "1";
  map.setTerrain(null); // flat (relief stays as hillshade): fades and moves stay smooth
  if (map.getLayer("satellite")) map.setLayoutProperty("satellite", "visibility", "visible"); // the dark satellite image under the relief (off by default on Explore)
  crossFade(map);
  reveal(story);
  const tryLine = () => (progressLine(story) ? scrollAway(story) : setTimeout(tryLine, 200));
  tryLine();
}

document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(wire));
document.querySelectorAll("ml-scrollytelling").forEach(wire);
