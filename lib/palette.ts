/**
 * The StayOdds palette: one colour, one meaning, the same on every page (Oliver, 28 Dec 2026: "create a color palette where every
 * color has a meaning ... interesting and fun and easy to see what's going on"). DESIGN.md explains it with examples.
 *
 * Before colouring anything, ask what it is about, in this order:
 *  1. a place or a hotel: use its photo, not a colour
 *  2. somebody's brand (an airline, an award): use their own colours and logo
 *  3. one of the subjects below: use its colour, always with its icon
 *  4. none of these: plain white. Never pick a colour to fill a gap.
 */
export interface Subject { bg: string; ink: string; /** the same at night */ bgDark: string; inkDark: string; icon: string }

export const SUBJECT = {
  /** StayOdds itself: our score, our own stay, and the one main button on a page */
  ours: { bg: '#E8501A', ink: '#FFFFFF', bgDark: '#E8501A', inkDark: '#FFFFFF', icon: 'sparkles' },
  /** what guests say, and good news: a cheap week, on time */
  guests: { bg: '#0F7A5C', ink: '#FFFFFF', bgDark: '#0F7A5C', inkDark: '#FFFFFF', icon: 'heart' },
  /** professional critics */
  critics: { bg: '#15110F', ink: '#FFFFFF', bgDark: '#3A342F', inkDark: '#FFFFFF', icon: 'ribbon' },
  /** films */
  film: { bg: '#DA1F26', ink: '#FFFFFF', bgDark: '#DA1F26', inkDark: '#FFFFFF', icon: 'play' },
  /** sunshine and the best time to go */
  sun: { bg: '#F9C74F', ink: '#0F2B33', bgDark: '#F9C74F', inkDark: '#0F2B33', icon: 'sunny' },
  /** anything wet: sea, pool, beach, rain, drinking water */
  water: { bg: '#74B4D8', ink: '#0F2B33', bgDark: '#0C3F69', inkDark: '#FFFFFF', icon: 'water' },
  /** getting there: flights, airports, transfers, maps */
  travel: { bg: '#0B6E73', ink: '#FFFFFF', bgDark: '#0B6E73', inkDark: '#FFFFFF', icon: 'airplane' },
  /** eating and drinking */
  food: { bg: '#7B2D4B', ink: '#FFFFFF', bgDark: '#7B2D4B', inkDark: '#FFFFFF', icon: 'restaurant' },
  /** take care: expensive weeks, closures, know before you book */
  care: { bg: '#FFE3B8', ink: '#5A2E05', bgDark: '#4A2F10', inkDark: '#FFE3B8', icon: 'alert-circle' },
  /** no subject: plain */
  plain: { bg: '#FFFFFF', ink: '#0F2B33', bgDark: '#26211D', inkDark: '#F5F2EC', icon: 'ellipse' },
} as const satisfies Record<string, Subject>;
export type SubjectKey = keyof typeof SUBJECT;

/** Words and icons you can tap (links, Quick view, the chosen tab): never green or blue. A filled button is always ours.bg. */
export const TAP = { light: '#C2410C', dark: '#FF8B5E' } as const;
/** The line that is open beside a list: our orange, pale enough to read on, never the page's own cream (Oliver, 29 Dec 2026: "the highlight is merging with the background") */
export const PICKED = { light: { bg: '#FFDCC9', edge: '#E8501A' }, dark: { bg: '#51301F', edge: '#FF8B5E' } } as const;
/** The page and what lies on it. At night a box is always a step lighter than the page, so nothing vanishes into it. */
export const PAGE = { light: { page: '#F7F0E3', box: '#FFFFFF', ink: '#0F2B33', soft: '#4A443C' }, dark: { page: '#141312', box: '#26211D', ink: '#F5F2EC', soft: '#C4B9AD' } } as const;

export const shade = (k: SubjectKey, dark: boolean) => (dark ? { bg: SUBJECT[k].bgDark, ink: SUBJECT[k].inkDark, icon: SUBJECT[k].icon } : { bg: SUBJECT[k].bg, ink: SUBJECT[k].ink, icon: SUBJECT[k].icon });

/** what a fact is about, from its own label ("Pool & heating", "Transfers") */
export function subjectOf(label: string): SubjectKey {
  if (/transfer|airport|parking|getting|drive|boat|seaplane/i.test(label)) return 'travel';
  if (/water|pool|beach|reef|sea\b|swim|snorkel/i.test(label)) return 'water';
  if (/dine|dining|food|breakfast|restaurant|bar\b|board|all.inclusive/i.test(label)) return 'food';
  if (/month|weather|season|when to/i.test(label)) return 'sun';
  return 'plain';
}
