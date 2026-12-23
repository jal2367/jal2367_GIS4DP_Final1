// The reader's guess. "Risk is built" ends by asking which part of the city
// they expect to be most at risk; the answer travels with them: it is marked
// on the bars that fill in through the five period chapters, and on the chart
// that closes them (src/scripts/story-charts.js). Kept for the visit only
// (sessionStorage), and never sent anywhere.
import findings from "../data/findings.json";
import { PERIODS } from "../data/palette.js";
import { h, num } from "./chart-kit.js";

const KEY = "riskGuess";
const { periods } = findings;
const listeners = new Set();
let guess = (() => {
  try {
    const saved = sessionStorage.getItem(KEY);
    return saved != null && PERIODS[+saved] ? +saved : null;
  } catch { return null; }
})();

export const getGuess = () => guess;
export const onGuess = (fn) => listeners.add(fn);
function setGuess(i) {
  guess = i;
  try { sessionStorage.setItem(KEY, String(i)); } catch { /* storage unavailable */ }
  listeners.forEach((fn) => fn(i));
}

/** The question, in the story's <div class="story-guess"></div>. Pointing at
 *  a period lights it on the map (story-key.js listens for "story-point"). */
export function buildGuess(story) {
  const box = story.querySelector(".story-guess");
  if (!box || box.childElementCount) return;
  const point = (i) => story.dispatchEvent(new CustomEvent("story-point", { detail: i == null ? null : { period: i } }));
  const reply = h("p", { class: "sg-reply", "aria-live": "polite" });
  const buttons = PERIODS.map((p, i) => {
    const b = h("button", { type: "button", "aria-pressed": "false", style: `--c: ${p.color}`, onclick: () => setGuess(i) }, h("i", {}), p.label);
    b.addEventListener("pointerenter", () => point(i));
    b.addEventListener("pointerleave", () => point(null));
    b.addEventListener("focus", () => point(i));
    b.addEventListener("blur", () => point(null));
    return b;
  });
  const sync = () => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === guess)));
    box.classList.toggle("is-answered", guess != null);
    reply.textContent = guess == null
      ? "Take a guess. The story answers it, period by period."
      : `You expect the city built ${PERIODS[guess].label}. The story answers, period by period.`;
  };
  box.append(
    h("p", { class: "sg-ask" }, "Before you read on: which part of the city would you expect to be most at risk today, for its size?"),
    h("div", { class: "sg-options", role: "group", "aria-label": "Your guess" }, buttons),
    reply,
  );
  onGuess(sync);
  sync();
}

/** "Risk today" in each period chapter: five bars that fill in one chapter
 *  at a time, so the answer builds up as the city does. */
export function buildRiskToday(story) {
  const top = 6.2; // a little over the highest period
  PERIODS.forEach((_, now) => {
    const line = story.querySelector(`.scrolly-chapter[data-chapter-id="period-${now + 1}"] .story-risk`);
    if (!line || line.querySelector(".rt")) return;
    const bars = periods.map((d, i) => {
      const known = i <= now;
      const bar = h("span", { class: `rt-bar${i === now ? " is-now" : ""}${known ? "" : " is-next"}`, style: `--c: ${PERIODS[i].color}; --v: ${known ? (d.risk / top).toFixed(3) : 0}` },
        h("i", {}), h("b", {}, known ? num(d.risk, 1) : ""), h("small", {}, String(PERIODS[i].label.slice(0, 4))));
      return bar;
    });
    const sync = () => bars.forEach((b, i) => b.classList.toggle("is-guess", i === guess));
    onGuess(sync);
    sync();
    line.append(h("span", { class: "rt", role: "img", "aria-label": `Risk-weighted puntos críticos per km² built, so far: ${periods.slice(0, now + 1).map((d, i) => `${PERIODS[i].label}: ${num(d.risk, 1)}`).join("; ")}.` }, bars));
  });
}
