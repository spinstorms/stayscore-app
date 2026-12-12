import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import { lightImpact } from './haptics';
import { getMonthShortName } from './insights';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';

/**
 * Shares a named Trip Shortlist (or All Saved) as a real stayodds.com comparison URL
 * (`stayodds.com/?a=...&b=...&c=...`) plus copies the link to the clipboard.
 */
export async function shareTripShortlist(opts: {
  tripName: string;
  hotels: Hotel[];
  targetMonth?: number;
}): Promise<string | null> {
  const { tripName, hotels, targetMonth } = opts;
  if (!hotels.length) return null;

  lightImpact();

  const top = hotels.slice(0, 3);
  let url: string;
  if (top.length === 1) {
    url = `https://stayodds.com/hotel/${encodeURIComponent(top[0].id)}/`;
  } else {
    const qs = [
      `a=${encodeURIComponent(top[0].id)}`,
      `b=${encodeURIComponent(top[1].id)}`,
      ...(top[2] ? [`c=${encodeURIComponent(top[2].id)}`] : []),
    ].join('&');
    url = `https://stayodds.com/?${qs}`;
  }

  const monthSuffix = targetMonth ? ` (${getMonthShortName(targetMonth)})` : '';
  const summaryLines = hotels.slice(0, 5).map((h) => {
    const odds = computeStayOdds(h).greatStayOdds;
    return `• ${h.name}${odds != null ? ` (${odds}% StayOdds)` : ''}`;
  });
  const message = `${tripName}${monthSuffix} — StayOdds Shortlist:\n${summaryLines.join('\n')}\n\nCompare side by side: ${url}`;

  await Clipboard.setStringAsync(url).catch(() => {});

  if (Platform.OS !== 'web') {
    try {
      await Share.share({
        title: `${tripName} — StayOdds`,
        message,
        url,
      });
    } catch {
      // user cancelled share sheet
    }
  }

  return url;
}
