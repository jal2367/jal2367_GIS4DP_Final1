// The panel of one comuna on Explore: its numbers on each layer of the map,
// and its place among the 32. Also the one way to pick a comuna, whether from
// the list, the map, a ranking or the address. Styled in src/styles/comuna.css;
// set up by src/scripts/map-panels.js.
import { NAMES } from "../data/layers.js";
import { DRAINS, PEOPLE, periodOf, PERIODS, RISK as RISK_COLOR } from "../data/palette.js";
import { QUESTIONS } from "../data/questions.js";
import { reduced, roving } from "./chart-kit.js";
import { aim } from "./explore-view.js";
import { railGroups } from "./layer-rail.js";
import { dissolve } from "./relief.js";

const listOf = (root) => root.querySelector(".rail-comuna select");
// What is outside the comuna darkens at once, so the map as it was lies over
// the change and fades while the map flies there.
const send = (root, list) => dissolve(root.getMap(), () => list.dispatchEvent(new CustomEvent("change", { bubbles: true })));

const quietly = new WeakSet(); // maps whose next comuna comes without its panel
/** Picks a comuna, or all of them (""), with its panel or without. False while
 *  the list isn't there yet. */
export function pickComuna(root, name, panel = true) {
  const list = listOf(root);
  const at = list ? [...list.options].findIndex((o, i) => (name ? o.textContent.trim() === name : i === 0)) : -1;
  if (at < 0) return false;
  if (at !== list.selectedIndex) {
    list.selectedIndex = at;
    if (panel) quietly.delete(root); else quietly.add(root);
    send(root, list);
  } else if (name) root.dispatchEvent(new CustomEvent("comuna-panel", { detail: name })); // picked already: only its panel was closed
  return true;
}

// ---- the numbers of the 32 ----------------------------------------------------

const LEVELS = ["Muy Alto", "Alto", "Medio", "Bajo"]; // as SENAPRED writes them
const LEVELS_EN = { "Muy Alto": "Very high", Alto: "High", Medio: "Medium", Bajo: "Low" };
const WEIGHT = { "Muy Alto": 8, Alto: 3, Medio: 1, Bajo: 0.5 };
const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const inGeom = (x, y, g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).some((p) => inRing(x, y, p[0]) && !p.slice(1).some((hole) => inRing(x, y, hole)));

// Every comuna's puntos críticos by level, and their weight (as the heatmap's)
// per km² of its built area in 2024. Worked out once.
const known = new WeakMap(); // map -> promise
function numbers(map) {
  if (!known.has(map)) known.set(map, (async () => {
    const comunas = (await map.getSource("comunas_lines")?.getData?.())?.features ?? [];
    const points = (await map.getSource("puntos_criticos")?.getData?.())?.features ?? [];
    return new Map(comunas.map(({ geometry, properties: props }) => {
      const counts = Object.fromEntries(LEVELS.map((l) => [l, 0]));
      let weight = 0;
      for (const p of points) if (inGeom(...p.geometry.coordinates, geometry)) { counts[p.properties.nivel]++; weight += WEIGHT[p.properties.nivel] ?? 0.5; }
      return [props.COMUNA, { props, counts, density: weight / (props.Built_km2_2024 || 1) }];
    }));
  })());
  return known.get(map);
}

// ---- its pieces ----------------------------------------------------------------

const num = (v, d = 1) => (v == null ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const big = (value, color, words) => `<div class="cp-lead"><b style="color: ${color}">${value}</b><p>${words}</p></div>`;
const key = (items) => `<p class="cp-legend">${items.map(([color, label, more = ""]) => `<span><i style="--c: ${color}"></i>${label}${more}</span>`).join("")}</p>`;
const FROM = 1541, TO = 2024;
const at = (year) => `${(100 * (Math.min(TO, Math.max(FROM, year)) - FROM)) / (TO - FROM)}%`;
const YEARS = `<div class="cp-axis"><span>1541</span><span style="left: ${at(1700)}">1700</span><span style="left: ${at(1800)}">1800</span><span style="left: ${at(1900)}">1900</span><span>2024</span></div>`;

// Its share of all the puntos críticos: a square for every ten, this comuna's
// lit, the most serious first. A comuna with any lights at least one.
const EACH = 10;
function pointsPart(name, counts, all) {
  const own = LEVELS.reduce((t, l) => t + counts[l], 0), lit = own ? Math.max(1, Math.round(own / EACH)) : 0;
  const exact = LEVELS.map((l) => (own ? (counts[l] * lit) / own : 0)), n = exact.map(Math.floor);
  [0, 1, 2, 3].sort((a, b) => exact[b] - n[b] - (exact[a] - n[a])).slice(0, lit - n.reduce((a, b) => a + b, 0)).forEach((i) => n[i]++);
  const share = (100 * own) / all;
  return `${big(`${share >= 10 || !share ? Math.round(share) : num(share)}%`, RISK_COLOR.Alto, `of the ${num(all, 0)} puntos críticos in the 32 comunas are in ${name} (${own})`)}
    <div class="cp-squares" role="img" aria-label="${LEVELS.map((l) => `${counts[l]} ${LEVELS_EN[l].toLowerCase()}`).join(", ")}">${LEVELS.map((l, i) => `<i style="--c: ${RISK_COLOR[l]}"></i>`.repeat(n[i])).join("")}${"<i></i>".repeat(Math.max(0, Math.round(all / EACH) - lit))}</div>
    ${key(LEVELS.map((l) => [RISK_COLOR[l], LEVELS_EN[l], ` <b>${counts[l]}</b>`]))}
    <p class="cp-note">Each square is about ${EACH} puntos críticos; the dark ones are in other comunas.</p>`;
}

// When it was built: first to last year on the city's five centuries, and the
// mean year.
function agePart(p) {
  const color = periodOf(p.Mean_year).color;
  return `${big(p.Mean_year, color, `mean year built, in the city of ${p.Period.replace("–", "–\u2060")}`)}
    <div class="cp-time">${PERIODS.map((x, i) => `<i style="left: ${at(i ? x.from : FROM)}; right: calc(100% - ${at(x.to)}); --c: ${x.color}"></i>`).join("")}
      <span style="left: ${at(p.First_year)}; right: calc(100% - ${at(p.Last_year)})"></span><b style="left: ${at(p.Mean_year)}; --c: ${color}"></b></div>
    ${YEARS}
    <p class="cp-note">The frame runs from its first mapped ground, ${p.First_year}, to its last, ${p.Last_year}.</p>`;
}

// How fast: its built km² at every mapped date (Built_series in
// comunas.geojson, from the built polygons: "year:km2;…").
function pacePart(p) {
  const pts = String(p.Built_series || "").split(";").map((t) => t.split(":").map(Number)).filter(([y, v]) => y && !Number.isNaN(v));
  const steps = pts.slice(1).map(([y, v], i) => ({ a: pts[i][0], b: y, rate: ((v - pts[i][1]) * 100) / (y - pts[i][0]) }));
  // The step to 2000 joins two sources, plans of the city and satellite maps,
  // and part of it is only that (Methodology, "Limitations"): not a pace.
  const paces = steps.filter((s) => s.b !== 2000), fast = paces.length ? paces.reduce((m, s) => (s.rate > m.rate ? s : m)) : null;
  const steeper = fast && steps.some((s) => s.rate > fast.rate);
  const W = 480, H = 96, max = Math.max(...pts.map((d) => d[1]), 0.01);
  const x = (y) => ((Math.min(TO, Math.max(FROM, y)) - FROM) / (TO - FROM)) * W, y = (v) => H - 2 - (v / max) * (H - 8);
  const line = pts.length ? [[pts[0][0], 0], ...pts, [TO, pts.at(-1)[1]]].map(([yr, v], i) => `${i ? "L" : "M"}${x(yr).toFixed(1)},${y(v).toFixed(1)}`).join("") : "";
  const id = `cp-${p.COMUNA.replace(/[^a-z]/gi, "")}`;
  return `${big(num(p.Rate_ha_yr_total), periodOf(p.Mean_year).color, `hectares a year on average since ${p.First_year}; ${num(p.Built_km2_2024)} km² built by 2024`)}
    ${line ? `<svg class="cp-curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Built area from ${pts[0][0]} to 2024">
      <defs><linearGradient id="${id}" x1="0" x2="${W}" gradientUnits="userSpaceOnUse">${PERIODS.flatMap((q, i) => [i ? q.from : FROM, q.to].map((yr) => `<stop offset="${(x(yr) / W).toFixed(3)}" stop-color="${q.color}"/>`)).join("")}</linearGradient></defs>
      ${fast ? `<rect class="cp-fast" x="${x(fast.a)}" width="${Math.max(2, x(fast.b) - x(fast.a))}" y="0" height="${H}"/>` : ""}
      <path d="${line}L${W},${H}L${x(pts[0][0])},${H}Z" fill="url(#${id})" opacity="0.35"/><path d="${line}" fill="none" stroke="url(#${id})" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    ${YEARS}` : ""}
    ${fast ? `<p class="cp-note">Fastest from ${fast.a} to ${fast.b}, the lighter band: ${num(fast.rate)} hectares a year.${steeper ? " The step to 2000 is steeper, but part of it is the change from city plans to satellite maps." : ""}</p>` : ""}`;
}

// Who lives there: its households by socio-economic group (GSE, ABC1 the
// richest, E the poorest), poorer groups brighter, as on the map.
const GSE = ["ABC1", "C2", "C3", "D", "E"].map((k, i) => [k, PEOPLE[4 - i]]);
function peoplePart(p) {
  const all = GSE.reduce((t, [k]) => t + (p[`GSE_${k}`] || 0), 0) || 1;
  const share = (k) => (100 * (p[`GSE_${k}`] || 0)) / all;
  return `${big(`${Number(p.Bottom40_pct).toFixed(0)}%`, PEOPLE[0], `of its ${num(p.Households, 0)} households are among the country's poorest 40%`)}
    <div class="cp-bar" role="img" aria-label="${GSE.map(([k]) => `${k}: ${share(k).toFixed(0)}% of households`).join(", ")}">${GSE.map(([k, c], i) => `<i style="flex-grow: ${share(k).toFixed(2)}; background: ${c}"${i < 2 ? " class=\"is-dark\"" : ""}>${share(k) >= 12 ? `${share(k).toFixed(0)}%` : ""}</i>`).join("")}</div>
    ${key(GSE.map(([k, c]) => [c, k]))}
    <p class="cp-note">Households by socio-economic group, from the richest (ABC1) to the poorest (E).</p>`;
}

// The 32 in a row, lowest on the left, this one lit. Any other opens that
// comuna. Its place counts from the nearer end.
function ranking(label, entries, mine, unit, digits, color, [high, low] = ["highest", "lowest"]) {
  const list = entries.filter((e) => e.value != null && !Number.isNaN(e.value)).sort((a, b) => a.value - b.value), me = list.find((e) => e.name === mine);
  if (!me) return "";
  const text = (v) => `${Number(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: unit !== "" })}${unit ? ` ${unit}` : ""}`; // (a year takes no comma)
  const above = list.filter((e) => e.value > me.value).length, below = list.filter((e) => e.value < me.value).length;
  const [n, word] = above <= below ? [above + 1, high] : [below + 1, low];
  return `<div class="cp-rank" style="--c: ${color}" data-rank="${label}">
      <p><span>${label}</span><b>${text(me.value)}, ${n === 1 ? word : `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} ${word}`} of ${list.length}</b></p>
      <div class="cp-rank-dots" role="group" aria-label="${label}, the ${list.length} comunas from ${low} to ${high}">${list.map((e) => `<button type="button" class="${e.name === mine ? "is-me" : ""}" data-comuna="${e.name}" data-say="${e.name}, ${text(e.value)}" aria-label="${e.name}, ${text(e.value)}"${e.name === mine ? " aria-current=\"true\"" : ""}></button>`).join("")}</div>
      <p class="cp-rank-foot"><span>${low}</span><output></output><span>${high}</span></p>
    </div>`;
}

// ---- the panel -----------------------------------------------------------------

/** Builds the panel once the map has its comunas. layout() makes the map and
 *  the questions give way to it. */
export function buildComunaPanel(root, layout) {
  const map = root.getMap?.(), side = root.querySelector(".ml-map-chrome-top-left");
  if (!map || !side || root.querySelector(".comuna-panel") || !map.getLayer("comunas-fill")) return;
  const panel = document.createElement("aside");
  panel.className = "comuna-panel";
  panel.id = "comuna-panel";
  panel.setAttribute("aria-label", "Comuna");
  panel.hidden = true;
  root.append(panel);
  (window.requestIdleCallback ?? setTimeout)(() => numbers(map));

  const card = (name) => railGroups(root).find((g) => g.label === name);
  // Which sections are open stays the same from comuna to comuna, until the
  // panel is closed: the next one opens those whose layers are on.
  let remembered = null, wanted = "", leaving = 0;

  const hide = () => {
    wanted = "";
    remembered = null;
    if (panel.hidden || leaving) return;
    side.classList.remove("is-covered");
    root.classList.remove("has-comuna");
    panel.classList.add("is-leaving");
    leaving = setTimeout(() => { leaving = 0; panel.hidden = true; panel.classList.remove("is-leaving"); }, reduced() ? 0 : 180);
    root.dispatchEvent(new CustomEvent("comuna-shown", { detail: "" }));
  };

  const show = async (name, focus = "") => {
    wanted = name;
    const all = [...(await numbers(map)).values()], me = all.find((c) => c.props.COMUNA === name);
    if (wanted !== name || !me) return;
    const p = me.props, period = periodOf(p.Mean_year).color, total = all.reduce((t, c) => t + LEVELS.reduce((a, l) => a + c.counts[l], 0), 0);
    const rank = (label, get, ...rest) => ranking(label, all.map((c) => ({ name: c.props.COMUNA, value: get(c) })), name, ...rest);
    // In the order of the list of layers. on: the card there that a section's
    // switch turns on and off.
    const parts = [
      p.ISMT != null && { title: NAMES.people, on: NAMES.people, mark: "lives", body: peoplePart(p) + rank("Social index (ISMT, 0 to 1)", (c) => c.props.ISMT, "", 3, PEOPLE[0]) },
      { title: NAMES.points, on: NAMES.points, mark: "floods", body: pointsPart(name, me.counts, total) + rank("Weighed by risk, per km² built", (c) => c.density, "per km²", 1, RISK_COLOR.Alto) },
      { title: NAMES.city, on: NAMES.city, mark: "built", body: agePart(p) + rank("Mean year built", (c) => c.props.Mean_year, "", 0, period, ["newest", "oldest"]) },
      p.Built_km2_2024 != null && { title: "Urbanization rate", on: NAMES.city, mark: "built", body: pacePart(p) + rank("Rate since its first year", (c) => c.props.Rate_ha_yr_total, "ha a year", 1, period, ["fastest", "slowest"]) },
      p.Collector_density != null && { title: "Collector network", on: NAMES.density, mark: "drains", body: big(num(p.Collector_density, 2), DRAINS.collector, `km of storm collector for each km² built, ${num(p.Collector_km)} km in all`) + rank("Collector per km² built", (c) => c.props.Collector_density, "km", 2, DRAINS.collector, ["densest", "thinnest"]) },
    ].filter(Boolean);
    panel.innerHTML = `
      <div class="cp-head"><h2 tabindex="-1">${name}</h2>
        <p class="cp-key" aria-hidden="true"><i class="is-on"></i>on the map<i></i>off</p>
        <button type="button" class="cp-close" aria-label="Close ${name}" title="Close (Esc)"><i class="cp-sign" aria-hidden="true"></i></button></div>
      <div class="cp-closed"></div><div class="cp-grid"><div></div><div></div></div>`;
    const strip = panel.querySelector(".cp-closed"), grid = panel.querySelector(".cp-grid"), sections = parts.map(({ title, on, mark, body }, i) => {
      const el = document.createElement("section");
      el.className = "cp-group";
      el.dataset.mark = mark;
      el.innerHTML = `<h3><button type="button" class="cp-fold" aria-expanded="true" aria-controls="cp-body-${i}"><span class="sk-mark" aria-hidden="true">${QUESTIONS[mark].mark}</span>${title}<i class="cp-sign" aria-hidden="true"></i></button></h3>
        <button type="button" class="cp-layer" aria-label="${card(on)?.label ?? title} on the map"><i></i></button>
        <div class="cp-body" id="cp-body-${i}">${body}</div>`;
      return { el, title, on };
    });
    panel.querySelector(".cp-close").addEventListener("click", () => pickComuna(root, ""));

    // A closed section shrinks to a chip under the comuna's name. The open ones
    // fill two columns, each tile under the shorter one.
    const isOpen = new Map();
    const place = () => {
      const open = sections.filter((s) => isOpen.get(s.title)), columns = [...grid.children], tall = [0, 0];
      strip.replaceChildren(...sections.filter((s) => !isOpen.get(s.title)).map((s) => s.el));
      strip.hidden = !strip.childElementCount;
      grid.hidden = !open.length;
      grid.classList.toggle("is-single", open.length < 2);
      for (const s of open) columns[0].append(s.el);
      const heights = open.map((s) => s.el.offsetHeight);
      open.forEach((s, i) => { const c = tall[1] < tall[0] ? 1 : 0; columns[c].append(s.el); tall[c] += heights[i] + 12; });
    };
    const fold = (s, open) => {
      isOpen.set(s.title, open);
      s.el.classList.toggle("is-closed", !open);
      s.el.querySelector(".cp-fold").setAttribute("aria-expanded", String(open));
      (remembered ??= {})[s.title] = open;
    };
    // A section's switch, a ring when its layer is on the map and a line when
    // it isn't, turns the layer's card in the list on or off.
    const sync = () => {
      for (const s of sections) {
        const g = card(s.on), b = s.el.querySelector(".cp-layer");
        b.hidden = !g;
        if (!g) continue;
        b.setAttribute("aria-pressed", String(g.isOn()));
        b.title = g.isOn() ? "On the map. Press to take it off" : "Off. Press to show it on the map";
      }
    };
    panel.sync = sync;
    for (const s of sections) {
      fold(s, remembered?.[s.title] ?? !!card(s.on)?.isOn());
      s.el.querySelector(".cp-fold").addEventListener("click", (e) => { fold(s, !isOpen.get(s.title)); place(); e.currentTarget.focus(); });
      s.el.querySelector(".cp-layer").addEventListener("click", () => { const g = card(s.on); dissolve(map, () => g.setOn(!g.isOn())); });
      const dots = [...s.el.querySelectorAll(".cp-rank-dots button")];
      roving(dots).forEach((b) => (b.tabIndex = b.classList.contains("is-me") ? 0 : -1));
    }
    sync();
    clearTimeout(leaving);
    leaving = 0;
    panel.classList.remove("is-leaving");
    panel.hidden = false;
    side.classList.add("is-covered");
    root.classList.add("has-comuna");
    place();
    panel.scrollTop = 0;
    if (focus) (panel.querySelector(`.cp-rank[data-rank="${focus}"] .is-me`) ?? panel.querySelector("h2")).focus({ preventScroll: true });
    root.dispatchEvent(new CustomEvent("comuna-shown", { detail: name }));
  };

  // A dot in a ranking opens that comuna, and the same ranking keeps the focus.
  let from = "";
  panel.addEventListener("click", (e) => {
    const dot = e.target instanceof Element ? e.target.closest(".cp-rank-dots button:not(.is-me)") : null;
    if (!dot) return;
    from = dot.closest(".cp-rank").dataset.rank;
    pickComuna(root, dot.dataset.comuna);
  });
  // On the map: a comuna, unless a punto crítico was pressed (it has a popup).
  map.on("click", "comunas-fill", (e) => {
    const points = ["pc-bajo", "pc-medio", "pc-alto", "pc-muy-alto"].filter((id) => map.getLayer(id));
    if (map.queryRenderedFeatures(e.point, { layers: points }).length) return;
    const name = e.features?.[0]?.properties.COMUNA;
    if (name) pickComuna(root, name);
  });
  // The list itself goes the same way.
  root.addEventListener("change", (e) => {
    if (e instanceof CustomEvent || !(e.target instanceof HTMLSelectElement) || !e.target.closest(".rail-comuna")) return;
    e.stopImmediatePropagation();
    send(root, e.target);
  }, true);
  root.addEventListener("ml-map:parameter-change", async (e) => {
    const { key: which, value } = e.detail ?? {};
    if (which !== "comuna") return;
    const name = !value || value === "All comunas" ? "" : value, focus = from;
    from = "";
    aim(root, name);
    root.dispatchEvent(new CustomEvent("explore-comuna", { detail: name })); // the answer and the address (explore.js)
    if (name && !quietly.delete(root)) await show(name, focus); else hide();
    layout(root);
  });
  root.addEventListener("comuna-panel", async (e) => { await show(e.detail, "title"); layout(root); });
  root.addEventListener("rail-change", () => panel.sync?.());
  // Opening a layer's settings puts the panel away; the comuna stays picked.
  const step = () => { if (!panel.hidden && !leaving) { hide(); layout(root); } };
  root.addEventListener("rail-select", step);
  root.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest(".rail-card-main")) step(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || panel.hidden || e.defaultPrevented) return;
    e.preventDefault();
    pickComuna(root, "");
    listOf(root)?.focus();
  });
}
