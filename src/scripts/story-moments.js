// "How risk is produced": Lefebvre's three moments of space, drawn as the
// layers of a map. Three tilted sheets of the same ground: the plan
// (conceived), the built city in the hexagons' colours (perceived) and the
// people in it (lived). They lie flat on each other, then part when they
// come into view; pointing at a line of the list lifts its sheet.
import { PEOPLE, PERIODS } from "../data/palette.js";
import { h, onceSeen, s } from "./chart-kit.js";

const SIDE = 170; // a sheet, before it is tilted
const MOMENTS = [
  { id: "lived", name: "Lived", by: "by its residents", here: "How people live through the storms" },
  { id: "perceived", name: "Perceived", by: "in its physical form", here: "The physical exposure that growth produced" },
  { id: "conceived", name: "Conceived", by: "by planners and the state", here: "Land-use policy" },
];

const hexagon = (x, y, r) => Array.from({ length: 6 }, (_, i) => `${(x + r * Math.cos((i * Math.PI) / 3)).toFixed(1)},${(y + r * Math.sin((i * Math.PI) / 3)).toFixed(1)}`).join(" ");
// Hexagon centres over the sheet, with their distance from its middle.
function cells(r) {
  const out = [];
  for (let c = 0; c * r * 1.5 < SIDE; c++) for (let y = c % 2 ? r * 0.87 : 0; y <= SIDE; y += r * 1.73) {
    const x = c * r * 1.5, d = Math.hypot(x - SIDE / 2, y - SIDE / 2) / (SIDE / 2);
    if (d < 0.94) out.push({ x, y, d });
  }
  return out;
}
const DRAW = {
  // The plan: an even grid of streets, with a square at its centre.
  conceived: () => [
    ...Array.from({ length: 9 }, (_, i) => 13 + i * 18).flatMap((v) => [s("line", { x1: v, x2: v, y1: 10, y2: SIDE - 10 }), s("line", { y1: v, y2: v, x1: 10, x2: SIDE - 10 })]),
    s("rect", { class: "mo-plaza", x: 67, y: 67, width: 18, height: 18 }),
  ],
  // The city as built: the oldest at the centre, the newest at the edge.
  perceived: () => cells(8).map(({ x, y, d }) => s("polygon", { points: hexagon(x, y, 6.2), fill: PERIODS[Math.min(4, Math.floor(d * 5.4))].color })),
  // The people: a point for each place someone lives.
  lived: () => cells(8).filter((_, i) => i % 3 !== 1).map(({ x, y, d }) => s("circle", { cx: x, cy: y, r: 2.6, fill: PEOPLE[Math.min(4, Math.floor(d * 5))] })),
};

export function buildMoments(story) {
  const box = story.querySelector(".story-moments");
  if (!box || box.childElementCount) return;
  const sheets = MOMENTS.map((m, i) => s("g", { class: "mo-sheet", "data-moment": m.id, style: `--i: ${i}` },
    s("g", { transform: `matrix(0.88 0.42 -0.88 0.42 150 8)` }, s("rect", { class: "mo-ground", width: SIDE, height: SIDE }), ...DRAW[m.id]())));
  const lift = (id) => sheets.forEach((g) => g.classList.toggle("is-up", g.dataset.moment === id));
  const rows = MOMENTS.map((m) => {
    const li = h("li", {}, h("p", {}, h("b", {}, m.name), ` ${m.by}`), h("p", { class: "mo-here" }, m.here));
    li.addEventListener("pointerenter", () => { box.classList.add("is-picking"); lift(m.id); });
    li.addEventListener("pointerleave", () => { box.classList.remove("is-picking"); lift(null); });
    return li;
  });
  // Drawn from the bottom sheet up.
  box.append(
    s("svg", { class: "mo-sheets", viewBox: "0 0 300 320", role: "img", "aria-label": "Three layers of the same city: the plan at the bottom, the built city above it, the people on top" }, ...[...sheets].reverse()),
    h("div", {}, h("p", { class: "mo-head" }, "Three moments of space, and what this project reads in each"), h("ol", {}, rows)),
  );
  onceSeen(box, () => box.classList.add("is-open"));
}
