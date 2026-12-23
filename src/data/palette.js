// One palette for every page: the maps, the charts, the cards and the text.
// Each hue means one thing, so a colour learned on one page reads the same on
// all of them:
//   growth  when a place was built, violet (oldest) to yellow (now)
//   water   natural water: aquamarine, palest for the smallest
//   drains  engineered water: electric blue, palest for the smallest
//   people  who lives there (ISMT): warm light, the poorest fifth brightest
//   risk    puntos críticos: magenta, white-hot where the risk is worst
//   storm   the storms of 2026: red
// The map files (src/maps/full-page.yaml, src/stories/santiago.yaml) hold the
// same values, written out because YAML cannot import them. The families were
// checked against each other for the common colour-vision deficiencies (ΔE of
// 8 or more between any two that share a map).

/** The five growth periods: label, breaks (mean year built) and colour. */
export const PERIODS = [
  { id: "1576-1751", label: "1576–1751", from: 1541, to: 1751.45, color: "#9b00e8" },
  { id: "1752-1929", label: "1752–1929", from: 1751.45, to: 1929.15, color: "#ff00ff" },
  { id: "1930-1964", label: "1930–1964", from: 1929.15, to: 1964.15, color: "#ff4d94" },
  { id: "1965-1991", label: "1965–1991", from: 1964.15, to: 1991.15, color: "#ffa31a" },
  { id: "1992-2024", label: "1992–2024", from: 1991.15, to: 2024, color: "#ffff00" },
];
/** The period of a mean year built. */
export const periodOf = (year) => PERIODS.find((p) => year < p.to) || PERIODS[PERIODS.length - 1];

export const WATER = { river: "#22d0ae", stream: "#7fe3cf", ravine: "#b4efe1" };
export const DRAINS = { collector: "#2f8fff", canal: "#8fbcff", reservoir: "#b7c4ff" };
/** ISMT fifths, poorest to richest. */
export const PEOPLE = ["#fff3df", "#d1c3ac", "#a1937b", "#74674f", "#514737"];
/** ISMT thirds, poorest to richest (the Risk page's chart). */
export const PEOPLE_THIRDS = ["#fff3df", "#b3a48c", "#6a5d49"];
/** Puntos críticos by SENAPRED's risk level. */
export const RISK = { Bajo: "#7a2a80", Medio: "#b727bb", Alto: "#ff52ff", "Muy Alto": "#ffdcff" };
export const STORM = "#ff4a3d";
export const OTHER = "#6b6259";
