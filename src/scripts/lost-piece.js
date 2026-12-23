// The page that was never built (src/pages/404.astro): one comuna, another
// at each visit, has come loose from the map of the 32. Drag it back (or
// press "Put it back") and it snaps in. Every comuna, loose or not, is a
// link that opens Explore on itself. Styled in src/styles/lost.css.
import { h, reduced, s } from "./chart-kit.js";

const root = document.querySelector("[data-lost]");
if (root) start(root);

function start(el) {
  const svg = el.querySelector("svg"), say = el.querySelector("[data-say]"), put = el.querySelector("button");
  const links = [...svg.querySelectorAll("a")];
  const box = (a) => a.querySelector("path").getBBox();
  // One of the comunas in the middle of the city: not a sliver, not the Andes.
  const able = links.filter((a) => { const b = box(a); return Math.max(b.width, b.height) < 130 && Math.min(b.width, b.height) > 45; });
  const loose = able[Math.floor(Math.random() * able.length)];
  if (!loose) return;
  const { name } = loose.dataset, b = box(loose), view = svg.viewBox.baseVal;

  svg.append(s("path", { class: "lost-hole", d: loose.querySelector("path").getAttribute("d") }), loose); // the piece on top
  loose.classList.add("is-loose");
  loose.draggable = false;
  put.textContent = `Put ${name} back`;
  put.hidden = false;

  // Where it lies: in the empty corner under the map's left side.
  const rest = { x: view.width * 0.13 - (b.x + b.width / 2), y: view.height * 0.86 - (b.y + b.height / 2), turn: -16 };
  let at = { x: 0, y: 0, turn: 0 }, home = false, hush = 0;
  const move = (to) => { at = to; loose.style.transform = `translate(${to.x.toFixed(1)}px, ${to.y.toFixed(1)}px) rotate(${to.turn}deg)`; };
  const idle = () => (home ? [h("b", {}, `${name} is back in place.`), " Click it to open it on the map."] : [h("b", {}, `${name} has come loose.`), " Drag it back, or open any comuna on the map."]);
  const speak = (...parts) => say.replaceChildren(...parts);

  const settle = () => {
    const byKey = document.activeElement === put;
    home = true;
    move({ x: 0, y: 0, turn: 0 });
    loose.classList.remove("is-loose");
    svg.querySelector(".lost-hole")?.remove();
    put.hidden = true;
    speak(...idle());
    hush = performance.now() + 2500; // what happened stays on screen a moment
    if (byKey) loose.focus(); // the button is gone: on to the comuna it put back
  };
  put.addEventListener("click", settle);

  // Dragging, in the drawing's own units.
  let from = null, moved = false;
  loose.addEventListener("pointerdown", (e) => {
    if (home || e.button) return;
    from = { x: e.clientX, y: e.clientY, at };
    moved = false;
    loose.setPointerCapture(e.pointerId);
  });
  loose.addEventListener("pointermove", (e) => {
    if (!from) return;
    const k = view.width / svg.clientWidth || 1, dx = (e.clientX - from.x) * k, dy = (e.clientY - from.y) * k;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    loose.classList.add("is-held");
    const x = from.at.x + dx, y = from.at.y + dy;
    move({ x, y, turn: from.at.turn * Math.min(1, Math.hypot(x, y) / 220) }); // straightens as it nears its place
  });
  const drop = () => {
    if (!from) return;
    from = null;
    loose.classList.remove("is-held");
    if (moved && Math.hypot(at.x, at.y) < 46) settle();
  };
  loose.addEventListener("pointerup", drop);
  loose.addEventListener("pointercancel", drop);
  loose.addEventListener("click", (e) => { if (moved) { e.preventDefault(); moved = false; } });
  loose.addEventListener("dragstart", (e) => e.preventDefault());

  for (const a of links) {
    const on = () => performance.now() > hush && speak(h("b", {}, a.dataset.name), ` was built around ${a.dataset.year}, on average.`), off = () => speak(...idle());
    a.addEventListener("pointerenter", on); a.addEventListener("pointerleave", off);
    a.addEventListener("focus", on); a.addEventListener("blur", off);
  }

  speak(...idle());
  if (reduced()) move(rest);
  else setTimeout(() => move(rest), 700);
}
