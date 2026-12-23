// Map panels on Growth Periods and Hydrography:
//   1. moves the layer panel (comuna dropdown, period toggles, layer
//      checkboxes) from the top-right corner into the left column, so every
//      legend feature sits on the left, ordered: info box, controls, colour
//      legend, size legend;
//   2. turns the period checkboxes (labels like "1576–1751") into rounded
//      pill buttons with the period colour (styled in src/styles/global.css);
//   3. adds the layer rail on the far left (src/scripts/layer-rail.js); the
//      layer checkboxes it replaces are hidden in global.css.
// The library builds these panels itself, so this watches the map and
// re-applies whenever a panel appears or is rebuilt.

import { DRAINS, PEOPLE, PERIODS as GROWTH, periodOf, RISK as RISK_COLOR } from "../data/palette.js";
import { QUESTIONS } from "../data/questions.js";
import { buildCompass } from "./map-compass.js";
import { buildLayerRail, railGroups, railPills, railWidth, selectSection } from "./layer-rail.js";

const PERIOD_COLORS = Object.fromEntries(GROWTH.map((p) => [p.label, p.color]));

function leftColumn(root) {
  return root.querySelector(".ml-map-chrome-top-left");
}

function moveParamsLeft(root) {
  const panel = root.querySelector(".ml-map-params");
  const left = leftColumn(root);
  if (!panel || !left) return;
  // Into the Growth Periods section when there is one, else the left column.
  const target = sectionBody(left, "growth") || left;
  const mount = panel.parentElement; // the library's wrapper in its corner
  if (mount && mount.parentElement !== target) target.appendChild(mount);
  orderLeft(left);
}

// ---- Side panel sections (Santiago Map) ----
// Two foldable sections, each with its own accent colour (global.css) and an
// on/off switch tied to the layer rail's cards for that topic:
//   Growth Periods: comuna dropdown, period pills, size switch, size legend;
//   Hydrography: the natural / engineered sub-layer pills;
//   Base map: a pill per base layer (comunas, satellite, terrain);
//   Social and Puntos críticos: placeholders for layers still to come.
const SECTIONS = [
  // Placeholders (no data yet): a pill and a note; wire up when data arrives.
  // Placeholder groups: a pill per sub-layer card in the rail.
  { key: "social", title: "Social" },
  { key: "criticos", title: "Puntos críticos (planned)", pills: true, note: "Placeholder: a layer still to come." },
  { key: "hash", title: "Puntos críticos" },
  { key: "growth", title: "Growth periods" },
  { key: "hydro", title: "Hydrography" },
  { key: "base", title: "Base map", pills: true },
];
// Methodology page and the anchor of each section's group on it.
const METHOD_URL = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/methodology`;
const METHOD_ANCHOR = { growth: "urbanization", hydro: "hydrography", hash: "puntos-criticos", base: "base-map", social: "social", criticos: "criticos-placeholder" };
function sectionBody(left, key) {
  return left.querySelector(`.panel-section[data-section="${key}"] > .panel-section-body`);
}
function buildSections(root) {
  const left = leftColumn(root);
  if (!left || left.querySelector(".panel-section") || !railGroups(root).length) return;
  for (const { key, title, pills, note } of SECTIONS) {
    const groups = () => railGroups(root).filter((g) => g.section === key);
    if (!groups().length) continue;
    const section = document.createElement("section");
    section.className = "panel-section";
    section.dataset.section = key;
    const head = document.createElement("div");
    head.className = "panel-section-head";
    // The title folds and unfolds the section without switching its layers.
    const name = document.createElement("button");
    name.type = "button";
    name.className = "panel-section-title";
    name.textContent = title;
    // On/off: an X when on that collapses into a line when off (global.css).
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "panel-switch";
    sw.setAttribute("role", "switch");
    sw.setAttribute("aria-label", `Show ${title}`);
    // Hide: puts the settings card away; the layers stay as they are. A
    // click on a layer in the stack brings the card back.
    const hide = document.createElement("button");
    hide.type = "button";
    hide.className = "panel-hide";
    hide.setAttribute("aria-label", "Hide layer settings");
    hide.title = "Hide settings (the layer stays on)";
    hide.innerHTML = "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 18l-6-6 6-6\"/></svg>";
    hide.addEventListener("click", () => root.querySelector(".side-panel-tab")?.click());
    head.append(name, hide, sw);
    const body = document.createElement("div");
    body.className = "panel-section-body";
    body.id = `panel-section-${key}`;
    sw.setAttribute("aria-controls", body.id);
    name.setAttribute("aria-controls", body.id);
    section.append(head, body);
    left.appendChild(section);

    // On if any of its layers are on. Switching off hides them all (the
    // section stays open, dimmed); switching on brings it back to how the
    // page opened (layers, sub-layers and, for Growth Periods, the comuna,
    // period and size controls). The title folds it, layers untouched.
    let folded = false;
    const setFolded = (f) => {
      folded = f;
      section.classList.toggle("is-folded", f);
      body.hidden = f;
      name.setAttribute("aria-expanded", String(!f));
      name.title = f ? `Open ${title}` : `Close ${title}`;
    };
    name.addEventListener("click", () => setFolded(!folded));
    const sync = () => {
      const on = groups().some((g) => g.isOn());
      sw.setAttribute("aria-checked", String(on));
      sw.title = on ? `Hide ${title}` : `Show ${title}`;
      section.classList.toggle("is-off", !on);
      // Switching off no longer folds the section: its pills stay, dimmed
      // (global.css .is-off). Only the title folds and unfolds it.
    };
    sw.addEventListener("click", () => {
      if (groups().some((g) => g.isOn())) {
        for (const g of groups()) g.setOn(false);
        return;
      }
      for (const g of groups()) g.reset();
      if (!groups().some((g) => g.isOn())) for (const g of groups()) g.setOn(true);
      if (key === "growth") resetGrowthControls(root);
    });
    root.addEventListener("rail-change", sync);
    sync();

    // A pill per layer group, styled like the other sections' pills.
    if (pills) {
      const row = document.createElement("div");
      row.className = "rail-pills";
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", title);
      const syncPills = [];
      if (note) row.classList.add("rail-pills-list"); // placeholder names are long
      for (const g of groups()) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "rail-pill";
        const dot = document.createElement("i");
        dot.style.background = "var(--map-accent)";
        pill.append(dot, document.createTextNode(g.label));
        pill.addEventListener("click", () => g.setOn(!g.isOn()));
        row.appendChild(pill);
        syncPills.push(() => pill.setAttribute("aria-pressed", String(g.isOn())));
      }
      const syncAll = () => syncPills.forEach((fn) => fn());
      root.addEventListener("rail-change", syncAll);
      syncAll();
      const wrap = document.createElement("div");
      wrap.className = "rail-pill-section";
      wrap.appendChild(row);
      if (note) {
        const p = document.createElement("p");
        p.className = "panel-section-note";
        p.textContent = note;
        wrap.appendChild(p);
      }
      body.appendChild(wrap);
    }
  }
}
// Growth Periods controls back to their defaults: all comunas, every period
// on, sizes on, built surface off. Done through the panel's own inputs so the map and the
// buttons stay in step.
function resetGrowthControls(root) {
  const panel = root.querySelector(".ml-map-params");
  if (!panel) return;
  const select = root.querySelector(".rail-comuna select") || panel.querySelector("select");
  // The options are numbered; the first one is "All comunas".
  if (select && select.selectedIndex !== 0) {
    select.selectedIndex = 0;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  for (const box of panel.querySelectorAll("input[type=\"checkbox\"]")) {
    if (box.closest(".ml-map-params-layer")) continue; // layer switches (hidden)
    const off = paramLabel(box) === "Built surface";
    if (box.checked === off) box.click();
  }
}

// Back to the hexagons sized by their pace, with every period on, if the
// reader had switched to another view of them.
export function showSizes(root) {
  const boxes = [...root.querySelectorAll(".ml-map-params input[type=\"checkbox\"]")].filter((b) => !b.closest(".ml-map-params-layer"));
  for (const box of boxes) if (box.checked === (paramLabel(box) === "Built surface")) box.click();
}

// The caption of a parameter checkbox in the library's panel.
function paramLabel(box) {
  return box.closest("label")?.querySelector(".ml-map-params-label")?.textContent.trim() || "";
}

// "Urbanization rate" (sized hexagons) and "Built surface" (hexagons clipped
// to the built polygons) are two views of the same hexagons: switching one on
// switches the other off.
function exclusiveViews(root) {
  if (root.dataset.viewsWired) return;
  root.dataset.viewsWired = "1";
  const PAIR = { sizes: "Built surface", clip: "Urbanization rate" };
  root.addEventListener("ml-map:parameter-change", (event) => {
    const { key, value } = event.detail || {};
    if (!(key in PAIR) || !value) return;
    const other = [...root.querySelectorAll(".ml-map-params input[type=\"checkbox\"]")].find((b) => paramLabel(b) === PAIR[key]);
    if (other && other.checked) other.click();
  });
}

// Socio-material (ISMT) and Urbanization are both full hexagon layers, one
// over the other, so only one shows at a time: switching one on switches the
// other off (from the rail, the side panel or the comuna panel).
function exclusiveHexLayers(root) {
  if (root.dataset.hexExclusiveWired) return;
  root.dataset.hexExclusiveWired = "1";
  const NAMES = ["Socio-material (ISMT)", "Urbanization"];
  let was = null;
  root.addEventListener("rail-change", () => {
    const groups = NAMES.map((n) => railGroups(root).find((g) => g.label === n));
    if (groups.some((g) => !g)) return;
    const now = groups.map((g) => !!g.isOn());
    const prev = was || [false, true]; // as the page opens: ISMT off, Urbanization on
    was = now;
    // The one that has just come on wins.
    const turnedOn = now.findIndex((on, i) => on && !prev[i]);
    if (turnedOn < 0) return;
    const other = groups[1 - turnedOn];
    if (other.isOn()) { was[1 - turnedOn] = false; other.setOn(false); }
  });
}

// The comuna dropdown goes to the layer rail, right above the layer cards.
// (The library builds it in its panel; it keeps working from here.)
function comunaToRail(root) {
  const rail = root.querySelector(".layer-rail");
  const select = root.querySelector(".ml-map-params select");
  if (!rail || !select) return;
  const row = select.closest(".ml-map-params-row") || select.parentElement;
  let box = rail.querySelector(".rail-comuna");
  if (!box) {
    box = document.createElement("div");
    box.className = "rail-comuna";
    rail.insertBefore(box, rail.querySelector(".layer-rail-list"));
  }
  if (row.parentElement !== box) box.replaceChildren(home(), row);
}
// Back to the main page (the site header is hidden on this page).
function home() {
  const a = document.createElement("a");
  a.className = "rail-home";
  a.href = import.meta.env.BASE_URL;
  a.title = "Back to the main page";
  a.setAttribute("aria-label", "Home: back to the main page");
  a.innerHTML = "<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M19 12H5M12 19l-7-7 7-7\"/></svg>";
  return a;
}

// Only the active group's section is shown in the side panel (the group
// picked in the layer rail).
function showActiveSection(root) {
  const left = leftColumn(root);
  if (!left || left.dataset.followsRail) return;
  if (!left.querySelector(".panel-section")) return;
  left.dataset.followsRail = "1";
  const show = () => {
    const key = root.dataset.activeSection || "growth";
    for (const sec of left.querySelectorAll(".panel-section")) {
      const current = sec.dataset.section === key;
      sec.classList.toggle("is-current", current);
      sec.hidden = !current;
    }
    left.scrollTop = 0;
  };
  root.addEventListener("rail-select", show);
  show();
}

// Comuna info panel: clicking a comuna on the map folds the side panel away
// and shows this panel in its place, with the comuna's growth summary and its
// winter critical points (SENAPRED 2026) by risk level. Its × (or picking a
// layer in the rail) brings the side panel back.
const RISK = ["Muy Alto", "Alto", "Medio", "Bajo"];
function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inGeom(x, y, g) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
}

// Visual pieces of the comuna panel, in the colours of the map layers they
// come from (src/data/palette.js).
const RISK_WEIGHT = { "Muy Alto": 8, Alto: 3, Medio: 1, Bajo: 0.5 };
// The levels as shown (the data keeps SENAPRED's Spanish names).
const RISK_EN = { "Muy Alto": "Very high", Alto: "High", Medio: "Medium", Bajo: "Low" };
const PERIODS = GROWTH.map((p) => [p.from, p.to, p.color]);
const periodColor = (y) => periodOf(y).color;
const T0 = 1541, T1 = 2024;
const atYear = (y) => `${(100 * (Math.min(T1, Math.max(T0, y)) - T0)) / (T1 - T0)}%`;

// Puntos críticos as a share of all of them: one dot per PC_PER_DOT puntos
// críticos in the 32 comunas; this comuna's share lights up (most serious
// first, coloured by risk level, split by largest remainder) and the rest
// stay dim. A comuna with any puntos críticos lights at least one dot.
const PC_PER_DOT = 10;
function pcVisual(name, counts, allTotal) {
  const total = RISK.reduce((a, r) => a + counts[r], 0);
  const dotsAll = Math.round(allTotal / PC_PER_DOT);
  const litN = total ? Math.max(1, Math.round(total / PC_PER_DOT)) : 0;
  const exact = RISK.map((r) => (total ? (counts[r] * litN) / total : 0));
  const n = exact.map(Math.floor);
  RISK.map((_, i) => i).sort((a, b) => (exact[b] - n[b]) - (exact[a] - n[a]))
    .slice(0, litN - n.reduce((a, b) => a + b, 0)).forEach((i) => n[i]++);
  const lit = RISK.flatMap((r, i) => Array.from({ length: n[i] }, () =>
    `<i class="cp-dot${r === "Muy Alto" ? " is-top" : ""}" style="--c:${RISK_COLOR[r]}"></i>`)).join("");
  const dim = "<i class=\"cp-dot is-off\"></i>".repeat(Math.max(0, dotsAll - litN));
  const share = allTotal ? (100 * total) / allTotal : 0;
  return `
    <div class="cp-pc">
      <div class="cp-pc-lead">
        <div class="cp-big" style="color:${RISK_COLOR.Alto}">${share >= 10 || share === 0 ? Math.round(share) : share.toFixed(1)}%</div>
        <p>of the ${allTotal.toLocaleString("en-US")} puntos críticos in the 32 comunas are in <b>${name}</b> (${total})</p>
      </div>
      <div class="cp-dots" role="img" aria-label="${total} of ${allTotal} puntos críticos: ${RISK.map((r) => `${counts[r]} ${RISK_EN[r]}`).join(", ")}">${lit}${dim}</div>
    </div>
    <div class="cp-legend">${RISK.map((r) => `<span><i style="--c:${RISK_COLOR[r]}"></i>${RISK_EN[r]} <b>${counts[r]}</b></span>`).join("")}<span><i class="is-off"></i>Other comunas</span></div>
    <p class="cp-note">1 square ≈ ${PC_PER_DOT} puntos críticos.</p>`;
}

// The 32 comunas ranked: one dot each, lowest (or oldest, slowest,
// sparsest) on the left, this one lit. The rank counts from the highest.
function ranking(label, entries, mine, unit, digits, color, ends = ["highest", "lowest"]) {
  const list = entries.filter((e) => e.value != null && !Number.isNaN(e.value)).sort((a, b) => a.value - b.value);
  // Years (no unit) without a thousands separator.
  const num = (v) => Number(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: unit !== "" });
  const me = list.find((e) => e.name === mine);
  const above = me ? list.filter((e) => e.value > me.value).length : 0, below = me ? list.filter((e) => e.value < me.value).length : 0;
  // Counted from the nearer end: "3rd fastest", "slowest".
  const [n, word] = above <= below ? [above + 1, ends[0]] : [below + 1, ends[1]];
  const at = n === 1 ? word : `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} ${word}`;
  const show = (v) => `${num(v)}${unit ? " " + unit : ""}`;
  // Each dot is a button: clicking another comuna opens that comuna.
  const dots = list.map((e) => `<button type="button" class="${e.name === mine ? "is-me" : ""}" data-comuna="${e.name}" data-say="${e.name}, ${show(e.value)}" aria-label="${e.name}, ${show(e.value)}"${e.name === mine ? " aria-current=\"true\"" : ""}></button>`).join("");
  return `
    <div class="cp-rank" style="--c:${color}">
      <div class="cp-rank-head"><span>${label}</span><b>${me ? `${show(me.value)}, ${at} of ${list.length}` : "No data"}</b></div>
      <div class="cp-rank-dots">${dots}</div>
      <div class="cp-rank-foot"><span>${ends[1]}</span><output></output><span>${ends[0]}</span></div>
    </div>`;
}

// 1541–2024 with the period colours, the years built (first to last) as a
// bar and the mean year as a marker.
function timeline(p) {
  const bands = PERIODS.map(([a, b, c]) => `<i style="left:${atYear(a)};width:calc(${atYear(b)} - ${atYear(a)});--c:${c}"></i>`).join("");
  return `
    <div class="cp-time">
      <div class="cp-time-lead"><div class="cp-big" style="color:${periodColor(p.Mean_year)}">${p.Mean_year}</div>
        <p>mean year built, in the city of <b>${p.Period}</b><br>${Number(p.Hexagons).toLocaleString("en-US")} hexagons</p></div>
      <div class="cp-time-track">${bands}
        <span class="cp-time-range" style="left:${atYear(p.First_year)};width:calc(${atYear(p.Last_year)} - ${atYear(p.First_year)})"></span>
        <span class="cp-time-mean" style="left:${atYear(p.Mean_year)};--c:${periodColor(p.Mean_year)}"></span></div>
      <div class="cp-time-axis"><span>1541</span><span style="left:${atYear(1700)}">1700</span><span style="left:${atYear(1800)}">1800</span><span style="left:${atYear(1900)}">1900</span><span>2024</span></div>
      <p class="cp-note">Built from ${p.First_year} to ${p.Last_year} (bar); mean year (marker).</p>
    </div>`;
}

// Urbanization over the whole time span: the comuna's built area at every
// mapped date (Built_series in comunas.geojson, cumulative km² from the
// built-area polygons, "year:km2;..."), drawn 1541–2024 and filled with the
// period colours; the headline is the average rate since the first year
// built, with the fastest interval between two mapped dates.
function parseSeries(str) {
  return String(str || "").split(";").map((t) => t.split(":").map(Number)).filter(([y, v]) => y && !Number.isNaN(v));
}
function growthChart(p, fmt) {
  const pts = parseSeries(p.Built_series);
  let fast = null;
  for (let i = 1; i < pts.length; i++) {
    const rate = ((pts[i][1] - pts[i - 1][1]) * 100) / (pts[i][0] - pts[i - 1][0]);
    if (!fast || rate > fast.rate) fast = { a: pts[i - 1][0], b: pts[i][0], rate };
  }
  const W = 480, H = 110, L = 4, R = 4, T = 8, B = 4;
  const max = Math.max(...pts.map((d) => d[1]), 0.01);
  const x = (y) => L + ((Math.min(T1, Math.max(T0, y)) - T0) / (T1 - T0)) * (W - L - R);
  const y = (v) => H - B - (v / max) * (H - T - B);
  // A vertical rise at the first date: nothing mapped before it.
  const line = pts.length ? [[pts[0][0], 0], ...pts, [T1, pts[pts.length - 1][1]]] : [];
  const d = line.map(([yr, v], i) => `${i ? "L" : "M"}${x(yr).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const stops = PERIODS.flatMap(([a, b, c]) => [
    `<stop offset="${((a - T0) / (T1 - T0)).toFixed(3)}" stop-color="${c}"/>`,
    `<stop offset="${((b - T0) / (T1 - T0)).toFixed(3)}" stop-color="${c}"/>`]).join("");
  const id = `cpg-${String(p.COMUNA).replace(/[^a-z]/gi, "")}`;
  const ticks = [1700, 1800, 1900].map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}" class="cp-chart-grid"/>`).join("");
  return `
    <div class="cp-growth-lead"><div class="cp-big" style="color:#ffff00">${fmt(p.Rate_ha_yr_total)}</div>
      <p><b>ha/yr</b> on average since ${p.First_year}<br>${fmt(p.Built_km2_2024)} km² built by 2024${fast ? `<br>fastest: ${fast.a}–${fast.b}, <b>${fmt(fast.rate)} ha/yr</b>` : ""}</p></div>
    ${pts.length ? `<svg class="cp-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Built area of ${p.COMUNA} from ${pts[0][0]} to 2024">
      <defs><linearGradient id="${id}" x1="${x(T0)}" x2="${x(T1)}" gradientUnits="userSpaceOnUse">${stops}</linearGradient></defs>
      ${ticks}
      <path d="${d}L${x(T1)},${y(0)}L${x(pts[0][0])},${y(0)}Z" fill="url(#${id})" opacity="0.35"/>
      <path d="${d}" fill="none" stroke="url(#${id})" stroke-width="2" vector-effect="non-scaling-stroke"/>
      ${fast ? `<rect x="${x(fast.a)}" width="${Math.max(2, x(fast.b) - x(fast.a))}" y="${T}" height="${H - T - B}" class="cp-chart-fast"/>` : ""}
    </svg>
    <div class="cp-time-axis"><span>1541</span><span style="left:${atYear(1700)}">1700</span><span style="left:${atYear(1800)}">1800</span><span style="left:${atYear(1900)}">1900</span><span>2024</span></div>
    <p class="cp-note">Built area at each mapped date (0 to ${fmt(max)} km²); the band marks the fastest interval.</p>` : ""}`;
}

// Socio-material index of a comuna (comunas.geojson, from the ISMT census
// zones, 2017): the household mean and the share in the national bottom
// 40%, then its households by socio-economic group (GSE, ABC1 richest to E
// poorest) as one bar, poorer groups brighter like the map's fifths.
const GSE = ["ABC1", "C2", "C3", "D", "E"].map((k, i) => [k, PEOPLE[4 - i]]);
function ismtVisual(p) {
  const tot = GSE.reduce((t, [k]) => t + (p["GSE_" + k] || 0), 0) || 1;
  const segs = GSE.map(([k, c]) => {
    const pct = ((p["GSE_" + k] || 0) / tot) * 100;
    return `<i style="width:${pct.toFixed(2)}%;background:${c}" title="${k}: ${pct.toFixed(0)}% of households">${pct >= 12 ? `<span>${pct.toFixed(0)}%</span>` : ""}</i>`;
  }).join("");
  const keys = GSE.map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join("");
  return `
    <div class="cp-growth-lead"><div class="cp-big" style="color:${PEOPLE[0]}">${Number(p.ISMT).toFixed(2)}</div>
      <p><b>ISMT</b> (0 to 1), household mean, 2017<br><b>${Number(p.Bottom40_pct).toFixed(0)}%</b> of households in the national bottom 40%</p></div>
    <div class="cp-gse" role="img" aria-label="Households by socio-economic group">${segs}</div>
    <div class="cp-gse-key">${keys}</div>
    <p class="cp-note">${Number(p.Households).toLocaleString("en-US")} households by socio-economic group, richest (ABC1) to poorest (E).</p>`;
}

// The layer rail card each comuna-panel section switches.
const RAIL_CARD = {
  "Socio-material (ISMT)": "Socio-material (ISMT)",
  "Puntos críticos, winter 2026": "Puntos críticos, winter 2026",
  "Urbanization": "Urbanization",
  "Urbanization rate": "Urbanization",
  "Collector network": "Collector density",
};
function comunaPanel(root) {
  const railGroup = (key) => railGroups(root).find((g) => g.label === RAIL_CARD[key]);
  const map = root.getMap ? root.getMap() : null;
  const left = leftColumn(root);
  if (!map || !left || root.querySelector(".comuna-panel") || !map.getLayer("comunas-fill")) return;
  const panel = document.createElement("aside");
  panel.className = "comuna-panel";
  panel.setAttribute("aria-label", "Comuna");
  panel.hidden = true;
  root.appendChild(panel);

  // Which sections are open, kept while the panel stays open, so going from
  // comuna to comuna (map, dropdown or a ranking dot) keeps the same ones
  // open. Closing the panel forgets it: the next comuna opens the sections
  // whose layers are on.
  let remembered = null;
  const tell = (name) => root.dispatchEvent(new CustomEvent("explore-comuna", { detail: name }));
  const close = () => {
    remembered = null;
    tell("");
    if (!panel.hidden) requestAnimationFrame(() => updateLayout(root)); // back to the side panel's area
    panel.hidden = true;
    left.classList.remove("is-covered");
  };
  // The × also clears the comuna highlight (and the dropdown), so the map's
  // dimming mask goes away.
  const clearSelection = () => {
    if (map.setGlobalStateProperty) map.setGlobalStateProperty("highlight", "");
    const select = root.querySelector(".rail-comuna select");
    if (select && select.selectedIndex > 0) {
      select.selectedIndex = 0;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  // Numbers with a thousands separator and fixed decimals.
  const fmt = (v, d = 1) => (v == null ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const row = (k, v) => `<div class="cp-row"><span>${k}</span><b>${v ?? "—"}</b></div>`;
  // An info group, headed by the mark its layer has on the map and in the
  // questions (src/data/questions.js).
  const MARK = { social: QUESTIONS.lives.mark, hash: QUESTIONS.floods.mark, growth: QUESTIONS.built.mark, hydro: QUESTIONS.drains.mark };
  const group = (section, title, body) => `
    <section class="cp-group" data-section="${section}" data-key="${title}">
      <button type="button" class="cp-group-head" aria-expanded="true" title="${title}" aria-label="${title}">
        <span><span class="sk-mark" aria-hidden="true">${MARK[section]}</span>${title}</span><i class="cp-sign" aria-hidden="true"></i></button>
      <button type="button" class="cp-layer" aria-pressed="false" title="Show or hide the ${title} layer on the map" aria-label="${title} layer on the map"></button>
      <div class="cp-group-body">${body}</div>
    </section>`;

  // Every comuna's puntos críticos by level and risk-weighted points per km²
  // of built area (weights as the heatmap; all the comuna's points over its
  // 2024 built area, Built_km2_2024), worked out once on the first open.
  let context = null;
  const getContext = async () => {
    if (context) return context;
    const comunas = (await map.getSource("comunas_lines")?.getData?.())?.features || [];
    const pts = (await map.getSource("puntos_criticos")?.getData?.())?.features || [];
    const byName = {};
    for (const c of comunas) {
      const counts = Object.fromEntries(RISK.map((r) => [r, 0]));
      let score = 0;
      for (const pt of pts) {
        const [x, y] = pt.geometry.coordinates;
        if (inGeom(x, y, c.geometry)) {
          counts[pt.properties.nivel] = (counts[pt.properties.nivel] || 0) + 1;
          score += RISK_WEIGHT[pt.properties.nivel] || 0.5;
        }
      }
      byName[c.properties.COMUNA] = { counts, density: score / (c.properties.Built_km2_2024 || 1), props: c.properties };
    }
    return (context = pts.length && comunas.length ? byName : null);
  };

  const open = async (p) => {
    const ctx = await getContext();
    const me = ctx && ctx[p.COMUNA];
    const all = ctx ? Object.values(ctx) : [];
    const allTotal = all.reduce((t, c) => t + RISK.reduce((a, r) => a + c.counts[r], 0), 0);
    const rank = (label, get, unit, digits, color, ends) => (all.length ? ranking(label, all.map((c) => ({ name: c.props.COMUNA, value: get(c) })), p.COMUNA, unit, digits, color, ends) : "");
    panel.innerHTML = `
      <div class="cp-head"><h2>${p.COMUNA}</h2>
        <button type="button" class="cp-close" aria-label="Close comuna info" title="Close"><i class="cp-sign" aria-hidden="true"></i></button></div>
      <div class="cp-closed" aria-label="Closed sections"></div>
      <div class="cp-grid">
      ${/* Same order as the layer rail: purple group, Urbanization, Hydrography. */ ""}
      ${p.ISMT != null ? group("social", "Socio-material (ISMT)", ismtVisual(p) +
        rank("Socio-material index (ISMT)", (c) => c.props.ISMT, "", 3, PEOPLE[0], ["highest", "lowest"])) : ""}
      ${me ? group("hash", "Puntos críticos, winter 2026",
        pcVisual(p.COMUNA, me.counts, allTotal) +
        rank("Risk-weighted points per km² built", (c) => c.density, "/km²", 2, RISK_COLOR.Alto)) : ""}
      ${group("growth", "Urbanization", timeline(p) +
        rank("Mean year built", (c) => c.props.Mean_year, "", 0, periodColor(p.Mean_year), ["newest", "oldest"]))}
      ${p.Built_km2_2024 != null ? group("growth", "Urbanization rate", growthChart(p, fmt) +
        rank("Average rate since first year built", (c) => c.props.Rate_ha_yr_total, "ha/yr", 1, "#ffff00", ["fastest", "slowest"])) : ""}
      ${p.Collector_density != null ? group("hydro", "Collector network",
        `<div class="cp-growth-lead"><div class="cp-big" style="color:${DRAINS.collector}">${fmt(p.Collector_density, 2)}</div><p><b>km</b> of storm collector<br>per km² built</p></div>` +
        rank("Collector km per km² built", (c) => c.props.Collector_density, "km/km²", 2, DRAINS.collector, ["densest", "sparsest"]) +
        row("Collector length", `${fmt(p.Collector_km)} km`)) : ""}
      </div>`;
    panel.querySelector(".cp-close").addEventListener("click", () => { close(); clearSelection(); });
    // A dot in any ranking opens that comuna, through the comuna dropdown so
    // the map highlights it and flies there as when it is picked there.
    panel.querySelectorAll(".cp-rank-dots button:not(.is-me)").forEach((b) => b.addEventListener("click", () => {
      const select = root.querySelector(".rail-comuna select");
      const i = select ? [...select.options].findIndex((o) => o.textContent.trim() === b.dataset.comuna) : -1;
      if (i > 0) {
        select.selectedIndex = i;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        const c = context && context[b.dataset.comuna];
        if (c) open(c.props);
      }
    }));
    // Each info group folds from its header. When the panel opens, only the
    // groups whose layers are switched on in the map start expanded.
    const visible = (id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none";
    const anyOn = (test) => map.getLayersOrder().some((id) => test(id) && visible(id));
    const ACTIVE = {
      "Socio-material (ISMT)": () => anyOn((id) => id.startsWith("ismt-")),
      "Puntos críticos, winter 2026": () => anyOn((id) => /^pc-(bajo|medio|alto|muy-alto)$/.test(id)),
      "Urbanization": () => anyOn((id) => id.startsWith("hexa-")),
      "Urbanization rate": () => anyOn((id) => id.startsWith("hexa-")),
      "Collector network": () => visible("colector-density") || visible("sistema-colector"),
    };
    // A closed section shrinks to a small box with a "+" in the strip under
    // the comuna name; open ones are the tiles below. Both keep the layer
    // rail's order (the order the groups are written in above).
    const grid = panel.querySelector(".cp-grid"), strip = panel.querySelector(".cp-closed");
    const groups = [...panel.querySelectorAll(".cp-group")];
    groups.forEach((g, i) => (g.dataset.order = i));
    // Open tiles go into two columns, alternating left and right in layer
    // order; each column stacks its tiles with the same gap, and every tile
    // is as tall as its content.
    const cols = [document.createElement("div"), document.createElement("div")];
    cols.forEach((c) => { c.className = "cp-col"; grid.appendChild(c); });
    const relayout = () => {
      const open = groups.filter((g) => !g.classList.contains("is-closed"));
      open.forEach((g, i) => cols[i % 2].appendChild(g));
      grid.classList.toggle("is-single", open.length < 2);
      grid.hidden = !open.length;
    };
    const place = (sec, box) => {
      if (box === strip) {
        const next = [...strip.children].find((c) => +c.dataset.order > +sec.dataset.order);
        strip.insertBefore(sec, next || null);
      }
      relayout();
      strip.hidden = !strip.children.length;
    };
    // Each tile's layer switch (left of its ×): a circle when its map layer
    // is on, a vertical line when off. It switches the layer rail's card, so
    // the rail, the side panel and the map stay in step.
    const syncLayers = () => {
      for (const b of panel.querySelectorAll(".cp-layer")) {
        const g = railGroup(b.closest(".cp-group").dataset.key);
        b.hidden = !g;
        if (g) b.setAttribute("aria-pressed", String(!!g.isOn()));
      }
    };
    for (const b of panel.querySelectorAll(".cp-layer")) b.addEventListener("click", () => {
      const g = railGroup(b.closest(".cp-group").dataset.key);
      if (g) { g.setOn(!g.isOn()); syncLayers(); }
    });
    syncLayers();
    for (const sec of groups) {
      const btn = sec.querySelector(".cp-group-head");
      const set = (open) => {
        sec.classList.toggle("is-closed", !open);
        btn.setAttribute("aria-expanded", String(open));
        place(sec, open ? grid : strip);
      };
      const key = sec.dataset.key;
      const isActive = ACTIVE[key];
      const start = remembered && key in remembered ? remembered[key] : isActive ? !!isActive() : true;
      set(start);
      (remembered ||= {})[key] = start;
      btn.addEventListener("click", () => {
        const open = sec.classList.contains("is-closed");
        set(open);
        remembered[key] = open;
      });
    }
    panel.hidden = false;
    tell(p.COMUNA);
    left.classList.add("is-covered");
    requestAnimationFrame(() => updateLayout(root));
  };
  map.on("click", "comunas-fill", (event) => {
    const f = event.features && event.features[0];
    if (f) open(f.properties);
  });
  // Picking a comuna in the dropdown opens its panel too ("All comunas"
  // closes it).
  root.addEventListener("ml-map:parameter-change", async (event) => {
    const { key, value } = event.detail || {};
    if (key !== "comuna") return;
    if (!value || value === "All comunas") { close(); return; }
    const data = await map.getSource("comunas_lines")?.getData?.();
    const c = data && data.features.find((x) => x.properties.COMUNA === value);
    if (c) open(c.properties);
  });
  // Layer switches follow the rail (cards or pills switched elsewhere).
  root.addEventListener("rail-change", () => {
    for (const b of panel.querySelectorAll(".cp-layer")) {
      const g = railGroup(b.closest(".cp-group")?.dataset.key);
      if (g) b.setAttribute("aria-pressed", String(!!g.isOn()));
    }
  });
  // Picking a layer in the rail brings the side panel back.
  root.addEventListener("rail-select", close);
  root.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".rail-card-main")) close(); });
}

// Methodology button pinned to the bottom of the side panel (like the north
// arrow and scale in the layer rail), linking to the open group's part of
// the Methodology page.
function methodButton(root) {
  const left = leftColumn(root);
  if (!left || left.querySelector(".side-panel-method")) return;
  const foot = document.createElement("div");
  foot.className = "side-panel-method";
  const a = document.createElement("a");
  a.textContent = "How this layer was made";
  foot.appendChild(a);
  left.appendChild(foot);
  const update = () => {
    const key = root.dataset.activeSection || "growth";
    a.href = `${METHOD_URL}#${METHOD_ANCHOR[key] || key}`;
    foot.dataset.section = key;
  };
  root.addEventListener("rail-select", update);
  update();
  // Remember the view (camera, open group, comuna) so the Methodology page's
  // Return button can bring it back exactly.
  a.addEventListener("click", () => {
    const map = root.getMap ? root.getMap() : null;
    if (!map) return;
    const c = map.getCenter();
    const select = root.querySelector(".rail-comuna select");
    const view = {
      center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(),
      section: root.dataset.activeSection || "growth",
      comuna: select ? select.selectedIndex : 0,
    };
    try { sessionStorage.setItem(RETURN_KEY, JSON.stringify(view)); } catch { /* ignore */ }
  });
}

// Back from the Methodology page: restore the saved view once (camera, open
// group and comuna), then forget it.
const RETURN_KEY = "exploreReturnView";
function restoreView(root) {
  if (root.dataset.restored) return;
  const map = root.getMap ? root.getMap() : null;
  if (!map || !root.querySelector(".layer-rail")) return;
  root.dataset.restored = "1";
  let view = null;
  try { view = JSON.parse(sessionStorage.getItem(RETURN_KEY) || "null"); sessionStorage.removeItem(RETURN_KEY); } catch { /* ignore */ }
  if (!view || !/[?&]from=methodology/.test(location.search)) return;
  history.replaceState(null, "", location.pathname); // tidy the address
  if (view.section) selectSection(root, view.section);
  const select = root.querySelector(".rail-comuna select");
  if (select && view.comuna > 0) {
    select.selectedIndex = view.comuna;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // After the comuna fly-to (if any) settles, put the camera back exactly.
  setTimeout(() => map.jumpTo({ center: view.center, zoom: view.zoom, pitch: view.pitch, bearing: view.bearing }), view.comuna > 0 ? 1800 : 0);
}

// Put each piece in its section.
function fillSections(root) {
  const left = leftColumn(root);
  if (!left) return;
  const growth = sectionBody(left, "growth");
  const legend = left.querySelector("#size-legend");
  if (growth && legend && legend.parentElement !== growth) growth.appendChild(legend);
  // Each group's sub-layer pills go to its own section (Hydrography, the
  // purple group...).
  const pills = railPills(root);
  if (!pills) return;
  for (const block of [...pills.querySelectorAll(".rail-pill-block")]) {
    const body = sectionBody(left, block.dataset.section);
    if (!body) continue;
    let wrap = body.querySelector(":scope > .rail-pill-section");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "rail-pill-section"; body.prepend(wrap); }
    wrap.appendChild(block);
  }
}

// Info box first, then controls, colour legend, size legend.
// The site wraps all its top-left boxes (info box, size legend) in one slot
// container; `display: contents` lets each box be ordered on its own.
function orderOf(el) {
  if (el.classList && el.classList.contains("side-panel-method")) return 99;
  if (el.dataset && (el.dataset.section === "social" || el.dataset.section === "criticos" || el.dataset.section === "hash")) return 1;
  if (el.dataset && el.dataset.section === "growth") return 2;
  if (el.dataset && el.dataset.section === "hydro") return 3;
  if (el.dataset && el.dataset.section === "base") return 4;
  if (el.classList.contains("rail-pill-section")) return 2;
  if (el.classList.contains("side-panel-footer")) return 9;
  if (el.querySelector(".ml-map-params")) return 2;
  if (el.classList.contains("ml-map-legend") || el.querySelector(".maplibre-legend")) return 3;
  if (el.id === "size-legend" || el.querySelector("#size-legend")) return 4;
  return 1;
}
function orderLeft(left) {
  for (const child of left.children) {
    if (child.classList.contains("ml-astro-slot")) {
      child.style.display = "contents";
      for (const box of child.children) box.style.order = String(orderOf(box));
    } else {
      child.style.order = String(orderOf(child));
    }
  }
}

function pillifyPeriods(root) {
  const panel = root.querySelector(".ml-map-params");
  if (!panel || panel.querySelector(".period-pills")) return;
  const rows = [...panel.querySelectorAll("label.ml-map-params-row")].filter((row) => {
    const caption = row.querySelector(".ml-map-params-label");
    return caption && PERIOD_COLORS[caption.textContent.trim()] && row.querySelector("input[type=\"checkbox\"]");
  });
  if (!rows.length) return;
  const group = document.createElement("div");
  group.className = "period-pills";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Periods");
  rows[0].before(group);
  for (const row of rows) {
    const caption = row.querySelector(".ml-map-params-label");
    const swatch = document.createElement("span");
    swatch.className = "period-swatch";
    swatch.style.background = PERIOD_COLORS[caption.textContent.trim()];
    row.classList.add("period-pill");
    row.style.cssText = ""; // drop the library's block layout
    caption.style.cssText = "";
    row.prepend(swatch);
    group.appendChild(row);
  }
}

// Other checkbox controls (e.g. "Urbanization rate"): checkbox before the label on
// one line, like the layer checkboxes, instead of the label above it.
function inlineToggles(root) {
  const panel = root.querySelector(".ml-map-params");
  if (!panel) return;
  for (const row of panel.querySelectorAll("label.ml-map-params-row:not(.period-pill):not(.ml-map-params-layer)")) {
    const input = row.querySelector(":scope > input[type=\"checkbox\"]");
    const caption = row.querySelector(":scope > .ml-map-params-label");
    if (!input || !caption || row.dataset.inline) continue;
    row.dataset.inline = "1";
    row.style.cssText = "display:flex;gap:6px;align-items:center;margin:4px 0;";
    caption.style.cssText = "font-weight:600;";
    row.prepend(input);
  }
}

// The picked layer's settings (the side panel) float as a card beside the
// layer stack, as tall as their content. On phones the stack is a sheet
// opened by a "Layers" button and the settings move into it, under the cards.
const PHONE = "(max-width: 640px)";
function mergePanel(root) {
  const rail = root.querySelector(".layer-rail");
  const left = leftColumn(root);
  if (!rail || !left) return;
  if (!left.dataset.home) {
    left.dataset.home = "1";
    left._home = left.parentElement; // where the library put it
    const place = () => {
      const phone = window.matchMedia(PHONE).matches;
      if (phone && left.parentElement !== rail) rail.insertBefore(left, rail.querySelector(":scope > .side-panel-footer"));
      if (!phone && left.parentElement === rail) left._home.appendChild(left);
      left.classList.toggle("is-merged", phone);
      left.classList.toggle("is-floating", !phone);
      updateLayout(root, false);
    };
    window.matchMedia(PHONE).addEventListener("change", place);
    place();
  }
  // Phones: the layer panel is a closed sheet, so Home also sits on the map,
  // top left, where the other pages keep it (global.css shows it on phones).
  if (!root.querySelector(".map-home-phone")) {
    const ph = home();
    ph.classList.add("map-home-phone");
    root.prepend(ph);
  }
  if (!root.querySelector(".layers-toggle")) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "layers-toggle";
    btn.setAttribute("aria-controls", rail.id);
    const set = (open) => {
      rail.classList.toggle("is-sheet-open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Close" : "Layers";
    };
    set(false);
    btn.addEventListener("click", () => set(!rail.classList.contains("is-sheet-open")));
    root.appendChild(btn);
  }
}

// The left column as one continuous side panel (styled .side-panel in
// global.css), with a tab on its edge to hide and show it. The choice is
// remembered in this browser; the panel starts hidden, so the map has the
// screen and the questions at the bottom (explore.js) lead in.
const STORE_KEY = "mapSidePanelCollapsed";
function readCollapsed() {
  // Phones: the settings are part of the layer sheet, which has its own
  // button. Elsewhere they open with the first layer picked from the stack,
  // and stay as the reader leaves them.
  if (window.matchMedia(PHONE).matches) return false;
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved !== null) return saved === "1";
  } catch { /* storage unavailable */ }
  return true;
}
function sidePanel(root) {
  const left = leftColumn(root);
  if (!left || left.classList.contains("side-panel")) return;
  left.classList.add("side-panel");
  left.id = left.id || "map-side-panel";

  const tab = document.createElement("button");
  tab.type = "button";
  tab.className = "side-panel-tab";
  tab.setAttribute("aria-controls", left.id);
  left.parentElement.appendChild(tab);

  const set = (collapsed, animate = true) => {
    left.classList.toggle("is-collapsed", collapsed);
    // With the panel hidden, no layer card shows as selected (global.css).
    root.classList.toggle("side-hidden", collapsed);
    updateLayout(root, animate);
    tab.classList.toggle("is-collapsed", collapsed);
    tab.setAttribute("aria-expanded", String(!collapsed));
    tab.setAttribute("aria-label", collapsed ? "Show panel" : "Hide panel");
    tab.title = collapsed ? "Show panel" : "Hide panel";
    // The tab shows an arrow (global.css): pointing in when the panel is
    // open, out when it is hidden.
    left.inert = collapsed; // hidden panel is skipped by keyboard and screen readers
  };
  set(readCollapsed(), false);
  // Keep the map centred on the visible area when the window is resized.
  window.addEventListener("resize", () => updateLayout(root, false));
  const remember = (collapsed) => {
    try { localStorage.setItem(STORE_KEY, collapsed ? "1" : "0"); } catch { /* ignore */ }
  };
  tab.addEventListener("click", () => {
    const collapsed = !left.classList.contains("is-collapsed");
    set(collapsed);
    remember(collapsed);
  });
  // Clicking any layer card in the rail opens the panel if it was hidden.
  root.addEventListener("click", (event) => {
    if (!event.target.closest || !event.target.closest(".rail-card-main")) return;
    if (!left.classList.contains("is-collapsed")) return;
    set(false);
    remember(false);
  });
}

// Lay out the layer rail and side panel side by side (the panel starts where
// the rail ends, via --rail-x), then shift the map's centre into the part of
// the map they leave uncovered (and below the see-through site header), so
// the city stays in the middle of what you can see. MapLibre keeps this
// padding for later zooms and fly-tos too.
// The side panel tab sits about a fifth of the way down the side panel.
function placeTab(root) {
  const left = leftColumn(root);
  const tab = root.querySelector(".side-panel-tab");
  if (!left || !tab) return;
  const r = left.getBoundingClientRect();
  root.style.setProperty("--tab-top", `${Math.round(r.top - root.getBoundingClientRect().top + r.height * 0.21 - tab.offsetHeight / 2)}px`);
}
export function updateLayout(root, animate = true) {
  const map = root.getMap ? root.getMap() : null;
  const left = leftColumn(root);
  // Before the rail is built, its space is already reserved (global.css).
  const phone = window.matchMedia(PHONE).matches; // the rail is a sheet there
  const railX = phone ? 0 : root.querySelector(".layer-rail") ? railWidth(root)
    : parseFloat(getComputedStyle(root).getPropertyValue("--rail-x")) || 0;
  root.style.setProperty("--rail-x", `${railX}px`);
  placeTab(root);
  if (!map || !left) return null;
  const panelOpen = !left.classList.contains("is-collapsed") && !left.classList.contains("is-merged");
  const headerH = left.classList.contains("is-merged") || left.classList.contains("is-floating") ? 0 : left.offsetTop || 0; // the panel starts below the header
  // An open comuna panel sits beside the rail: keep the city clear of it too.
  const comuna = root.querySelector(".comuna-panel:not([hidden])");
  const covered = left.classList.contains("is-covered");
  const side = phone ? 0 : comuna ? comuna.offsetWidth : panelOpen && !covered ? left.offsetWidth + 12 : 0;
  // The questions (explore.js) sit at the foot of the map that is left.
  root.style.setProperty("--map-x", `${railX + side}px`);
  const lens = root.querySelector(".lens");
  const padding = { left: railX + side, top: headerH, right: 0, bottom: lens ? Math.round(lens.offsetHeight * 0.7) : 0 };
  // A flight brings its own padding: don't cut it short (comuna-zoom.js, explore.js).
  if (root.dataset.flying) return padding;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  map.easeTo({ padding, duration: animate && !reduce ? 250 : 0 });
  return padding;
}

// North arrow and scale bar (src/scripts/map-compass.js): the panel's other
// contents scroll behind them.
// Pinned to the bottom of the layer rail when there is one, else of the
// side panel.
function mapFooter(root) {
  const host = root.querySelector(".layer-rail") || leftColumn(root);
  const map = root.getMap ? root.getMap() : null;
  const existing = root.querySelector(".side-panel-footer");
  // Built before the rail existed: move it into the rail.
  if (existing) { if (host && existing.parentElement !== host) host.appendChild(existing); return; }
  if (!host || !map) return;

  const footer = document.createElement("div");
  footer.className = "side-panel-footer";
  footer.appendChild(buildCompass(map));
  host.appendChild(footer);
}

function apply(root) {
  buildLayerRail(root, () => updateLayout(root));
  sidePanel(root);
  mergePanel(root);
  buildSections(root);
  fillSections(root);
  showActiveSection(root);
  methodButton(root);
  placeTab(root);
  restoreView(root);
  comunaPanel(root);
  exclusiveViews(root);
  exclusiveHexLayers(root);
  mapFooter(root);
  moveParamsLeft(root);
  comunaToRail(root);
  pillifyPeriods(root);
  inlineToggles(root);
  const left = leftColumn(root);
  if (left) orderLeft(left);
  // Rail and side panel in place: the map can fade in.
  if (root.querySelector(".layer-rail") && root.querySelector(".side-panel")) markReady(root);
}

// Changes inside these redraw constantly (as the map moves) and never need
// the panels re-arranged, so they are ignored.
const IGNORE = "#size-legend, .map-compass, .rail-card, .lens, .map-read, .maplibregl-canvas-container, .maplibregl-popup";
const watched = new WeakSet();
function watch(root) {
  if (!root) return;
  if (watched.has(root)) { apply(root); return; } // e.g. the map just finished loading
  watched.add(root);
  apply(root);
  // Re-apply when the library adds or rebuilds a panel, at most once a frame.
  let queued = false;
  new MutationObserver((mutations) => {
    if (queued || mutations.every((m) => m.target.closest && m.target.closest(IGNORE))) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; apply(root); });
  }).observe(root, { childList: true, subtree: true });
  // The layer rail needs the map's layers: build it as soon as they exist.
  const map = root.getMap ? root.getMap() : null;
  if (map) {
    const ready = () => apply(root);
    if (map.isStyleLoaded && map.isStyleLoaded()) ready();
    map.once("load", ready);
    map.once("idle", () => { ready(); markReady(root); });
    if (map.loaded && map.loaded()) markReady(root);
  }
}

// Smooth load: the map and its panels stay hidden (src/styles/global.css)
// until the rail and side panels are built, so
// the library's own default panel and controls never flash on screen. Two
// frames' wait lets the new layout settle before the fade-in.
function markReady(root) {
  if (root.classList.contains("panels-ready")) return;
  if (!root.querySelector(".layer-rail")) return; // apply() calls again once it is built
  // Wait for the finished layout: settings sections, the settings card in
  // its place (floating, or in the sheet on phones) and the comuna picker.
  const left = leftColumn(root);
  if (!root.classList.contains("has-layer-rail") || !root.querySelector(".rail-comuna select")) return;
  if (!left || !left.querySelector(".panel-section") || !left.matches(".is-floating, .is-merged")) return;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("panels-ready")));
}

document.addEventListener("ml-map:load", (event) => watch(event.target));
document.querySelectorAll("ml-map").forEach((element) => watch(element));
