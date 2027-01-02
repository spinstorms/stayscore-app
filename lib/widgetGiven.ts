/** What the widgets already have, so the phone is not asked to draw all of them again for nothing (2 Jan 2027). No imports: tested alone. */

const HOUR = 3_600_000;
/** the phone keeps a photo for 14 days; asked again a little before */
const KEEP = 13 * 24 * HOUR;

/** short and the same every time for the same words */
export function shortHash(s: string): string {
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}`;
}

export const givenNote = (what: string, version: string, now: number): string => JSON.stringify({ h: shortHash(what), v: version, at: now });

/** exactly this, to this version of the app, in the last 3 hours (after that it is sent again, for a watch that missed it) */
export function alreadyGiven(note: string | null, what: string, version: string, now: number): boolean {
  try {
    const n = JSON.parse(note || 'null') as { h?: string; v?: string; at?: number } | null;
    return !!n && n.v === version && typeof n.at === 'number' && now >= n.at && now - n.at < 3 * HOUR && n.h === shortHash(what);
  } catch {
    return false;
  }
}

export type PhotoJob = { key: string; url: string };
export type PhotoNotes = { done?: Record<string, { u: string; at: number }>; last?: { h: string; n: number } };

/** the photos the phone may not have yet */
export function photosToAsk(jobs: PhotoJob[], notes: PhotoNotes, now: number): PhotoJob[] {
  return jobs.slice(0, 40).filter((j) => { const d = notes.done?.[j.key]; return !d || d.u !== shortHash(j.url) || now < d.at || now - d.at > KEEP; });
}

/**
 * The phone only says how many it saved, and older versions save a photo under 140 KB again every time. All of them saved: done.
 * Some saved: the others were there already or could not be fetched, so ask once more, and the same number twice is the answer.
 * None saved (no internet, or all there already): nothing was redrawn, so ask again another time.
 */
export function photosAsked(asked: PhotoJob[], saved: number, notes: PhotoNotes, now: number): PhotoNotes {
  const h = shortHash(JSON.stringify(asked));
  const done = Object.fromEntries(Object.entries(notes.done ?? {}).filter(([, d]) => now - d.at <= KEEP));
  if (saved > 0 && (saved >= asked.length || (notes.last?.h === h && notes.last.n === saved))) {
    for (const j of asked) done[j.key] = { u: shortHash(j.url), at: now };
    return { done };
  }
  return { done, last: { h, n: saved } };
}
