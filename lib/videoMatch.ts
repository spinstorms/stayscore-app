// @ts-ignore node's test runner needs the .ts extension
import { youtubeId } from '../components/video/youtube.ts';
import type { Hotel, VideoItem } from './types';

/**
 * Which hotels a video shows. The answers are the same as when every video was read against every hotel, but the hotel
 * names are prepared once: that took 1.7 seconds on Android the first time a hotel opened (27 Dec 2026).
 */
type Index = {
  /** hotels with a film, a Short or a review of their own, in list order */
  linked: { at: number; videoId?: string | null; ids: (string | undefined)[]; urls: string }[];
  /** names to look for, by their first 6 letters: `plain` in the title, `glued` in the title without spaces */
  plain: Map<string, { word: string; at: number }[]>;
  glued: Map<string, { word: string; at: number }[]>;
};
const indexes = new WeakMap<Hotel[], Index>();
const LEAD = 6;
const glue = (x: string) => x.replace(/[^a-z0-9]/g, '');

function indexFor(hotels: Hotel[]): Index {
  const known = indexes.get(hotels);
  if (known) return known;
  const ix: Index = { linked: [], plain: new Map(), glued: new Map() };
  const put = (map: Index['plain'], word: string, at: number) => {
    const lead = word.slice(0, LEAD);
    const list = map.get(lead);
    if (list) list.push({ word, at });
    else map.set(lead, [{ word, at }]);
  };
  hotels.forEach((h, at) => {
    if (h.videoId || h.shorts?.length || h.youtubeReviews?.length) {
      ix.linked.push({
        at,
        videoId: h.videoId,
        ids: (h.shorts ?? []).map((s) => s.id),
        urls: [...(h.shorts ?? []).map((s) => s.url), ...(h.youtubeReviews ?? []).map((r) => r.sourceUrl)].filter(Boolean).join('\n'),
      });
    }
    const short = h.name.split(',')[0].replace(/^The\s+/i, '').trim().toLowerCase();
    // "Park Hyatt Maldives Hadahaa" is "Park Hyatt Maldives" in a Short's title: try the first 3 words too
    const first3 = short.split(/\s+/).slice(0, 3).join(' ');
    const three = first3.split(' ').length === 3;
    // hashtags drop the spaces: "#Parkhyattmaldives" (Oliver 14 Dec: 13 Park Hyatt Shorts, the hotel listed one)
    const tightShort = glue(short);
    const tightFirst = glue(first3);
    if (short.length >= 6) put(ix.plain, short, at);
    if (three && first3.length >= 12 && first3 !== short) put(ix.plain, first3, at);
    if (tightShort.length >= 12) put(ix.glued, tightShort, at);
    if (three && tightFirst.length >= 12 && tightFirst !== tightShort) put(ix.glued, tightFirst, at);
  });
  indexes.set(hotels, ix);
  return ix;
}

/**
 * The hotels a video features (Oliver 5 Dec: "see the rating straight from the video"). Matched by the
 * hotel's own film, its Shorts, or its name in the video title; our own stays first, at most 3.
 */
export function hotelsInVideo(v: VideoItem, hotels: Hotel[]): Hotel[] {
  const ix = indexFor(hotels);
  const id = youtubeId(v.url) || v.id;
  const found = new Set<number>();
  for (const h of ix.linked) {
    if ((h.videoId && (h.videoId === id || h.videoId === v.id)) || h.ids.includes(id) || (id && h.urls.includes(id))) found.add(h.at);
  }
  if (!found.size) {
    const title = (v.title || '').toLowerCase();
    const look = (text: string, map: Index['plain']) => {
      for (let i = 0; i + LEAD <= text.length; i++) {
        for (const n of map.get(text.slice(i, i + LEAD)) ?? []) if (text.startsWith(n.word, i)) found.add(n.at);
      }
    };
    look(title, ix.plain);
    look(glue(title), ix.glued);
  }
  const seen = new Set<string>();
  return [...found]
    .sort((a, b) => a - b)
    .map((at) => hotels[at])
    .filter((h) => !seen.has(h.id) && !!seen.add(h.id))
    .sort((a, b) => Number(!!b.visitedByUs) - Number(!!a.visitedByUs))
    .slice(0, 3);
}
