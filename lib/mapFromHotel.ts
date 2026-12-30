type Nav = { name: string; state?: { index?: number; routes: Nav[] } };

/** The tab a hotel page was opened from, read from what lies under it: "(compare)", or null when nothing is there yet
 *  (a widget or a link opened the hotel straight away). */
export function tabUnder(routes: readonly Nav[] | undefined): string | null {
  const tabs = routes?.find((r) => r.name === '(tabs)')?.state;
  const name = tabs?.routes[tabs.index ?? 0]?.name ?? null;
  return name && ['(trip)', '(trips)', '(flights)', '(explore)', '(compare)'].includes(name) ? name : null;
}

/** Where each tab starts (Android goes back to it before the hotel is put on top again). */
export const TAB_START: Record<string, string> = { '(trip)': '/', '(trips)': '/my-trips', '(flights)': '/my-flights', '(explore)': '/explore', '(compare)': '/compare' };
