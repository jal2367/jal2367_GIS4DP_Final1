// The panels around Explore's map:
//   1. the list of layers on the far left (layer-rail.js), with the way home
//      and the list of comunas on top;
//   2. the settings of the layer picked, beside it: the library's own controls
//      (periods, views) moved here from their corner, and a switch for each
//      part of a layer;
//   3. the panel of a comuna (comuna-panel.js).
// It also tells the map how much of it they cover (explore-view.js). The
// library builds its panel itself, so this watches the map and re-applies
// whenever a panel appears or is rebuilt.

import { NAMES } from "../data/layers.js";
import { PERIODS as GROWTH } from "../data/palette.js";
import { buildComunaPanel, pickComuna } from "./comuna-panel.js";
import { icon } from "./chart-kit.js";
import { settle } from "./explore-view.js";
import { buildCompass } from "./map-compass.js";
import { buildLayerRail, railGroups, railPills, railWidth } from "./layer-rail.js";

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
//   Base map: a pill per base layer (comunas, satellite, terrain).
const SECTIONS = [
  { key: "social", title: NAMES.people },
  { key: "hash", title: NAMES.points },
  { key: "growth", title: "Growth periods" },
  { key: "hydro", title: "Hydrography" },
  { key: "base", title: "Base map", pills: true },
];
// Methodology page and the anchor of each section's group on it.
const METHOD_URL = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/methodology`;
const METHOD_ANCHOR = { growth: "urbanization", hydro: "hydrography", hash: "puntos-criticos", base: "base-map", social: "households" };
function sectionBody(left, key) {
  return left.querySelector(`.panel-section[data-section="${key}"] > .panel-section-body`);
}
function buildSections(root) {
  const left = leftColumn(root);
  if (!left || left.querySelector(".panel-section") || !railGroups(root).length) return;
  for (const { key, title, pills } of SECTIONS) {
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
  pickComuna(root, "");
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

// Households and Urbanization are both full hexagon layers, one
// over the other, so only one shows at a time: switching one on switches the
// other off (from the rail, the side panel or the comuna panel).
function exclusiveHexLayers(root) {
  if (root.dataset.hexExclusiveWired) return;
  root.dataset.hexExclusiveWired = "1";
  let was = null;
  root.addEventListener("rail-change", () => {
    const groups = [NAMES.people, NAMES.city].map((n) => railGroups(root).find((g) => g.label === n));
    if (groups.some((g) => !g)) return;
    const now = groups.map((g) => !!g.isOn());
    const prev = was || [false, true]; // as the page opens: the city on
    was = now;
    // The one that has just come on wins.
    const turnedOn = now.findIndex((on, i) => on && !prev[i]);
    if (turnedOn < 0) return;
    const other = groups[1 - turnedOn];
    if (other.isOn()) { was[1 - turnedOn] = false; other.setOn(false); }
  });
}

// The way home and the list of comunas: at the top of the layer rail, or on
// phones, where that is a sheet, across the top of the map, with the button
// that opens the sheet. (The library builds the list in its own panel; it
// keeps working from here.)
function comunaBar(root) {
  const rail = root.querySelector(".layer-rail");
  if (!rail) return;
  let bar = root.querySelector(".rail-comuna");
  const list = root.querySelector(".ml-map-params select");
  if (list) {
    bar?.remove();
    bar = document.createElement("div");
    bar.className = "rail-comuna";
    bar.append(home(), list.closest(".ml-map-params-row") || list, toNumbers(root), sheetButton(rail));
  }
  if (!bar) return;
  const phone = window.matchMedia(PHONE).matches;
  if (phone && bar.parentElement !== root) root.prepend(bar);
  if (!phone && bar.parentElement !== rail) rail.insertBefore(bar, rail.querySelector(".layer-rail-list"));
}
// Back to the main page, at the cards this page was opened from.
function home() {
  const a = document.createElement("a");
  a.className = "rail-home";
  a.href = `${import.meta.env.BASE_URL}#research`;
  a.title = "Back to the main page";
  a.setAttribute("aria-label", "Home: back to the main page");
  a.append(icon("M19 12H5M12 19l-7-7 7-7", 18));
  return a;
}
// For the keyboard: from the list straight to the panel of the comuna picked,
// past the layers in between. Shows only when it has the focus (explore.css).
function toNumbers(root) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "rail-skip";
  b.textContent = "To its numbers";
  b.addEventListener("click", () => root.querySelector(".comuna-panel h2")?.focus());
  return b;
}
// Phones: opens the layers and their settings, a sheet from the foot.
function sheetButton(rail) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "layers-toggle";
  b.setAttribute("aria-controls", rail.id);
  const set = (open) => {
    rail.classList.toggle("is-sheet-open", open);
    b.setAttribute("aria-expanded", String(open));
    b.textContent = open ? "Close" : "Layers";
  };
  set(false);
  b.addEventListener("click", () => set(!rail.classList.contains("is-sheet-open")));
  return b;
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
      comunaBar(root);
      updateLayout(root, false);
    };
    window.matchMedia(PHONE).addEventListener("change", place);
    place();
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

// How much of the map the panels hide at each side, for whatever is framed to
// stay clear of them (explore-view.js), and where the questions go: in the
// middle of what is left open.
export function updateLayout(root, animate = true) {
  const map = root.getMap ? root.getMap() : null, left = leftColumn(root);
  const phone = window.matchMedia(PHONE).matches; // the rail is a sheet there
  // Before the rail is built, its space is already reserved (global.css).
  const railX = phone ? 0 : root.querySelector(".layer-rail") ? railWidth(root)
    : parseFloat(getComputedStyle(root).getPropertyValue("--rail-x")) || 0;
  root.style.setProperty("--rail-x", `${railX}px`);
  if (!map || !left || !map.getLayer("comunas-fill")) return;
  const comuna = root.querySelector(".comuna-panel:not([hidden], .is-leaving)");
  const settings = !["is-collapsed", "is-merged", "is-covered"].some((c) => left.classList.contains(c));
  const side = phone ? 0 : comuna ? comuna.offsetWidth + 8 : settings ? left.offsetWidth + 8 : 0;
  root.style.setProperty("--map-x", `${railX + side}px`);
  const lens = root.querySelector(".lens");
  const foot = phone && comuna ? comuna.offsetHeight : lens?.offsetParent ? root.clientHeight - lens.offsetTop : 0;
  settle(root, { left: railX + side, top: phone ? 52 : 0, right: 0, bottom: foot }, animate);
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
  buildComunaPanel(root, updateLayout);
  exclusiveViews(root);
  exclusiveHexLayers(root);
  mapFooter(root);
  moveParamsLeft(root);
  comunaBar(root);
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
