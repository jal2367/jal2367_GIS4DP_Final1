import type { Metadata, Site } from "@types";

export const SITE: Site = {
  // The thesis title, shown in the header and the browser tab.
  NAME: "The production of risk in Santiago, Chile",
  DESCRIPTION:
    "A comparative analysis of urban growth patterns and vulnerability to extreme rainstorm events in Santiago, Chile, 1541–2024",
};

/** What each page offers, in the words of its card on the main page. */
export const LINES = {
  RISK: "Which floods worst: the oldest city, the newest, or the one in between?",
  EXPLORE: "Pick a comuna, or start from a question",
};

export const HOME: Metadata = {
  TITLE: "Santiago, 1541–2024",
  DESCRIPTION: SITE.DESCRIPTION,
};
