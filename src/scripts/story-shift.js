// The Risk map's opacities that follow the scroll through their chapter, so
// scrolling back undoes them:
//   "collector": the storm collector network fades into the collector
//     density per comuna, over the hexagons dimmed to a trace.
//   "flood": the hexagons fade back to a faint trace while the puntos
//     críticos density comes up.
//   "period-1" to "period-5" (after "flood"): the hexagons return to full
//     strength, then fade again for the risk pages that follow.
//   "basin", "elnino": the hexagons dim to a trace under the rivers (and the
//     markers of the storms of 2026).
// Before a chapter its shift is at the start, after it at the end. Layers in
// src/stories/santiago.yaml. Each is multiplied by its presence, which eases
// in and out with the chapters (story-layers.js), and by the key's spotlight:
// while a layer is pointed at there the others step back (story-key.js).
import { PERIODS } from "../data/palette.js";
import { storyLayers } from "./story-layers.js";

const NETWORK = [["story-colector-glow", "line-opacity", 0.45], ["story-colector", "line-opacity", 0.95]];
const DENSITY = [["story-colector-density-glow", "circle-opacity", 0.4], ["story-colector-density", "circle-opacity", 0.55], ["story-colector-density", "circle-stroke-opacity", 1]];
const HEAT = 0.85;
// How much of the hexagons shows while a chapter is on screen (eased in as
// it arrives; each is followed by another of them, or by a page that takes
// the map away).
const DIM = { basin: 0.3, elnino: 0.3, collector: 0.3 };
const HEX_LEFT = 0.22; // hexagons once the puntos críticos density leads

const smooth = (x) => x * x * (3 - 2 * x);
const clamp = (x) => Math.min(1, Math.max(0, x));

function wire(story, layers) {
  const at = (id) => story.querySelector(`.scrolly-chapter[data-chapter-id="${id}"]`);
  const flood = at("flood"), collector = at("collector"), firstPeriod = at("period-1"), lastPeriod = at("period-5");
  const dimmed = Object.entries(DIM).map(([id, v]) => [at(id), v]).filter(([el]) => el);

  // 0 when a chapter's top reaches the top of the screen, 1 a little past its
  // middle (when its text has gone by).
  const progress = (section) => {
    if (!section) return 0;
    const r = section.getBoundingClientRect();
    return smooth(clamp(-r.top / (r.height * 0.55)));
  };

  const spot = (id) => story._spot?.get(id) ?? 1;
  const cityLayers = PERIODS.map(({ id }) => `story-${id}`);
  // A period picked out in the key comes up from the dimmed city, so it can
  // be seen under the rivers or the puntos críticos too.
  const shown = (id, hex) => {
    const others = story._spot && spot(id) > 0.99 ? Math.min(...cityLayers.map(spot)) : 1;
    return others < 0.99 ? hex + (1 - hex) * (1 - others) : hex * spot(id);
  };
  const apply = () => {
    const vh = window.innerHeight;
    const pc = progress(collector);
    // The puntos críticos come up as the flood chapter arrives (its top
    // just below the screen) and lead once its text is in view, not only
    // after it reaches the top.
    const pf = flood ? smooth(clamp((vh * 1.1 - flood.getBoundingClientRect().top) / (vh * 1.2))) : 0;
    // Hexagons: dimmed under the water and the drains (eased in as the chapter
    // arrives), then from full strength down to a trace through "flood".
    let hex = 1 - (1 - HEX_LEFT) * pf;
    if (pf === 0) for (const [section, v] of dimmed) {
      const r = section.getBoundingClientRect();
      if (r.top >= vh || r.bottom <= 0) continue;
      hex = Math.min(hex, 1 - (1 - v) * smooth(clamp((vh - r.top) / vh)));
    }
    // The five period chapters come after the flood chapter: while they are on
    // screen the hexagons come back to full strength (eased in as period 1
    // arrives, out as period 5 leaves), then fade again for the risk pages.
    if (firstPeriod && lastPeriod && pf > 0) {
      const arrive = smooth(clamp((vh - firstPeriod.getBoundingClientRect().top) / vh));
      const leave = smooth(clamp(lastPeriod.getBoundingClientRect().bottom / vh));
      hex += (1 - hex) * Math.min(arrive, leave);
    }
    PERIODS.forEach(({ id }, i) => {
      const own = layers.at(`own${i + 1}`), city = layers.at(`city${i + 1}`), glow = layers.at(`glow${i + 1}`), v = shown(`story-${id}`, hex * own);
      for (const [layer, prop, presence] of [[`story-${id}`, "fill-opacity", city], [`story-${id}-line`, "line-opacity", city], [`story-${id}-glow`, "line-opacity", glow]]) layers.put(layer, prop, layers.full(layer, prop) * v * presence);
    });
    const drains = layers.at("drains");
    if (drains) {
      for (const [id, prop, v] of NETWORK) layers.put(id, prop, v * (1 - pc) * spot(id) * drains);
      for (const [id, prop, v] of DENSITY) layers.put(id, prop, v * pc * spot(id) * drains);
    }
    // Never exactly 0 (see story-layers.js).
    if (layers.at("heat")) layers.put("story-pc-density", "heatmap-opacity", Math.max(0.01, HEAT * pf * spot("story-pc-density") * layers.at("heat")));
  };
  let queued = false;
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; apply(); }); } };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  layers.watch(apply);
  apply();
}

for (const story of document.querySelectorAll("ml-scrollytelling")) storyLayers(story).then((layers) => wire(story, layers));
