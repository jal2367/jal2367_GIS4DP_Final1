// Risk page (the story): a thin rail on the far left with Home and Restart
// buttons (the story's chapter dots are moved here and kept hidden). The
// size legend sits in a small card at the bottom right; the north arrow and
// scale bar sit on the map. Styled in src/styles/global.css (.story-panel).
//
// The panel lives inside <ml-scrollytelling> so the story keeps updating the
// chapter dots it moves there.

function chapterTitles(story) {
  const titles = {};
  for (const section of story.querySelectorAll(".scrolly-chapter")) {
    const h = section.querySelector(".chapter-title");
    if (section.dataset.chapterId && h) titles[section.dataset.chapterId] = h.textContent.trim();
  }
  return titles;
}

function build(story) {
  if (story.querySelector(".story-panel")) return true;
  const markers = story.querySelector(".chapter-markers");
  const legend = document.getElementById("size-legend");
  if (!markers || !legend) return false;

  const panel = document.createElement("aside");
  panel.className = "story-panel";
  panel.setAttribute("aria-label", "Story");

  // Home: back to the main page (the site header is hidden here).
  const home = document.createElement("a");
  home.className = "story-home";
  home.href = import.meta.env.BASE_URL;
  home.title = "Back to the main page";
  home.setAttribute("aria-label", "Home: back to the main page");
  home.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
  panel.appendChild(home);

  // Restart: back to the opening screen of the story. A jump, not a smooth
  // scroll, so the map does not fly through every chapter on the way up.
  const restart = document.createElement("button");
  restart.type = "button";
  restart.className = "story-home story-restart";
  restart.title = "Restart the story";
  restart.setAttribute("aria-label", "Restart the story");
  restart.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
  restart.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    story.querySelector('.scrolly-chapter[data-chapter-id="intro"] .chapter-content')?.focus?.({ preventScroll: true });
  });
  panel.appendChild(restart);

  // Chapter progress: the story's own dots, each with its chapter's title.
  const progress = document.createElement("div");
  progress.className = "story-progress";
  const titles = chapterTitles(story);
  for (const m of markers.querySelectorAll(".chapter-marker")) {
    if (m.querySelector(".chapter-marker-label")) continue;
    const label = document.createElement("span");
    label.className = "chapter-marker-label";
    label.textContent = titles[m.dataset.chapterId] || m.getAttribute("aria-label") || "";
    m.appendChild(label);
  }
  progress.appendChild(markers);
  panel.appendChild(progress);

  // Size legend: a small card at the bottom right, shown only while the
  // hexagons it explains are on the map. The north arrow and scale bar sit
  // on the map itself, bottom left of the open part, and move with it.
  const foot = document.createElement("div");
  foot.className = "story-panel-foot";
  foot.appendChild(legend);
  story.appendChild(foot);
  const compass = document.getElementById("map-compass");
  const mapBox = story.querySelector(":scope > .scrolly-map-container");
  if (compass && mapBox) mapBox.appendChild(compass);

  // First in the story, so Home and Restart are the first keyboard stops.
  story.prepend(panel);
  story.classList.add("has-story-panel");

  // Keep the camera centred on the part of the map the panel leaves open.
  const map = story.querySelector("ml-map")?.getMap?.();
  // (On phones the rail is a bar across the top: no side offset.)
  const side = panel.offsetWidth < window.innerWidth / 2 ? panel.offsetWidth : 0;
  if (map) map.setPadding({ left: side, top: 0, right: 0, bottom: 0 }); // chapters set their own
  return true;
}

function watch(story) {
  if (build(story)) return;
  const obs = new MutationObserver(() => { if (build(story)) obs.disconnect(); });
  obs.observe(story, { childList: true, subtree: true });
}

document.querySelectorAll("ml-scrollytelling").forEach(watch);
document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(watch));
