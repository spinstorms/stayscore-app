import { hotelsInVideo } from '../components/video/VideoHotels';
import { youtubeId } from '../components/video/youtube';
import type { Hotel, VideoItem } from './types';

/** One Short on a hotel page: id, title and when it went up (when the channel list knows). */
export type HotelShortItem = { id: string; title: string; date?: string };

let memo: { shorts: VideoItem[]; hotels: Hotel[]; map: Map<string, HotelShortItem[]> } | null = null;

/**
 * Every Short of ours that features this hotel, newest first (Oliver 14 Dec 2026: the channel has 13 Park Hyatt
 * Maldives Shorts and the page showed one). The hotel's own linked Shorts, plus each channel Short the Videos screen
 * already matches to it (its film id, or its name or hashtag in the title).
 */
export function shortsForHotel(h: Hotel, channelShorts: VideoItem[], hotels: Hotel[]): HotelShortItem[] {
  if (!memo || memo.shorts !== channelShorts || memo.hotels !== hotels) {
    const map = new Map<string, HotelShortItem[]>();
    for (const v of channelShorts) {
      const id = youtubeId(v.url) || v.id;
      if (!id) continue;
      for (const x of hotelsInVideo(v, hotels)) {
        const list = map.get(x.id) ?? [];
        list.push({ id, title: v.title, date: v.publishedDate });
        map.set(x.id, list);
      }
    }
    memo = { shorts: channelShorts, hotels, map };
  }
  const out: HotelShortItem[] = [...(memo.map.get(h.id) ?? [])];
  for (const s of h.shorts ?? []) {
    const id = youtubeId(s.url) || s.id;
    if (id && !out.some((o) => o.id === id)) out.push({ id, title: s.title });
  }
  if (h.coverageType === 'Short Tour' && h.videoId && !out.some((o) => o.id === h.videoId)) out.push({ id: h.videoId, title: h.name });
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

/** "Morning from Park Hyatt Maldives" without the emoji and hashtags */
export function cleanShortTitle(t: string): string {
  return t
    .replace(/#\S+/g, '')
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+([?!.,…])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
