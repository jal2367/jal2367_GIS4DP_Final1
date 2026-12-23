// Sets the Risk page's live pieces into the story's text, in the order they
// need each other, then opens the page at the chapter in the address. The
// pieces that need the map (key, readout, storms) wire themselves when it
// loads (story-key.js). Styled in src/styles/story.css.
import { buildCharts } from "./story-charts.js";
import { buildComuna } from "./story-comuna.js";
import { buildEquation, buildParts } from "./story-equation.js";
import { buildGuess, buildRiskToday } from "./story-guess.js";
import { linkWords } from "./story-key.js";
import { buildMoments } from "./story-moments.js";
import { openAtHash } from "./story-nav.js";
import { buildYears } from "./story-years.js";

function set(story) {
  if (story.dataset.figures || !story.querySelector(".scrolly-chapter .chapter-description")) return !!story.dataset.figures;
  story.dataset.figures = "1";
  linkWords(story);
  buildParts(story);
  buildMoments(story);
  buildEquation(story);
  buildGuess(story);
  buildYears(story);
  buildRiskToday(story);
  buildCharts(story);
  buildComuna(story);
  openAtHash(story);
  return true;
}
for (const story of document.querySelectorAll("ml-scrollytelling")) {
  if (set(story)) continue;
  const wait = new MutationObserver(() => { if (set(story)) wait.disconnect(); });
  wait.observe(story, { childList: true, subtree: true });
}
