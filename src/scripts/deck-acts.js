// Each research card (src/pages/index.astro) acts out what its map shows:
//   growth  Risk: the city fills in from 1541 to 2024, hexagon by hexagon
//   drains  the storm collectors, comuna by comuna, densest network first
//   people  the households, fifth by fifth, poorest first
//   storms  2026: each storm's water runs from the Andes down to the coast
// A card plays when it comes to the front, and again when the pointer rests on
// it, while its pill says where it is. Apart from the growth, an act only
// uncovers the card's own still picture (public/img/preview/, drawn by
// tools/capture-previews.mjs), so it ends on what was there. With reduced
// motion the still pictures stay.
import { periodOf, STORM } from "../data/palette.js";
import { CARD } from "../data/stack.js";
import { reduced } from "./chart-kit.js";

const W = CARD.w, H = 1050, TURN = (CARD.turn * Math.PI) / 180;
const GROUND = 0.12; // how faint the part still to come is drawn
const between = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

/** Longitude and latitude to the card pictures' pixels. */
const onCard = (lon, lat) => {
  const x = (lon + 180) / 360, r = (lat * Math.PI) / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
  return [CARD.x + CARD.scale * (x * Math.cos(TURN) - y * Math.sin(TURN)), CARD.y + CARD.scale * (x * Math.sin(TURN) + y * Math.cos(TURN))];
};

const files = {};
const json = (url) => (files[url] ??= fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url)))));

/** The hexagons of the title screen, on the card, from the oldest one out. */
async function city(url) {
  const { radius, hexes } = await json(url);
  const cells = hexes.map(([lon, lat, first, mean, , fifth]) => {
    const [x, y] = onCard(lon, lat);
    return { x, y, first, fifth, color: periodOf(mean).color };
  });
  const heart = cells.reduce((a, b) => (b.first < a.first ? b : a));
  for (const c of cells) c.far = Math.hypot(c.x - heart.x, c.y - heart.y);
  const corners = (k) => [0, 1, 2, 3, 4, 5].map((i) => { const a = TURN + (Math.PI / 3) * i, r = (radius / 360) * CARD.scale * k; return [r * Math.cos(a), r * Math.sin(a)]; });
  const trace = (list, k = 0.92) => {
    const path = new Path2D(), shape = corners(k);
    for (const c of list) { shape.forEach(([dx, dy], i) => path[i ? "lineTo" : "moveTo"](c.x + dx, c.y + dy)); path.closePath(); }
    return path;
  };
  return { cells, trace };
}

const sheet = () => Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d");
/** Draws the still picture where the mask is, over a faint whole of itself. */
function masked(ctx, still) {
  const mask = sheet(), lit = sheet();
  mask.fillStyle = mask.strokeStyle = "#fff";
  return { mask, uncover(t) {
    lit.globalCompositeOperation = "copy";
    lit.drawImage(still, 0, 0, W, H);
    lit.globalCompositeOperation = "destination-in";
    lit.drawImage(mask.canvas, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = GROUND * (1 - t ** 6);
    ctx.drawImage(still, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.drawImage(lit.canvas, 0, 0);
  } };
}

// An act gives how long it lasts and draws itself at t (0 to 1), returning the
// pill's words, and their dot's colour if it changes.
const ACTS = {
  async growth({ ctx, from }) {
    const { cells, trace } = await city(from);
    cells.sort((a, b) => a.first - b.first || a.far - b.far);
    // Each mapped date gets half its time for being a date and half for how
    // much it built, so the small old city is seen too.
    const dates = [];
    cells.forEach((c, i) => { if (dates.at(-1)?.year !== c.first) dates.push({ year: c.first, from: i }); });
    let at = 0, done = 0;
    dates.forEach((d, i) => {
      d.to = dates[i + 1]?.from ?? cells.length;
      d.t0 = at;
      d.t1 = at += 0.5 / dates.length + (0.5 * (d.to - d.from)) / cells.length;
    });
    const draw = (list) => { for (const color of new Set(list.map((c) => c.color))) { ctx.fillStyle = color; ctx.fill(trace(list.filter((c) => c.color === color))); } };
    return {
      lasts: 3400,
      start() { done = 0; ctx.clearRect(0, 0, W, H); ctx.globalAlpha = 0.07; draw(cells); ctx.globalAlpha = 1; },
      draw(t) {
        const i = t < 1 ? Math.max(0, dates.findIndex((d) => t <= d.t1)) : dates.length - 1;
        const d = dates[i], part = between(t, d.t0, d.t1), upTo = t < 1 ? Math.round(d.from + (d.to - d.from) * part) : cells.length;
        if (upTo > done) { draw(cells.slice(done, upTo)); done = upTo; }
        const before = dates[i - 1]?.year ?? d.year, year = Math.round(before + (d.year - before) * part);
        return [String(year), periodOf(year).color];
      },
    };
  },

  async drains({ ctx, still, from }) {
    const { mask, uncover } = masked(ctx, still);
    const { features } = await json(from);
    const comunas = features.map(({ geometry, properties }) => {
      const path = new Path2D();
      for (const ring of geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat()) { ring.forEach((p, i) => path[i ? "lineTo" : "moveTo"](...onCard(...p))); path.closePath(); }
      return { path, km: properties.Collector_density };
    }).sort((a, b) => b.km - a.km);
    const end = 0.9, each = end / comunas.length;
    return {
      lasts: 4200,
      draw(t) {
        mask.clearRect(0, 0, W, H);
        mask.lineWidth = 3;
        comunas.forEach((c, i) => { mask.globalAlpha = between(t, i * each, i * each + 0.09); if (mask.globalAlpha) { mask.fill(c.path); mask.stroke(c.path); } });
        mask.globalAlpha = between(t, end, 1); // the network beyond the 32
        mask.fillRect(0, 0, W, H);
        uncover(t);
        return [`${comunas[Math.min(comunas.length - 1, Math.floor(t / each))].km.toFixed(1)} km per km²`];
      },
    };
  },

  async people({ ctx, still, from }) {
    const { mask, uncover } = masked(ctx, still);
    const { cells, trace } = await city(from);
    const fifths = ["Poorest fifth", "2nd fifth", "3rd fifth", "4th fifth", "Richest fifth"].map((name, i) => ({ name, cells: cells.filter((c) => c.fifth === i + 1).sort((a, b) => a.far - b.far), done: 0 }));
    return {
      lasts: 4200,
      start() { mask.clearRect(0, 0, W, H); for (const f of fifths) f.done = 0; },
      draw(t) {
        const now = Math.min(4, Math.floor(t * 5));
        fifths.slice(0, now + 1).forEach((f, i) => {
          const upTo = Math.round(f.cells.length * between(t * 5 - i, 0, 0.65)); // then a moment to look
          if (upTo > f.done) { mask.fill(trace(f.cells.slice(f.done, upTo), 1.04)); f.done = upTo; }
        });
        uncover(t);
        return [fifths[now].name];
      },
    };
  },

  async storms({ ctx, still }) {
    const { mask, uncover } = masked(ctx, still);
    // Downhill on the card: from the corner nearest the Andes to the one
    // nearest the coast. The rings mark what each storm hit
    // (src/stories/santiago.yaml, "elnino").
    const far = W * Math.cos(TURN) + H * Math.sin(TURN), top = [far * Math.cos(TURN), far * Math.sin(TURN)];
    const days = [["17–18 July", -70.757, -33.51], ["8 October", -70.505, -33.405], ["13 October", -70.6, -33.456]].map(([name, lon, lat]) => {
      const [x, y] = onCard(lon, lat);
      return { name, x, y, met: 1 - (x * Math.cos(TURN) + y * Math.sin(TURN)) / far };
    });
    return {
      lasts: 5400,
      draw(t) {
        const now = Math.min(2, Math.floor(t * 3)), part = t * 3 - now;
        const front = between(part, 0, 0.72) * 1.15, low = now === 2 ? 0 : between(part, 0.8, 1);
        const flow = mask.createLinearGradient(...top, 0, 0), stop = (at, a) => flow.addColorStop(Math.min(1, Math.max(0, at)), `rgba(255,255,255,${a})`);
        stop(0, 1 - 0.8 * low); stop(front - 0.12, 1 - 0.8 * low); stop(front, 0);
        mask.globalCompositeOperation = "copy";
        mask.fillStyle = flow;
        mask.fillRect(0, 0, W, H);
        uncover(t);
        days.forEach((d, i) => {
          const since = i < now ? 1 : i > now ? 0 : between(front, d.met, d.met + 0.35);
          if (!since) return;
          ctx.strokeStyle = STORM; ctx.lineWidth = 5; ctx.globalAlpha = 1;
          ctx.beginPath(); ctx.arc(d.x, d.y, 11, 0, 2 * Math.PI); ctx.stroke();
          ctx.globalAlpha = (1 - since) * 0.8; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(d.x, d.y, 11 + 46 * since, 0, 2 * Math.PI); ctx.stroke();
          ctx.globalAlpha = 1;
        });
        return [days[now].name, STORM];
      },
    };
  },
};

function stage(el) {
  const card = el.closest(".deck-card"), item = el.closest(".deck-item"), still = card.querySelector("img.deck-map"), pill = card.querySelector(".deck-pill");
  const label = pill.textContent, ctx = el.getContext("2d");
  let act = null, playing = false, wait = 0;

  /** Takes the still picture's place, set to begin. False if there is no data: then the still is the card. */
  async function prime() {
    try {
      await still.decode();
      if (!act) {
        el.width = W; el.height = H;
        act = await ACTS[el.dataset.act]({ ctx, still, from: el.dataset.from });
      }
    } catch { return false; }
    act.start?.();
    return true;
  }
  async function play() {
    if (playing) return;
    playing = true;
    if (!await prime()) { playing = false; return; }
    let begun = null;
    requestAnimationFrame(function step(now) {
      begun ??= now;
      const t = Math.min(1, (now - begun) / act.lasts), [words, color] = act.draw(t);
      show();
      pill.textContent = t < 1 ? words : label;
      if (t < 1 && color) pill.style.setProperty("--c", color);
      else pill.style.removeProperty("--c");
      if (t < 1) requestAnimationFrame(step);
      else playing = false;
    });
  }
  const show = () => { if (el.hidden) { el.hidden = false; still.style.visibility = "hidden"; } };
  const soon = (ms) => { clearTimeout(wait); wait = setTimeout(play, ms); };
  item.addEventListener("deck:front", () => soon(520)); // once it has settled in front
  item.addEventListener("deck:behind", () => clearTimeout(wait));
  // Resting on it, not passing over: in front a click opens the page, so the
  // map isn't emptied under it.
  card.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") soon(item.classList.contains("is-front") ? 700 : 260); });
  card.addEventListener("pointerleave", () => clearTimeout(wait));
  return { card, soon, begin: async () => { if (await prime()) show(); } };
}

if (!reduced()) {
  const stages = [...document.querySelectorAll("canvas[data-act]")].map(stage);
  // Risk waits with its ground empty, and grows once the deck has been seen
  // spreading out.
  const risk = stages[0];
  if (risk) {
    risk.begin();
    new IntersectionObserver((seen, io) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      risk.soon(500);
    }, { threshold: 0.6 }).observe(risk.card);
  }
}
