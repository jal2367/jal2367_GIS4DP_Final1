// The risk equation, as something to use:
//   - on "What is risk?" each of its four terms is a switch. Take one away
//     and the risk goes with it, whatever the other three are, which is what
//     the × signs mean. The four cards under it follow the terms;
//   - in every chapter after it, a small copy of the equation stands where
//     the chapter's label was, with the term being read lit, so the reader
//     always knows which part of the argument they are in. Each term leads
//     to the chapter where it is first read.
import { h, s } from "./chart-kit.js";
import { goToChapter } from "./story-nav.js";

const TERMS = [
  { id: "trigger", name: "Trigger", short: "Trigger", chapter: "elnino", gone: "No storm. The same city goes through a dry winter, its rivers in their beds." },
  { id: "physical", name: "Physical exposure", short: "Physical", chapter: "basin", gone: "The rain has somewhere to go: no river in the street, no ravine above the houses, no hazard." },
  { id: "social", name: "Social exposure", short: "Social", chapter: "period-1", gone: "Nobody is there. A flood in an empty field harms no one." },
  { id: "vulnerability", name: "Vulnerability", short: "Vulnerability", chapter: "who", gone: "The water still comes, but people can prepare, cope and recover. It does not become a disaster." },
];

/** The switches, in place of the written equation on "What is risk?". */
export function buildEquation(story) {
  const page = story.querySelector(".scrolly-chapter[data-chapter-id=\"risk-model\"]");
  const line = page?.querySelector(".story-equation");
  if (!line || line.classList.contains("eq")) return;
  const cards = new Map([...page.querySelectorAll(".sm-card[data-term]")].map((c) => [c.dataset.term, c]));
  const on = new Set(TERMS.map((t) => t.id));
  const reading = h("p", { class: "eq-reading", "aria-live": "polite" });
  const risk = h("span", { class: "eq-risk" }, s("svg", { viewBox: "0 0 60 52", "aria-hidden": "true" }, s("polygon", { class: "eq-edge", points: "15,1 45,1 59,26 45,51 15,51 1,26" }), s("polygon", { class: "eq-fill", points: "15,1 45,1 59,26 45,51 15,51 1,26" })), h("b", {}, "Risk"));
  const buttons = TERMS.map((t) => h("button", { type: "button", class: "eq-term", "aria-pressed": "true", onclick: () => { if (on.has(t.id)) on.delete(t.id); else on.add(t.id); draw(); } }, t.name));
  const draw = () => {
    const missing = TERMS.filter((t) => !on.has(t.id));
    TERMS.forEach((t, i) => {
      buttons[i].setAttribute("aria-pressed", String(on.has(t.id)));
      cards.get(t.id)?.classList.toggle("is-gone", !on.has(t.id));
    });
    risk.classList.toggle("is-gone", !!missing.length);
    reading.replaceChildren(...(missing.length === 0
      ? [h("b", {}, "All four are there, so there is risk. "), "Switch one off to see what is left."]
      : missing.length === 1
        ? [h("b", {}, `Without ${missing[0].name.toLowerCase()}, no risk. `), missing[0].gone]
        : [h("b", {}, "One missing term is already enough. "), "The parts multiply, so risk needs all four at once."]));
  };
  const parts = buttons.flatMap((b, i) => (i ? [h("span", { class: "eq-sign", "aria-hidden": "true" }, "×"), b] : [b]));
  const eq = h("div", { class: "story-equation eq", role: "group", "aria-label": "Risk equals trigger times physical exposure times social exposure times vulnerability" },
    risk, h("span", { class: "eq-sign", "aria-hidden": "true" }, "="), h("span", { class: "eq-terms" }, parts));
  line.replaceWith(eq);
  eq.after(reading);
  draw();
}

/** The chapter labels (<p class="story-kicker" data-part="physical social">). */
export function buildParts(story) {
  for (const kicker of story.querySelectorAll(".story-kicker[data-part]")) {
    if (kicker.classList.contains("eqs")) continue;
    const lit = kicker.dataset.part.split(" ");
    kicker.classList.add("eqs");
    const names = TERMS.filter((t) => lit.includes(t.id)).map((t) => t.name.toLowerCase());
    const link = (t) => h("a", { href: `#${t.chapter}`, class: lit.includes(t.id) ? "is-on" : null, title: `${t.name}: read from here`, onclick: (e) => { e.preventDefault(); goToChapter(story, t.chapter); } }, t.short);
    kicker.replaceChildren(
      h("span", { class: "sr-only" }, `Part of the risk equation read here: ${names.join(" and ") || "risk"}. `),
      h("span", { class: `eqs-risk${lit.includes("risk") ? " is-on" : ""}` }, "Risk"),
      h("i", { "aria-hidden": "true" }, "="),
      ...TERMS.flatMap((t, i) => (i ? [h("i", { "aria-hidden": "true" }, "×"), link(t)] : [link(t)])),
    );
  }
}
