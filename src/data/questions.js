// The four questions Explore reads the map with, in the order the thesis asks
// them, each with the mark of the layer that answers it (src/styles/kit.css).
// Used by the bar on the map (src/scripts/explore.js) and by the Explore card
// on the main page, which opens the map on one of them (?lens=drains).
import { DRAINS, PEOPLE } from "./palette.js";

export const QUESTIONS = {
  built: { ask: "When was it built?", short: "Age", mark: "<span class=\"sk-ramp\"></span>" },
  drains: { ask: "How does it drain?", short: "Drains", mark: `<span class="sk-line" style="--c: ${DRAINS.collector}; --w: 3px"></span>` },
  lives: { ask: "Who lives there?", short: "People", mark: `<span class="sk-ramp" style="--g-ramp: ${PEOPLE[4]}, ${PEOPLE[0]}"></span>` },
  floods: { ask: "Where does it flood?", short: "Risk", mark: "<span class=\"sk-heat\"></span>" },
};
