import { setPendingSharedFile } from '../lib/bookingImportNative';
import { openDirections } from '../lib/directions';

/**
 * A booking PDF or screenshot opened with StayOdds ("Open in StayOdds" / Share › StayOdds) arrives as a file link.
 * It is not a screen, so it is handed to the Trip Planner's booking import instead.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/^(file|content):\/\//i.test(path)) {
      setPendingSharedFile(path);
      return '/my-trips';
    }
    // "Drive there" from a widget, Siri or a Live Activity: open the maps app, and show the hotel underneath
    const m = path.match(/^(?:stayodds:\/\/|\/)?directions\?(.*)$/i);
    if (m) {
      const q: Record<string, string> = {};
      for (const part of m[1].split('&')) {
        const [k, v = ''] = part.split('=');
        if (k) q[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      }
      const lat = Number(q.lat);
      const lng = Number(q.lng);
      if (q.lat && q.lng && Number.isFinite(lat) && Number.isFinite(lng)) void openDirections(lat, lng, q.name || undefined);
      const id = q.id;
      return id ? `/hotel/${id}` : '/';
    }
  } catch {
    // fall through to normal routing
  }
  return path;
}
