/**
 * When to download the whole hotel list again (3.4 MB). The website's data-version.json (55 bytes) says when the list
 * really changed, so a copy that is only old is kept (Oliver, 26 Dec 2026: "the app is not downloading all of the
 * information every time it opens, is it?" It was, for anyone who opened it after 12 hours).
 * Once a week it is fetched whatever the version says, in case a change slipped past it.
 */
export const FULL_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

export function keepSavedList(x: { savedVersion?: string | null; siteVersion?: string | null; fullAt?: number | null; now: number }): boolean {
  if (!x.savedVersion || !x.siteVersion || x.savedVersion !== x.siteVersion) return false;
  const age = x.now - (x.fullAt || 0);
  return age >= 0 && age < FULL_REFRESH_MS;
}
