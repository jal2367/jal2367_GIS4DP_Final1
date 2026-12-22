// Risk page motion (src/pages/scrollytelling.mdx):
// - Layers cross-fade when a chapter changes, instead of switching at once.
//   The map has no 3D terrain here, so paint transitions really animate
//   (over terrain, MapLibre keeps draped layers as cached textures).
// - Long full-width chapters slide the map (and the margin column on it)
//   off to the right as they scroll in, and back as they leave; the title
//   slides off right as the column slides in (see scrollAway).
// - Side chapters scroll through a solid margin column on the left; their
//   text fades in and rises a little the first time it comes into view.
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
// - Opening: as the first side chapter comes up, the title slides off to
//   the right and fades, and the margin column slides in from the left.
// - Map screens: a chapter can open on a screen of map alone, written in
//   its description as <div class="map-screen"><p>caption</p></div>. It is
//   moved above the chapter title; while it shows the column slides out.
// - Long full-width chapters: the map, with the column on it, slides off to
//   the right as the page comes up, leaving the page on the sheet's colour,
//   and slides back in as it leaves.
// - The map sits centred in the space the column leaves open, moving with
//   the column as it comes and goes.
function placeMapScreens(story) {
  for (const ms of story.querySelectorAll(".chapter-description .map-screen")) {
    const content = ms.closest(".chapter-content");
    content.classList.add("has-map-screen");
    content.prepend(ms);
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
      nextPage: isPage(ch.nextElementSibling),
    };
  });
  // A screen on a page that follows another page rises with the map, so the
  // column is already out; after a side chapter it slides out as the screen
  // takes over; in a side chapter it comes back as the screen ends.
  const screens = [...story.querySelectorAll(".chapter-content > .map-screen")].map((el) => {
    const ch = el.closest(".scrolly-chapter");
    return { el, onPage: isPage(ch), afterPage: isPage(ch) && isPage(ch.previousElementSibling) };
  });
  const intro = story.querySelector('.scrolly-chapter[data-chapter-id="intro"] .chapter-content');
  const firstSide = story.querySelector(".scrolly-chapter.align-left .chapter-content");
  const legend = () => story.querySelector(":scope > .story-panel-foot");
  const mapBox = story.querySelector(":scope > .scrolly-map-container");
  const mapEl = mapBox?.querySelector("ml-map");
  const wide = window.matchMedia("(min-width: 641px)");
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const shape = (t) => (reduced() ? (t > 0.5 ? 1 : 0) : ease(t));
  let queued = false;
  const update = () => {
    queued = false;
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    // Opening: column in, title out.
    const colIn = firstSide ? shape(clamp((vh * 1.3 - firstSide.getBoundingClientRect().top) / (vh * 0.5))) : 1;
    if (intro) {
      // The title holds its place on screen (the scroll is cancelled out)
      // and only drifts right as it fades.
      const held = colIn < 1;
      intro.style.transform = colIn ? `translate3d(${(colIn * vw * 0.3).toFixed(1)}px, ${held ? Math.max(0, scrollY).toFixed(1) : 0}px, 0)` : "";
      intro.style.opacity = colIn ? String(1 - colIn) : "";
      intro.style.visibility = held ? "" : "hidden";
    }
    // Pages. A page after a side chapter slides the map off to the right
    // (p). A page that opens on a map screen moves the map vertically (dy):
    // up with the screen's top edge after another page, pushed up by the
    // text below the screen, back up from below as the text ends. Every
    // move is tied to the text, never to the page's empty margins, so no
    // screen is left blank: the map starts to go as the title comes up and
    // starts to return as the last line leaves. A later page in view
    // overrides an earlier one, so two pages hand over without a jump.
    let p = 0;
    let dy = null;
    for (const pg of pages) {
      const r = pg.el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh * 1.5) continue; // the slide starts before the page arrives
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
        const t = (pg.title || pg.el).getBoundingClientRect().top;
        // Nearly gone by the time the title is on screen, so the text
        // never runs over the moving map.
        const inP = pg.prevPage ? 1 : clamp((vh * 1.35 - t) / (vh * 0.5));
        const outP = pg.nextPage ? 1 : clamp(end / (vh * 0.5));
        p = Math.max(p, Math.min(inP, outP));
      }
    }
    if (dy !== null) p = 0;
    p = shape(p);
    dy = dy || 0;
    // Map screens: the column slides out.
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
    const out = Math.max(shape(h), 1 - colIn); // 0: column in, 1: column out
    story.style.setProperty("--hide", out.toFixed(4));
    // Side-chapter text rides with the column: out with it to the left, and
    // off to the right with the map on long pages.
    const colW = parseFloat(getComputedStyle(story).getPropertyValue("--col-w")) || 0;
    story.style.setProperty("--col-x", wide.matches ? `${(p * vw - out * (colW + 2)).toFixed(1)}px` : "0px");
    const t = p || dy ? `translate3d(${(p * vw).toFixed(1)}px, ${dy.toFixed(1)}px, 0)` : "";
    if (mapBox) { mapBox.style.transform = t; mapBox.style.visibility = p >= 1 || Math.abs(dy) >= vh ? "hidden" : ""; }
    const lg = legend();
    if (lg) lg.style.transform = t;
    if (mapEl) {
      const shift = wide.matches ? (1 - out) * colW / 2 : 0;
      mapEl.style.transform = shift ? `translate3d(${shift.toFixed(1)}px, 0, 0)` : "";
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

// The margin column: a solid strip on the left that the side chapters
// scroll through. It lives in the map layer, so the long solid pages push it
// away with the map; it stays hidden on the opening screen.
function marginColumn(story) {
  const box = story.querySelector(":scope > .scrolly-map-container");
  if (!box || box.querySelector(".story-column")) return;
  const col = document.createElement("div");
  col.className = "story-column";
  col.setAttribute("aria-hidden", "true");
  box.appendChild(col);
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
    for (const el of story.querySelectorAll(".chapter-content > .map-screen")) {
      const r = el.getBoundingClientRect();
      // A screen rising after a page flies the camera as it comes up.
      const ch = el.closest(".scrolly-chapter");
      const prev = ch?.previousElementSibling;
      const rising = ch?.classList.contains("align-full") && prev?.classList.contains("align-full") && prev.dataset.chapterId !== "intro";
      if (r.top <= vh * (rising ? 0.9 : 0.6) && r.bottom > vh * 0.4) return el.closest(".scrolly-chapter")?.dataset.chapterId ?? own();
    }
    return own();
  };
}

// Period chapters lead with their finding: the "Risk today" line moves up
// under the kicker, and the history paragraphs fold behind "The history".
// The historic plans stay open below.
function periodLayout(story) {
  for (const desc of story.querySelectorAll('.scrolly-chapter[data-chapter-id^="period-"] .chapter-description')) {
    if (desc.querySelector(".story-history")) continue;
    const kicker = desc.querySelector(".story-kicker");
    const risk = desc.querySelector(".story-risk");
    if (!kicker || !risk) continue;
    kicker.after(risk);
    const paras = [...desc.children].filter((el) => el.tagName === "P" && !el.className);
    if (!paras.length) continue;
    const box = document.createElement("details");
    box.className = "story-history";
    box.innerHTML = '<summary>The history</summary>';
    if (desc.closest('[data-chapter-id="period-1"]')) box.open = true; // the first period sets up the story
    risk.after(box);
    box.append(...paras);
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

// Changes to the chapters' layout (map screens moved up, period history
// folded, plans made clickable) happen as soon as the chapters exist, before
// the map loads, so the page never jumps under the reader.
function prepare(story) {
  if (story.dataset.prepared || !story.querySelector(".scrolly-chapter .chapter-description")) return !!story.dataset.prepared;
  story.dataset.prepared = "1";
  placeMapScreens(story);
  periodLayout(story);
  lightbox(story);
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
