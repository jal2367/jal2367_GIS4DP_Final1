// What the site says about one of the 32 comunas, in the same words on the
// Risk page ("Find your comuna") and on Explore. Numbers: src/data/findings.json.
import findings from "../data/findings.json";

export const COMUNAS = findings.comunas;
const CAUSES = ["collapsed storm collectors", "flooded roads and underpasses", "river overflow", "ravines and slopes", "other causes"];
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;

export const comunaNamed = (name) => COMUNAS.find((c) => c.name === name);

/** Its place among the 32, counted from the nearer end: "3rd thinnest", or
 *  "thinnest" for the first. rank: [word for one end, word for the other, 1 if
 *  the first word is the low end, -1 if it is the high end]. */
export function place(c, value, [first, last, dir]) {
  const before = COMUNAS.filter((x) => (value(x) - value(c)) * dir < 0).length;
  const after = COMUNAS.filter((x) => (value(x) - value(c)) * dir > 0).length;
  const [n, word] = before <= after ? [before + 1, first] : [after + 1, last];
  return n === 1 ? word : `${nth(n)} ${word}`;
}

/** What most of its puntos críticos are: { share, cause, other }. */
export function topCause(c) {
  const top = c.causes.indexOf(Math.max(...c.causes));
  return { share: c.points ? Math.round((100 * c.causes[top]) / c.points) : 0, cause: CAUSES[top], other: top === CAUSES.length - 1 };
}
