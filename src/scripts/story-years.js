// The dates of each period chapter, on the city's whole time: a line from 1576
// to 2024 cut into the five periods, each as long as it lasted, with the
// chapter's own lit, and how much of today's city those years left (a share:
// the km² of a period's hexagons are not the km² built in its years, which
// the growing city counts). Styled in src/styles/story.css.
import findings from "../data/findings.json";
import { PERIODS } from "../data/palette.js";
import { h, num, onceSeen } from "./chart-kit.js";

const TODAY = findings.periods.reduce((sum, p) => sum + p.km2, 0);
const LASTED = PERIODS.map((p) => { const [a, b] = p.label.split("–").map(Number); return b - a + 1; });

export function buildYears(story) {
  PERIODS.forEach((p, now) => {
    const line = story.querySelector(`[data-chapter-id="period-${now + 1}"] .story-years`);
    if (!line || line.querySelector(".sy-line")) return;
    const share = (100 * findings.periods[now].km2) / TODAY;
    line.replaceChildren(
      h("span", { class: "sy-line", role: "img", "aria-label": `Growth period ${now + 1} of ${PERIODS.length}` },
        PERIODS.map((q, i) => h("i", { class: i === now ? "is-now" : i < now ? "is-past" : null, style: `--c: ${q.color}; --w: ${LASTED[i]}` }))),
      h("b", {}, p.label),
      ` ${LASTED[now]} years, ${share < 1 ? "under 1" : num(share)}% of today's city`,
    );
    onceSeen(line, () => line.classList.add("is-drawn"));
  });
}
