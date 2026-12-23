// "Risk is built" (HOST): Santiago grows on the map from 1541 to 2024. Each
// hexagon grows to its built area at the year shown, coloured by its mean
// year built, and the view backs away from the Plaza de Armas as the city
// spreads, so the colonial town fills the screen too. It plays when the
// reader arrives; the slider, the periods and the play button lead it after.
// On phones it has a tall screen of map of its own, where the scroll is time.
//
// Data: the hexagons and when each was built (story-data.js); the built km²
// of every year and how far the city reached (src/data/findings.json, made by
// tools/build-findings.mjs). Each year lasts in proportion to the growth
// around it raised to a small power (growth-track.js): slow centuries pass a
// little faster and boom years a little slower than at one speed for all, yet
// growth still visibly speeds up.
//
// The same layers show the finished city under the title and on the map
// screen after the first page.
import findings from "../data/findings.json";
import { PERIODS } from "../data/palette.js";
import { CARD } from "../data/stack.js";
import { h, icon, ICONS, num, reduced } from "./chart-kit.js";
import { FIRST, growthCurve, LAST, periodFan, yearPace } from "./growth-track.js";
import { collection, feature, hexagons } from "./story-data.js";
import { onGuess } from "./story-guess.js";
import { storyLayers } from "./story-layers.js";

const HOST = "about", NEXT = "risk", TODAY = "risk-model"; // the slider's chapter, the page after it, the next map
const END = LAST - FIRST;
const YEAR_MS = 36; // on average: the whole replay takes about 17 s
const PLAZA = [-70.6505, -33.4378]; // Plaza de Armas: it stays where it is on the screen
const CLOSE = 13.2; // the first view's zoom
const HOME = import.meta.env.BASE_URL.replace(/\/$/, "");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// The city in a year: each hexagon scaled so its area is what was built by then.
const share = (grew, year) => {
  let f = 0;
  for (const [a, b, v] of grew) f += year >= b ? v : year > a ? (v * (year - a)) / (b - a) : 0;
  return f;
};
function cityIn(cells, year) {
  const out = [];
  for (const c of cells) {
    const f = share(c.grew, year);
    if (f > 0.002) out.push(feature(c, Math.sqrt(Math.min(1, f)), { Year_Mean: c.year }));
  }
  return collection(out);
}

const chapterOf = (story, id) => story._story?.chapters?.find((c) => c.id === id);
const cameraOf = (c) => ({ center: [...c.center], zoom: c.zoom, pitch: c.pitch ?? 0, bearing: c.bearing ?? 0, ...(c.padding && typeof c.padding === "object" ? { padding: { top: 0, right: 0, bottom: 0, left: 0, ...c.padding } } : {}) });

function build(story, layers, cells) {
  const { map } = layers;
  const desc = story.querySelector(`.scrolly-chapter[data-chapter-id="${HOST}"] .chapter-description`);
  const host = chapterOf(story, HOST), next = chapterOf(story, NEXT), today = chapterOf(story, TODAY);
  if (!desc || !host || story.querySelector(".growth-ui")) return;
  const source = map.getSource("growth"), mapBox = story.querySelector(":scope > .scrolly-map-container");
  const { grown, reach } = findings;
  const pace = yearPace(grown, YEAR_MS);

  // ---- the control -----------------------------------------------------------
  const track = growthCurve(grown), fan = periodFan();
  const yearEl = h("span", { class: "gu-year" }, String(FIRST)), areaEl = h("span", { class: "gu-area" });
  const play = h("button", { type: "button", class: "gu-play" });
  const range = h("input", { type: "range", class: "gu-range", min: 0, max: END, step: 1, value: 0, "aria-label": "Year" });
  // Each period leads to its end: the city as those years left it.
  const jumps = PERIODS.map((p) => h("button", { type: "button", class: "gu-jump", "aria-label": `Show the city in ${Math.floor(p.to)}`, onclick: () => { pause(); glide(Math.floor(p.to) - FIRST); } }, p.label));
  const ui = h("div", { class: "growth-ui" },
    h("div", { class: "gu-read" }, play, h("p", {}, yearEl, areaEl)),
    h("div", { class: "gu-track" }, track.svg, range),
    fan,
    h("div", { class: "gu-jumps", role: "group", "aria-label": "Show the city at the end of a period" }, jumps),
    h("p", { class: "gu-note" }, "Each hexagon grows with its built area; its colour is when it was built, on average (", h("a", { href: `${HOME}/methodology#urbanization` }, "how a hexagon is made"), "). The step at 2000 is mostly a change of source, from historic maps to satellite images."));
  // In the card; on a phone, where the card would cover the map, on the
  // screen of map before it.
  const phone = window.matchMedia("(max-width: 640px)");
  const place = () => (phone.matches ? story.querySelector(".map-screen[data-for=\"growth\"]") : null) ?? desc.querySelector(".growth-slot") ?? desc;
  const settle = () => { if (ui.parentElement !== place()) place().append(ui); };
  phone.addEventListener("change", settle);
  settle();

  // ---- the city and the view, at a year ---------------------------------------
  const last = cameraOf(host);
  // The whole city fits at the end; before that, as much closer as it was
  // smaller, up to CLOSE. The view moves so that the Plaza de Armas does not.
  const view = (at) => {
    const i = Math.floor(at), km = reach[i] + ((reach[i + 1] ?? reach[i]) - reach[i]) * (at - i);
    const zoom = Math.min(Math.max(CLOSE - (phone.matches ? 0.9 : 0), last.zoom), last.zoom + Math.log2(reach[END] / km)), k = 2 ** (last.zoom - zoom);
    return { ...last, zoom, center: PLAZA.map((p, j) => p + (last.center[j] - p) * k) };
  };
  const here = () => story.dataset.activeChapter === HOST;
  const gone = () => mapBox?.style.visibility === "hidden"; // pushed off by the page after (story-motion.js)
  let pos = 0, shown = null, playing = false, follow = false, seen = false, held = false, frame = 0;
  const paint = (at) => { if (shown !== at) { shown = at; source.setData(cityIn(cells, FIRST + at)); } };
  const draw = () => {
    paint(pos);
    if (follow) map.jumpTo(view(pos));
    // The story flies to this view when it comes back to the chapter, and the
    // next page keeps it while it pushes the map away.
    Object.assign(host, view(pos), { speed: 1 }); // a long way down
    Object.assign(next, view(pos));
    const i = Math.round(pos), year = FIRST + i, km2 = num(grown[i], grown[i] < 10 ? 1 : 0);
    yearEl.textContent = String(year);
    areaEl.textContent = `${km2} km² built`;
    range.value = String(i);
    range.setAttribute("aria-valuetext", `${year}, ${km2} square kilometres built`);
    track.to(pos);
    PERIODS.forEach((p, j) => {
      const on = year >= p.from && (year < p.to || j === 4);
      jumps[j].classList.toggle("is-on", on);
      fan.children[j].classList.toggle("is-on", on);
    });
  };

  // ---- playing ------------------------------------------------------------------
  const face = () => {
    const [d, name] = playing ? [ICONS.pause, "Pause the growth"] : pos >= END ? [ICONS.replay, "Play the growth again"] : [ICONS.play, "Play the growth"];
    play.replaceChildren(icon(d, 18));
    play.setAttribute("aria-label", name);
  };
  const pause = () => { playing = false; cancelAnimationFrame(frame); face(); };
  const start = () => {
    cancelAnimationFrame(frame);
    playing = true;
    face();
    let before = performance.now();
    const tick = (now) => {
      if (!playing) return;
      if (gone()) { pause(); return; } // it waits at this year for the reader to come back
      for (let left = Math.max(0, now - before); left > 0 && pos < END;) {
        const i = Math.floor(pos), need = (i + 1 - pos) * pace[i];
        if (left >= need) { left -= need; pos = i + 1; } else { pos += left / pace[i]; left = 0; }
      }
      before = now;
      draw();
      if (pos < END) { frame = requestAnimationFrame(tick); return; }
      seen = true;
      pause();
    };
    frame = requestAnimationFrame(tick);
  };
  // To another year, with the view, in about a second.
  const glide = (to, ms = 900, then = null) => {
    cancelAnimationFrame(frame);
    follow = here();
    if (reduced()) { pos = to; draw(); face(); then?.(); return; }
    const from = pos, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      pos = k === 1 ? to : from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
      draw();
      if (k < 1) frame = requestAnimationFrame(step); else { if (pos >= END) seen = true; face(); then?.(); }
    };
    frame = requestAnimationFrame(step);
  };
  // Phones: the years follow the scroll through the tall screen of map, each
  // as long as it would last played, until the reader takes the control.
  const passed = pace.reduce((sum, ms) => [...sum, sum.at(-1) + ms], [0]);
  let led = false, chasing = 0;
  const wanted = () => {
    const r = ui.parentElement.getBoundingClientRect(), vh = window.innerHeight;
    const at = Math.min(1, Math.max(0, (vh * 0.1 - r.top) / (r.height - vh))) * passed[END], i = passed.findLastIndex((ms) => ms <= at);
    return i >= END ? END : i + (at - passed[i]) / pace[i];
  };
  const lead = () => {
    if (chasing || led || !follow || !here() || !phone.matches || reduced()) return;
    let before = performance.now();
    const step = (now) => {
      chasing = 0;
      if (led || !here()) return;
      const to = wanted(), k = 1 - Math.exp(-Math.max(0, now - before) / 160);
      before = now;
      pos = Math.abs(to - pos) < 0.4 ? to : pos + (to - pos) * k;
      draw();
      if (pos >= END) seen = true;
      if (pos !== to) chasing = requestAnimationFrame(step); else face();
    };
    chasing = requestAnimationFrame(step);
  };
  addEventListener("scroll", lead, { passive: true });
  ui.addEventListener("pointerdown", () => { led = true; });
  ui.addEventListener("keydown", () => { led = true; });

  play.addEventListener("click", () => {
    follow = true;
    if (playing) { held = true; pause(); return; }
    held = false;
    if (pos >= END) glide(0, 1500, start); else start();
  });
  range.addEventListener("input", () => {
    held = true;
    pause();
    follow = true;
    const to = +range.value;
    if (Math.abs(to - pos) > 24) glide(to); else { pos = to; draw(); face(); }
  });

  // ---- coming and going ------------------------------------------------------------
  const arrive = () => {
    draw();
    // Once the story's own flight is over, the view follows the city.
    const go = () => {
      if (!here()) return;
      follow = true;
      if (phone.matches && !led) lead(); else if (!seen && !held && !playing) start();
    };
    if (map.isMoving()) map.once("moveend", go); else go();
  };
  const enter = (id) => {
    if (id === HOST) { arrive(); return; }
    led = false;
    follow = id === NEXT && playing;
    if (id !== NEXT) pause(); else requestAnimationFrame(hold);
    if (id === "intro" || id === TODAY) paint(END);
  };
  // On the page after it, the map holds the slider's year, for the way back
  // up; in that page's second half, with the map out of sight, today.
  const page = story.querySelector(`.scrolly-chapter[data-chapter-id="${NEXT}"]`);
  let asked = false;
  const hold = () => {
    asked = false;
    if (story.dataset.activeChapter !== NEXT) return;
    const r = page.getBoundingClientRect(), at = gone() && r.top + r.height / 2 < innerHeight / 2 ? END : pos;
    if (shown === at || (at === END && !gone())) return;
    paint(at);
    map.jumpTo(at === pos ? view(pos) : cameraOf(today));
  };
  story.addEventListener("ml-scrollytelling:chapter", (e) => enter(e.detail?.chapterId));
  addEventListener("scroll", () => {
    if (asked || story.dataset.activeChapter !== NEXT) return;
    asked = true;
    requestAnimationFrame(hold);
  }, { passive: true });

  // ---- the reader's guess, lit on the finished city ----------------------------------
  let unlit = 0;
  const light = (i) => {
    clearTimeout(unlit);
    const own = i == null ? null : ["all", [">=", ["get", "Year_Mean"], i ? PERIODS[i].from : 0], ["<", ["get", "Year_Mean"], i < 4 ? PERIODS[i].to : 3000]];
    for (const [id, prop] of [["story-growth", "fill-opacity"], ["story-growth-line", "line-opacity"]]) map.setPaintProperty(id, prop, own ? ["case", own, layers.full(id, prop), 0.06] : layers.full(id, prop));
  };
  story.addEventListener("story-point", (e) => { if (here() && !playing && pos >= END) light(e.detail ? e.detail.period : null); });
  onGuess((i) => {
    if (!here()) return;
    pause();
    glide(END, 900, () => { light(i); unlit = setTimeout(light, 2400, null); });
  });

  // ---- the first picture ----------------------------------------------------------------
  if (reduced()) { pos = END; seen = true; }
  const poster = document.querySelector("[data-story-poster]:not([hidden], .is-gone)"), up = layers.wants("growth");
  layers.jump("growth", 0);
  if (here()) arrive(); else { draw(); paint(END); }
  face();
  // Behind the poster it is simply there; on the chapters that show it, it
  // comes up.
  if (up && poster) layers.jump("growth", 1); else if (up) layers.go("growth", 1, { ms: 1400 });
}

// The view that shows the city exactly as its picture does (the poster): flat,
// turned like the card, at the picture's size and place on the screen.
function asPoster(map, cam, poster) {
  const at = poster.getBoundingClientRect(), box = map.getContainer().getBoundingClientRect(), k = at.width / CARD.w;
  const pad = { top: 0, right: 0, bottom: 0, left: 0, ...cam.padding }, turn = (CARD.turn * Math.PI) / 180;
  // The middle of the view, in the picture, then on the ground.
  const x = ((box.left + (box.width + pad.left - pad.right) / 2 - at.left) / k - CARD.x) / CARD.scale;
  const y = ((box.top + (box.height + pad.top - pad.bottom) / 2 - at.top) / k - CARD.y) / CARD.scale;
  const east = x * Math.cos(turn) + y * Math.sin(turn), south = y * Math.cos(turn) - x * Math.sin(turn);
  return { ...cam, center: [east * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * south))) * 180) / Math.PI], zoom: Math.log2((k * CARD.scale) / 512), bearing: -CARD.turn, pitch: 0 };
}

// Phones: the views were written for the wide space beside the cards. They
// back away until the same ground fits a narrow window, and leave room for
// what stands on the map.
function narrow(story) {
  if (window.innerWidth > 640) return;
  const vh = window.innerHeight, room = { intro: [0.42, 0.05], elnino: [0.07, 0.12], [HOST]: [0.07, 0.36] };
  for (const c of story._story?.chapters ?? []) {
    c.zoom = c.id === "intro" ? 8.95 : c.id === "elnino" ? 8.75 : c.zoom - 1.2;
    const [top, bottom] = room[c.id] ?? [0.06, 0];
    c.padding = { top: Math.round(vh * top), right: 0, bottom: Math.round(vh * bottom), left: 0 };
  }
}

// Once a source is on the screen as it was last set (not the whole map: the
// satellite image can take seconds more).
const drawn = (map, source) => new Promise((done) => {
  const look = () => {
    if (!map.isSourceLoaded(source)) return;
    map.off("render", look);
    map.once("render", done);
    map.triggerRepaint();
  };
  map.on("render", look);
  map.triggerRepaint();
});

// Opening: until the map has loaded, a picture of the city stands in for it
// (src/components/StoryPoster.astro). Once the same city is on the map, the
// map fades in over the picture, in the same view, and tilts into the relief,
// so the first thing seen is one smooth move. painted: when the city is there.
function opening(story, map, painted) {
  const content = story.querySelector(".scrolly-chapter[data-chapter-id=\"intro\"] .chapter-content");
  // The same cue as the main page's: the word, then a down arrow.
  if (content && !content.querySelector(".story-scroll-cue")) content.append(h("div", { class: "story-scroll-cue" }, "Scroll ", icon("M12 5v14M5 12l7 7 7-7", 16)));
  const poster = document.querySelector("[data-story-poster]:not([hidden])");
  const clear = () => { poster?.classList.add("is-gone"); setTimeout(() => poster?.remove(), 500); };
  const reveal = (keep) => { story.classList.add("map-ready"); if (keep !== true) clear(); };
  // Scrolling on before the map is there: the picture belongs to the top.
  addEventListener("scroll", function away() { if (scrollY < 40) return; removeEventListener("scroll", away); clear(); }, { passive: true });
  narrow(story);
  // The intro camera as written in the story (not whatever the map shows
  // now: the story places it only once the map has loaded).
  const intro = chapterOf(story, "intro"), cam = intro && cameraOf(intro);
  let started = false;
  const run = () => {
    if (started) return;
    started = true;
    if (!cam || story.dataset.activeChapter !== "intro" || window.scrollY >= 40) { reveal(); return; }
    const still = reduced();
    // After the story's own camera move for this chapter (same frame).
    requestAnimationFrame(async () => {
      map.stop();
      const same = !still && poster?.isConnected && !poster.classList.contains("is-gone");
      story.classList.toggle("from-poster", !!same);
      if (still) map.jumpTo(cam);
      else map.jumpTo(same ? asPoster(map, cam, poster) : { ...cam, zoom: cam.zoom - 1.8, pitch: 0, bearing: 0 });
      // Fade in once the city is there in this view (or after 5 s at most).
      await Promise.race([painted.then(() => drawn(map, "growth")), wait(5000)]);
      if (still) { reveal(); return; }
      reveal(true);
      if (same) await wait(700);
      poster?.remove();
      if (story.dataset.activeChapter !== "intro") return; // scrolled on meanwhile
      if (same) map.easeTo({ ...cam, duration: 4200, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), essential: true });
      else map.flyTo({ ...cam, duration: 5500, curve: 1.2, essential: true });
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

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  if (!map || story.dataset.growthWired) return;
  story.dataset.growthWired = "1";
  // The chapter's text can arrive after the map.
  const text = new Promise((done) => {
    const ready = () => story.querySelector(`.scrolly-chapter[data-chapter-id="${HOST}"] .chapter-description`);
    if (ready()) { done(null); return; }
    const obs = new MutationObserver(() => { if (ready()) { obs.disconnect(); done(null); } });
    obs.observe(story, { childList: true, subtree: true });
  });
  const painted = Promise.all([storyLayers(story), hexagons(), text]).then(([layers, cells]) => build(story, layers, cells))
    .catch((e) => { console.error("story-growth:", e); story.classList.add("map-ready"); });
  opening(story, map, painted);
}

document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(wire));
document.querySelectorAll("ml-scrollytelling").forEach(wire);
