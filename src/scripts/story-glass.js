// Findings: one continuous glass strip behind consecutive side panels.
//
// Each run of side-panel chapters (align-left, one after another) gets a
// single fixed glass sheet on the left that spans from the first panel's
// top to the last panel's bottom, clipped to just beyond the screen. It
// fades in where the run starts and out where it ends, never between two
// panels, so scrolling from panel to panel never shows a break. (Glass on
// each chapter breaks on very tall chapters: browsers stop drawing blur and
// masks past a size limit.) Styled in src/styles/global.css (.story-glass).

const MARGIN = 400; // px kept beyond the screen, so the end fades stay off-screen until a run ends

function runsOf(story) {
  const runs = [];
  let run = null;
  for (const section of story.querySelectorAll(":scope > .scrolly-chapters > .scrolly-chapter")) {
    if (section.classList.contains("align-left")) {
      if (!run) runs.push((run = []));
      run.push(section);
    } else run = null;
  }
  return runs;
}

function wire(story) {
  if (story.dataset.glassWired) return;
  const chapters = story.querySelector(":scope > .scrolly-chapters");
  const runs = chapters ? runsOf(story) : [];
  if (!runs.length) return;
  story.dataset.glassWired = "1";
  const sheets = runs.map(() => {
    const el = document.createElement("div");
    el.className = "story-glass";
    el.setAttribute("aria-hidden", "true");
    chapters.prepend(el);
    return el;
  });

  let queued = false;
  const place = () => {
    queued = false;
    const vh = window.innerHeight;
    runs.forEach((run, i) => {
      const top = run[0].getBoundingClientRect().top;
      const bottom = run[run.length - 1].getBoundingClientRect().bottom;
      const el = sheets[i];
      if (bottom < -MARGIN || top > vh + MARGIN) { el.style.display = "none"; return; }
      el.style.display = "";
      el.style.top = `${Math.max(top, -MARGIN)}px`;
      el.style.height = `${Math.min(bottom, vh + MARGIN) - Math.max(top, -MARGIN)}px`;
    });
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  // Images loading change the chapters' heights.
  new ResizeObserver(request).observe(chapters);
  place();
}

function watch(story) {
  wire(story);
  if (story.dataset.glassWired) return;
  const obs = new MutationObserver(() => { wire(story); if (story.dataset.glassWired) obs.disconnect(); });
  obs.observe(story, { childList: true, subtree: true });
}

document.querySelectorAll("ml-scrollytelling").forEach(watch);
document.addEventListener("ml-map:load", () => document.querySelectorAll("ml-scrollytelling").forEach(watch));
