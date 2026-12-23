// Title screen (src/pages/index.astro): Santiago's hexagons as faint outlines
// in their period colours, entering from the right edge at a slight angle
// and running behind the title. The giant "Risk" is a window onto the same
// city at full colour. The cursor is a torch: under it the hexagons show risk
// instead of age, the risk-weighted kernel density of the 2026 winter
// critical points, in the Explore map's magenta ramp, inside "Risk" too. On
// a touch screen the finger holds it: a tap lights the spot for a moment, a
// sideways drag carries it along (up and down still scrolls the page).
// Data: public/data/title_hexes.json (tools/build-title-hexes.mjs).
import { periodOf } from "../data/palette.js";

// The Explore map's heatmap ramp (src/maps/full-page.yaml, pc-density), by
// density 0-1: [stop, r, g, b, alpha].
const RISK = [[0, 122, 42, 128, 0], [0.15, 122, 42, 128, 0.5], [0.4, 183, 39, 187, 1], [0.7, 255, 82, 255, 1], [1, 255, 220, 255, 1]];
const RISK_MIN = 0.05; // below this a hexagon stays dark under the torch
function riskColor(k) {
  let i = 1;
  while (i < RISK.length - 1 && k > RISK[i][0]) i++;
  const [s0, ...a] = RISK[i - 1], [s1, ...b] = RISK[i];
  const t = Math.min(1, Math.max(0, (k - s0) / (s1 - s0)));
  const [r, g, bl, al] = a.map((v, j) => v + (b[j] - v) * t);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(bl)}, ${al.toFixed(3)})`;
}
// The maps' bearing of -20° plus a further 14° of turn, so the city comes
// in at a slight angle from the right edge.
const BEARING = ((20 + 14) * Math.PI) / 180;
const DIM_WIDE = 0.2, DIM_NARROW = 0.14; // resting brightness of the outlines
const TORCH = 140; // torch radius in CSS px

const root = document.querySelector("[data-title-hexes]");
const base = root?.querySelector("canvas.title-base");
const glow = root?.querySelector("canvas.title-glow");
const title = root?.querySelector("h1.title-h1");
const torchTitle = root?.querySelector(".title-torch");

if (root && base && glow) start();


async function start() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const res = await fetch(root.dataset.titleHexes);
  if (!res.ok) return;
  const { radius, hexes } = await res.json();

  // Web mercator so the hexagons stay regular, rotated by the maps' bearing.
  const mx = (lon) => (lon + 180) / 360;
  const my = (lat) => { const r = (lat * Math.PI) / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
  const pts = hexes.map(([lon, lat, yMin, yMean, risk = 0]) => {
    const x = mx(lon), y = my(lat);
    return { x: x * Math.cos(BEARING) - y * Math.sin(BEARING), y: x * Math.sin(BEARING) + y * Math.cos(BEARING), yMin, yMean, color: periodOf(yMean).color, risk, riskColor: riskColor(risk) };
  });
  const r0 = radius / 360; // hexagon radius in mercator units
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };

  let W, H, dpr, scale, ox, oy, screen, grid;
  const CELL = 64;
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth; H = root.clientHeight;
    for (const c of [base, glow]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    // The city runs larger than the screen and enters from the right edge,
    // its east side cut off by it; the title sits over its west side.
    const wide = W > 900;
    scale = Math.max((H * (wide ? 1.3 : 1.1)) / (box.y1 - box.y0), (W * (wide ? 1.15 : 1.3)) / (box.x1 - box.x0));
    ox = W * (wide ? 1.12 : 1.2) - box.x1 * scale;
    oy = H / 2 - ((box.y0 + box.y1) / 2) * scale;
    screen = pts.map((p) => [ox + p.x * scale, oy + p.y * scale]);
    grid = new Map();
    screen.forEach(([x, y], i) => {
      const k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
  }

  const R = () => r0 * scale * 0.92; // a hair of gap between hexagons
  function hexPath(ctx, x, y, r) {
    for (let k = 0; k < 6; k++) {
      const a = BEARING + (Math.PI / 3) * k;
      const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      ctx[k ? "lineTo" : "moveTo"](px, py);
    }
    ctx.closePath();
  }
  const bctx = base.getContext("2d"), gctx = glow.getContext("2d");

  // The resting layer: thin, dim neon outlines, so the city stays an accent
  // behind the title.
  function drawAll() {
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, base.width, base.height);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.globalAlpha = W > 900 ? DIM_WIDE : DIM_NARROW;
    bctx.lineWidth = 0.6;
    const r = R() * 0.86, m = r + 2;
    let color = null;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = screen[i];
      if (x < -m || y < -m || x > W + m || y > H + m) continue;
      if (pts[i].color !== color) {
        if (color) bctx.stroke();
        color = pts[i].color;
        bctx.strokeStyle = color;
        bctx.beginPath();
      }
      hexPath(bctx, x, y, r);
    }
    if (color) bctx.stroke();
  }

  // "Risk" as a window: the city drawn again at full colour, set as its
  // background and clipped to its letters (CSS .is-lit), placed so each
  // hexagon lines up with its dim outline behind. A copy coloured by risk
  // (.title-torch) shows through a circle at the cursor.
  const LIT_ALPHA = 0.55, TORCH_ALPHA = 1, LETTER_BASE = "rgba(255, 255, 255, 0.36)";
  const urls = new Map();
  const windows = () => [title, torchTitle].filter(Boolean).flatMap((el) => [...el.querySelectorAll(".t-r")]);
  function placeWindows() {
    const b = root.getBoundingClientRect();
    for (const el of windows()) {
      const t = el.getBoundingClientRect();
      const px = b.left - t.left, py = b.top - t.top;
      const under = el.closest("h1");
      el.style.backgroundSize = under ? `${W}px ${H}px, 100% 100%` : `${W}px ${H}px`;
      el.style.backgroundPosition = under ? `${px}px ${py}px, 0 0` : `${px}px ${py}px`;
    }
  }
  function paint(alpha, risk = false) {
    const lit = document.createElement("canvas");
    lit.width = base.width; lit.height = base.height;
    const ctx = lit.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = alpha;
    const r = R();
    let color = null;
    for (let i = 0; i < pts.length; i++) {
      if (risk) {
        if (pts[i].risk < RISK_MIN) continue;
        ctx.fillStyle = pts[i].riskColor;
        ctx.beginPath();
        hexPath(ctx, screen[i][0], screen[i][1], r);
        ctx.fill();
        continue;
      }
      if (pts[i].color !== color) {
        if (color) ctx.fill();
        color = pts[i].color;
        ctx.fillStyle = color;
        ctx.beginPath();
      }
      hexPath(ctx, screen[i][0], screen[i][1], r);
    }
    if (color) ctx.fill();
    return new Promise((done) => lit.toBlob((blob) => {
      done(blob ? URL.createObjectURL(blob) : null);
    }));
  }
  // "Risk" fills the width of the title block exactly, whatever the font.
  function fitTitle() {
    const big = title?.querySelector(".t-r"), box = title?.closest(".title-text");
    if (!big || !box) return;
    big.style.fontSize = "100px";
    const w = big.getBoundingClientRect().width;
    big.style.fontSize = "";
    if (w) box.style.setProperty("--fit", `${Math.min((100 * box.clientWidth) / w, H * 0.46)}px`);
  }
  async function drawLit() {
    if (!title) return;
    fitTitle();
    const [dimUrl, torchUrl] = await Promise.all([paint(LIT_ALPHA), torchTitle ? paint(TORCH_ALPHA, true) : null]);
    // Free the previous images only once the new ones are in place.
    const old = [...urls.values()];
    urls.clear();
    if (dimUrl) urls.set("dim", dimUrl);
    if (torchUrl) urls.set("torch", torchUrl);
    for (const el of windows()) {
      const u = el.closest("h1") ? dimUrl : torchUrl;
      if (!u) continue;
      el.style.backgroundImage = el.closest("h1") ? `url(${u}), linear-gradient(${LETTER_BASE}, ${LETTER_BASE})` : `url(${u})`;
    }
    placeWindows();
    root.classList.add("is-lit");
    requestAnimationFrame(() => old.forEach((u) => URL.revokeObjectURL(u)));
  }

  layout();
  drawAll();
  // The title's size depends on its font, so wait for it before lining up.
  document.fonts.ready.then(() => drawLit());

  // Torch: hexagons near the cursor coloured by risk, fading to its edge;
  // those with next to no critical points nearby stay dark.
  let pointer = null, queued = false;
  function drawGlow() {
    queued = false;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.clearRect(0, 0, glow.width, glow.height);
    if (torchTitle) {
      const t = torchTitle.getBoundingClientRect(), b = root.getBoundingClientRect();
      torchTitle.style.setProperty("--mx", pointer ? `${pointer[0] - (t.left - b.left)}px` : "-999px");
      torchTitle.style.setProperty("--my", pointer ? `${pointer[1] - (t.top - b.top)}px` : "-999px");
    }
    if (!pointer) return;
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [px, py] = pointer, r = R();
    const cx0 = Math.floor((px - TORCH) / CELL), cx1 = Math.floor((px + TORCH) / CELL);
    const cy0 = Math.floor((py - TORCH) / CELL), cy1 = Math.floor((py + TORCH) / CELL);
    gctx.shadowBlur = 8;
    for (let gx = cx0; gx <= cx1; gx++) for (let gy = cy0; gy <= cy1; gy++) {
      for (const i of grid.get(`${gx},${gy}`) || []) {
        const [x, y] = screen[i];
        const d = Math.hypot(x - px, y - py);
        if (d > TORCH || pts[i].risk < RISK_MIN) continue;
        gctx.globalAlpha = Math.pow(1 - d / TORCH, 1.2);
        gctx.fillStyle = gctx.shadowColor = pts[i].riskColor;
        gctx.beginPath();
        hexPath(gctx, x, y, r);
        gctx.fill();
      }
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(drawGlow); } };
  const hold = (e) => {
    const b = root.getBoundingClientRect();
    pointer = [e.clientX - b.left, e.clientY - b.top];
    queue();
  };
  const drop = () => { pointer = null; queue(); };
  let dropTimer;
  root.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || !reduce) { clearTimeout(dropTimer); hold(e); } });
  root.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { clearTimeout(dropTimer); hold(e); } });
  root.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") dropTimer = setTimeout(drop, 1600); });
  root.addEventListener("pointercancel", drop);
  root.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") drop(); });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { layout(); drawAll(); drawLit(); pointer = null; drawGlow(); }, 150);
  });
}
