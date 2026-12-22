// Findings: scroll-linked shifts between layers. Each follows the scroll
// position through its chapter, so scrolling back undoes it.
//   "collector": the storm collector network fades into the collector
//     density per comuna, while the hexagons dim so the lines read.
//   "flood": the hexagons fade back to a faint trace while the puntos
//     críticos density (story-pc-density) comes up.
//   "period-1" to "period-5" (after "flood"): the hexagons return to full
//     strength, then fade again for the risk charts that follow.
//   "basin", "elnino": no shift, but the hexagons dim to a trace under the
//     rivers (and the 2026 event markers).
// Before a chapter its shift is at the start, after it at the end. Layers in
// src/stories/santiago.yaml.

const PERIODS = ["1576-1751", "1752-1929", "1930-1964", "1965-1991", "1992-2024"];
const HEX = PERIODS.flatMap((p) => [
  [`story-${p}`, "fill-opacity"],
  [`story-${p}-glow`, "line-opacity"],
  [`story-${p}-line`, "line-opacity"],
]);
const NETWORK = [["story-colector-glow", "line-opacity", 0.45], ["story-colector", "line-opacity", 0.95]];
const DENSITY = [["story-colector-density-glow", "circle-opacity", 0.55], ["story-colector-density", "circle-opacity", 0.9]];
const HEAT = ["story-pc-density", "heatmap-opacity", 0.85];
// How much of the hexagons shows while a chapter is on screen (eased in as
// it arrives and out as it leaves).
const DIM = { basin: 0.3, elnino: 0.3, collector: 0.65 };
const HEX_LEFT = 0.22; // hexagons once the puntos críticos density leads

const smooth = (x) => x * x * (3 - 2 * x);
const clamp = (x) => Math.min(1, Math.max(0, x));

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  const flood = story.querySelector('.scrolly-chapter[data-chapter-id="flood"]');
  const collector = story.querySelector('.scrolly-chapter[data-chapter-id="collector"]');
  const dimmed = Object.entries(DIM).map(([id, v]) => [story.querySelector(`.scrolly-chapter[data-chapter-id="${id}"]`), v]).filter(([el]) => el);
  const firstPeriod = story.querySelector('.scrolly-chapter[data-chapter-id="period-1"]');
  const lastPeriod = story.querySelector('.scrolly-chapter[data-chapter-id="period-5"]');
  if (!map || !flood || story.dataset.shiftWired) return !!story.dataset.shiftWired;
  const ids = [...HEX, ...NETWORK, ...DENSITY].map(([id]) => id).concat(HEAT[0]);
  if (!ids.every((id) => map.getLayer(id))) return false;
  story.dataset.shiftWired = "1";

  // Full-strength hexagons as written in the story, and no lag behind the
  // scroll for the layers driven here.
  const full = HEX.map(([id, prop]) => {
    map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 });
    return map.getPaintProperty(id, prop);
  });
  for (const [id, prop] of [...NETWORK, ...DENSITY]) map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 });

  // 0 when a chapter's top reaches the top of the screen, 1 a little past its
  // middle (when its text has gone by).
  const progress = (section) => {
    if (!section) return 0;
    const r = section.getBoundingClientRect();
    return smooth(clamp(-r.top / (r.height * 0.55)));
  };
  // Whether a chapter is on screen at all.
  const onScreen = (section) => {
    if (!section) return false;
    const r = section.getBoundingClientRect();
    return r.top < window.innerHeight && r.bottom > 0;
  };

  let last = "", queued = false;
  const apply = () => {
    queued = false;
    const pc = progress(collector);
    // The puntos críticos come up as the flood chapter arrives (its top
    // just below the screen) and lead once its text is in view, not only
    // after it reaches the top.
    const pf = flood ? smooth(clamp((window.innerHeight * 1.1 - flood.getBoundingClientRect().top) / (window.innerHeight * 1.2))) : 0;
    // Hexagons: dimmed for the collector chapter (eased in as it arrives),
    // then from full strength down to a trace through the flood chapter.
    let hex = 1 - (1 - HEX_LEFT) * pf;
    if (pf === 0) for (const [section, v] of dimmed) {
      if (!onScreen(section)) continue;
      const r = section.getBoundingClientRect();
      const arrive = smooth(clamp((window.innerHeight - r.top) / window.innerHeight));
      const leave = smooth(clamp(r.bottom / window.innerHeight));
      hex = Math.min(hex, 1 - (1 - v) * Math.min(arrive, leave));
    }
    // The five period chapters come after the flood chapter: while they are on
    // screen the hexagons come back to full strength (eased in as period 1
    // arrives, out as period 5 leaves), then fade again for the risk charts.
    if (firstPeriod && lastPeriod && pf > 0) {
      const arrive = smooth(clamp((window.innerHeight - firstPeriod.getBoundingClientRect().top) / window.innerHeight));
      const leave = smooth(clamp(lastPeriod.getBoundingClientRect().bottom / window.innerHeight));
      hex += (1 - hex) * Math.min(arrive, leave);
    }
    const key = `${pc.toFixed(3)}|${pf.toFixed(3)}|${hex.toFixed(3)}`;
    if (key === last) return;
    last = key;
    HEX.forEach(([id, prop], i) => map.setPaintProperty(id, prop, full[i] * hex));
    for (const [id, prop, v] of NETWORK) map.setPaintProperty(id, prop, v * (1 - pc));
    for (const [id, prop, v] of DENSITY) map.setPaintProperty(id, prop, v * pc);
    // Never exactly 0: a heatmap at opacity 0 is skipped by MapLibre and can
    // then draw garbage (over the terrain) when it comes back.
    map.setPaintProperty(HEAT[0], HEAT[1], Math.max(0.01, HEAT[2] * pf));
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(apply); } };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  apply();
  return true;
}

function watch(story) {
  if (wire(story)) return;
  const map = story.querySelector("ml-map")?.getMap?.();
  let tries = 0;
  const retry = () => { if (!wire(story) && ++tries < 100) setTimeout(retry, 300); };
  if (map) map.once("idle", retry); else setTimeout(retry, 300);
}

document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(watch));
document.querySelectorAll("ml-scrollytelling").forEach(watch);
