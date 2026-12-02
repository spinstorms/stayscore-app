import { AppState } from 'react-native';

/**
 * Share › StayOdds on iPhone (the share extension in 1.2.1+ builds) leaves the shared page title / link for
 * the app. When the app comes to the front we turn it into a hotel search: "Four Seasons Resort Bali at Sayan
 * | Luxury Hotel" → "Four Seasons Resort Bali at Sayan". Older builds have no extension and this does nothing.
 */
type Bridge = { getPendingShare?: () => Promise<string | null> };

function bridge(): Bridge | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
  } catch {
    return null;
  }
}

/** The hotel name to search for, from a shared title and/or link. */
export function shareToQuery(text: string): string | null {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const title = lines.find((l) => !/^https?:\/\//i.test(l));
  if (title) {
    const q = title
      .split(/\s+[|·–—-]\s+/)[0]
      .replace(/\b(official site|book (now|direct)|luxury hotel|hotel deals?)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (q.length >= 3) return q.slice(0, 80);
  }
  const url = lines.find((l) => /^https?:\/\//i.test(l));
  if (url) {
    try {
      const m = url.match(/^https?:\/\/([^/?#]+)([^?#]*)/i);
      const host = (m?.[1] || '').replace(/^www\./, '');
      const path = decodeURIComponent(m?.[2] || '');
      // Google/Apple Maps place links carry the name in the path or q=
      const q = url.match(/[?&](?:q|query)=([^&]+)/i)?.[1];
      if (q) return decodeURIComponent(q.replace(/\+/g, ' ')).slice(0, 80);
      const words = path.split(/[/_-]+/).filter((w) => /^[a-z]{3,}$/i.test(w) && !/^(hotels?|en|gb|us|html?|rooms?|resorts?)$/i.test(w));
      const fromPath = words.slice(-4).join(' ');
      if (fromPath.length >= 4) return fromPath;
      return host.split('.')[0] || null;
    } catch {
      return null;
    }
  }
  return null;
}

export function watchPendingShares(open: (query: string) => void): () => void {
  const check = async () => {
    const b = bridge();
    if (!b?.getPendingShare) return;
    try {
      const text = await b.getPendingShare();
      const q = text ? shareToQuery(text) : null;
      if (q) open(q);
    } catch {
      // nothing shared
    }
  };
  void check();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') void check();
  });
  return () => sub.remove();
}
