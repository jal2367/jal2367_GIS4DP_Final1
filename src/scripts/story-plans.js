// The historic plans of the period chapters, one frame with a date each: the
// same city drawn again and again, so a change of date shows what changed.
// In the story's text they are a list (a figure, then the paragraph that reads
// it); a click still opens the plan full screen (story-motion.js).
import { h } from "./chart-kit.js";

const dateOf = (img) => /(\d{4})(?!.*\d{4})/.exec(img.getAttribute("src"))?.[1] ?? "";

export function buildPlans(story) {
  for (const head of story.querySelectorAll(".story-maps-head")) {
    if (head.dataset.built) continue;
    head.dataset.built = "1";
    const plans = [];
    for (let node = head.nextElementSibling; node?.matches(".story-map");) {
      const figure = node, text = figure.nextElementSibling?.matches("p") ? figure.nextElementSibling : null;
      node = (text ?? figure).nextElementSibling;
      plans.push({ figure, text, date: dateOf(figure.querySelector("img")) });
    }
    if (plans.length < 2) continue;
    const id = head.closest("[data-chapter-id]").dataset.chapterId;
    const panels = plans.map((p, i) => h("div", { class: "pl-panel", role: "tabpanel", id: `${id}-plan-${p.date}`, "aria-labelledby": `${id}-tab-${p.date}`, "data-i": i }, p.figure, p.text));
    const tabs = plans.map((p, i) => h("button", { type: "button", role: "tab", id: `${id}-tab-${p.date}`, "aria-controls": `${id}-plan-${p.date}`, onclick: () => pick(i) }, p.date));
    const pick = (to) => {
      tabs.forEach((t, i) => { t.setAttribute("aria-selected", String(i === to)); t.tabIndex = i === to ? 0 : -1; });
      panels.forEach((p, i) => { p.classList.toggle("is-on", i === to); p.inert = i !== to; });
    };
    tabs.forEach((t, i) => t.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (!tabs[to]) return;
      e.preventDefault();
      pick(to);
      tabs[to].focus();
    }));
    const box = h("div", { class: "story-plans" },
      h("div", { class: "pl-head" }, h("p", { class: "pl-title", id: `${id}-plans` }, head.textContent), h("div", { class: "ch-seg", role: "tablist", "aria-labelledby": `${id}-plans` }, tabs)),
      h("div", { class: "pl-panels" }, panels));
    // The pictures are asked for once the reader is in the chapter.
    for (const { figure } of plans) figure.querySelector("img").loading = "lazy";
    head.replaceWith(box);
    pick(0);
  }
}
