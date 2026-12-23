// Research deck (src/pages/index.astro): the cards come as a pile and spread
// out into a fan when the section is first seen, one card in front. Move
// through them with the arrow buttons, the dots, the arrow keys (while focus
// is in the deck), a swipe, or a click on a card behind, which brings it to
// the front. Only the front card can be opened or focused. Each card's place
// is set as --pos (0 = front, counting round the deck), --dist (how far it is
// from the front card in the row) and data-side, and laid out in CSS
// (src/styles/home.css): a fanned row on wide screens, a stack on phones.
import { reduced } from "./chart-kit.js";

const deck = document.querySelector("[data-deck]");
if (deck) start(deck);

function start(deck) {
  const items = [...deck.querySelectorAll(".deck-item")];
  const dots = [...deck.querySelectorAll("[data-deck-dot]")];
  const status = deck.querySelector("[data-deck-status]");
  const n = items.length;
  let current = 0;

  function show(index, announce = true) {
    current = (index + n) % n;
    items.forEach((item, i) => {
      const pos = (i - current + n) % n, front = pos === 0;
      item.style.setProperty("--pos", pos);
      item.style.setProperty("--dist", Math.abs(i - current));
      item.dataset.side = front ? "front" : i < current ? "left" : "right";
      item.classList.toggle("is-front", front);
      item.toggleAttribute("aria-hidden", !front);
      const card = item.querySelector(".deck-card");
      if (front) card.removeAttribute("tabindex");
      else card.setAttribute("tabindex", "-1");
    });
    dots.forEach((dot, i) => {
      if (i === current) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    if (!announce) return;
    if (status) status.textContent = items[current].getAttribute("aria-label");
    // Each card acts out its map in front (deck-acts.js).
    items.forEach((item, i) => item.dispatchEvent(new Event(i === current ? "deck:front" : "deck:behind")));
  }

  deck.querySelector("[data-deck-prev]")?.addEventListener("click", () => show(current - 1));
  deck.querySelector("[data-deck-next]")?.addEventListener("click", () => show(current + 1));
  dots.forEach((dot, i) => dot.addEventListener("click", () => show(i)));

  // A click on a card behind brings it forward instead of opening it.
  items.forEach((item, i) => {
    item.addEventListener("click", (e) => {
      if (i === current) return;
      e.preventDefault();
      show(i);
    });
  });

  deck.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); show(current - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); show(current + 1); }
  });

  // Swipe: a mostly sideways drag of 40px or more turns the deck. Taps and
  // vertical scrolls pass through untouched.
  let from = null;
  deck.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") from = [e.clientX, e.clientY]; });
  deck.addEventListener("pointerup", (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
  });
  deck.addEventListener("pointercancel", () => { from = null; });

  show(0, false);

  // Spread out when first seen.
  if (reduced() || deck.getBoundingClientRect().top < innerHeight * 0.5) return;
  deck.classList.add("is-pile");
  new IntersectionObserver((seen, io) => {
    if (!seen.some((e) => e.isIntersecting)) return;
    io.disconnect();
    deck.classList.add("is-dealing");
    deck.classList.remove("is-pile");
    setTimeout(() => deck.classList.remove("is-dealing"), 1100);
  }, { threshold: 0.35 }).observe(deck);
}
