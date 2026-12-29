// What both maps need as they start (Explore and the Risk page).
import { setWorkerCount } from "maplibre-gl";
import { PERIODS } from "../data/palette.js";

// The data is up to a dozen files, which the one worker MapLibre starts would
// read one after the other. (Set before the page's map is made, which waits
// for the page's scripts to have run.)
setWorkerCount(4);

// The inside of the hexagons: a fine grid in each period's colour, almost
// solid, as patterns the map files call grid-1 to grid-5. Drawn here as
// numbers. As image files the library fits them to the screen through a
// canvas, and reading that back held the page for up to a second and a half
// while the map was being drawn for the first time.

const DARK = [0, 18, 6, 70 / 255]; // between the lines
const LINE = 235 / 255; // opacity of the lines

// One tile: 3 pixels wide, the first row and column the line. On a screen
// that can't show half pixels, the same tile over 2 pixels.
function tile(color) {
  const line = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), at = (x, y) => (x && y ? DARK : [...line, LINE]);
  const fine = window.devicePixelRatio >= 2, size = fine ? 3 : 2;
  const cover = fine ? [[[0, 1]], [[1, 1]], [[2, 1]]] : [[[0, 2 / 3], [1, 1 / 3]], [[1, 1 / 3], [2, 2 / 3]]];
  const data = new Uint8Array(size * size * 4);
  cover.forEach((rows, y) => cover.forEach((cols, x) => {
    const sum = [0, 0, 0, 0];
    for (const [r, wr] of rows) for (const [c, wc] of cols) { const p = at(c, r), a = p[3] * wr * wc; for (let i = 0; i < 3; i++) sum[i] += p[i] * a; sum[3] += a; }
    data.set([...sum.slice(0, 3).map((v) => Math.round(v / sum[3])), Math.round(sum[3] * 255)], (y * size + x) * 4);
  }));
  return [{ width: size, height: size, data }, { pixelRatio: (size * 2) / 3 }];
}

const add = (map) => PERIODS.forEach((p, i) => { if (!map.hasImage(`grid-${i + 1}`)) map.addImage(`grid-${i + 1}`, ...tile(p.color)); });

// As soon as the page's map exists, before it has its layers.
const look = setInterval(() => {
  const map = document.querySelector("ml-map")?.getMap?.();
  if (!map) return;
  clearInterval(look);
  map.on("style.load", () => add(map));
  if (map.isStyleLoaded()) add(map);
  map.on("styleimagemissing", (e) => { if (e.id.startsWith("grid-")) add(map); });
}, 30);
