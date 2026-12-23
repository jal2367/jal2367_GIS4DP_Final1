// What the reader sees on the story's map, and how to ask it questions:
//   1. the key, bottom right: the layers of the chapter being read. Point at
//      one (or tab to it) and the others step back;
//   2. the readout: point anywhere on the map and it says when that place was
//      built, how fast, in which comuna, or what floods there;
//   3. words in the cards that light up their place: comuna names, and any
//      <span class="on-map" data-layer="rivers">;
//   4. the storms of 2026 (chapter "elnino"): each one in the list belongs to
//      a marker, and picking it flies there.
// The layers that follow the scroll or ease in and out with the chapters stay
// with story-shift.js and story-layers.js, which multiply their opacities by
// the factors set here (story._spot).
import findings from "../data/findings.json";
import { DRAINS, PEOPLE, PERIODS, RISK, STORM, WATER } from "../data/palette.js";
import { h, icon, ICONS, num, reduced } from "./chart-kit.js";
import { mapReadout } from "./map-readout.js";
import { storyLayers } from "./story-layers.js";

const hexLayers = (i) => { const id = `story-${PERIODS[i].id}`; return [id, `${id}-glow`, `${id}-line`]; };
const LAYERS = {
  storms: ["story-events", "story-events-glow", "story-events-label", "story-events-label-left"],
  rivers: ["story-hydro-rivers", "story-hydro-rivers-glow"],
  streams: ["story-hydro-streams", "story-hydro-streams-glow"],
  ravines: ["story-hydro-ravines"],
  drains: ["story-colector", "story-colector-glow"],
  density: ["story-colector-density", "story-colector-density-glow"],
  risk: ["story-pc-density"],
  points: ["story-points-glow", "story-points-bajo", "story-points-medio", "story-points-alto", "story-points-muy-alto"],
  people: ["story-people"],
  outline: ["story-highlight"],
  city: PERIODS.flatMap((_, i) => hexLayers(i)),
};
const ALL = Object.values(LAYERS).flat();
// Drawn by story-shift.js and story-layers.js; the rest are set here.
const SHIFTED = new Set([...LAYERS.city, ...LAYERS.drains, ...LAYERS.density, ...LAYERS.risk, ...LAYERS.points, ...LAYERS.people]);
const OPACITY = { fill: ["fill-opacity"], line: ["line-opacity"], circle: ["circle-opacity", "circle-stroke-opacity"], symbol: ["text-opacity"], heatmap: ["heatmap-opacity"] };

// The key's rows in each chapter. "city" is one row; "periods" shows the five
// colours, each on its own.
const KEYS = {
  "risk-model": ["periods"],
  elnino: ["storms", "rivers", "streams", "ravines", "city"],
  basin: ["rivers", "streams", "ravines", "city"],
  collector: ["drains", "density", "periods"],
  scatter: ["periods", "size"],
  flood: ["risk", "periods"],
  "period-1": ["outline", "rivers", "points", "periods"],
  "period-2": ["rivers", "points", "periods"],
  "period-3": ["points", "periods"],
  "period-4": ["points", "periods"],
  "period-5": ["points", "periods"],
  "risk-age": ["risk", "periods"],
  who: ["risk", "people"],
};
const strip = (colors) => `<span class="sk-strip">${colors.map((c) => `<i style="background: ${c}"></i>`).join("")}</span>`;
const ROWS = {
  storms: { label: "The storms of 2026", mark: `<span class="sk-ring" style="--c: ${STORM}"></span>` },
  rivers: { label: "Rivers", mark: `<span class="sk-line" style="--c: ${WATER.river}; --w: 3px"></span>` },
  streams: { label: "Streams (esteros)", mark: `<span class="sk-line" style="--c: ${WATER.stream}; --w: 2px"></span>` },
  ravines: { label: "Ravines (quebradas)", mark: `<span class="sk-line is-dashed" style="--c: ${WATER.ravine}; --w: 1px"></span>` },
  drains: { label: "Storm collectors", mark: `<span class="sk-line" style="--c: ${DRAINS.collector}; --w: 3px"></span>` },
  // As large as on the map: 1, 2 and 4 km of collector per km² built.
  density: { label: "Collector per km² built, by comuna", mark: `<span class="sk-discs" style="--c: ${DRAINS.collector}">${[1, 2, 4].map((v) => `<span><i style="--d: ${Math.round(16 * Math.sqrt(v))}px"></i>${v} km</span>`).join("")}</span>`, tall: true },
  outline: { label: "Santiago and Recoleta", mark: "<span class=\"sk-box\"></span>" },
  city: { label: "The city, by age", mark: "<span class=\"sk-ramp\"></span>" },
  risk: { label: "Puntos críticos", mark: "<span class=\"sk-heat\"></span>", ends: ["few, mild", "many, severe"] },
  points: { label: "Puntos críticos in this period's city", mark: `<span class="sk-dots">${["Bajo", "Medio", "Alto", "Muy Alto"].map((l, i) => `<i style="--c: ${RISK[l]}; --d: ${[6, 8, 10, 13][i]}px"></i>`).join("")}</span>`, ends: ["low risk", "very high"] },
  people: { label: "Households, by fifths (ISMT)", mark: strip(PEOPLE), ends: ["poorest", "richest"] },
};

// The hexagons' sizes, as on Explore: 20% of full width at 0 hectares a year
// to full width at 1.8 or more (the fastest tenth).
function sizeRow() {
  const steps = [[0.2, "0"], [0.4, "0.45"], [0.6, "0.9"], [0.8, "1.35"], [1, "1.8+"]];
  return h("div", { class: "sk-sizes" }, h("div", { class: "sk-hexes", role: "img", "aria-label": "Hexagon sizes, from 0 hectares built a year (smallest) to 1.8 or more (largest)" }, steps.map(([k, t]) => h("span", { style: `--k: ${k}` }, h("i", {}), h("small", {}, t)))),
    h("p", { class: "sk-say" }, "Size: how fast, in hectares a year"));
}

// ---- 1. the key and its spotlight ------------------------------------------

// Fades every layer but the ones asked for, and back. want: a set of layer
// ids to keep, or null for all.
function spotlight(story, map, want) {
  const now = (story._spot ||= new Map(ALL.map((id) => [id, 1])));
  const from = new Map(now), to = new Map(ALL.map((id) => [id, !want || want.has(id) ? 1 : 0.12]));
  cancelAnimationFrame(story._spotFrame);
  const start = performance.now(), ms = reduced() ? 0 : 220;
  const step = (t) => {
    const k = ms ? Math.max(0, Math.min(1, (t - start) / ms)) : 1;
    for (const id of ALL) now.set(id, from.get(id) + (to.get(id) - from.get(id)) * k);
    story.dispatchEvent(new Event("story-spot")); // story-shift.js redraws its layers
    for (const id of ALL) {
      const layer = !SHIFTED.has(id) && map.getLayer(id);
      if (!layer || map.getLayoutProperty(id, "visibility") === "none") continue;
      const props = OPACITY[layer.type];
      layer._full ||= Object.fromEntries(props.map((p) => [p, map.getPaintProperty(id, p)])); // shared with story-motion.js
      for (const p of props) {
        const full = layer._full[p] ?? 1;
        if (typeof full !== "number") continue;
        map.setPaintProperty(id, `${p}-transition`, { duration: 0, delay: 0 });
        map.setPaintProperty(id, p, full * now.get(id));
      }
    }
    if (k < 1) story._spotFrame = requestAnimationFrame(step);
  };
  step(start);
}

function buildKey(story, map) {
  const foot = story.querySelector(":scope > .story-panel-foot");
  if (!foot || foot.querySelector(".sk-rows")) return;
  const rows = h("div", { class: "sk-rows" });
  const head = h("p", { class: "sk-head" }, "On the map");
  // Phones: a button in the top bar opens it.
  const open = h("button", { type: "button", class: "sk-open", "aria-expanded": "false", onclick: () => { const on = foot.classList.toggle("is-open"); open.setAttribute("aria-expanded", String(on)); open.textContent = on ? "Close" : "Map key"; } }, "Map key");
  foot.prepend(open, h("div", { class: "sk-body" }, head, rows));

  const keep = (row, ids) => {
    row.addEventListener("pointerenter", () => spotlight(story, map, new Set(ids)));
    row.addEventListener("pointerleave", () => spotlight(story, map, null));
    row.addEventListener("focus", () => spotlight(story, map, new Set(ids)));
    row.addEventListener("blur", () => spotlight(story, map, null));
    return row;
  };
  const row = (key) => {
    const { label, mark, ends, tall } = ROWS[key];
    const swatch = h("span", { class: "sk-mark", "aria-hidden": "true" });
    swatch.innerHTML = mark;
    return keep(h("button", { type: "button", class: `sk-row${ends || tall ? " has-ends" : ""}` }, swatch, h("span", { class: "sk-label" }, label), ends && h("span", { class: "sk-ends" }, h("i", {}, ends[0]), h("i", {}, ends[1]))), LAYERS[key]);
  };
  // Five colours, five buttons: the years they start, and how much of today's
  // city each built.
  const all = findings.periods.reduce((t, p) => t + p.km2, 0);
  const holds = (i) => { const part = (100 * findings.periods[i].km2) / all; return `Built ${PERIODS[i].label}: ${part < 1 ? "under 1" : num(part)}% of the city`; };
  const periodsRow = (upTo) => {
    const say = h("p", { class: "sk-say" });
    const rest = `Colour: when it was built${upTo < 4 ? `, up to ${PERIODS[upTo].label.slice(5)}` : ""}`;
    say.textContent = rest;
    const cells = PERIODS.map((p, i) => {
      const b = keep(h("button", { type: "button", class: "sk-period", disabled: i > upTo, style: `--c: ${p.color}`, "aria-label": holds(i) }, h("i", {}), h("small", { "aria-hidden": "true" }, p.label.slice(0, 4))), hexLayers(i));
      const tell = () => { say.textContent = holds(i); };
      const back = () => { say.textContent = rest; };
      b.addEventListener("pointerenter", tell);
      b.addEventListener("focus", tell);
      b.addEventListener("pointerleave", back);
      b.addEventListener("blur", back);
      return b;
    });
    return h("div", { class: "sk-periods" }, h("div", { class: "sk-cells", role: "group", "aria-label": "Periods of growth" }, cells), say);
  };

  const show = (id) => {
    const list = KEYS[id] || [];
    story.classList.toggle("has-key", !!list.length);
    if (!list.length || rows.dataset.for === id) return;
    if (story._spot) spotlight(story, map, null);
    rows.dataset.for = id;
    const n = /^period-(\d)$/.exec(id);
    rows.replaceChildren(...list.map((k) => (k === "periods" ? periodsRow(n ? +n[1] - 1 : 4) : k === "size" ? sizeRow() : row(k))));
  };
  story.addEventListener("ml-scrollytelling:chapter", (e) => show(e.detail?.chapterId));
  show(story.dataset.activeChapter);
}

// ---- 2. the readout ---------------------------------------------------------

function buildReadout(story, map, layers) {
  const visible = (ids) => ids.filter((id) => layers.of(id) > 0.5);
  const hexes = [...PERIODS.map((p) => `story-${p.id}`), "story-growth", "story-people"];
  mapReadout({
    map,
    host: story.querySelector(":scope > .scrolly-map-container"),
    hexagons: () => visible(hexes),
    lines: () => [
      ...visible(["story-hydro-rivers"]).map((id) => [id, "River"]),
      ...visible(["story-hydro-streams"]).map((id) => [id, "Stream (estero)"]),
      ...visible(["story-hydro-ravines"]).map((id) => [id, "Ravine (quebrada)"]),
      ...visible(["story-colector"]).filter(() => map.getPaintProperty("story-colector", "line-opacity") > 0.3).map((id) => [id, "Storm collector"]),
    ],
    // Puntos críticos nearby, while their density is up.
    points: () => {
      if (layers.at("points") > 0.5) return { source: "puntos_por_periodo", keep: (p) => p.period === +story.dataset.activeChapter?.slice(-1) };
      return layers.at("heat") > 0.5 && map.getPaintProperty("story-pc-density", "heatmap-opacity") > 0.25 ? { source: "puntos_criticos" } : null;
    },
    active: () => story.classList.contains("map-ready"),
  });
}

// ---- 3. words that point at the map -----------------------------------------

const NAMES = findings.comunas.map((c) => c.name).filter((n) => n !== "Santiago"); // the city or the comuna: marked by hand
function linkWords(story) {
  const find = new RegExp(`(?<![\\p{L}])(${[...NAMES].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}])`, "u");
  const skip = "a, button, figcaption, .on-map, .story-storms, h2, h3";
  for (const card of story.querySelectorAll(".scrolly-chapter.align-left .chapter-description")) {
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest(skip)) texts.push(walker.currentNode);
    const seen = new Set(); // a comuna is linked the first time a card names it
    for (let node of texts) {
      for (let m; (m = find.exec(node.data)); ) {
        const word = node.splitText(m.index);
        node = word.splitText(m[1].length);
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        const span = h("span", { class: "on-map", "data-comuna": m[1] });
        word.replaceWith(span);
        span.append(word);
      }
    }
  }
}
function wireWords(story, map) {
  const source = map.getLayer("story-comunas")?.source;
  if (!source || map.getLayer("story-point-line")) return;
  const none = ["==", ["get", "COMUNA"], ""];
  map.addLayer({ id: "story-point-line", type: "line", source, filter: none, paint: { "line-color": "#ffffff", "line-width": 2.5 } });
  const comuna = (names) => map.setFilter("story-point-line", names ? ["in", ["get", "COMUNA"], ["literal", names]] : none);
  let last = null;
  if (window.matchMedia("(max-width: 640px)").matches) return; // as above
  for (const word of story.querySelectorAll(".on-map")) {
    const { comuna: name, layer } = word.dataset;
    word.tabIndex = 0;
    const on = () => { last = word; if (name) comuna(name.split("|")); else if (LAYERS[layer]) spotlight(story, map, new Set(LAYERS[layer])); };
    const off = () => { if (last !== word) return; last = null; if (name) comuna(null); else spotlight(story, map, null); };
    word.addEventListener("pointerenter", on);
    word.addEventListener("pointerleave", off);
    word.addEventListener("focus", on);
    word.addEventListener("blur", off);
  }
}

// ---- 4. the storms of 2026 ----------------------------------------------------

function buildStorms(story, map) {
  const list = story.querySelector(".story-storms");
  const chapter = story.querySelector(".scrolly-chapter[data-chapter-id=\"elnino\"]");
  if (!list || list.dataset.wired || !map.getLayer("story-events")) return;
  list.dataset.wired = "1";
  const is = (name) => ["==", ["get", "name"], name || ""];
  const NAME = [["get", "name"], {}], WHEN = ["\n", {}, ["get", "date"], { "font-scale": 0.86, "text-color": "#b5a998" }], WHAT = ["\n", {}, ["get", "what"], { "font-scale": 0.86 }];
  const items = [...list.querySelectorAll("li[data-storm]")];
  const phone = window.matchMedia("(max-width: 640px)").matches; // the cards cover the map there: nothing to fly to
  let flown = null, pointed = null, read = null;
  const draw = () => {
    const name = pointed || flown || read;
    items.forEach((li) => li.classList.toggle("is-on", li.dataset.storm === name));
    map.setPaintProperty("story-events", "circle-radius", ["case", is(name), 10, 6]);
    map.setPaintProperty("story-events", "circle-color", ["case", is(name), STORM, "#15110d"]);
    map.setPaintProperty("story-events-glow", "circle-radius", ["case", is(name), 44, 18]);
    // Phones: only the names; the line at the bottom says the rest.
    for (const id of ["story-events-label", "story-events-label-left"]) {
      map.setLayoutProperty(id, "text-field", phone ? ["format", ...NAME] : ["case", is(name), ["format", ...NAME, ...WHEN, ...WHAT], ["format", ...NAME, ...WHEN]]);
    }
  };
  const flight = (to) => map.easeTo({ ...to, duration: reduced() ? 0 : 1600, essential: true });
  const home = () => { const c = story._story?.chapters?.find((x) => x.id === "elnino"); return c && { center: c.center, zoom: c.zoom, pitch: c.pitch ?? 0, bearing: c.bearing ?? 0 }; };
  map.getSource("events_2026")?.getData?.().then((data) => {
    const at = Object.fromEntries(data.features.map((f) => [f.properties.name, f.geometry.coordinates]));
    if (phone) onPhone(data.features.map((f) => f.properties));
    for (const li of phone ? [] : items) {
      const name = li.dataset.storm;
      const place = li.querySelector("b");
      const go = h("button", { type: "button", class: "st-go", "aria-pressed": "false" }, ...place.childNodes, icon(ICONS.pin, 16));
      place.replaceChildren(go);
      go.addEventListener("click", () => {
        flown = flown === name ? null : name;
        items.forEach((x) => x.querySelector(".st-go")?.setAttribute("aria-pressed", String(x.dataset.storm === flown)));
        flight(flown ? { center: at[name], zoom: 11.6, pitch: 50 } : home() || {});
        draw();
      });
      go.title = "Show it on the map";
      li.addEventListener("pointerenter", () => { pointed = name; draw(); });
      li.addEventListener("pointerleave", () => { pointed = null; draw(); });
      go.addEventListener("focus", () => { pointed = name; draw(); });
      go.addEventListener("blur", () => { pointed = null; draw(); });
    }
    draw();
  });
  // Phones: the cards cover the map, so before the text there is a tall screen
  // of map where the scroll steps through the storms, one line each.
  const onPhone = (storms) => {
    const screen = story.querySelector(".map-screen[data-for=\"storms\"]");
    if (!screen) return;
    const line = h("div", { class: "st-line", "aria-hidden": "true" }); // the list says it
    screen.append(line);
    let at = null, asked = false;
    const step = () => {
      asked = false;
      const r = screen.getBoundingClientRect(), vh = window.innerHeight;
      const in_ = r.top < vh * 0.5 && r.bottom > vh * 0.6;
      const i = in_ ? Math.min(storms.length - 1, Math.max(0, Math.floor((storms.length * (vh * 0.5 - r.top)) / (r.height - vh * 0.1)))) : null;
      if (i === at) return;
      at = i;
      read = i == null ? null : storms[i].name;
      if (i != null) line.replaceChildren(h("b", {}, storms[i].name), h("span", {}, storms[i].date), h("small", {}, storms[i].what));
      line.classList.toggle("is-on", i != null);
      draw();
    };
    addEventListener("scroll", () => { if (!asked) { asked = true; requestAnimationFrame(step); } }, { passive: true });
    step();
  };
  // While the list is read, the storm in the middle of the window is lit.
  if (!phone && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) read = e.target.dataset.storm; else if (read === e.target.dataset.storm) read = null; }
      draw();
    }, { rootMargin: "-46% 0px -46% 0px" });
    items.forEach((li) => io.observe(li));
  }
  // Leaving the chapter lets go of the storm that was flown to.
  story.addEventListener("ml-scrollytelling:chapter", (e) => {
    if (e.detail?.chapterId === chapter?.dataset.chapterId || !flown) return;
    flown = null;
    items.forEach((x) => x.querySelector(".st-go")?.setAttribute("aria-pressed", "false"));
    draw();
  });
}

// ---- wiring -------------------------------------------------------------------

/** Before the map: comuna names in the cards become words that point. */
export { linkWords };

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  if (!map || story.dataset.keyWired) return;
  const ready = () => story.querySelector(":scope > .story-panel-foot") && map.getLayer("story-events") && map.getLayer("story-comunas");
  let tries = 0;
  const go = async () => {
    if (story.dataset.keyWired) return;
    if (!ready()) { if (++tries < 100) setTimeout(go, 200); return; }
    story.dataset.keyWired = "1";
    const layers = await storyLayers(story);
    buildKey(story, map);
    buildReadout(story, map, layers);
    wireWords(story, map);
    buildStorms(story, map);
  };
  go();
}

document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(wire));
document.querySelectorAll("ml-scrollytelling").forEach(wire);
