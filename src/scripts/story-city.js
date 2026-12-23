// The city of the later chapters.
//   period-1 to period-5  each opens by building its own part of the city,
//     hexagon by hexagon in the order they were built, while the older city
//     steps back. Then the puntos críticos that stand in it today light up,
//     the most serious first, as the card's "Risk today" bar rises.
//   who  the same hexagons by the households living in them (ISMT), under
//     the same heat.
// Points: public/data/puntos_por_periodo.geojson (tools/build-findings.mjs).
import { PERIODS } from "../data/palette.js";
import { reduced } from "./chart-kit.js";
import { collection, feature, hexagons } from "./story-data.js";
import { storyLayers } from "./story-layers.js";

const SET_OFF = 500, BUILD = 1500, EACH = 450; // ms: the camera sets off, all of a period, one hexagon
const OLDER = 0.42; // the older city, beside the period in view
const LIT = [1, 0.5, 0.62, 0.62, 0.62]; // each period under its lit points (the second is as magenta as they are)
const LEVELS = [["story-points-muy-alto", "Muy Alto"], ["story-points-glow", "Muy Alto"], ["story-points-alto", "Alto"], ["story-points-medio", "Medio"], ["story-points-bajo", "Bajo"]];
const PLAZA = [-70.6505, -33.4378];

function wire(story, layers, cells) {
  const { map } = layers;
  // Every household hexagon, a little smaller than its ground so the city's
  // grain shows; those with no households are left out.
  map.getSource("people")?.setData(collection(cells.filter((c) => c.about.ISMT_q).map((c) => feature(c, 0.92, { ISMT_q: c.about.ISMT_q, Bottom40: c.about.Bottom40, Year_Mean: c.year }))));

  const far = (c) => Math.hypot((c.x - PLAZA[0]) * 0.834, c.y - PLAZA[1]);
  const built = PERIODS.map((p, i) => cells.filter((c) => (!i || c.year >= p.from) && (i === 4 || c.year < p.to)).sort((a, b) => a.year - b.year || far(a) - far(b)));
  const radius = new Map(LEVELS.map(([id]) => [id, map.getPaintProperty(id, "circle-radius")]));
  const dots = (grow) => LEVELS.forEach(([id], i) => {
    map.setPaintProperty(id, "circle-radius-transition", grow && !reduced() ? { duration: 500, delay: i * 90 } : { duration: 0, delay: 0 });
    map.setPaintProperty(id, "circle-radius", grow ? radius.get(id) : 0);
  });
  dots(false);

  let period = 0, turn = 0, timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, reduced() ? 0 : ms));

  // The period's hexagons, one by one. Ends by handing over to its own
  // layers, which have the same shapes.
  const build = (n, done) => {
    const mine = turn, own = built[n - 1], start = performance.now() + SET_OFF, source = map.getSource("arrive");
    layers.go("arrive", 1, { ms: 0 });
    const step = () => {
      if (mine !== turn) return;
      const t = performance.now() - start, out = [];
      for (let i = 0; i < own.length; i++) {
        const k = (t - (i / own.length) * (BUILD - EACH)) / EACH;
        if (k <= 0) break;
        out.push(feature(own[i], own[i].size * (k >= 1 ? 1 : 1 - (1 - k) ** 3), { Year_Mean: own[i].year }));
      }
      if (out.length) source.setData(collection(out));
      if (t < BUILD) { requestAnimationFrame(step); return; }
      layers.go(`city${n}`, 1, { ms: 160 });
      layers.go(`glow${n}`, 1, { ms: 600 });
      layers.go("arrive", 0, { ms: 160 });
      done();
    };
    requestAnimationFrame(step);
  };
  const light = (n) => {
    layers.go("points", 1, { ms: 300 });
    dots(true);
    layers.go(`own${n}`, LIT[n - 1], { ms: 600 });
  };

  const enter = (id) => {
    const n = +(/^period-(\d)$/.exec(id)?.[1] ?? 0);
    if (n === period) return;
    period = n;
    turn++;
    timers.forEach(clearTimeout);
    timers = [];
    PERIODS.forEach((_, i) => layers.go(`own${i + 1}`, n && i + 1 !== n ? OLDER : 1));
    layers.go("arrive", 0, { ms: 200 });
    layers.go("points", 0, { ms: 250 });
    layers.entrance = null;
    if (!n) return;
    const mine = turn;
    later(() => {
      if (mine !== turn) return;
      dots(false);
      for (const [layer, level] of LEVELS) map.setFilter(layer, ["all", ["==", ["get", "period"], n], ["==", ["get", "nivel"], level]]);
    }, 260);
    if (layers.at(`city${n}`) < 0.05 && !reduced()) {
      layers.entrance = (name) => name === `city${n}` || name === `glow${n}`;
      build(n, () => later(() => light(n), 250));
    } else later(() => light(n), 1100);
  };
  story.addEventListener("ml-scrollytelling:chapter", (e) => enter(e.detail?.chapterId));
  enter(story.dataset.activeChapter);
}

for (const story of document.querySelectorAll("ml-scrollytelling")) {
  Promise.all([storyLayers(story), hexagons()]).then(([layers, cells]) => wire(story, layers, cells)).catch((e) => console.error("story-city:", e));
}
