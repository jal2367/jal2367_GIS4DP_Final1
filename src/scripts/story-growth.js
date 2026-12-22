// Findings, "Risk is built" chapter (HOST): the urbanization GIF as a slider. Dragging the
// year (or pressing play) grows every Urbanization hexagon on the story map
// to its built area at that moment, coloured by its mean year built, as in
// the GIF.
//
// Data (public/data/):
//   Hexa_wgs84.geojson   the hexagons (full size)
//   hexa_growth.json     per hexagon [start, end, built fraction] (same order)
//                        and the built km² at each map date
// The slider moves one year per stop. On play, each year lasts in proportion
// to the growth around it raised to EASE: slow centuries pass a little faster
// and boom years a little slower than at one speed for all, yet growth still
// visibly speeds up from the colonial town to the modern boom.
// The map layers are story-growth and story-growth-line in
// src/stories/santiago.yaml: the intro chapter shows the finished 2024 city
// under the title, HOST replays its growth.

const HOST = "about"; // the chapter that carries the slider
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const STEP_MS = 36; // playback speed: average time per year (whole replay ~17 s)
const EASE = 0.25; // 0 = every year the same time; 1 = the city grows at a steady pace
const FIRST = 1541, LAST = 2024;
const HEX_KM2 = ((3 * Math.sqrt(3)) / 2) * Math.pow(500 / Math.sqrt(3), 2) / 1e6;

const fmt = (v) => Math.round(v).toLocaleString("en-US");

async function load() {
  const [hex, grow] = await Promise.all([
    fetch(`${BASE}/data/Hexa_wgs84.geojson`).then((r) => r.json()),
    fetch(`${BASE}/data/hexa_growth.json`).then((r) => r.json()),
  ]);
  // Ring and centre of each hexagon, once.
  const cells = hex.features.map((f, i) => {
    const r = f.geometry.coordinates[0], n = r.length - 1;
    let cx = 0, cy = 0;
    for (let j = 0; j < n; j++) { cx += r[j][0]; cy += r[j][1]; }
    return { r, cx: cx / n, cy: cy / n, p: grow.p[i], year: f.properties.Year_Mean };
  });
  const frames = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
  return { cells, frames, foot: grow.foot };
}

// Built fraction of a hexagon at time t (linear within each window).
const fracAt = (p, t) => {
  let f = 0;
  for (const [a, b, v] of p) f += t >= b ? v : t > a ? (v * (t - a)) / (b - a) : 0;
  return f;
};

// Built km² label: drawn area, matched to the real total at each map date.
function makeLabel(cells, foot) {
  const drawn = (t) => cells.reduce((s, c) => s + fracAt(c.p, t), 0);
  const at = foot.map(([y]) => drawn(y));
  return (t, d) => {
    for (let i = 1; i < foot.length; i++) {
      if (t > foot[i][0]) continue;
      const [ya, ka] = foot[i - 1], [yb, kb] = foot[i];
      const w = at[i] > at[i - 1] ? (d - at[i - 1]) / (at[i] - at[i - 1]) : (t - ya) / (yb - ya);
      return ka + (kb - ka) * Math.max(0, Math.min(1, w));
    }
    return foot[foot.length - 1][1];
  };
}

function frameData(cells, t) {
  const features = [];
  let drawn = 0;
  for (const c of cells) {
    const f = fracAt(c.p, t);
    drawn += f;
    if (f <= 0.002) continue;
    const k = Math.sqrt(Math.min(1, f));
    features.push({
      type: "Feature",
      properties: { Year_Mean: c.year },
      geometry: { type: "Polygon", coordinates: [c.r.map(([x, y]) => [c.cx + (x - c.cx) * k, c.cy + (y - c.cy) * k])] },
    });
  }
  return { fc: { type: "FeatureCollection", features }, drawn };
}

// Playback time of each year (ms, from frame i to i + 1): growth over the
// surrounding 15 years, raised to EASE, scaled so the average is STEP_MS.
function yearTimes(cells, frames) {
  const drawn = frames.map((t) => cells.reduce((s, c) => s + fracAt(c.p, t), 0));
  const g = drawn.slice(1).map((v, i) => v - drawn[i]);
  const w = g.map((_, i) => {
    let s = 0, n = 0;
    for (let j = Math.max(0, i - 7); j <= Math.min(g.length - 1, i + 7); j++) { s += g[j]; n++; }
    return Math.pow(Math.max(s / n, 0.05), EASE);
  });
  const k = (STEP_MS * w.length) / w.reduce((a, b) => a + b, 0);
  return w.map((v) => v * k);
}

function build(story, map, data) {
  const desc = story.querySelector(`.scrolly-chapter[data-chapter-id="${HOST}"] .chapter-description`);
  if (!desc || desc.querySelector(".growth-ui")) return;
  const ui = document.createElement("div");
  ui.className = "growth-ui";
  ui.innerHTML = `
    <div class="gu-year" aria-live="off">1541</div>
    <div class="gu-area">Built area: 0 km²</div>
    <div class="gu-controls">
      <button type="button" class="gu-play" aria-label="Play">▶</button>
      <input type="range" class="gu-range" min="0" max="${data.frames.length - 1}" step="1" value="0" aria-label="Year">
    </div>
    <div class="gu-ticks"><span>1541</span><span>1700</span><span>1800</span><span>1900</span><span>2024</span></div>
    <div class="gu-legend">${[["#9b00e8", "1576–1751"], ["#ff00ff", "1752–1929"], ["#ff4d94", "1930–1964"], ["#ffa31a", "1965–1991"], ["#ffff00", "1992–2024"]]
      .map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div>
    <div class="gu-note">Hexagon area = built area at that date · colour = mean year built</div>`;
  // Into the chapter's placeholder if it has one, else at the end.
  (desc.querySelector(".growth-slot") || desc).appendChild(ui);

  const range = ui.querySelector(".gu-range"), play = ui.querySelector(".gu-play");
  const yearEl = ui.querySelector(".gu-year"), areaEl = ui.querySelector(".gu-area");
  const label = makeLabel(data.cells, data.foot);
  // Tick labels placed at the slider stop nearest each year.
  const stopOf = (y) => data.frames.findIndex((t) => t >= y);
  ui.querySelectorAll(".gu-ticks span").forEach((s) => {
    const i = stopOf(+s.textContent);
    s.style.left = `${(100 * Math.max(0, i)) / (data.frames.length - 1)}%`;
  });

  const times = yearTimes(data.cells, data.frames);
  let pos = 0, playing = false, last = 0, queued = false;
  const draw = () => {
    queued = false;
    const t = data.frames[Math.round(pos)];
    const { fc, drawn } = frameData(data.cells, t);
    map.getSource("growth")?.setData(fc);
    yearEl.textContent = Math.floor(t);
    areaEl.textContent = `Built area: ${fmt(label(t, drawn))} km²`;
    range.value = Math.round(pos);
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const tick = (now) => {
    if (!playing) return;
    let left = now - last;
    while (left > 0 && pos < data.frames.length - 1) {
      const i = Math.floor(pos), need = (i + 1 - pos) * times[i];
      if (left >= need) { left -= need; pos = i + 1; } else { pos += left / times[i]; left = 0; }
    }
    last = now;
    draw();
    if (pos >= data.frames.length - 1) stop();
    else requestAnimationFrame(tick);
  };
  const start = () => {
    if (pos >= data.frames.length - 1) pos = 0;
    playing = true; play.textContent = "❚❚"; play.setAttribute("aria-label", "Pause");
    last = performance.now(); requestAnimationFrame(tick);
  };
  const stop = () => { playing = false; play.textContent = "▶"; play.setAttribute("aria-label", "Play"); };
  play.addEventListener("click", () => (playing ? stop() : start()));
  range.addEventListener("input", () => { stop(); pos = +range.value; request(); });

  // The page opens on the map and the title (see opening() below). The 2024
  // city fades in once its data is here; the growth replays from 1541 once
  // the slider scrolls into view in HOST, and on leaving HOST the city goes
  // back to 2024, ready to replay.
  pos = data.frames.length - 1;
  fadeInGrowth(map, draw);
  // Intro: the finished city. Any other chapter: empty, so HOST opens on no
  // hexagons and the city grows from 1541 as soon as the reader arrives.
  const active = () => story.dataset.activeChapter === HOST;
  const LAST_POS = data.frames.length - 1;
  let was = story.dataset.activeChapter;
  new MutationObserver(() => {
    const now = story.dataset.activeChapter;
    if (now === was) return;
    was = now;
    if (active()) { pos = 0; draw(); start(); return; }
    stop();
    // Off the slider chapter the map shows the finished city (the "Santiago
    // today" map screen after the framework uses it).
    const want = LAST_POS;
    if (pos !== want) { pos = want; request(); }
  }).observe(story, { attributes: true, attributeFilter: ["data-active-chapter"] });
  // Opened straight on HOST (a link or a reload part-way down)?
  if (active()) { pos = 0; draw(); start(); }
}

// The growth hexagons appear softly instead of popping in.
function fadeInGrowth(map, draw) {
  const set = (o, ms) => {
    for (const [id, prop, full] of [["story-growth", "fill-opacity", 0.8], ["story-growth-line", "line-opacity", 0.9]]) {
      if (!map.getLayer(id)) continue;
      map.setPaintProperty(id, `${prop}-transition`, { duration: ms, delay: 0 });
      map.setPaintProperty(id, prop, o * full);
    }
  };
  set(0, 0);
  draw();
  requestAnimationFrame(() => set(1, 1400));
}

// Opening: the map stays hidden (CSS) until the story has placed the first
// chapter's camera; then it fades in already high above the city and flies
// down to the intro view, so the first thing seen is one smooth move (no
// jump from a default view). A scroll cue sits on this map-only screen.
function opening(story, map) {
  const content = story.querySelector('.scrolly-chapter[data-chapter-id="intro"] .chapter-content');
  if (content && !content.querySelector(".story-scroll-cue")) {
    const cue = document.createElement("div");
    cue.className = "story-scroll-cue";
    // The same cue as the main page's: the word, then a down arrow.
    cue.innerHTML = 'Scroll <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>';
    content.appendChild(cue);
  }
  const reveal = () => story.classList.add("map-ready");
  // The intro camera as written in the story (not whatever the map shows
  // now: the story places it only once the map has loaded).
  const intro = story._story?.chapters?.find((c) => c.id === "intro");
  const cam = intro
    ? { center: intro.center, zoom: intro.zoom, pitch: intro.pitch ?? 0, bearing: intro.bearing ?? 0, ...(intro.padding && typeof intro.padding === "object" ? { padding: { top: 0, right: 0, bottom: 0, left: 0, ...intro.padding } } : {}) }
    : null;
  let started = false;
  const run = () => {
    if (started) return;
    started = true;
    const atIntro = story.dataset.activeChapter === "intro" && window.scrollY < 40;
    if (!cam || !atIntro || matchMedia("(prefers-reduced-motion: reduce)").matches) return reveal();
    // After the story's own camera move for this chapter (same frame).
    requestAnimationFrame(() => {
      map.stop();
      map.jumpTo({ ...cam, zoom: cam.zoom - 1.8, pitch: 0, bearing: 0 });
      // Fade in once the high view has drawn (or after 2.5 s at most), then fly.
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        reveal();
        map.flyTo({ ...cam, duration: 5500, curve: 1.2, essential: true });
      };
      map.once("idle", go);
      setTimeout(go, 2500);
    });
  };
  // The story announces each chapter it applies; the first one with the map
  // ready starts the opening (or, on any other chapter, just shows the map).
  story.addEventListener("ml-scrollytelling:chapter", (e) => {
    if (!e.detail?.map) return;
    if (e.detail.chapterId === "intro") run();
    else if (!started) { started = true; reveal(); }
  });
  // Already applied before this script was ready?
  if (map.loaded() && cam && story.dataset.activeChapter === "intro" && Math.abs(map.getZoom() - cam.zoom) < 0.01) run();
  else if (map.loaded() && story.dataset.activeChapter && story.dataset.activeChapter !== "intro") { started = true; reveal(); }
}

let dataPromise = null;
function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  if (!map || story.dataset.growthWired) return;
  story.dataset.growthWired = "1";
  opening(story, map);
  dataPromise ||= load();
  // The chapter cards may arrive after the map: wait for the HOST card.
  const ready = () => story.querySelector(`.scrolly-chapter[data-chapter-id="${HOST}"] .chapter-description`);
  const go = () => dataPromise.then((data) => {
    if (ready()) return build(story, map, data);
    const obs = new MutationObserver(() => { if (ready()) { obs.disconnect(); build(story, map, data); } });
    obs.observe(story, { childList: true, subtree: true });
  }).catch((e) => { console.error("story-growth:", e); story.classList.add("map-ready"); });
  if (map.getSource("growth")) go(); else map.once("idle", go);
}

document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(wire));
document.querySelectorAll("ml-scrollytelling").forEach(wire);
