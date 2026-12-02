import { setPendingSharedFile } from '../lib/bookingImportNative';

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
  } catch {
    // fall through to normal routing
  }
  return path;
}
