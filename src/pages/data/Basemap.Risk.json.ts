// The Risk page's basemap, made from the one Explore uses
// (public/data/Basemap.Explore.json) when the site is built:
//   - without its 3D terrain. The story is told on a flat map, and the
//     elevation tiles would weigh more than everything else on the page;
//   - with the dark satellite image on, and without the brown fill over the
//     built city: the street grid is part of the story.
import { readFile } from "node:fs/promises";

type Style = {
  terrain?: unknown;
  sources: Record<string, unknown>;
  layers: { id: string; layout?: Record<string, unknown> }[];
};

export async function GET() {
  const style = JSON.parse(await readFile("public/data/Basemap.Explore.json", "utf8")) as Style;
  delete style.terrain;
  delete style.sources.terrain;
  style.layers = style.layers.filter((l) => l.id !== "landuse_residential");
  for (const l of style.layers) if (l.id === "satellite") l.layout = { ...l.layout, visibility: "visible" };
  return new Response(JSON.stringify(style), { headers: { "Content-Type": "application/json" } });
}
