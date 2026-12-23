// Moving through the story other than by scrolling: links to a chapter
// (scrollytelling#collector, from the main page or inside the story) land on
// its card. A jump, not a long smooth scroll, which would drag the camera
// through every chapter on the way; the page cross-fades instead.
import { reduced } from "./chart-kit.js";

const chapter = (story, id) => story.querySelector(`.scrolly-chapter[data-chapter-id="${CSS.escape(id)}"]`);

function land(story, id) {
  const ch = chapter(story, id);
  if (!ch) return false;
  // On the title for side cards and pages alike; a card's title sits a
  // little lower, so the map shows around it.
  const target = id === "intro" ? ch : ch.querySelector(".chapter-title") || ch;
  const top = id === "intro" ? 0 : scrollY + target.getBoundingClientRect().top - innerHeight * (ch.classList.contains("align-left") ? 0.22 : 0.14);
  window.scrollTo({ top, behavior: "instant" });
  return true;
}

export function goToChapter(story, id) {
  const go = () => {
    if (!land(story, id)) return;
    const title = chapter(story, id).querySelector(".chapter-title");
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  };
  if (document.startViewTransition && !reduced()) document.startViewTransition(go);
  else go();
}

/** Opens the story at the chapter in the address, once the page's layout is
 *  ready, and again when everything has loaded if the reader has not moved. */
export function openAtHash(story) {
  const id = () => decodeURIComponent(location.hash.slice(1));
  window.addEventListener("hashchange", () => { if (id() && chapter(story, id())) goToChapter(story, id()); });
  if (!id() || !chapter(story, id())) return;
  history.scrollRestoration = "manual";
  land(story, id());
  let moved = false;
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) window.addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  const again = () => { if (!moved) land(story, id()); };
  if (document.readyState === "complete") again(); else window.addEventListener("load", again, { once: true });
  document.fonts?.ready.then(again);
}
