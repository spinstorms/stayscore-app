/**
 * How each loyalty programme's real Wallet card looks (Oliver, 29 Dec 2026: "if they don't look at least close, people are
 * not going to use them"): the programme's own logo ("Marriott Bonvoy", not the company's) and where things stand on it.
 * The colours are in lib/statusCards.ts. Our cards never carry a code to scan and always say "Made in StayOdds".
 */
import { ALLIANCE_MARKS } from './allianceMarks';
import { PROGRAMME_LOGOS } from './programmeLogos';

export type CardLayout = 'corner' | 'name' | 'club' | 'band';
type Kind = 'hotel' | 'air';

/** 'corner': status over number at the top right (Marriott Bonvoy). 'name': the name big, number and status under it (Royal Jordanian). 'club': British Airways. 'band': status big on a band in its colour, beside the alliance's logo. */
const LAYOUT: Record<string, CardLayout> = { 'air:ba': 'club', 'air:rj': 'name' };

/** the alliance's own logo, when the status carries a level in it ("oneworld Emerald"), as on the real cards */
export function allianceLogo(alliance?: string) {
  const a = (alliance ?? '').toLowerCase();
  const level = /emerald|sapphire|ruby/.exec(a);
  if (a.startsWith('oneworld')) return ALLIANCE_MARKS[level ? `oneworld-${level[0]}` : 'oneworld'];
  return a.startsWith('star') ? ALLIANCE_MARKS.star : a.startsWith('skyteam') ? ALLIANCE_MARKS.skyteam : undefined;
}

export const programmeLogo = (kind: Kind, id: string) => PROGRAMME_LOGOS[`${kind}:${id}`];
export const cardLayout = (kind: Kind, id: string): CardLayout => LAYOUT[`${kind}:${id}`] ?? (kind === 'hotel' ? 'corner' : 'band');
