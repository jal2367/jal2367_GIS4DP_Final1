// Explore's way in: four questions at the foot of the map, the same parts of
// risk the Risk page reads: when a place was built, how it drains, who lives
// there, where it floods. A question sets the layers, answers in a sentence,
// has a key that can be pressed, and leads to its chapter of the story. With
// a comuna picked it answers for that comuna. The address keeps both
// (?lens=drains&comuna=Maipú), so a view can be shared.
//
// Also here: the readout beside the pointer (map-readout.js), and the link
// between the comuna panel's rankings and the map. Styled in
// src/styles/explore.css.
import findings from "../data/findings.json";
import { DRAINS, PERIODS, RISK } from "../data/palette.js";
import { QUESTIONS } from "../data/questions.js";
import { PLANE } from "../data/stack.js";
import { h, icon, ICONS, num, reduced } from "./chart-kit.js";
import { comunaNamed, place, topCause } from "./comuna-facts.js";
import { FIRST, growthCurve, LAST, yearPace } from "./growth-track.js";
import { dissolve, quiet, railGroups, redrape, selectSection } from "./layer-rail.js";
import { dismiss, land } from "./map-loader.js";
import { showSizes, updateLayout } from "./map-panels.js";
import { mapReadout } from "./map-readout.js";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const URBAN = "Urbanization", NATURAL = "Natural features", DRAIN = "Engineered features", DENSITY = "Collector density", PEOPLE_LAYER = "Socio-material (ISMT)", POINTS = "Puntos críticos, winter 2026", HEAT = "Risk hotspots";
const all = () => true;
const total = findings.comunas.length;

// show: the layers a question turns on, and which of their parts; every other
// data layer goes off (comunas, satellite and terrain stay as they are).
// quiet: how faint the city is drawn, so the question's own layer leads.
const LENSES = [
  {
    id: "built", section: "growth",
    show: { [URBAN]: all, [NATURAL]: all },
    say: () => [h("b", {}, "Purple ground was built first, yellow last."), " A hexagon's size is its pace: the largest filled in at 1.8 hectares a year or more."],
    of: (c) => [h("b", {}, c.name), ` was built around ${c.year}, on average: the ${place(c, (x) => x.year, ["oldest", "newest", 1])} of the ${total} comunas. Its earliest mapped ground is from ${c.first}.`],
    chapter: ["about", "Risk is built"],
  },
  {
    id: "drains", section: "hydro",
    show: { [DRAIN]: (part) => part === "Collector", [DENSITY]: all, [URBAN]: all }, quiet: 0.3,
    say: () => [h("b", {}, `Santiago has ${num(comunaNamed("Santiago").drains, 1)} km of storm collector for each km² built, Lo Barnechea ${num(comunaNamed("Lo Barnechea").drains, 1)}.`), " Comunas that were built fast have the thinnest networks."],
    of: (c) => [h("b", {}, c.name), ` has ${num(c.drains, 1)} km of storm collector per km² built, the ${place(c, (x) => x.drains, ["densest", "thinnest", -1])} network of the ${total}. It was the ${place(c, (x) => x.pace, ["fastest", "slowest", -1])} to be built.`],
    chapter: ["scatter", "Fast growth, thin drainage"],
  },
  {
    id: "lives", section: "social",
    show: { [PEOPLE_LAYER]: all },
    say: () => [h("b", {}, `${num(comunaNamed("La Pintana").bottom40)}% of La Pintana's households are among the country's poorest 40%, and ${num(comunaNamed("Vitacura").bottom40)}% of Vitacura's.`), " Poorer hexagons are drawn brighter."],
    of: (c) => [h("b", {}, `${num(c.bottom40)}% of ${c.name}'s households`), ` are among the country's poorest 40%, the ${place(c, (x) => x.bottom40, ["highest", "lowest", -1])} share of the ${total}.`],
    chapter: ["who", "Who lives with the risk"],
  },
  {
    id: "floods", section: "hash",
    show: { [POINTS]: all, [HEAT]: all, [NATURAL]: (part) => part === "Rivers", [URBAN]: all }, quiet: 0.25,
    say: () => [h("b", {}, "Risk peaks in the city built between 1930 and 1991,"), " above all in its poorer half. The newest city has less, and more of it from rivers and slopes."],
    of: (c) => {
      const top = topCause(c);
      return [h("b", {}, c.name), c.points ? ` has ${num(c.points)} ${c.points === 1 ? "punto crítico" : "puntos críticos"}. Weighed by level and set against its built area, that is the ${place(c, (x) => x.risk, ["highest", "lowest", -1])} risk of the ${total}.${c.points > 1 && !top.other ? ` Most common: ${top.cause} (${top.share}%).` : ""}` : " has no puntos críticos."];
    },
    chapter: ["risk-age", "Risk by the age of the city"],
  },
].map((l) => ({ ...l, ...QUESTIONS[l.id] }));
const DATA_LAYERS = [URBAN, NATURAL, DRAIN, DENSITY, PEOPLE_LAYER, POINTS, HEAT];

// ---- the keys: each can be pressed --------------------------------------------

// A layer's parts as swatches; pressing one leaves it alone on the map, and
// pressing it again brings the rest back.
function partsKey(group, items, ends) {
  let only = null;
  const buttons = items.map(({ part, label, color, round }) => h("button", {
    type: "button", class: round ? "is-round" : "", "aria-pressed": "false", style: `--c: ${color}`,
    onclick: () => { only = only === part ? null : part; group.setParts?.((p) => !only || p === only); sync(); },
  }, h("i", {}), h("span", {}, label)));
  const sync = () => {
    const on = group.parts.filter((p) => p.on);
    only = on.length === 1 && group.parts.length > 1 ? on[0].label : null;
    buttons.forEach((b, i) => { b.setAttribute("aria-pressed", String(only === items[i].part)); b.classList.toggle("is-off", !on.some((p) => p.label === items[i].part)); });
  };
  sync();
  return { el: h("div", { class: "lens-parts", role: "group", "aria-label": `${ends}. Press one to see it alone` }, buttons), sync };
}

function drainsKey() {
  // Circles in proportion, as on the map: area for km per km².
  const circles = [1, 2, 4].map((v) => h("span", { style: `--r: ${(8 * Math.sqrt(v)).toFixed(1)}px` }, h("i", {}), String(v)));
  return { el: h("div", { class: "lens-drains", style: `--c: ${DRAINS.collector}` },
    h("p", {}, h("i", { class: "sk-line", style: "--w: 3px" }), "Storm collector"),
    h("p", {}, circles, h("span", {}, "km per km² built, by comuna"))), sync: () => {} };
}

// The years: the city up to a year, each hexagon from the year building began
// in it. Hexagons are switched one by one (feature state), which is far
// quicker than asking the map to read the layer again every year.
function yearsKey(root, map) {
  const area = findings.grown, end = area.length - 1, pace = yearPace(area, 26);
  const curve = growthCurve(area, 40);
  const year = h("b", {}), km2 = h("span", {});
  const play = h("button", { type: "button", class: "gu-play lens-play" });
  const range = h("input", { type: "range", class: "gu-range", min: 0, max: end, step: 1, "aria-label": "Year" });
  const jumps = PERIODS.map((p) => h("button", { type: "button", class: "gu-jump", style: `--c: ${p.color}`, "aria-label": `Show the city in ${Math.floor(p.to)}`, onclick: () => { stop(); go(Math.floor(p.to) - FIRST); } }, h("i", {}), p.label));
  const el = h("div", { class: "lens-years" },
    play, h("p", { class: "lens-year" }, year, km2),
    h("div", { class: "lens-track" }, h("div", { class: "gu-track" }, curve.svg, range), h("div", { class: "gu-jumps", role: "group", "aria-label": "Show the city at the end of a period" }, jumps)));

  let pos = end, playing = false, last = 0;
  const SOURCE = "hexa_sized", LAYERS = { "fill-opacity": /^hexa-sized-/, "line-opacity": /^hexa-(glow|line)-sized$/ };
  const began = []; // hexagons in the order building began: [year, place in the file]
  let before = new Map(), shown = LAST; // the opacities as they were
  map.getSource(SOURCE)?.getData?.().then((d) => {
    d.features.forEach((f, i) => began.push([f.properties.Year_Min, i]));
    began.sort((a, b) => a[0] - b[0]);
  });
  // While the years play, a hexagon not yet begun is transparent.
  const on = ["boolean", ["feature-state", "begun"], true];
  const only = (v) => (Array.isArray(v) ? v.map((x, i) => (i > 3 && i % 2 === 0 ? ["case", on, x, 0] : x)) : ["case", on, v, 0]);
  const prepare = () => {
    showSizes(root); // the years act on the sized hexagons
    for (const [prop, test] of Object.entries(LAYERS)) for (const id of map.getLayersOrder()) {
      if (!test.test(id)) continue;
      before.set(id, [prop, map.getPaintProperty(id, prop)]);
      map.setPaintProperty(id, `${prop}-transition`, { duration: 0, delay: 0 });
      map.setPaintProperty(id, prop, only(map.getPaintProperty(id, prop)));
    }
  };
  const finish = () => {
    map.removeFeatureState({ source: SOURCE });
    for (const [id, [prop, value]] of before) map.setPaintProperty(id, prop, value);
    before = new Map();
  };
  const count = (y) => { let a = 0, b = began.length; while (a < b) { const m = (a + b) >> 1; if (began[m][0] <= y) a = m + 1; else b = m; } return a; };
  const toMap = () => {
    const want = FIRST + Math.round(pos);
    if (want === shown || !began.length) return;
    if (!before.size) prepare();
    const a = count(shown), b = count(want);
    for (let i = Math.min(a, b); i < Math.max(a, b); i++) map.setFeatureState({ source: SOURCE, id: began[i][1] }, { begun: b > a });
    shown = want;
    if (want === LAST) finish();
    redrape(map);
  };
  const draw = () => {
    const i = Math.round(pos), t = FIRST + i, built = num(area[i]);
    year.textContent = String(t);
    km2.textContent = `${built} km² built`;
    range.value = String(i);
    range.setAttribute("aria-valuetext", `${t}, ${built} square kilometres built`);
    curve.to(pos);
    jumps.forEach((b, k) => b.classList.toggle("is-on", t >= PERIODS[k].from && (t < PERIODS[k].to || k === PERIODS.length - 1)));
    toMap();
  };
  const face = () => { play.replaceChildren(icon(playing ? ICONS.pause : pos >= end ? ICONS.replay : ICONS.play, 18)); play.setAttribute("aria-label", playing ? "Pause" : "Play the city's growth"); };
  const tick = (now) => {
    if (!playing) return;
    let left = Math.min(now - last, 100);
    last = now;
    while (left > 0 && pos < end) {
      const i = Math.floor(pos), need = (i + 1 - pos) * pace[i];
      if (left >= need) { left -= need; pos = i + 1; } else { pos += left / pace[i]; left = 0; }
    }
    draw();
    if (pos >= end) stop(); else requestAnimationFrame(tick);
  };
  const stop = () => { playing = false; face(); };
  const start = () => { if (pos >= end) pos = 0; playing = true; face(); last = performance.now(); requestAnimationFrame(tick); };
  const go = (to) => {
    if (reduced()) { pos = to; draw(); face(); return; }
    const from = pos, t0 = performance.now();
    const step = (now) => {
      if (playing) return;
      const k = Math.min(1, (now - t0) / 700);
      pos = from + (to - from) * (1 - (1 - k) ** 3);
      draw();
      if (k < 1) requestAnimationFrame(step); else { pos = to; draw(); face(); }
    };
    requestAnimationFrame(step);
  };
  play.addEventListener("click", () => (playing ? stop() : start()));
  range.addEventListener("input", () => { playing = false; pos = +range.value; draw(); face(); });
  draw();
  face();
  return { el, sync: () => {}, leave: () => { playing = false; pos = end; draw(); face(); } };
}

// ---- the bar ------------------------------------------------------------------

function buildLenses(root, map) {
  const groups = railGroups(root), named = (label) => groups.find((g) => g.label === label);
  if (DATA_LAYERS.some((label) => !named(label))) return;
  const RISK_KEY = [["Low", "Bajo"], ["Medium", "Medio"], ["High", "Alto"], ["Very high", "Muy Alto"]].map(([label, k]) => ({ part: label, label, color: RISK[k], round: true }));
  const FIFTHS = named(PEOPLE_LAYER).parts.map((p, i) => ({ part: p.label, label: ["Poorest fifth", "2nd", "3rd", "4th", "Richest fifth"][i], color: p.color }));
  const keys = {
    built: yearsKey(root, map),
    drains: drainsKey(),
    lives: partsKey(named(PEOPLE_LAYER), FIFTHS, "Households, poorest to richest fifth"),
    floods: partsKey(named(POINTS), RISK_KEY, "Puntos críticos by level of risk"),
  };
  let lens = null, comuna = null, setting = false;
  const say = h("p", { class: "lens-say", "aria-live": "polite" }), key = h("div", { class: "lens-key" }), more = h("a", { class: "lens-more" });
  const body = h("div", { class: "lens-body", id: "lens-body" }, h("div", { class: "lens-words" }, say, more), key);
  const tabs = LENSES.map((l) => {
    const mark = h("span", { class: "sk-mark", "aria-hidden": "true" });
    mark.innerHTML = l.mark;
    return h("button", { type: "button", "aria-pressed": "false", "aria-label": l.ask, onclick: () => pick(l) }, mark, h("span", { class: "lens-ask" }, l.ask), h("span", { class: "lens-short" }, l.short));
  });
  const fold = h("button", { type: "button", class: "lens-fold", "aria-expanded": "true", "aria-controls": "lens-body", "aria-label": "Fold the answer away", onclick: () => setFold(!bar.classList.contains("is-folded")) }, icon(ICONS.minus));
  const bar = h("section", { class: "lens", "aria-label": "Four questions to read the map with" }, h("div", { class: "lens-tabs" }, h("div", { role: "group", "aria-label": "Questions" }, tabs), fold), body);
  const setFold = (on) => {
    bar.classList.toggle("is-folded", on);
    body.hidden = on;
    fold.setAttribute("aria-expanded", String(!on));
    fold.setAttribute("aria-label", on ? "Show the answer" : "Fold the answer away");
    fold.replaceChildren(icon(on ? ICONS.plus : ICONS.minus));
    updateLayout(root);
  };
  root.append(bar);

  const words = () => {
    tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(LENSES[i] === lens)));
    more.hidden = !lens;
    if (!lens) { say.replaceChildren(h("b", {}, "Your own mix of layers."), " Pick a question to set the map up again."); key.replaceChildren(); return; }
    say.replaceChildren(...(comuna ? lens.of(comuna) : lens.say()));
    more.href = `${BASE}/scrollytelling/#${lens.chapter[0]}`;
    more.textContent = `In the story: ${lens.chapter[1]}`;
    if (key.firstChild !== keys[lens.id].el) key.replaceChildren(keys[lens.id].el);
    keys[lens.id].sync();
  };
  const address = () => {
    const q = new URLSearchParams(location.search);
    q.delete("lens"); q.delete("comuna");
    if (lens && lens.id !== "built") q.set("lens", lens.id);
    if (comuna) q.set("comuna", comuna.name);
    const s = q.toString();
    history.replaceState(history.state, "", `${location.pathname}${s ? `?${s}` : ""}`);
  };

  // Sets the layers to a question's.
  const apply = (l) => {
    setting = true;
    if (l.id !== "built") keys.built.leave();
    for (const label of DATA_LAYERS) if (!l.show[label] && named(label).isOn()) named(label).setOn(false);
    for (const [label, parts] of Object.entries(l.show)) {
      const g = named(label);
      if (g.setParts) g.setParts(parts); else if (!g.isOn()) g.setOn(true);
    }
    quiet(map, named(URBAN), l.quiet ?? 1);
    setting = false;
  };
  const pick = (l) => {
    if (bar.classList.contains("is-folded")) setFold(false);
    if (l === lens) return;
    lens = l;
    dissolve(map, () => { apply(l); words(); });
    // The settings card follows. With a comuna's panel in its place, the
    // panel opens the part that answers the question.
    const panel = root.querySelector(".comuna-panel:not([hidden])");
    if (!panel) selectSection(root, l.section);
    else panel.querySelectorAll(`.cp-group.is-closed[data-section="${l.section}"] .cp-group-head`).forEach((b) => b.click());
    words();
    address();
  };
  // Layers switched by hand: still this question's, or the reader's own mix.
  const matches = (l) => DATA_LAYERS.every((label) => named(label).isOn() === !!l.show[label]);
  root.addEventListener("rail-change", () => {
    if (setting) return;
    const now = lens && matches(lens) ? lens : LENSES.find(matches) || null;
    if (now !== lens) {
      if (!now) keys.built.leave();
      quiet(map, named(URBAN), now?.quiet ?? 1);
      lens = now;
      address();
    }
    words();
  });
  // A comuna picked in the list, on the map or in a ranking.
  root.addEventListener("explore-comuna", (e) => { comuna = comunaNamed(e.detail) ?? null; words(); address(); });

  // The address may name a question and a comuna.
  const asked = new URLSearchParams(location.search);
  const first = LENSES.find((l) => l.id === asked.get("lens")) ?? LENSES[0];
  const name = comunaNamed(asked.get("comuna"))?.name;
  lens = first;
  if (first !== LENSES[0]) { apply(first); selectSection(root, first.section); }
  words();
  if (name) pickComuna(root, name);
  rise(root, map, !!name);
  new ResizeObserver(() => updateLayout(root)).observe(bar);
  updateLayout(root, false);
  return { lens: () => lens, comuna: () => comuna };
}

// The page opens on a flat plan of the city, laid out by the layers that
// stood in for it while it loaded (map-loader.js), and tilts into the
// relief. When the reader asked for a comuna, or is coming back from the
// Methodology page to a view of their own, it only waits to be drawn.
function rise(root, map, asked) {
  const to = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
  root.classList.add("is-rising"); // the map waits, unseen, for its first full drawing
  if (asked || reduced() || /[?&]from=/.test(location.search) || to.pitch < 20) {
    const show = () => { root.classList.remove("is-rising"); dismiss(); };
    if (asked) dismiss(); // the comuna's panel takes its place
    map.once("idle", show);
    setTimeout(show, asked ? 2500 : 5000);
    return;
  }
  root.dataset.flying = "1"; // the panels leave the camera alone meanwhile
  map.jumpTo({ pitch: 0, bearing: -PLANE.turn, zoom: Math.max(map.getMinZoom(), to.zoom - 0.6), ...(updateLayout(root) ? { padding: updateLayout(root) } : {}) });
  let gone = false;
  const go = async () => {
    if (gone) return;
    gone = true;
    await land(map);
    root.classList.remove("is-rising");
    await new Promise((r) => setTimeout(r, 350));
    const padding = updateLayout(root);
    map.easeTo({ ...to, ...(padding ? { padding } : {}), duration: 2800, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) });
    map.once("moveend", () => { delete root.dataset.flying; updateLayout(root); });
  };
  map.once("idle", go);
  setTimeout(go, 5000);
}

// Picks a comuna through the list, once the list is there.
function pickComuna(root, name, tries = 60) {
  const select = root.querySelector(".rail-comuna select");
  if (!select) { if (tries) setTimeout(() => pickComuna(root, name, tries - 1), 150); return; }
  const i = [...select.options].findIndex((o) => o.textContent.trim() === name);
  if (i < 0) return;
  select.selectedIndex = i;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

// ---- the readout, and the rankings' link with the map ------------------------

const LINES = [["hydro-rivers", "River"], ["hydro-streams", "Stream"], ["hydro-ravines", "Ravine"], ["sistema-colector", "Storm collector"], ["hydro-canals", "Canal"], ["hydro-reservoirs", "Reservoir or pond"]];
function buildReadout(root, map, state) {
  const visible = (id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none";
  const fills = map.getLayersOrder().filter((id) => /^(hexa-(sized|full|clip)-|ismt-q\d$)/.test(id));
  const outline = "explore-pointed", none = ["==", ["get", "COMUNA"], ""];
  if (!map.getLayer(outline)) map.addLayer({ id: outline, type: "line", source: "comunas_lines", layout: { visibility: "none" }, filter: none, paint: { "line-color": "#ffffff", "line-width": 2 } });
  // A comuna pointed at in a ranking is outlined on the map, and one pointed
  // at on the map is marked in the rankings.
  let pointed = "";
  const point = (name, onMap) => {
    if (name === pointed) return;
    pointed = name;
    for (const b of root.querySelectorAll(".cp-rank-dots button")) b.classList.toggle("is-pointed", !!name && b.dataset.comuna === name);
    for (const r of root.querySelectorAll(".cp-rank")) {
      const dot = [...r.querySelectorAll(".cp-rank-dots button")].find((b) => name && b.dataset.comuna === name);
      const out = r.querySelector(".cp-rank-foot output");
      if (out) out.textContent = dot && !dot.classList.contains("is-me") ? dot.dataset.say : "";
    }
    if (!onMap) return;
    map.setFilter(outline, name ? ["==", ["get", "COMUNA"], name] : none);
    map.setLayoutProperty(outline, "visibility", name ? "visible" : "none");
  };
  const dotOf = (e) => (e.target instanceof Element ? e.target.closest(".cp-rank-dots button") : null);
  for (const type of ["pointerover", "focusin"]) root.addEventListener(type, (e) => { const d = dotOf(e); if (d) point(d.dataset.comuna, true); });
  for (const type of ["pointerout", "focusout"]) root.addEventListener(type, (e) => { if (dotOf(e)) point("", true); });

  mapReadout({
    map, host: root,
    hexagons: () => fills.filter(visible),
    active: () => !window.matchMedia("(hover: none)").matches, // a tap opens the comuna instead
    lines: () => LINES.filter(([id]) => visible(id)),
    points: () => (visible("pc-density") || visible("pc-medio") ? { source: "puntos_criticos" } : null),
    place: (x, y) => {
      const name = map.getLayer("comunas-fill") && map.queryRenderedFeatures([x, y], { layers: ["comunas-fill"] })[0]?.properties.COMUNA;
      if (root.querySelector(".comuna-panel:not([hidden])")) point(name || "", false);
      const c = name && comunaNamed(name);
      if (!c) return null;
      return {
        more: state?.lens()?.id === "drains" ? `${name}: ${num(c.drains, 1)} km of storm collector per km² built` : undefined,
        hint: state?.comuna() === c ? undefined : `Click for ${name}'s numbers`,
      };
    },
  });
}

// ---- start --------------------------------------------------------------------

function wire(root) {
  const map = root.getMap?.();
  if (!map || root.querySelector(".lens") || !root.querySelector(".layer-rail") || !map.getLayer("comunas-fill")) return;
  const state = buildLenses(root, map);
  buildReadout(root, map, state);
}
const watch = (root) => { wire(root); if (!root.querySelector(".lens")) root.addEventListener("rail-select", () => requestAnimationFrame(() => wire(root)), { once: true }); };
document.addEventListener("ml-map:load", (e) => { if (e.target instanceof Element) watch(e.target); });
document.querySelectorAll("ml-map").forEach(watch);
