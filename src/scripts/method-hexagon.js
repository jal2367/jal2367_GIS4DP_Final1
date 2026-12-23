// One hexagon of the Urbanization layer, taken apart and put together again
// in seven steps (Methodology): the ground, the date of each piece, the roads
// out, how much is city, its age, its speed, its place on the map. Three real
// hexagons to choose from; everything drawn and counted is their own
// (src/data/hexagon-examples.json, made by tools/build-hexagon-examples.mjs).
// Styled in src/styles/method.css.
import examples from "../data/hexagon-examples.json";
import { PERIODS, periodOf } from "../data/palette.js";
import { h, num, reduced, s, segmented } from "./chart-kit.js";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const R = 500 / Math.sqrt(3), FULL = 1.8, LEAST = 30; // metres; ha a year; % built
const WIDE = 1150, CLOSE = 330; // half the drawing's width, in metres

const hexagon = (r, x = 0, y = 0) => `M${[0, 1, 2, 3, 4, 5].map((k) => `${(x + r * Math.cos((k * Math.PI) / 3)).toFixed(1)} ${(y + r * Math.sin((k * Math.PI) / 3)).toFixed(1)}`).join("L")}Z`;

// A date's colour: between the periods', so each date has its own.
const STOPS = [...PERIODS.map((p) => [(p.from + p.to) / 2, p.color]), [2024, "#ffffb0"]].map(([y, c]) => [y, [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]);
function dateColor(year) {
  const i = STOPS.findIndex(([y]) => year <= y);
  if (i < 1) return `rgb(${STOPS[i < 0 ? STOPS.length - 1 : 0][1]})`;
  const [y0, a] = STOPS[i - 1], [y1, b] = STOPS[i], t = (year - y0) / (y1 - y0);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t))})`;
}

const host = document.querySelector("[data-hexagon]");
if (host) start(host);

function start(root) {
  let e = examples[1], step = 0;

  // ---- the steps: a title, a sentence, a chart ----------------------------------
  const plain = (x) => x.shares.reduce((t, [d]) => t + d, 0) / x.shares.length;
  const STEPS = [
    { title: "The ground", say: () => [`Old plans and satellite maps show what stood at 17 dates between 1541 and 2024. This is everything built around one spot in ${e.comuna} by 2024, roads included. The outline is one hexagon of the map, 500 m across.`], chart: ground },
    { title: "When each piece was built", say: () => [`Every piece of ground counts once, at the first date it appears built. This hexagon filled in over ${e.shares.length} dates, from ${e.first} to ${e.last}.`], chart: dates },
    { title: "Roads come out", say: () => ["Strips under 150 m wide that run away from the city's fabric are roads, not city. ", e.withRoads - e.pct > 2 ? `Here they take ${num(e.withRoads - e.pct)}% of the hexagon with them (hatched).` : "Here there are next to none; try the hexagon in Quilicura."], chart: dates },
    { title: "Is it city?", say: () => [`City covers ${num(e.pct)}% of the hexagon. Under ${LEAST}% it would be left off the map.`], chart: share },
    { title: "One age", say: () => ["Each date weighs as much as the ground it built. The hexagon's age is where they balance: ", h("b", {}, String(Math.round(e.mean))), Math.abs(plain(e) - e.mean) > 3 ? `. If every date weighed the same it would be ${Math.round(plain(e))}.` : "."], chart: balance },
    { title: "One speed", say: () => [`${num(e.ha, 1)} ha built in ${e.years} years, counted from the map before its first date: `, h("b", {}, `${num(e.rate, e.rate < 0.1 ? 2 : 1)} ha a year`), ". The faster it was built, the larger it is drawn."], chart: speed },
    { title: "On the map", say: () => ["Colour says when, size says how fast. The hexagons around it went through the same steps; a gap is a place where too little is city."], chart: place },
  ];

  // ---- the drawing ----------------------------------------------------------------
  const svg = s("svg", { class: "hx-map", viewBox: "0 0 1 1", role: "img" });
  let marks = [], half = WIDE;
  const ruler = h("span", { class: "hx-rule", "aria-hidden": "true" }, h("i", {}), "500 m");
  // The drawing fills its box, whatever its shape: half is half its height.
  const shape = () => (svg.clientWidth || 1) / (svg.clientHeight || 1);
  const setView = (v) => {
    half = v;
    const w = v * shape();
    svg.setAttribute("viewBox", `${-w} ${-v} ${2 * w} ${2 * v}`);
    ruler.style.setProperty("--w", `${(500 / (2 * w)) * svg.clientWidth}px`);
  };
  const fits = (wide) => (wide ? WIDE / Math.max(1, shape()) : CLOSE / Math.min(1, shape()));
  let flight = 0;
  function look(to) {
    cancelAnimationFrame(flight);
    if (reduced() || to === half) return setView(to);
    const from = half, t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / 800), k = 1 - (1 - t) ** 3;
      setView(from * (to / from) ** k);
      if (t < 1) flight = requestAnimationFrame(tick);
    };
    flight = requestAnimationFrame(tick);
  }
  const set = (el, vars) => { for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v); return el; };
  function drawing() {
    const color = periodOf(e.mean).color;
    // Newest first, so older ground covers what was built over it later.
    const pieces = (cls) => s("g", { class: cls }, ...[...e.pieces].reverse().map(([date, d]) => s("path", { d, fill: dateColor(date), "fill-rule": "evenodd", "data-date": date })));
    const around = e.around.map(([x, y, size, mean]) => {
      const far = Math.hypot(x, y);
      return set(s("path", { d: hexagon(R * 0.97), fill: periodOf(mean).color, class: "hx-near" }), { "--at": `translate(${x}px, ${y}px)`, "--size": size / 100, "--wait": `${Math.round((far - 400) * 0.35)}ms` });
    });
    svg.replaceChildren(
      s("defs", {},
        s("clipPath", { id: "hx-in" }, s("path", { d: hexagon(R) })),
        s("clipPath", { id: "hx-kept" }, s("path", { d: e.kept, "clip-rule": "evenodd" })),
        s("pattern", { id: "hx-hatch", width: 14, height: 14, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, s("rect", { width: 4, height: 14, class: "hx-hatch" }))),
      s("path", { d: e.ground, class: "hx-ground" }),
      s("g", { class: "hx-around" }, ...around),
      s("g", { "clip-path": "url(#hx-in)" }, s("path", { d: hexagon(R), class: "hx-paper" }), pieces("hx-raw"), s("g", { "clip-path": "url(#hx-kept)" }, pieces("hx-pieces"))),
      s("path", { d: hexagon(R), class: "hx-full" }),
      set(s("path", { d: hexagon(R), class: "hx-one" }), { "--size": e.size / 100, "--c": color }),
    );
    marks = [...svg.querySelectorAll("[data-date]")];
  }
  // A date pointed at in the chart is the one left bright in the drawing.
  const point = (date) => marks.forEach((m) => m.classList.toggle("is-dim", date != null && Number(m.dataset.date) !== date));
  const lights = (el, date) => { for (const [on, off] of [["pointerenter", "pointerleave"], ["focus", "blur"]]) { el.addEventListener(on, () => point(date)); el.addEventListener(off, () => point(null)); } return el; };

  // ---- the charts -------------------------------------------------------------------
  function ground() {
    return h("ul", { class: "hx-dates is-key" }, [["#6b6051", "Built by 2024"], ["var(--ink-0)", "Not built"]].map(([c, t]) => h("li", { style: `--c: ${c}` }, h("i", {}), h("span", {}, t))));
  }
  const part = (v) => (v < 1 ? "<1%" : `${num(v)}%`);
  function dates() {
    return h("ul", { class: "hx-dates", "aria-label": "Share of the hexagon first built by each date" }, e.shares.map(([d, v]) => lights(h("li", { style: `--c: ${dateColor(d)}`, tabindex: "0" }, h("i", {}), h("b", {}, String(d)), h("span", {}, part(v))), d)));
  }
  function share() {
    return h("div", { class: "hx-share" },
      h("div", { class: "hx-bar" }, e.shares.map(([d, v]) => lights(h("i", { style: `--c: ${dateColor(d)}; flex-basis: ${v}%`, title: `${d}: ${part(v)}` }), d))),
      h("p", { class: "hx-least", style: `left: ${LEAST}%` }, `${LEAST}%`),
      h("p", { class: "hx-ends" }, h("span", {}, "None"), h("span", {}, "All of it")));
  }
  function balance() {
    const lo = e.first, hi = e.last, pad = 0.06, at = (y) => (pad + ((y - lo) / Math.max(1, hi - lo)) * (1 - 2 * pad)) * 100;
    const old = Math.round(plain(e));
    const el = h("div", { class: "hx-balance", role: "img", "aria-label": `The dates weighed by ground built balance at ${Math.round(e.mean)}` },
      h("div", { class: "hx-beam" }, [...e.shares].sort((a, b) => b[1] - a[1]).map(([d, v]) => lights(h("i", { style: `--c: ${dateColor(d)}; --d: ${(Math.sqrt(v) * 6.4).toFixed(1)}px; left: ${at(d).toFixed(2)}%`, title: `${d}: ${part(v)}` }), d))),
      h("p", { class: "hx-ends" }, h("span", {}, String(lo)), h("span", {}, String(hi))),
      h("span", { class: "hx-pivot", style: `left: ${at(old).toFixed(2)}%` }, h("b", {}, String(Math.round(e.mean)))));
    const pivot = el.lastChild, slide = () => { pivot.style.left = `${at(e.mean).toFixed(2)}%`; };
    if (reduced()) slide(); else setTimeout(slide, 450);
    return el;
  }
  function speed() {
    const sizes = [0, 0.45, 0.9, 1.35, 1.8];
    const mark = (v, own) => {
      const size = own ? e.size : 20 + (80 * v) / FULL;
      return h("li", { class: own ? "is-own" : "", style: own ? `--c: ${periodOf(e.mean).color}` : "" },
        s("svg", { viewBox: "-52 -46 104 92", "aria-hidden": "true" }, s("path", { d: hexagon(50 * (size / 100)) })), h("span", {}, own ? "This one" : v === FULL ? `${num(v, 1)}+` : num(v, v % 0.9 ? 2 : v ? 1 : 0)));
    };
    const list = sizes.map((v) => mark(v));
    const i = sizes.findIndex((v) => v > e.rate);
    list.splice(i < 0 ? list.length : i, 0, mark(e.rate, true));
    return h("div", { class: "hx-speed" }, h("ul", {}, list), h("p", {}, "Hectares built a year"));
  }
  function place() {
    const p = periodOf(e.mean);
    return h("div", { class: "hx-place" },
      h("p", {}, h("i", { style: `--c: ${p.color}` }), h("span", {}, `Its age, ${Math.round(e.mean)}, falls in `, h("b", {}, p.label))),
      h("a", { href: `${BASE}/full_page_map?comuna=${encodeURIComponent(e.comuna)}` }, `See ${e.comuna} on the Explore map`));
  }

  // ---- the panel ----------------------------------------------------------------------
  const say = h("p", { class: "hx-say" }), chart = h("div", { class: "hx-chart" }), count = h("span", { class: "hx-count" });
  const name = h("p", { class: "hx-name" });
  const now = h("div", { class: "hx-now", "aria-live": "polite" }, name, say, chart);
  const items = STEPS.map((st, i) => h("button", { type: "button", onclick: () => go(i) }, h("span", {}, String(i + 1)), st.title));
  const back = h("button", { type: "button", class: "hx-btn", onclick: () => go(step - 1) }, "Back");
  const next = h("button", { type: "button", class: "hx-btn is-main", onclick: () => go(step === STEPS.length - 1 ? 0 : step + 1) }, "Next");
  const pick = segmented("Which hexagon", examples.map((x, i) => [i, x.comuna]), 1, (i) => { e = examples[i]; drawing(); go(step); });

  function go(i) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    const st = STEPS[step], wide = step === 0 || step === STEPS.length - 1;
    svg.dataset.step = String(step + 1);
    look(fits(wide));
    point(null);
    items.forEach((b, k) => { if (k === step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); b.classList.toggle("is-done", k < step); });
    name.textContent = st.title;
    say.replaceChildren(...st.say());
    chart.replaceChildren(...(st.chart ? [st.chart()] : []));
    count.textContent = `${step + 1} of ${STEPS.length}`;
    back.disabled = step === 0;
    next.textContent = step === STEPS.length - 1 ? "Start again" : "Next";
    svg.setAttribute("aria-label", `Drawing of one hexagon in ${e.comuna}. ${st.title}. ${say.textContent}`);
  }

  root.append(
    h("div", { class: "hx-pick" }, h("span", {}, "A hexagon in"), pick),
    h("div", { class: "hx-stage" }, svg, ruler),
    h("div", { class: "hx-panel" },
      h("ol", { class: "hx-steps" }, items.map((b) => h("li", {}, b))),
      now,
      h("div", { class: "hx-nav" }, back, count, next)),
  );
  drawing();
  go(0);
  setView(fits(true));
  new ResizeObserver(() => { cancelAnimationFrame(flight); setView(fits(step === 0 || step === STEPS.length - 1)); }).observe(svg);
}
