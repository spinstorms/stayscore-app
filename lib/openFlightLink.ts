/** The link a flight's own card, notification and widget open: that flight, never whichever one the page would pick
 *  (Oliver's Pixel, 30 Dec 2026: the Aeromexico notification opened the Thailand trip). */
export function openFlightLink(leg: { carrier?: string; date?: string }): string {
  const c = (leg.carrier || '').replace(/\s+/g, '').toUpperCase();
  return c ? `stayodds://flights?carrier=${encodeURIComponent(c)}${leg.date ? `&date=${leg.date}` : ''}` : 'stayodds://flights';
}
