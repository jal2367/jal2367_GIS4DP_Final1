import { NAMES } from "./layers.js";

// Five layers of the map from the ground up: hazard, infrastructure,
// exposure, vulnerability, and where it failed in 2026. Drawn as a stack on
// the main page's Explore card and, while it loads, on Explore itself.
//   answers: the question (questions.js) that lights the layer
//   source:  its data on the Explore map (src/maps/full-page.yaml)
export const STACK = [
  { id: "basin", label: NAMES.natural, answers: "floods", source: "hidrografia" },
  { id: "collectors", label: NAMES.drains, answers: "drains", source: "colector" },
  { id: "urban", label: NAMES.city, answers: "built", source: "hexa_sized" },
  { id: "social", label: NAMES.people, answers: "lives", source: "hexa_ismt" },
  { id: "points", label: NAMES.points, answers: "floods", source: "puntos_criticos" },
];

// How the two kinds of picture sit on the ground (both drawn by
// tools/capture-previews.mjs), so the live maps can start where they are.
// scale: picture pixels to the width of the world; turn: degrees clockwise.
export const PLANE = { w: 1000, scale: 356109.94, turn: 20, squash: 0.42, center: [-70.655, -33.41036] };
export const CARD = { w: 840, scale: 554357.87, x: 46528.713, y: -368797.71, turn: 34 };
