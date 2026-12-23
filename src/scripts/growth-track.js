// Santiago's built area over time, drawn as the track of a slider: filled in
// each period's colour up to the year shown. On the Risk page ("Risk is
// built") and on Explore ("When was it built?").
import { PERIODS } from "../data/palette.js";
import { s } from "./chart-kit.js";

export const FIRST = 1541, LAST = 2024;

/** area: km² built in every year from FIRST to LAST. to(i) fills it up to the
 *  i-th year. */
export function growthCurve(area, height = 56) {
  const top = area[area.length - 1], W = area.length - 1;
  const y = (v) => (height - 2) * (1 - v / top) + 1;
  const shape = `M0,${height} L${area.map((v, i) => `${i},${y(v).toFixed(2)}`).join(" L")} L${W},${height} Z`;
  const clip = s("rect", { x: 0, y: 0, width: W, height });
  const bands = PERIODS.map((p, i) => {
    const x0 = i ? p.from - FIRST : 0, x1 = p.to - FIRST;
    return s("rect", { x: x0, y: 0, width: x1 - x0, height, fill: p.color });
  });
  const svg = s("svg", { class: "gu-curve", viewBox: `0 0 ${W} ${height}`, preserveAspectRatio: "none", "aria-hidden": "true" },
    s("defs", {}, s("clipPath", { id: "gu-shape" }, s("path", { d: shape })), s("clipPath", { id: "gu-until" }, clip)),
    s("path", { class: "gu-rest", d: shape }),
    s("g", { "clip-path": "url(#gu-shape)" }, s("g", { "clip-path": "url(#gu-until)" }, ...bands)));
  return { svg, to: (i) => clip.setAttribute("width", i) };
}

/** Between the curve, where a year is a year, and five equal buttons: each
 *  period's strip of the curve, spread out to its button. */
export function periodFan(height = 22) {
  const W = LAST - FIRST, gap = 5, wide = (W - 4 * gap) / 5;
  return s("svg", { class: "gu-fan", viewBox: `0 0 ${W} ${height}`, preserveAspectRatio: "none", "aria-hidden": "true" }, ...PERIODS.map((p, i) => {
    const a = i ? p.from - FIRST : 0, b = p.to - FIRST, x = i * (wide + gap);
    return s("path", { d: `M${a.toFixed(1)},0 L${b.toFixed(1)},0 L${b.toFixed(1)},4 L${(x + wide).toFixed(1)},${height} L${x.toFixed(1)},${height} L${a.toFixed(1)},4 Z`, fill: p.color });
  }));
}

/** How long each year lasts when it plays (ms): the growth around it, raised
 *  to a small power, so slow centuries pass a little faster and boom years a
 *  little slower than at one speed for all. */
export function yearPace(area, average, ease = 0.25) {
  const grew = area.slice(1).map((v, i) => v - area[i]);
  const w = grew.map((_, i) => {
    const near = grew.slice(Math.max(0, i - 7), i + 8);
    return Math.pow(Math.max(near.reduce((t, v) => t + v, 0) / near.length, 0.05), ease);
  });
  const k = (average * w.length) / w.reduce((t, v) => t + v, 0);
  return w.map((v) => v * k);
}
