// Risk page motion (src/pages/scrollytelling.mdx):
// - Layers cross-fade when a chapter changes, instead of switching at once.
//   The map has no 3D terrain here, so paint transitions really animate
//   (over terrain, MapLibre keeps draped layers as cached textures).
// - Long full-width pages move the map out of the way and back as they
//   scroll (see scrollAway).
// - Side chapters are solid cards floating over the map on the left; they
//   fade in and rise a little the first time they come into view.
// - A thin progress line in the rail fills as the story is read.
// All of it stands still under prefers-reduced-motion.

const FADE = 600; // ms
const OPACITY = {
  fill: ["fill-opacity"], line: ["line-opacity"], circle: ["circle-opacity", "circle-stroke-opacity"],
  symbol: ["text-opacity", "icon-opacity"], heatmap: ["heatmap-opacity"], raster: ["raster-opacity"],
  "fill-extrusion": ["fill-extrusion-opacity"],
};
// Layers whose opacity other scripts drive (story-growth.js, story-shift.js).
const SKIP = /^story-(growth|colector|pc-density|\d)/;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function crossFade(map) {
  if (map._storyFade) return;
  map._storyFade = true;
  const set = map.setLayoutProperty.bind(map);
  const pending = new Map(); // id -> timer of a fade-out in progress
  map.setLayoutProperty = (id, prop, value, options) => {
    const layer = prop === "visibility" && !SKIP.test(id) && !reduced() ? map.getLayer(id) : null;
    const props = layer && OPACITY[layer.type];
    if (!props) return set(id, prop, value, options);
    const was = map.getLayoutProperty(id, "visibility") !== "none";
    const show = value !== "none";
    clearTimeout(pending.get(id));
    if (show && pending.has(id)) {
      // Shown again mid fade-out: fade back up.
      pending.delete(id);
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, layer._full?.[p]); }
      return;
    }
    if (show === was) return set(id, prop, value, options);
    layer._full ||= Object.fromEntries(props.map((p) => [p, map.getPaintProperty(id, p)]));
    if (show) {
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: 0, delay: 0 }); map.setPaintProperty(id, p, 0); }
      set(id, prop, value, options);
      requestAnimationFrame(() => {
        for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, layer._full[p]); }
      });
    } else {
      for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: FADE, delay: 0 }); map.setPaintProperty(id, p, 0); }
      pending.set(id, setTimeout(() => {
        pending.delete(id);
        set(id, prop, value, options);
        for (const p of props) { map.setPaintProperty(id, `${p}-transition`, { duration: 0, delay: 0 }); map.setPaintProperty(id, p, layer._full[p]); }
      }, FADE));
    }
  };
}

// Scroll-linked moves, so the map always answers the text:
// - Map screens: a chapter can open on a screen of map alone, written in
//   its description as <div class="map-screen"><p>caption</p></div>. It is
//   moved above the chapter text; while it shows the map is centred on the
//   whole window.
// - Long full-width pages: after a side chapter the map slides off to the
//   right; between pages, and around map screens, it moves up and down
//   with the scroll.
// - Beside the cards the map sits centred in the space right of them.
function placeMapScreens(story) {
  for (const ms of story.querySelectorAll(".chapter-description .map-screen")) {
    const content = ms.closest(".chapter-content");
    // On a page the screen opens the page; beside a side chapter it stands
    // before the floating card, so the map shows clear.
    if (content.closest(".scrolly-chapter.align-full")) { content.classList.add("has-map-screen"); content.prepend(ms); }
    else content.before(ms);
  }
}

function scrollAway(story) {
  const isPage = (ch) => !!ch && ch.classList.contains("align-full") && ch.dataset.chapterId !== "intro";
  // Each long page knows its neighbours: page to page, the map stays away
  // or moves vertically; side chapter to page, it slides sideways.
  const pages = [...story.querySelectorAll('.scrolly-chapter.align-full:not([data-chapter-id="intro"])')].map((ch) => {
    const el = ch.querySelector(".chapter-content");
    return {
      el,
      screen: el.querySelector(":scope > .map-screen"),
      title: el.querySelector(".chapter-title"),
      body: el.querySelector(".chapter-description"),
      prevPage: isPage(ch.previousElementSibling),
      // The last page counts as followed by a page: the map stays away.
      // (the credits footer that follows the last chapter is not a chapter).
      nextPage: !ch.nextElementSibling?.classList.contains("scrolly-chapter") || isPage(ch.nextElementSibling),
    };
  });
  // A screen on a page that follows another page rises with the map, so the
  // column is already out; after a side chapter it slides out as the screen
  // takes over; in a side chapter it comes back as the screen ends.
  const screens = [...story.querySelectorAll(".scrolly-chapter .map-screen")].map((el) => {
    const ch = el.closest(".scrolly-chapter");
    return { el, onPage: isPage(ch), afterPage: isPage(ch) && isPage(ch.previousElementSibling) };
  });
  const firstSide = story.querySelector(".scrolly-chapter.align-left .chapter-content");
  const legend = () => story.querySelector(":scope > .story-panel-foot");
  const mapBox = story.querySelector(":scope > .scrolly-map-container");
  const mapEl = mapBox?.querySelector("ml-map");
  const wide = window.matchMedia("(min-width: 641px)");
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const shape = (t) => (reduced() ? (t > 0.5 ? 1 : 0) : ease(t));
  let queued = false;
  // Read once (and on resize), not every frame: a style read after the
  // writes below would force a recalculation per scroll frame.
  let colW = parseFloat(getComputedStyle(story).getPropertyValue("--col-w")) || 0;
  addEventListener("resize", () => { colW = parseFloat(getComputedStyle(story).getPropertyValue("--col-w")) || 0; });
  const update = () => {
    queued = false;
    const vh = window.innerHeight;
    // Opening: the map recentres beside the cards as the first one comes up.
    const colIn = firstSide ? shape(clamp((vh * 1.3 - firstSide.getBoundingClientRect().top) / (vh * 0.5))) : 1;
    // Pages move the map vertically only (dy), never sideways: pushed up
    // by the page's top edge (or by the text below its map screen), up
    // with a screen's top edge after another page, back up from below as
    // the text ends; after the last page it stays away. Every
    // move is tied to the text, never to the page's empty margins, so no
    // screen is left blank: the map starts to go as the title comes up and
    // starts to return as the last line leaves. A later page in view
    // overrides an earlier one, so two pages hand over without a jump.
    let dy = null;
    for (const pg of pages) {
      const r = pg.el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh * 1.5) continue;
      const end = (pg.body || pg.el).getBoundingClientRect().bottom;
      if (pg.screen) {
        const s = pg.screen.getBoundingClientRect();
        let o;
        if (s.top > 0) {
          // Before the screen: after a page the map rises with the screen's
          // top edge; after a side chapter it is already there.
          if (!pg.prevPage) continue;
          o = s.top;
        } else if (s.bottom > vh) o = 0; // the full map, held
        else if (s.bottom > 0) o = s.bottom - vh; // pushed up by the page
        else if (end < vh && !pg.nextPage) o = Math.max(0, end); // back from below as the text ends
        else o = -vh; // away while the page is read
        dy = o;
      } else {
        // Vertical only: the page's top edge (a little above its title)
        // pushes the map up; as the text ends the map comes back up from
        // below, behind the last line.
        const t = (pg.title || pg.el).getBoundingClientRect().top - vh * 0.1;
        let o;
        if (pg.prevPage || t <= 0) o = -vh;
        else o = Math.max(-vh, Math.min(0, t - vh));
        if (end < vh && !pg.nextPage) o = Math.max(0, end);
        dy = o;
      }
    }
    dy = dy || 0;
    // Map screens: the map is centred on the whole window while they show.
    let h = 0;
    for (const { el, onPage, afterPage } of screens) {
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh) continue;
      if (afterPage) { h = 1; continue; }
      // Out only once the previous chapter's text has left the top of the
      // screen; back just before the next title comes up from the bottom.
      const enter = clamp((vh * 0.25 - r.top) / (vh * 0.4));
      h = Math.max(h, onPage ? enter : Math.min(enter, clamp((r.bottom - vh * 0.6) / (vh * 0.4))));
    }
    const out = Math.max(shape(h), 1 - colIn); // 0: map centred right of the cards, 1: on the window
    story.style.setProperty("--hide", out.toFixed(4));
    const t = dy ? `translate3d(0, ${dy.toFixed(1)}px, 0)` : "";
    if (mapBox) { mapBox.style.transform = t; mapBox.style.visibility = Math.abs(dy) >= vh ? "hidden" : ""; }
    const lg = legend();
    if (lg) lg.style.transform = t;
    if (mapEl) {
      // The map is drawn --col-w wider than the window, out to the left
      // (CSS), so moving it right never opens a gap: by colW/2 it is centred
      // on the window, by colW in the space right of the cards. The
      // attribution is moved back by the same amount (--map-x).
      const shift = wide.matches ? colW / 2 + (1 - out) * colW / 2 : 0;
      mapEl.style.transform = shift ? `translate3d(${shift.toFixed(1)}px, 0, 0)` : "";
      story.style.setProperty("--map-x", `${shift.toFixed(1)}px`);
    }
    const bar = story.querySelector(".story-progress-fill");
    if (bar) {
      const max = document.documentElement.scrollHeight - vh;
      story.style.setProperty("--read", (max > 0 ? Math.min(1, scrollY / max) : 0).toFixed(4));
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  // Charts, plans and folded histories change the page's height without a
  // scroll: place the map again then too, so it never shows behind a page.
  const chapters = story.querySelector(".scrolly-chapters");
  if (chapters && "ResizeObserver" in window) new ResizeObserver(queue).observe(chapters);
  update();
}

function reveal(story) {
  const cards = story.querySelectorAll(".scrolly-chapter .chapter-content");
  if (reduced() || !("IntersectionObserver" in window)) { cards.forEach((c) => c.classList.add("is-seen")); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-seen"); io.unobserve(e.target); }
  }, { threshold: 0.12 });
  cards.forEach((c) => io.observe(c));
}

function progressLine(story) {
  const panel = story.querySelector(".story-panel");
  if (!panel || panel.querySelector(".story-progress-line")) return !!panel;
  const line = document.createElement("div");
  line.className = "story-progress-line";
  line.setAttribute("aria-hidden", "true");
  line.innerHTML = '<span class="story-progress-fill"></span>';
  panel.appendChild(line);
  return true;
}

// Marks the opening screen (.on-intro), for styles that wait for the story.
function marginColumn(story) {
  if (story.dataset.introSync) return;
  story.dataset.introSync = "1";
  const sync = (id) => story.classList.toggle("on-intro", id === "intro");
  sync(story.querySelector(".scrolly-chapter.is-active")?.dataset.chapterId || "intro");
  story.addEventListener("ml-scrollytelling:chapter", (e) => sync(e.detail?.chapterId));
}

// Historic plans open full screen on click (Esc, a click or the button
// closes them), large enough to read their street names.
function lightbox(story) {
  if (story.querySelector(".story-lightbox")) return;
  const dlg = document.createElement("dialog");
  dlg.className = "story-lightbox";
  dlg.innerHTML = '<button type="button" class="story-lightbox-close" aria-label="Close">×</button><figure><img alt=""><figcaption></figcaption></figure>';
  story.appendChild(dlg);
  const img = dlg.querySelector("img");
  const cap = dlg.querySelector("figcaption");
  dlg.addEventListener("click", () => dlg.close());
  for (const fig of story.querySelectorAll(".story-map")) {
    const src = fig.querySelector("img");
    if (!src) continue;
    src.tabIndex = 0;
    src.setAttribute("role", "button");
    src.setAttribute("aria-label", `Enlarge: ${src.alt}`);
    const open = () => {
      img.src = src.currentSrc || src.src;
      img.alt = src.alt;
      cap.textContent = fig.querySelector("figcaption")?.textContent || "";
      dlg.showModal();
    };
    src.addEventListener("click", open);
    src.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  }
}

// Chapter state for CSS: the size legend shows only while hexagons are on
// the map (.no-hex), and period chapters colour the column's edge
// (--period-color, the period's colour on the map).
const PERIOD_COLORS = { "period-1": "#9b00e8", "period-2": "#ff00ff", "period-3": "#ff4d94", "period-4": "#ffa31a", "period-5": "#ffff00" }; // the hexagons' colours
const HEX = /^story-(growth|\d{4}-\d{4})$/;
function chapterState(story, map) {
  const sync = (id) => {
    if (PERIOD_COLORS[id]) story.style.setProperty("--period-color", PERIOD_COLORS[id]);
    else story.style.removeProperty("--period-color");
    story.classList.toggle("is-period", !!PERIOD_COLORS[id]);
    clearTimeout(story._hexTimer);
    story._hexTimer = setTimeout(() => {
      const on = map.getStyle().layers.some((l) => HEX.test(l.id) && map.getLayoutProperty(l.id, "visibility") !== "none");
      story.classList.toggle("no-hex", !on && id !== "intro");
    }, FADE + 100);
  };
  story.addEventListener("ml-scrollytelling:chapter", (e) => sync(e.detail?.chapterId));
  sync(story.querySelector(".scrolly-chapter.is-active")?.dataset.chapterId || "intro");
}

// The story makes active the chapter whose card centre is nearest the middle
// of the screen. A map screen makes its card very tall, so its chapter would
// switch late and the screen would show the previous chapter's map. A
// chapter with a map screen becomes active as soon as the screen fills the
// middle of the view.
function earlyMapScreens(story) {
  if (typeof story.chapterInView !== "function" || story._early) return;
  story._early = true;
  const own = story.chapterInView.bind(story);
  story.chapterInView = () => {
    const vh = window.innerHeight;
    for (const el of story.querySelectorAll(".scrolly-chapter .map-screen")) {
      const r = el.getBoundingClientRect();
      // A screen rising after a page flies the camera as it comes up.
      const ch = el.closest(".scrolly-chapter");
      const prev = ch?.previousElementSibling;
      const rising = ch?.classList.contains("align-full") && prev?.classList.contains("align-full") && prev.dataset.chapterId !== "intro";
      if (r.top <= vh * (rising ? 0.9 : 0.6) && r.bottom > vh * 0.4) return el.closest(".scrolly-chapter")?.dataset.chapterId ?? own();
    }
    // A side chapter right after a page takes over as the page's text ends
    // and the map comes up from below, so the camera flies while the map
    // rises instead of after it is already in view with the page's layers.
    for (const ch of story.querySelectorAll(".scrolly-chapter.align-left")) {
      const prev = ch.previousElementSibling;
      if (!prev?.classList.contains("align-full") || prev.dataset.chapterId === "intro") continue;
      const top = ch.getBoundingClientRect().top;
      if (top <= vh * 1.1 && top > -vh * 0.5) return ch.dataset.chapterId;
    }
    return own();
  };
}

// Phones: the wide bar charts scroll sideways inside a frame of their own,
// with a fade at the edge that still has more to show; the caption under
// them stays put at the column's width.
function chartScrollers(story) {
  for (const fig of story.querySelectorAll(".story-riskchart")) {
    const svg = fig.querySelector(":scope > svg");
    if (!svg) continue;
    const box = document.createElement("div");
    box.className = "rc-scroll";
    svg.before(box);
    box.appendChild(svg);
    phoneLegend(svg, box);
    const edge = () => {
      box.classList.toggle("is-start", box.scrollLeft <= 2);
      box.classList.toggle("is-end", box.scrollLeft + box.clientWidth >= box.scrollWidth - 2);
    };
    box.addEventListener("scroll", edge, { passive: true });
    window.addEventListener("resize", edge);
    edge();
  }
}

// Phones: a chart's key (its 11-unit swatches, each followed by its label)
// becomes a row of text above the scrolling frame, so every series shows
// without scrolling; the chart then starts just above its highest grid
// line, label or bar instead of keeping an empty band where the key was.
// Wider screens keep the key inside the chart, as drawn.
const PHONE = window.matchMedia("(max-width: 640px)");
function phoneLegend(svg, box) {
  const keys = [...svg.querySelectorAll(':scope > rect[width="11"][height="11"]')];
  if (!keys.length) return;
  const legend = document.createElement("div");
  legend.className = "rc-legend";
  legend.setAttribute("aria-hidden", "true"); // the chart's own label describes it
  for (const rect of keys) {
    const label = rect.nextElementSibling;
    const named = label && label.tagName.toLowerCase() === "text";
    rect.classList.add("rc-key");
    if (named) label.classList.add("rc-key");
    const item = document.createElement("span");
    const swatch = document.createElement("i");
    swatch.style.background = rect.getAttribute("fill") || "currentColor";
    item.append(swatch, named ? label.textContent : "");
    legend.append(item);
  }
  box.before(legend);
  const vb = svg.viewBox.baseVal;
  if (!vb || !vb.width) return;
  let top = Infinity;
  for (const el of svg.children) {
    if (el.classList.contains("rc-key") || el.hasAttribute("transform")) continue;
    const at = (name) => parseFloat(el.getAttribute(name) || "");
    const tag = el.tagName.toLowerCase();
    const y = tag === "rect" ? at("y")
      : tag === "line" ? Math.min(at("y1"), at("y2"))
      : tag === "circle" ? at("cy") - at("r")
      : tag === "text" ? at("y") - 10 // baseline, less the labels' cap height
      : NaN;
    if (Number.isFinite(y)) top = Math.min(top, y);
  }
  const y0 = top - 12;
  if (!Number.isFinite(y0) || y0 <= vb.y) return;
  const full = `${vb.x} ${vb.y} ${vb.width} ${vb.height}`;
  const cropped = `${vb.x} ${y0} ${vb.width} ${vb.height - (y0 - vb.y)}`;
  const fit = () => svg.setAttribute("viewBox", PHONE.matches ? cropped : full);
  PHONE.addEventListener("change", fit);
  fit();
}

// Period chapters lead with their finding: the "Risk today" line moves up
// under the kicker; the history follows in full, then the historic plans.
function periodLayout(story) {
  for (const desc of story.querySelectorAll('.scrolly-chapter[data-chapter-id^="period-"] .chapter-description')) {
    const kicker = desc.querySelector(".story-kicker");
    const risk = desc.querySelector(".story-risk");
    if (kicker && risk && kicker.nextElementSibling !== risk) kicker.after(risk);
  }
}

function wire(story) {
  const map = story.querySelector("ml-map")?.getMap?.();
  if (!map || story.dataset.motion) return;
  story.dataset.motion = "1";
  map.setTerrain(null); // flat (relief stays as hillshade): fades and moves stay smooth
  if (map.getLayer("satellite")) map.setLayoutProperty("satellite", "visibility", "visible"); // the dark satellite image under the relief (off by default on Explore)
  crossFade(map);
  marginColumn(story);
  reveal(story);
  prepare(story);
  chapterState(story, map);
  earlyMapScreens(story);
  const tryLine = () => (progressLine(story) ? scrollAway(story) : setTimeout(tryLine, 200));
  tryLine();
}

// Changes to the chapters' layout (map screens moved up, period finding
// first, plans made clickable) happen as soon as the chapters exist, before
// the map loads, so the page never jumps under the reader.
function prepare(story) {
  if (story.dataset.prepared || !story.querySelector(".scrolly-chapter .chapter-description")) return !!story.dataset.prepared;
  story.dataset.prepared = "1";
  placeMapScreens(story);
  periodLayout(story);
  lightbox(story);
  chartScrollers(story);
  return true;
}
function watchChapters(story) {
  if (prepare(story)) return;
  const obs = new MutationObserver(() => { if (prepare(story)) obs.disconnect(); });
  obs.observe(story, { childList: true, subtree: true });
}

document.querySelectorAll("ml-scrollytelling").forEach(watchChapters);
document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(wire));
document.querySelectorAll("ml-scrollytelling").forEach(wire);
