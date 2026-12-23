// Small pieces shared by the site's charts and controls: building elements,
// one tooltip per figure, a segmented switch, arrow keys between marks and a
// table of the numbers. Styled in src/styles/story.css (.ch-*).

const SVG_NS = "http://www.w3.org/2000/svg";

/** An HTML element: h("p", { class: "x", onclick: fn }, "text", node). */
export function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  node.append(...kids.flat().filter((k) => k != null && k !== false));
  return node;
}
/** An SVG element. */
export function s(tag, attrs = {}, ...kids) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...kids);
  return node;
}
/** One of the site's line icons (24-unit grid, 1.5 stroke). */
export function icon(path, size = 16) {
  const svg = s("svg", { viewBox: "0 0 24 24", width: size, height: size, fill: path === ICONS.play ? "currentColor" : "none", stroke: "currentColor", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  for (const d of [path].flat()) svg.append(s("path", { d }));
  return svg;
}
export const ICONS = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  play: "M7 5l12 7-12 7z",
  pause: "M8 5v14M16 5v14",
  replay: ["M3 12a9 9 0 1 0 3-6.7", "M3 4v5h5"],
  pin: ["M12 21c-4-4.6-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6.4-6 11z", "M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
};

export const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const num = (v, digits = 0) => Number(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * One tooltip for a figure. bind(mark, read) shows read()'s lines while the
 * mark is pointed at or focused: the first line strong, the rest quiet. The
 * mark's own aria-label carries the same words, so the tooltip is hidden
 * from screen readers.
 */
export function tooltip(host) {
  const tip = h("div", { class: "ch-tip", "aria-hidden": "true" });
  host.append(tip);
  const hide = () => tip.classList.remove("is-on");
  const show = (mark, lines) => {
    tip.replaceChildren(...lines.filter(Boolean).map((line, i) => h("span", { class: i ? "ch-tip-more" : "ch-tip-lead" }, line)));
    const m = mark.getBoundingClientRect(), box = host.getBoundingClientRect();
    tip.classList.add("is-on");
    const w = tip.offsetWidth, x = m.left - box.left + m.width / 2 - w / 2;
    tip.style.left = `${Math.round(Math.max(0, Math.min(box.width - w, x)))}px`;
    const above = m.top - box.top - tip.offsetHeight - 8;
    // Under the mark when there is no room over it.
    tip.style.top = `${Math.round(m.top - tip.offsetHeight - 8 > 8 ? above : m.bottom - box.top + 8)}px`;
  };
  const bind = (mark, read, at = () => mark) => {
    const on = () => show(at(), read());
    mark.addEventListener("pointerenter", on);
    mark.addEventListener("focus", on);
    mark.addEventListener("pointerleave", hide);
    mark.addEventListener("blur", hide);
    return mark;
  };
  return { bind, show, hide };
}

/** Arrow keys walk through a chart's marks; Tab enters and leaves it once. */
export function roving(marks) {
  marks.forEach((m, i) => {
    m.tabIndex = i ? -1 : 0;
    m.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const to = e.key === "Home" ? 0 : e.key === "End" ? marks.length - 1 : step ? i + step : -1;
      if (!marks[to]) return;
      e.preventDefault();
      m.tabIndex = -1;
      marks[to].tabIndex = 0;
      marks[to].focus();
    });
  });
  return marks;
}

/** A row of choices, one on at a time. options: [[value, label], ...]. */
export function segmented(label, options, value, onPick) {
  const buttons = options.map(([v, text]) => h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => pick(v) }, text));
  const pick = (v) => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === v)));
    onPick(v);
  };
  return Object.assign(h("div", { class: "ch-seg", role: "group", "aria-label": label }, buttons), { pick });
}

/** The chart's numbers as a table, folded away under it. */
export function tableView(head, rows) {
  return h("details", { class: "ch-table" },
    h("summary", {}, "See the numbers"),
    h("div", { class: "ch-table-scroll", tabindex: "0", role: "region", "aria-label": "Table of the chart's numbers" },
      h("table", {},
        h("thead", {}, h("tr", {}, head.map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, rows.map((row) => h("tr", {}, row.map((cell, i) => (i ? h("td", {}, cell) : h("th", { scope: "row" }, cell)))))))));
}

/** Runs once, when the element is well inside the window. */
export function onceSeen(el, run) {
  if (!("IntersectionObserver" in window)) { run(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { rootMargin: "0px 0px -25% 0px", threshold: 0.2 });
  io.observe(el);
}

/** Pearson's r and the least-squares line of [x, y] pairs. */
export function fit(pairs) {
  const n = pairs.length;
  const mx = pairs.reduce((t, p) => t + p[0], 0) / n, my = pairs.reduce((t, p) => t + p[1], 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; }
  const slope = xy / xx;
  return { r: xy / Math.sqrt(xx * yy), at: (x) => my + slope * (x - mx) };
}
