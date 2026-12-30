import { router } from 'expo-router';
import { tabUnder } from './mapFromHotel';
import { routes } from './nav';

/** The map, from a page outside the bar (a hotel, an award list): on top of the tab that page was opened from, so Back
 *  returns to the page and then to where you were. It went Home, on both kinds of phone (30 Dec 2026). */
export function openMapFrom(navigation: { getState: () => unknown }, params: Record<string, string>, back: string) {
  const tab = tabUnder((navigation.getState() as { routes?: never[] } | undefined)?.routes);
  const ios = process.env.EXPO_OS === 'ios';
  // dismissTo, not navigate: navigate put a second copy of all the tabs on top of the page (30 Dec 2026)
  router.dismissTo(
    { pathname: ios && tab ? `/(tabs)/${tab}/map` : routes.mapFromPage, params: { ...params, t: String(Date.now()), ...(tab ? { back, tab } : null) } } as never,
    { withAnchor: true }, // on top of the tab's own page, not in its place
  );
}
