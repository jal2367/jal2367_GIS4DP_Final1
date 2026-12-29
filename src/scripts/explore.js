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
import { NAMES } from "../data/layers.js";
import { DRAINS, periodOf, PERIODS, RISK } from "../data/palette.js";
import { QUESTIONS } from "../data/questions.js";
import { PLANE } from "../data/stack.js";
import { h, icon, ICONS, num, reduced } from "./chart-kit.js";
import { comunaNamed, place, topCause } from "./comuna-facts.js";
import { pickComuna } from "./comuna-panel.js";
import { flight, framed, leaveAt, TILT, viewOf } from "./explore-view.js";
import "./map-start.js";
import { FIRST, growthCurve, LAST, periodFan, yearPace } from "./growth-track.js";
import { quiet, railGroups, selectSection, strength } from "./layer-rail.js";
import { dismiss, land } from "./map-loader.js";
import { showSizes, updateLayout } from "./map-panels.js";
import { mapReadout } from "./map-readout.js";
import { bringRelief, dissolve, redrape } from "./relief.js";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const { city: CITY, natural: NATURAL, drains: DRAIN, density: DENSITY, people: PEOPLE, points: POINTS, heat: HEAT } = NAMES;
const all = () => true;
const total = findings.comunas.length;

// How many times the risk of the richest third the two poorer thirds of the
// 1930–1964 city carry (its hexagons, by the ISMT of their households).
const [poorest, middle, richest] = findings.thirds.find((t) => t.period === 2).groups;
const MORE = ["", "", "twice", "three times", "four times", "five times"][Math.round((poorest.risk * poorest.km2 + middle.risk * middle.km2) / (poorest.km2 + middle.km2) / richest.risk)];

// show: the layers a question turns on, and which of their parts; every other
// data layer goes off (comunas, satellite and terrain stay as they are).
// allows: a layer that may be on as well without it being another map.
// quiet: how faint the city is drawn, so the question's own layer leads.
const LENSES = [
  {
    id: "built", section: "growth",
    show: { [CITY]: all, [NATURAL]: all },
    say: () => [h("b", {}, "Purple ground was built first, yellow last."), " A hexagon's size is its pace: the largest filled in at 1.8 hectares a year or more."],
    of: (c) => [h("b", {}, c.name), ` was built around ${c.year}, on average: the ${place(c, (x) => x.year, ["oldest", "newest", 1])} of the ${total} comunas. Its earliest mapped ground is from ${c.first}.`],
    chapter: ["about", "Risk is built"],
  },
  {
    id: "drains", section: "hydro",
    show: { [DRAIN]: (part) => part === "Collector", [DENSITY]: all, [CITY]: all }, quiet: 0.3,
    say: () => [h("b", {}, `Santiago has ${num(comunaNamed("Santiago").drains, 1)} km of storm collector for each km² built, Lo Barnechea ${num(comunaNamed("Lo Barnechea").drains, 1)}.`), " Comunas that were built fast have the thinnest networks."],
    of: (c) => [h("b", {}, c.name), ` has ${num(c.drains, 1)} km of storm collector per km² built, the ${place(c, (x) => x.drains, ["densest", "thinnest", -1])} network of the ${total}. It was the ${place(c, (x) => x.pace, ["fastest", "slowest", -1])} to be built.`],
    chapter: ["scatter", "Fast growth, thin drainage"],
  },
  {
    id: "lives", section: "social",
    show: { [PEOPLE]: all }, allows: [POINTS],
    say: (withPoints) => (withPoints
      ? [h("b", {}, `In the city built from 1930 to 1964, the poorer two thirds carry about ${MORE} the risk of the richest third.`), " Brighter hexagons are poorer; the circles are where water stopped the city in the winter of 2026."]
      : [h("b", {}, `${num(comunaNamed("La Pintana").bottom40)}% of La Pintana's households are among the country's poorest 40%, and ${num(comunaNamed("Vitacura").bottom40)}% of Vitacura's.`), " Poorer hexagons are drawn brighter."]),
    of: (c) => [h("b", {}, `${num(c.bottom40)}% of ${c.name}'s households`), ` are among the country's poorest 40%, the ${place(c, (x) => x.bottom40, ["highest", "lowest", -1])} share of the ${total}.`],
    chapter: ["who", "Who lives with the risk"],
  },
  {
    id: "floods", section: "hash",
    show: { [POINTS]: all, [HEAT]: all, [NATURAL]: (part) => part === "Rivers", [CITY]: all }, quiet: 0.25,
    say: () => [h("b", {}, "Risk peaks in the city built between 1930 and 1991,"), " above all in its poorer half. The newest city has less, and more of it from rivers and slopes."],
    of: (c) => {
      const top = topCause(c);
      return [h("b", {}, c.name), c.points ? ` has ${num(c.points)} ${c.points === 1 ? "punto crítico" : "puntos críticos"}. Weighed by level and set against its built area, that is the ${place(c, (x) => x.risk, ["highest", "lowest", -1])} risk of the ${total}.${c.points > 1 && !top.other ? ` Most common: ${top.cause} (${top.share}%).` : ""}` : " has no puntos críticos."];
    },
    chapter: ["risk-age", "Risk by the age of the city"],
  },
].map((l) => ({ ...l, ...QUESTIONS[l.id] }));
const DATA_LAYERS = [PEOPLE, POINTS, HEAT, CITY, NATURAL, DRAIN, DENSITY]; // as in the list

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

// Who lives there, and the puntos críticos over their homes: the second half
// of what the thesis finds, in one press.
function peopleKey(map, people, items, points) {
  const parts = partsKey(people, items, "Households, poorest to richest fifth");
  const over = h("button", { type: "button", class: "ch-check", onclick: () => dissolve(map, () => points.setOn(!points.isOn())) }, "With the puntos críticos");
  const sync = () => { parts.sync(); over.setAttribute("aria-pressed", String(points.isOn())); };
  sync();
  return { el: h("div", { class: "lens-people" }, parts.el, over), sync };
}

function drainsKey() {
  // Circles in proportion, as on the map: area for km per km².
  const circles = [1, 2, 4].map((v) => h("span", { style: `--r: ${(8 * Math.sqrt(v)).toFixed(1)}px` }, h("i", {}), String(v)));
  return { el: h("div", { class: "lens-drains", style: `--c: ${DRAINS.collector}` },
    h("p", {}, h("i", { class: "sk-line", style: "--w: 3px" }), "Storm collector"),
    h("p", {}, circles, h("span", {}, "km per km² built, by comuna"))), sync: () => {} };
}

// The years: the city up to a year, each hexagon from the mean year of its
// built ground, which also gives it its colour. Hexagons are switched one by
// one (feature state), far quicker than reading the layer again every year.
function yearsKey(root, map) {
  const area = findings.grown, end = area.length - 1, pace = yearPace(area, 26);
  const curve = growthCurve(area, 40), fan = periodFan(12), strips = [...fan.children];
  const year = h("b", {}), km2 = h("span", {});
  const play = h("button", { type: "button", class: "gu-play lens-play" });
  const range = h("input", { type: "range", class: "gu-range", min: 0, max: end, step: 1, "aria-label": "Year" });
  const jumps = PERIODS.map((p) => h("button", { type: "button", class: "gu-jump", "aria-label": `Show the city in ${Math.floor(p.to)}`, onclick: () => go(Math.floor(p.to) - FIRST) }, p.label));
  const el = h("div", { class: "lens-years" },
    play, h("p", { class: "lens-year" }, year, km2),
    h("div", { class: "lens-track" }, h("div", { class: "gu-track" }, curve.svg, range), fan, h("div", { class: "gu-jumps", role: "group", "aria-label": "Show the city at the end of a period" }, jumps)));

  const SOURCE = "hexa_sized";
  let pos = end, playing = false, last = 0, shown = LAST; // shown: the year on the map
  const built = []; // the hexagons in the order they appear: [year, place in the file]
  // The year nearest its mean, but never one of the period before its own.
  const yearOf = (mean) => { const y = Math.round(mean); return periodOf(y) === periodOf(mean) ? y : y + 1; };
  map.getSource(SOURCE)?.getData?.().then((d) => {
    d.features.forEach((f, i) => built.push([yearOf(f.properties.Year_Mean), i]));
    built.sort((a, b) => a[0] - b[0]);
  });

  // While the years are at hand, a hexagon still to come is transparent. The
  // map has to read the hexagons again to take that rule in, which takes a
  // moment, so it does when the pointer nears the controls, not when the
  // years start to play.
  const there = ["boolean", ["feature-state", "built"], true];
  const only = (v = 1) => (Array.isArray(v) ? v.map((x, i) => (i > 3 && i % 2 === 0 ? ["case", there, x, 0] : x)) : ["case", there, v, 0]);
  let ruled = [];
  const prepare = () => {
    if (ruled.length) return;
    ruled = map.getLayersOrder().filter((id) => /^hexa-(sized-|(glow|line)-sized$)/.test(id));
    strength(map, ruled, "years", only);
  };
  el.addEventListener("pointerenter", prepare);
  el.addEventListener("focusin", prepare);
  const count = (y) => { let a = 0, b = built.length; while (a < b) { const m = (a + b) >> 1; if (built[m][0] <= y) a = m + 1; else b = m; } return a; };
  const toMap = () => {
    const want = FIRST + Math.round(pos);
    if (want === shown || !built.length) return;
    showSizes(root); // the years act on the sized hexagons
    prepare();
    const a = count(shown), b = count(want);
    if (want === LAST) map.removeFeatureState({ source: SOURCE });
    else for (let i = Math.min(a, b); i < Math.max(a, b); i++) map.setFeatureState({ source: SOURCE, id: built[i][1] }, { built: b > a });
    shown = want;
    if (a !== b) redrape(map);
  };
  const draw = () => {
    const i = Math.round(pos), t = FIRST + i, km = `${num(area[i])} km²`;
    if (year.textContent !== String(t)) {
      year.textContent = String(t);
      range.value = String(i);
      range.setAttribute("aria-valuetext", `${t}, ${km} built`);
      PERIODS.forEach((p, k) => {
        const on = t >= p.from && (t < p.to || k === PERIODS.length - 1);
        jumps[k].classList.toggle("is-on", on);
        strips[k].classList.toggle("is-on", on);
      });
    }
    if (km2.textContent !== `${km} built`) km2.textContent = `${km} built`;
    curve.to(pos);
    toMap();
  };
  const face = () => { play.replaceChildren(icon(playing ? ICONS.pause : pos >= end ? ICONS.replay : ICONS.play, 18)); play.setAttribute("aria-label", playing ? "Pause" : "Play the city's growth"); };
  // One run at a time, playing or easing to a year: a new one ends the last.
  let run = 0;
  const stop = () => { run++; playing = false; face(); };
  const roll = (mine) => {
    last = performance.now();
    const tick = (now) => {
      if (mine !== run) return;
      let left = Math.min(now - last, 100);
      last = now;
      while (left > 0 && pos < end) {
        const i = Math.floor(pos), need = (i + 1 - pos) * pace[i];
        if (left >= need) { left -= need; pos = i + 1; } else { pos += left / pace[i]; left = 0; }
      }
      draw();
      if (pos >= end) stop(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const start = () => {
    const mine = ++run;
    playing = true;
    face();
    if (pos < end) { roll(mine); return; }
    // From the end: the map empties first, and the years start once it has.
    pos = 0;
    draw();
    let begun = false;
    const begin = () => { if (!begun && mine === run) { begun = true; roll(mine); } };
    map.once("idle", begin);
    setTimeout(begin, 1200);
    map.triggerRepaint();
  };
  const go = (to) => {
    const mine = ++run;
    playing = false;
    if (reduced()) { pos = to; draw(); face(); return; }
    const from = pos, t0 = performance.now();
    const step = (now) => {
      if (mine !== run) return;
      const k = Math.min(1, Math.max(0, now - t0) / 700);
      pos = k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3);
      draw();
      if (k < 1) requestAnimationFrame(step); else face();
    };
    requestAnimationFrame(step);
  };
  play.addEventListener("click", () => (playing ? stop() : start()));
  range.addEventListener("input", () => { stop(); pos = +range.value; draw(); face(); });
  draw();
  face();
  return {
    el, sync: () => {},
    // Back to the whole city, and to the hexagons as they were once the map
    // has let go of the years (it can't do both at the same time).
    leave: () => {
      if (!ruled.length && pos === end) return;
      run++;
      playing = false;
      pos = end;
      draw();
      face();
      const free = ruled;
      ruled = [];
      map.once("render", () => { if (!ruled.length) strength(map, free, "years", null); });
      map.triggerRepaint();
    },
  };
}

// The reader's own mix: each layer on the map, with its colours. Pressing one
// takes it off.
function mixKey(map, groups) {
  const el = h("div", { class: "lens-mix", role: "group", "aria-label": "Layers on the map. Press one to take it off" });
  const sync = () => {
    const at = [...el.children].indexOf(document.activeElement);
    el.replaceChildren(...groups.filter((g) => g.isOn()).map((g) => h("button", { type: "button", title: `Take ${g.label} off the map`, onclick: () => dissolve(map, () => g.setOn(false)) },
      h("span", { "aria-hidden": "true" }, (g.parts?.filter((p) => p.on) ?? PERIODS).map((p) => h("i", { style: `--c: ${p.color}` }))),
      g.label, icon(ICONS.close, 12))));
    // The one pressed is gone: the next takes the focus.
    if (at >= 0) (el.children[at] ?? el.lastElementChild ?? el.closest(".lens")?.querySelector("button"))?.focus();
  };
  return { el, sync };
}

// ---- the bar ------------------------------------------------------------------

function buildLenses(root, map) {
  const groups = railGroups(root), named = (label) => groups.find((g) => g.label === label);
  if (DATA_LAYERS.some((label) => !named(label))) return;
  const { people, points } = { people: named(PEOPLE), points: named(POINTS) };
  const RISK_KEY = [["Low", "Bajo"], ["Medium", "Medio"], ["High", "Alto"], ["Very high", "Muy Alto"]].map(([label, k]) => ({ part: label, label, color: RISK[k], round: true }));
  const FIFTHS = people.parts.map((p, i) => ({ part: p.label, label: ["Poorest fifth", "2nd", "3rd", "4th", "Richest fifth"][i], color: p.color }));
  const keys = {
    built: yearsKey(root, map),
    drains: drainsKey(),
    lives: peopleKey(map, people, FIFTHS, points),
    floods: partsKey(points, RISK_KEY, "Puntos críticos by level of risk"),
    mix: mixKey(map, DATA_LAYERS.map(named)),
  };
  let lens = null, comuna = null, setting = false;
  const say = h("p", { class: "lens-say", "aria-live": "polite" }), key = h("div", { class: "lens-key" });
  // On from the answer: its chapter of the story and, for a comuna whose panel
  // was put away, back to its numbers or to all of them.
  const more = h("a", { class: "lens-more" });
  const numbers = h("button", { type: "button", class: "lens-more", onclick: () => pickComuna(root, comuna.name) });
  const city = h("button", { type: "button", class: "lens-more", onclick: () => pickComuna(root, "") }, "All comunas");
  const body = h("div", { class: "lens-body", id: "lens-body" }, h("div", { class: "lens-words" }, say, h("p", { class: "lens-on" }, more, numbers, city)), key);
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

  const panelOpen = () => !!root.querySelector(".comuna-panel:not([hidden], .is-leaving)");
  const words = () => {
    tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(LENSES[i] === lens)));
    more.hidden = !lens;
    numbers.hidden = city.hidden = !comuna || panelOpen();
    if (comuna) numbers.textContent = `${comuna.name}'s numbers`;
    const now = keys[lens?.id ?? "mix"];
    if (key.firstChild !== now.el) key.replaceChildren(now.el);
    now.sync();
    if (!lens) {
      say.replaceChildren(...(DATA_LAYERS.some((name) => named(name).isOn())
        ? [h("b", {}, "Your own mix of layers."), " Press one to take it off, or a question to set the map up again."]
        : [h("b", {}, "No layer is on."), " Press a question, or a layer in the list."]));
      return;
    }
    say.replaceChildren(...(comuna ? lens.of(comuna) : lens.say(points.isOn())));
    more.href = `${BASE}/scrollytelling/#${lens.chapter[0]}`;
    more.textContent = `In the story: ${lens.chapter[1]}`;
  };
  const address = () => {
    const q = new URLSearchParams(location.search);
    for (const k of ["lens", "comuna", "from"]) q.delete(k);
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
    quiet(map, named(CITY), l.quiet ?? 1);
    setting = false;
  };
  const pick = (l) => {
    if (bar.classList.contains("is-folded")) setFold(false);
    if (l === lens) return;
    lens = l;
    dissolve(map, () => { apply(l); words(); });
    // The settings card follows. With a comuna's panel in its place, the panel
    // opens the part that answers the question.
    if (!panelOpen()) selectSection(root, l.section);
    else root.querySelectorAll(`.cp-group.is-closed[data-mark="${l.id}"] .cp-fold`).forEach((b) => b.click());
    words();
    address();
  };
  // Layers switched by hand: still this question's, or the reader's own mix.
  const matches = (l) => DATA_LAYERS.every((name) => l.allows?.includes(name) || named(name).isOn() === !!l.show[name]);
  root.addEventListener("rail-change", () => {
    if (setting) return;
    const now = lens && matches(lens) ? lens : LENSES.find(matches) || null;
    if (now !== lens) {
      if (now?.id !== "built") keys.built.leave();
      quiet(map, named(CITY), now?.quiet ?? 1);
      lens = now;
      address();
    }
    words();
  });
  // A comuna picked in the list, on the map or in a ranking. Back with all of
  // them, the settings are again those of the question.
  root.addEventListener("explore-comuna", (e) => {
    comuna = comunaNamed(e.detail) ?? null;
    if (!comuna && lens && panelOpen() && root.dataset.activeSection !== lens.section) selectSection(root, lens.section);
    words();
    address();
  });
  root.addEventListener("comuna-shown", words);

  // To the Methodology page and back: the question or the mix, the comuna, the
  // settings open and, if the reader had moved the map, the view.
  root.querySelector(".side-panel-method a")?.addEventListener("click", () => {
    const c = map.getCenter(), layers = lens ? null : DATA_LAYERS.map(named).map((g) => (g.parts ? g.parts.filter((p) => p.on).map((p) => p.label) : g.isOn()));
    const camera = viewOf(root).free ? { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: map.getPadding() } : null;
    try { sessionStorage.setItem(RETURN, JSON.stringify({ lens: lens?.id, layers, comuna: comuna?.name, section: root.dataset.activeSection, camera })); } catch { /* it opens as new */ }
  });

  // The address may name a question and a comuna; the way back from the
  // Methodology page brings the rest.
  const asked = new URLSearchParams(location.search), back = asked.has("from") ? left() : null;
  const name = comunaNamed(back ? back.comuna : asked.get("comuna"))?.name;
  lens = LENSES.find((l) => l.id === (back ? back.lens : asked.get("lens"))) ?? (back?.layers ? null : LENSES[0]);
  if (lens && lens !== LENSES[0]) apply(lens);
  if (!lens) {
    setting = true;
    DATA_LAYERS.map(named).forEach((g, i) => { const on = back.layers[i]; if (g.setParts && Array.isArray(on)) g.setParts((part) => on.includes(part)); else g.setOn(!!on); });
    setting = false;
  }
  selectSection(root, back?.section ?? lens?.section ?? "growth");
  words();
  if (back) address();
  updateLayout(root, false);
  if (name) pickSoon(root, name, !back); // (its panel had been put away)
  if (back?.camera) {
    const put = () => requestAnimationFrame(() => leaveAt(root, back.camera));
    if (name) root.addEventListener("explore-comuna", put, { once: true }); else put();
  }
  rise(root, map, !!name || !!back);
  new ResizeObserver(() => updateLayout(root)).observe(bar);
  return { lens: () => lens, comuna: () => (panelOpen() ? comuna : null) };
}

// The map as it was left for the Methodology page, once.
const RETURN = "exploreReturnView";
function left() {
  try {
    const view = JSON.parse(sessionStorage.getItem(RETURN) || "null");
    sessionStorage.removeItem(RETURN);
    return view;
  } catch { return null; }
}
// Picks the comuna in the address as soon as the list of them is there.
function pickSoon(root, name, panel, tries = 60) {
  if (!pickComuna(root, name, panel) && tries) setTimeout(() => pickSoon(root, name, panel, tries - 1), 150);
}

// The page opens on a flat plan of the city, laid out by the layers that
// stood in for it while it loaded (map-loader.js), and tilts; then the
// mountains rise (relief.js). When the reader asked for a comuna, or is coming
// back to a view of their own, it only waits to be drawn.
function rise(root, map, asked) {
  const v = viewOf(root), sources = Object.keys(map.getStyle().sources); // all but the relief, which comes now
  root.classList.add("is-rising"); // the map waits, unseen, for its first full drawing
  bringRelief(map, () => v.busy);
  if (asked || reduced()) {
    if (asked) dismiss(); // the comuna's panel takes its place
    if (!v.busy && !v.free) map.jumpTo(framed(root, TILT));
    whenDrawn(map, sources, () => { root.classList.remove("is-rising"); dismiss(); });
    return;
  }
  const mine = ++v.flight;
  v.busy = true; // the panels leave the camera alone meanwhile
  map.jumpTo(framed(root, { pitch: 0, bearing: -PLANE.turn }));
  // The two layers that lie down.
  whenDrawn(map, ["hexa_sized", "hidrografia"], async () => {
    await land(map);
    root.classList.remove("is-rising");
    await new Promise((r) => setTimeout(r, 350));
    if (v.flight !== mine) return; // a comuna was picked in the meantime
    const to = framed(root, TILT);
    flight(root, 2800, (m, duration) => m.easeTo({ ...to, duration, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) }), to);
  });
}
// Calls back once what these sources hold of the view is drawn (or late: then
// with what there is).
function whenDrawn(map, sources, then) {
  let done = false;
  const go = () => { if (!done) { done = true; map.off("render", look); then(); } };
  const look = () => { if (sources.every((id) => map.isSourceLoaded(id))) map.once("render", go); };
  map.on("render", look);
  map.triggerRepaint();
  setTimeout(go, 5000);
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
