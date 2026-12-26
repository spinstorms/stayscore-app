/**
 * A hotel vote for any chat (Oliver, 26 Dec 2026: "can we use that on WhatsApp?"): stayodds.com/vote/#hotel,hotel,hotel.
 * The hotels are after the #, which a browser never sends to a server, so nothing is stored anywhere. The page is
 * uncharted-itinerary-live/stayodds-src/vote/index.html with assets/vote.js.
 */
export function voteLink(ids: string[]): string {
  const clean = ids.filter((id, i) => /^[a-z0-9-]{3,90}$/.test(id) && ids.indexOf(id) === i).slice(0, 4);
  return clean.length < 2 ? '' : `https://stayodds.com/vote/#${clean.join(',')}`;
}
