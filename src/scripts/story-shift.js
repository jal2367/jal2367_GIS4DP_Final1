// Findings, "flood" chapter: as the reader scrolls through it, the map shifts
// from the hexagons to the puntos críticos. The risk-weighted density
// (story-pc-density) fades up while the hexagons fade back to a faint trace.
// The shift follows the scroll position, so scrolling back undoes it; before
// the chapter the hexagons are at full strength, after it the density leads.
// Layers in src/stories/santiago.yaml.

const PERIODS = ["1576-1751", "1752-1929", "1930-1964", "1965-1991", "1992-2024"];
const HEX = PERIODS.flatMap((p) => [
  [`story-${p}`, "fill-opacity"],
  [`story-${p}-glow`, "line-opacity"],
  [`story-${p}-line`, "line-opacity"],
]);
const HEAT = ["story-pc-density", "heatmap-opacity", 0.85];
const HEX_LEFT = 0.22; // how much of the hexagons stays once the density leads

const smooth = (x) => x * x * (3 - 2 * x);

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  const section = story.querySelector('.scrolly-chapter[data-chapter-id="flood"]');
  if (!map || !section || story.dataset.shiftWired) return !!story.dataset.shiftWired;
  if (!HEX.every(([id]) => map.getLayer(id)) || !map.getLayer(HEAT[0])) return false;
  story.dataset.shiftWired = "1";

  // Full-strength values as written in the story, and no lag behind the scroll.
  const full = HEX.map(([id, prop]) => {
    map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 });
    return map.getPaintProperty(id, prop);
  });

  let last = -1, queued = false;
  const apply = () => {
    queued = false;
    // 0 when the chapter's top reaches the top of the screen, 1 a little past
    // its middle (when its text has gone by).
    const r = section.getBoundingClientRect();
    const p = smooth(Math.min(1, Math.max(0, -r.top / (r.height * 0.55))));
    if (Math.abs(p - last) < 0.004) return;
    last = p;
    HEX.forEach(([id, prop], i) => map.setPaintProperty(id, prop, full[i] * (1 - (1 - HEX_LEFT) * p)));
    // Never exactly 0: a heatmap at opacity 0 is skipped by MapLibre and can
    // then draw garbage (over the terrain) when it comes back.
    map.setPaintProperty(HEAT[0], HEAT[1], Math.max(0.01, HEAT[2] * p));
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
