// "Find your comuna", near the end of the Risk page: pick one of the 32 and
// see where it stands on the four things the story read, each on its own
// line with the other 31. The dots pick a comuna too. Leads on to the same
// comuna on Explore. Numbers: src/data/findings.json.
import { DRAINS, periodOf } from "../data/palette.js";
import { h, num, tooltip } from "./chart-kit.js";
import { COMUNAS as comunas, place, topCause } from "./comuna-facts.js";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const mix = (t, from, to) => `color-mix(in oklab, ${to} ${Math.round(100 * t)}%, ${from})`;

const STRIPS = [
  { label: "When it was built", value: (c) => c.year, show: (c) => `Around ${c.year}`, rank: ["oldest", "newest", 1], color: (c) => periodOf(c.year).color },
  { label: "Storm collector", value: (c) => c.drains, show: (c) => `${num(c.drains, 1)} km per km²`, rank: ["densest", "thinnest", -1], color: () => DRAINS.collector },
  { label: "Risk today, per km² built", value: (c) => c.risk, show: (c) => num(c.risk, 1), rank: ["highest", "lowest", -1], color: (_, t) => mix(t, "#b727bb", "#ffdcff") },
  { label: "Households among the poorest 40%", value: (c) => c.bottom40, show: (c) => `${num(c.bottom40)}%`, rank: ["highest", "lowest", -1], color: (_, t) => mix(t, "#74674f", "#fff3df") },
];

// One or two sentences: when, what risk against the middle comuna, what fails.
const middle = [...comunas].map((c) => c.risk).sort((a, b) => a - b)[Math.floor(comunas.length / 2)];
function sentence(c) {
  const p = periodOf(c.year);
  const { share, cause, other } = topCause(c);
  const against = c.risk > middle * 1.5 ? "well above" : c.risk > middle * 1.1 ? "above" : c.risk < middle / 1.5 ? "well below" : c.risk < middle / 1.1 ? "below" : "close to";
  return [
    h("b", {}, c.name), ` was built, on average, around ${c.year}, in the city of ${p.label}. Its risk today is ${against} the comuna in the middle of the 32. `,
    c.points > 1 ? `Of its ${c.points} puntos críticos, ${share}% are ${cause}${other ? "" : ", the most common cause"}.`
      : c.points === 1 ? `It has a single punto crítico (${cause}).` : "It has no puntos críticos.",
  ];
}

export function buildComuna(story) {
  const box = story.querySelector(".story-comuna");
  if (!box || box.childElementCount) return;
  const names = comunas.map((c) => c.name).sort((a, b) => a.localeCompare(b, "es"));
  const select = h("select", { "aria-label": "Comuna" }, h("option", { value: "" }, "Pick a comuna"), names.map((n) => h("option", { value: n }, n)));
  const say = h("p", { class: "cf-say", "aria-live": "polite" });
  const go = h("a", { class: "cf-go" }, "See it on the Explore map");
  const root = h("div", { class: "cf" });
  const strips = STRIPS.map((s) => {
    const values = comunas.map(s.value), lo = Math.min(...values), hi = Math.max(...values);
    const out = h("output", {});
    const ticks = comunas.map((c) => {
      const t = (s.value(c) - lo) / (hi - lo);
      return h("button", { type: "button", class: "cf-tick", tabindex: "-1", "aria-hidden": "true", "data-comuna": c.name, style: `--x: ${t.toFixed(4)}; --c: ${s.color(c, t)}`, onclick: () => { select.value = c.name; draw(); } });
    });
    const low = comunas[values.indexOf(lo)], high = comunas[values.indexOf(hi)];
    return { s, out, ticks, low, high, row: h("div", { class: "cf-strip" }, h("span", {}, s.label), h("div", { class: "cf-track" }, ticks), out) };
  });
  const draw = () => {
    const c = comunas.find((x) => x.name === select.value);
    root.classList.toggle("is-picked", !!c);
    go.href = `${BASE}/full_page_map/${c ? `?comuna=${encodeURIComponent(c.name)}` : ""}`;
    go.textContent = c ? `See ${c.name} on Explore` : "Open the Explore map";
    say.replaceChildren(...(c ? sentence(c) : ["Every dot is one of the 32 comunas. Pick yours from the list, or pick a dot, to see where it stands on each part of risk."]));
    for (const { s, out, ticks, low, high } of strips) {
      ticks.forEach((t) => t.classList.toggle("is-on", !!c && t.dataset.comuna === c.name));
      if (!c) { out.replaceChildren(h("small", {}, `From ${s.show(low).replace("Around ", "")} to ${s.show(high).replace("Around ", "")}`)); continue; }
      const at = place(c, s.value, s.rank);
      out.replaceChildren(s.show(c), h("small", {}, `${/^\d/.test(at) ? "" : "The "}${at} of 32`));
    }
  };
  select.addEventListener("change", draw);
  root.append(
    h("div", { class: "cf-head" }, h("div", {}, h("h3", {}, "Find your comuna"), h("p", {}, "Where one comuna stands on each part of risk.")), select),
    say, ...strips.map((x) => x.row),
    h("div", { class: "cf-foot" }, h("p", { class: "cf-note" }, "Averages over the comuna's hexagons, which mix many ages."), go),
  );
  box.append(root);
  const tip = tooltip(root);
  root.style.position = "relative";
  for (const { s, ticks } of strips) ticks.forEach((t, i) => tip.bind(t, () => [comunas[i].name, s.show(comunas[i])]));
  draw();
}

