// The style Explore's map starts from: the basemap
// (public/data/Basemap.Explore.json) with two changes for a fast opening.
//   - The data of its opening view, and of the comuna panel, is in it. Left to
//     itself the library adds a map's data once the basemap is drawn; from here
//     both load at the same time. The library leaves a source that is there
//     alone and adds the rest later, so src/maps/full-page.yaml stays the one
//     place where the data is named.
//   - The relief is not. Its files outweigh all others together, and the page
//     opens on a flat plan. Its description travels in the style's metadata,
//     and src/scripts/relief.js adds it behind the opening.
import { readFile } from "node:fs/promises";
import { loadMapConfig } from "@maplibre-yaml/astro";
import { url } from "@lib/utils";

type Style = {
  metadata: Record<string, unknown>;
  sources: Record<string, unknown>;
  terrain?: unknown;
  layers: { id: string }[];
};

const FIRST = ["hexa_sized", "hidrografia", "comunas_lines", "comunas_labels", "comunas_metro", "comunas_metro_labels", "puntos_criticos"];

export async function GET() {
  const { terrain: ground, ...style } = JSON.parse(await readFile("public/data/Basemap.Explore.json", "utf8")) as Style;
  const { terrain, hillshade, ...rest } = style.sources;
  const at = style.layers.findIndex((l) => l.id === "hillshade");
  const [shading] = style.layers.splice(at, 1);
  style.metadata.relief = { ground, shading, before: style.layers[at].id, sources: { terrain, hillshade } };
  style.sources = rest;
  const { sources = {} } = await loadMapConfig("./src/maps/full-page.yaml");
  for (const id of FIRST) {
    const source = sources[id] as { url: string; generateId?: boolean };
    style.sources[id] = { type: "geojson", data: source.url.startsWith("/data/") ? url(source.url) : source.url, ...(source.generateId && { generateId: true }) };
  }
  return new Response(JSON.stringify(style), { headers: { "Content-Type": "application/json" } });
}
