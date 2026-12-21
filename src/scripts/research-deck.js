// Research deck (src/pages/index.astro): one card in front, the rest stacked
// behind it, each peeking out above the one in front. Move through the deck
// with the arrow buttons, the dots, the arrow keys (while focus is in the
// deck), a swipe, or a click on a card behind, which brings it to the front.
// Only the front card can be opened or focused. Each card's place is set as
// --pos (0 = front, counting round the deck) and --dist (how far it is from
// the front card in the row) and laid out in CSS: a fanned row on wide
// screens, a stack on phones.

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
      const pos = (i - current + n) % n;
      item.style.setProperty("--pos", pos);
      item.style.setProperty("--dist", Math.abs(i - current));
      const front = pos === 0;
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
    if (announce && status) status.textContent = items[current].getAttribute("aria-label");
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
  let start = null;
  deck.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") start = [e.clientX, e.clientY]; });
  deck.addEventListener("pointerup", (e) => {
    if (!start) return;
    const dx = e.clientX - start[0], dy = e.clientY - start[1];
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
  });
  deck.addEventListener("pointercancel", () => { start = null; });

  show(0, false);
}
