// The Risk page's charts, drawn from src/data/findings.json (made from the
// map data by tools/build-findings.mjs) into the story's
// <figure data-chart="..."> placeholders:
//   drainage  32 comunas: storm collector per km² built, against how fast or
//             when each was built, or how much risk it carries today
//   age       risk by the age of the city, per km² built or as plain counts
//   causes    what fails, by period
//   who       each period's risk, then split by who lives there
// Every mark answers the pointer and the arrow keys, each chart has its
// numbers as a table, and the reader's own guess (src/scripts/story-guess.js)
// comes back in "age". Colours: src/data/palette.js.
import findings from "../data/findings.json";
import { DRAINS, OTHER, PEOPLE_THIRDS, PERIODS, periodOf, WATER } from "../data/palette.js";
import { fit, h, num, onceSeen, reduced, roving, s, segmented, tableView, tooltip } from "./chart-kit.js";
import { getGuess, onGuess } from "./story-guess.js";

const { comunas, periods, ages, thirds, outside } = findings;
const minus = (v, d) => num(v, d).replace("-", "−");

/** The frame every chart shares: what it shows, its switch, the plot, a
 *  sentence reading the current view, the note and the table. */
function frame(figure, { title, controls, plot, reading, note, table }) {
  figure.classList.add("ch");
  figure.replaceChildren(
    h("div", { class: "ch-head" }, h("p", { class: "ch-title" }, title), controls),
    plot,
    ...(reading ? [reading] : []),
    h("figcaption", {}, note),
    table,
  );
}

// ---- drainage: 32 comunas -------------------------------------------------

const FASTEST = ["La Pintana", "Lo Barnechea", "Quilicura"];
const VIEWS = {
  pace: {
    label: "How fast it was built", axis: "Mean pace of building, hectares per year", max: 3.6, min: 0, ticks: [0, 1, 2, 3], tick: (v) => String(v),
    value: (c) => c.pace, say: (c) => `${num(c.pace, 2)} hectares built a year`,
    reading: "Comunas that were built fast have the thinnest networks.",
  },
  year: {
    label: "When it was built", axis: "Mean year built", max: 2010, min: 1895, ticks: [1900, 1925, 1950, 1975, 2000], tick: (v) => String(v),
    value: (c) => c.year, say: (c) => `Built around ${c.year}`,
    reading: "Santiago and San Miguel, built early, have the densest networks; Pudahuel and Quilicura, built late, are near the bottom.",
  },
  risk: {
    label: "Its risk today", axis: "Risk-weighted puntos críticos per km² built", max: 29, min: 0, ticks: [0, 10, 20], tick: (v) => String(v),
    value: (c) => c.risk, say: (c) => `${num(c.risk, 1)} risk-weighted puntos críticos per km²`,
    reading: "But less collector does not mean more puntos críticos: the two are unrelated.",
  },
};
const Y_MAX = 4.2;

function drainage(figure) {
  const plot = h("div", { class: "ch-plot sc-plot" });
  const area = h("div", { class: "sc-area" });
  const tip = tooltip(plot);
  const line = s("line", { class: "sc-line", "vector-effect": "non-scaling-stroke" });
  const lines = s("svg", { class: "sc-lines", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }, line);
  const yTicks = [1, 2, 3, 4].map((v) => h("span", { class: "sc-ytick", style: `bottom: ${(100 * v) / Y_MAX}%` }, String(v)));
  const xTicks = h("div", { class: "sc-xticks", "aria-hidden": "true" });
  const xTitle = h("p", { class: "ch-axis", "aria-hidden": "true" });
  const reading = h("p", { class: "ch-reading", "aria-live": "polite" });
  const stat = h("b", {});
  const say = h("span", {});
  reading.append(stat, say);

  const dots = comunas.map((c) => {
    const dot = h("button", { type: "button", class: "sc-dot", style: `--c: ${periodOf(c.year).color}; --y: ${c.drains / Y_MAX}` });
    const name = h("span", { class: "sc-name", "aria-hidden": "true" }, c.name);
    const mark = h("div", { class: "sc-mark" }, dot, name);
    tip.bind(dot, () => [c.name, `${num(c.drains, 1)} km of collector per km² built`, VIEWS[view].say(c)], () => dot);
    return { c, dot, name, mark };
  });
  roving(dots.map((d) => d.dot));
  area.append(lines, ...yTicks, ...dots.map((d) => d.mark));
  plot.prepend(h("p", { class: "ch-axis ch-axis-y", "aria-hidden": "true" }, "Storm collector, km per km² built"), area, xTicks, xTitle);

  let view = "pace", without = false, from = null, raf = 0;
  const skip = h("button", { type: "button", class: "ch-check", "aria-pressed": "false", onclick: () => { without = !without; skip.setAttribute("aria-pressed", String(without)); draw(); } }, "Without the three fastest comunas");

  // Names go where they fit, the most telling first; the rest wait for the
  // pointer. Runs after the dots have settled.
  const FIRST = ["Santiago", "La Pintana", "Lo Barnechea", "Quilicura", "Recoleta", "La Cisterna", "Pudahuel", "Providencia", "San Miguel", "Las Condes", "Vitacura", "Maipú"];
  const place = () => {
    const box = area.getBoundingClientRect();
    if (!box.width) return;
    const taken = dots.map((d) => { const r = d.dot.getBoundingClientRect(); return { x0: r.left - box.left + 5, x1: r.right - box.left - 5, y0: r.top - box.top + 5, y1: r.bottom - box.top - 5 }; });
    // Names keep off the dashed line too.
    const [ax, ay, bx, by] = from.map((p, i) => (p / 100) * (i % 2 ? box.height : box.width));
    for (let k = 0; k <= 40; k++) { const x = ax + ((bx - ax) * k) / 40, y = ay + ((by - ay) * k) / 40; taken.push({ x0: x - 6, x1: x + 6, y0: y - 2, y1: y + 2 }); }
    const order = [...dots].sort((a, b) => ((FIRST.indexOf(a.c.name) + 1 || 99) - (FIRST.indexOf(b.c.name) + 1 || 99)));
    for (const d of order) {
      const w = d.name.offsetWidth, r = taken[dots.indexOf(d)], cy = (r.y0 + r.y1) / 2, cx = (r.x0 + r.x1) / 2;
      const spots = [["right", r.x1 + 5, cy - 8], ["left", r.x0 - 5 - w, cy - 8], ["top", cx - w / 2, r.y0 - 20], ["bottom", cx - w / 2, r.y1 + 4]];
      const free = spots.find(([, x, y]) => x >= 0 && x + w <= box.width && y >= -6 && y + 16 <= box.height && !taken.some((t, i) => i !== dots.indexOf(d) && t && x < t.x1 + 3 && x + w > t.x0 - 3 && y < t.y1 + 1 && y + 16 > t.y0 - 1));
      d.mark.classList.toggle("is-named", !!free);
      if (!free) continue;
      d.mark.dataset.at = free[0];
      taken.push({ x0: free[1], x1: free[1] + w, y0: free[2], y1: free[2] + 16 });
    }
    area.classList.add("is-settled");
  };

  const draw = () => {
    const v = VIEWS[view], out = view === "pace" && without;
    const pos = (x) => (x - v.min) / (v.max - v.min);
    const used = comunas.filter((c) => !out || !FASTEST.includes(c.name));
    const { r, at } = fit(used.map((c) => [v.value(c), c.drains]));
    area.classList.remove("is-settled");
    for (const { c, dot, mark } of dots) {
      mark.style.setProperty("--x", pos(v.value(c)).toFixed(4));
      mark.style.setProperty("--y", (c.drains / Y_MAX).toFixed(4));
      mark.classList.toggle("is-out", out && FASTEST.includes(c.name));
      dot.setAttribute("aria-label", `${c.name}: ${num(c.drains, 1)} km of collector per km² built. ${v.say(c)}.`);
    }
    xTicks.replaceChildren(...v.ticks.map((t) => h("span", { style: `left: ${100 * pos(t)}%` }, v.tick(t))));
    xTitle.textContent = v.axis;
    skip.hidden = view !== "pace";
    // The line spans the comunas it was fitted to, and swings to its place.
    const xs = used.map(v.value), a = Math.min(...xs), b = Math.max(...xs);
    const to = [100 * pos(a), 100 * (1 - at(a) / Y_MAX), 100 * pos(b), 100 * (1 - at(b) / Y_MAX)];
    const put = (p) => ["x1", "y1", "x2", "y2"].forEach((k, i) => line.setAttribute(k, p[i].toFixed(2)));
    cancelAnimationFrame(raf);
    if (!from || reduced()) put(to);
    else {
      const start = performance.now(), was = from;
      const step = (now) => {
        const t = Math.min(1, (now - start) / 700), e = 1 - (1 - t) ** 3;
        put(to.map((n, i) => was[i] + (n - was[i]) * e));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    from = to;
    stat.textContent = `r = ${Math.abs(r) < 0.005 ? "0.00" : minus(r, 2)}`;
    say.textContent = out ? "Without them the relationship weakens: it leans on a few comunas." : v.reading;
    clearTimeout(figure._names);
    figure._names = setTimeout(place, from && !reduced() ? 760 : 0);
  };

  frame(figure, {
    title: "Storm collector in the 32 comunas, against",
    controls: segmented("Compare storm collector with", Object.entries(VIEWS).map(([k, v]) => [k, v.label]), view, (k) => { view = k; draw(); }),
    plot, reading,
    note: [h("span", { class: "ch-key" }, "Dot colour: when the comuna was built, on average."), h("span", { class: "ch-ramp", "aria-hidden": "true" }), " Dashed line: least squares, n = 32 comunas. r runs from −1 to 1; 0 means no relationship."],
    table: tableView(["Comuna", "Collector, km per km²", "Pace, ha per year", "Mean year built", "Risk per km²"], comunas.map((c) => [c.name, num(c.drains, 2), num(c.pace, 2), String(c.year), num(c.risk, 1)])),
  });
  reading.after(skip);
  draw();
  if ("ResizeObserver" in window) new ResizeObserver(() => { clearTimeout(figure._names); figure._names = setTimeout(place, 120); }).observe(area);
}

// ---- age: risk by the age of the city --------------------------------------

const SPANS = PERIODS.map((_, i) => ages.filter((a) => a.period === i).length);
const EDGES = ["1576", "1752", "1930", "1950", "1965", "1980", "1992", "2000", "2010", "2024"];
const AGE_VIEWS = {
  risk: { label: "Risk per km² built", max: 7.2, ticks: [2, 4, 6], value: (a) => a.risk, digits: 1, name: [0, 2, 8], reading: "The city of the 1930s and 40s carries the most, 6.8 per km² built; the city of the 2010s the least, 1.3." },
  points: { label: "Every punto crítico, counted", max: 350, ticks: [100, 200, 300], value: (a) => a.points, digits: 0, name: [0, 4, 7], reading: "Counted one by one, the city of the 2000s has the most, but it is also by far the largest: 328 km²." },
};

function age(figure) {
  let view = "risk";
  const plot = h("div", { class: "ch-plot ag-plot" });
  const tip = tooltip(plot);
  const grid = h("div", { class: "ch-grid", "aria-hidden": "true" });
  const cols = ages.map((a) => {
    const bar = h("span", { class: "ch-bar", style: `--c: ${PERIODS[a.period].color}` });
    const value = h("span", { class: "ch-value", "aria-hidden": "true" });
    const col = h("button", { type: "button", class: "ch-col", "data-period": a.period }, bar, value);
    tip.bind(col, () => [`Built ${a.label === "Before 1752" ? "before 1752" : a.label}`, `${num(a.risk, 1)} risk-weighted puntos críticos per km² built`, `${num(a.points)} puntos críticos on ${num(a.km2, 1)} km²`], () => value);
    return { a, col, value };
  });
  roving(cols.map((c) => c.col));
  const brackets = PERIODS.map((p, i) => h("div", { class: "ag-period", "data-period": i, style: `--c: ${p.color}; grid-column: span ${SPANS[i]}` }, h("span", { class: "ag-name" }, p.label), h("span", { class: "ag-guess" }, "Your guess")));
  plot.prepend(
    grid,
    h("div", { class: "ch-cols", style: `--n: ${ages.length}` }, cols.map((c) => c.col)),
    h("div", { class: "ag-years", "aria-hidden": "true" }, EDGES.map((y, i) => h("span", { style: `left: ${(100 * i) / ages.length}%` }, y))),
    h("div", { class: "ag-periods", style: `--n: ${ages.length}` }, brackets),
  );
  const reading = h("p", { class: "ch-reading", "aria-live": "polite" });
  const answer = h("p", { class: "ch-guess", hidden: true });

  const draw = () => {
    const v = AGE_VIEWS[view];
    grid.replaceChildren(h("i", { style: "bottom: 0" }), ...v.ticks.map((t) => h("i", { style: `bottom: ${(100 * t) / v.max}%` }, h("span", {}, String(t)))));
    cols.forEach(({ a, col, value }, i) => {
      col.style.setProperty("--v", (v.value(a) / v.max).toFixed(4));
      value.textContent = num(v.value(a), v.digits);
      col.classList.toggle("is-named", v.name.includes(i));
      col.setAttribute("aria-label", `Built ${a.label}: ${num(a.risk, 1)} risk-weighted puntos críticos per km² built, ${num(a.points)} points on ${num(a.km2, 1)} km².`);
    });
    reading.textContent = v.reading;
  };
  // The reader's guess, against what the data shows.
  const showGuess = () => {
    const g = getGuess();
    brackets.forEach((b, i) => b.classList.toggle("is-guess", i === g));
    answer.hidden = g == null;
    if (g == null) return;
    const mine = periods[g], top = Math.max(...periods.map((p) => p.risk));
    answer.replaceChildren(
      h("b", {}, `You expected ${PERIODS[g].label}. `),
      g === 2 || g === 3
        ? `That is where it is highest: ${num(mine.risk, 1)} per km² built.`
        : `It has ${num(mine.risk, 1)} per km² built, against ${num(top, 1)} in the city built from 1930 to 1991.`,
    );
  };

  frame(figure, {
    title: "Puntos críticos by when the ground under them was built",
    controls: segmented("Measure", Object.entries(AGE_VIEWS).map(([k, v]) => [k, v.label]), view, (k) => { view = k; draw(); }),
    plot, reading,
    note: "Puntos críticos de invierno inside the hexagons. Risk weights each by its level (low 0.5, medium 1, high 3, very high 8) and divides by the km² built. A hexagon counts whole in the years it was built on average, so these km² are not the ones the growing city adds up year by year. The same peak appears with other weights.",
    table: tableView(["Built", "Risk per km²", "Puntos críticos", "km² built"], ages.map((a) => [a.label, num(a.risk, 1), num(a.points), num(a.km2, 1)])),
  });
  reading.after(answer);
  onGuess(showGuess);
  showGuess();
  draw();
  onceSeen(plot, () => figure.classList.add("is-drawn"));
}

// ---- causes: what fails, by period -----------------------------------------

const CAUSES = [
  { label: "Collapsed storm collectors", color: DRAINS.collector, reading: "Collapsed storm collectors: close to half of the points in everything built from 1752 to 1991, a quarter in the newest city." },
  { label: "Flooded roads and underpasses", color: DRAINS.canal, reading: "Flooded roads and underpasses: about four in ten of the points in everything built since 1752." },
  { label: "River overflow", color: WATER.river, reading: "River overflow: at most 5% in the city built before 1992, 23% in the newest." },
  { label: "Ravines and slopes", color: "#d4f7ea", reading: "Ravines and slopes: hardly any before 1965, 9% in the newest city, and almost two thirds beyond it." },
  { label: "Other", color: OTHER, reading: "Other causes: 4 to 7% in everything built since 1752." },
];

function causes(figure) {
  const rows = [
    ...periods.map((p, i) => ({ label: p.label, points: p.points, causes: p.causes, color: PERIODS[i].color })),
    { label: "Outside the city", points: outside.points, causes: outside.causes, color: null },
  ];
  const plot = h("div", { class: "ch-plot cs-plot" });
  const tip = tooltip(plot);
  let picked = null;
  const marks = [];
  const lines = rows.map((r) => {
    const parts = r.causes.map((n, i) => {
      const share = n / r.points;
      if (!n) return null;
      const seg = h("button", { type: "button", class: "cs-seg", "data-cause": i, style: `--c: ${CAUSES[i].color}; flex-grow: ${share.toFixed(4)}`, "aria-label": `${r.label}, ${CAUSES[i].label.toLowerCase()}: ${num(100 * share)}%, ${n} of ${r.points}` },
        h("span", { "aria-hidden": "true" }, `${num(100 * share)}%`));
      seg.classList.toggle("is-tight", share < 0.08);
      tip.bind(seg, () => [CAUSES[i].label, `${num(100 * share)}% of the puntos críticos ${r.color ? `in the city built ${r.label}` : "outside the hexagons"}`, `${n} of ${r.points}`]);
      marks.push(seg);
      return seg;
    });
    return h("div", { class: `cs-row${r.color ? "" : " is-outside"}` },
      h("p", { class: "cs-label" }, r.color && h("i", { style: `background: ${r.color}` }), h("span", {}, r.label), h("small", {}, `${num(r.points)} points`)),
      h("div", { class: "cs-bar" }, parts));
  });
  roving(marks);
  // The key is the control: point at or pick a cause to follow it down.
  const reading = h("p", { class: "ch-reading", "aria-live": "polite" });
  const show = (i) => {
    reading.textContent = i == null ? "Up to 1991 the drains fail; in the newest city and beyond it, rivers and slopes join them. Pick a cause to follow it." : CAUSES[i].reading;
    plot.classList.toggle("is-picking", i != null);
    marks.forEach((m) => m.classList.toggle("is-picked", i != null && +m.dataset.cause === i));
  };
  const key = CAUSES.map((c, i) => {
    const b = h("button", { type: "button", "aria-pressed": "false", onclick: () => { picked = picked === i ? null : i; key.forEach((k, j) => k.setAttribute("aria-pressed", String(j === picked))); show(picked); } }, h("i", { style: `background: ${c.color}` }), c.label);
    b.addEventListener("pointerenter", () => show(i));
    b.addEventListener("pointerleave", () => show(picked));
    b.addEventListener("focus", () => show(i));
    b.addEventListener("blur", () => show(picked));
    return b;
  });
  plot.prepend(...lines);
  frame(figure, {
    title: "What fails, by when the city was built",
    controls: h("div", { class: "cs-key", role: "group", "aria-label": "Follow one cause" }, key),
    plot, reading,
    note: "Share of each cause among the puntos críticos in the hexagons of each period, and among the 72 in the 32 comunas that fall outside them, in the ravines and on the piedmont. Blues: the drains. Aquamarines: rivers and slopes.",
    table: tableView(["Built", "Puntos críticos", ...CAUSES.map((c) => c.label)], rows.map((r) => [r.label, num(r.points), ...r.causes.map(num)])),
  });
  show(null);
  onceSeen(plot, () => figure.classList.add("is-drawn"));
}

// ---- who: each period, split by who lives there ------------------------------

const WHO = ["Poorest third", "Middle third", "Richest third"];
const WHO_MAX = 9;

function who(figure) {
  const plot = h("div", { class: "ch-plot wh-plot" });
  const tip = tooltip(plot);
  const grid = h("div", { class: "ch-grid", "aria-hidden": "true" }, h("i", { style: "bottom: 0" }), [2, 4, 6, 8].map((t) => h("i", { style: `bottom: ${(100 * t) / WHO_MAX}%` }, h("span", {}, String(t)))));
  const cols = [];
  const groups = thirds.map((t) => {
    const p = PERIODS[t.period], all = periods[t.period];
    const bars = t.groups.map((g, i) => {
      const value = h("span", { class: "ch-value", "aria-hidden": "true" }, num(g.risk, 1));
      const col = h("button", { type: "button", class: "ch-col wh-col", "data-third": i, "aria-label": `Built ${p.label}, ${WHO[i].toLowerCase()}: ${num(g.risk, 1)} risk-weighted puntos críticos per km² built, ${g.points} points on ${num(g.km2, 1)} km².` },
        h("span", { class: "ch-bar", style: `--p: ${p.color}; --c: ${PEOPLE_THIRDS[i]}` }), value);
      tip.bind(col, () => (split
        ? [`${WHO[i]}, built ${p.label}`, `${num(g.risk, 1)} risk-weighted puntos críticos per km² built`, `${num(g.points)} puntos críticos on ${num(g.km2, 1)} km²`]
        : [`Built ${p.label}`, `${num(all.risk, 1)} risk-weighted puntos críticos per km² built`, `${num(all.points)} puntos críticos on ${num(all.km2, 1)} km²`]), () => value);
      cols.push({ col, whole: all.risk, own: g.risk, value });
      return col;
    });
    return h("div", { class: "wh-group" }, h("div", { class: "wh-bars" }, bars, h("span", { class: "wh-whole", style: `--v: ${all.risk / WHO_MAX}`, "aria-hidden": "true" }, num(all.risk, 1))),
      h("p", { class: "wh-label" }, h("i", { style: `background: ${p.color}` }), p.label));
  });
  roving(cols.map((c) => c.col));
  plot.prepend(grid, h("div", { class: "wh-groups" }, groups));
  const reading = h("p", { class: "ch-reading", "aria-live": "polite" });
  const key = h("p", { class: "wh-key" }, WHO.map((w, i) => h("span", {}, h("i", { style: `background: ${PEOPLE_THIRDS[i]}` }), w)));
  let split = false, touched = false;
  const draw = () => {
    plot.classList.toggle("is-split", split);
    key.classList.toggle("is-off", !split); // the thirds are not on the chart yet
    for (const { col, whole, own } of cols) col.style.setProperty("--v", ((split ? own : whole) / WHO_MAX).toFixed(4));
    reading.textContent = split
      ? "The two poorer thirds carry the peak. The richest third has about as little risk as the historic centre, whatever its age."
      : "Everyone together: the same peak as before, in the city built from 1930 to 1991.";
  };
  const seg = segmented("Show", [[false, "Everyone together"], [true, "Split by who lives there"]], split, (v) => { split = v; draw(); });
  seg.addEventListener("pointerdown", () => { touched = true; });
  seg.addEventListener("keydown", () => { touched = true; });
  frame(figure, {
    title: "Risk-weighted puntos críticos per km² built",
    controls: seg, plot, reading,
    note: "Hexagons with households, split into thirds by the socio-material index (ISMT, 2017 Census) of the people living in them; each third holds a third of the city's households. The 12 oldest hexagons are all in the richest third and are left out.",
    table: tableView(["Built", ...WHO, "Everyone"], thirds.map((t) => [PERIODS[t.period].label, ...t.groups.map((g) => num(g.risk, 1)), num(periods[t.period].risk, 1)])),
  });
  plot.before(key);
  draw();
  // It opens whole, then comes apart in front of the reader, unless they
  // have already used the switch.
  onceSeen(plot, () => { figure.classList.add("is-drawn"); setTimeout(() => { if (!touched) seg.pick(true); }, reduced() ? 0 : 1500); });
}

const CHARTS = { drainage, age, causes, who };
/** Draws every chart placeholder in the story. */
export function buildCharts(story) {
  for (const figure of story.querySelectorAll("figure[data-chart]")) {
    const draw = CHARTS[figure.dataset.chart];
    if (draw && !figure.classList.contains("ch")) draw(figure);
  }
}
