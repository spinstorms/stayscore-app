import cardPhotoSources from '../assets/card-photos/sources.json';

/**
 * Our card photos (assets/card-photos/<id>.webp, bundled and on the website) are cut from one of the hotel's own
 * gallery photos. Shown as the hero, that same gallery photo then came back as the first thumbnail (QA 12 Dec 2026,
 * Capella Bangkok and The Sira). sources.json says which gallery photo each card photo was made from.
 */
const SOURCES = cardPhotoSources as Record<string, string>;

/**
 * One key for every size of the same photo: no query string, no host, and the size parts photo hosts add dropped
 * ("max1920x1080/", "_z", "-1024x768", "_W_1280_853_R5_Q70", "w=2400").
 */
export function photoKey(url: string | null | undefined): string {
  if (!url) return '';
  let raw = String(url).trim();
  // image proxies (Next.js /_next/image, Club Med) carry the real photo in ?url=
  const inner = /[?&]url=([^&#]+)/i.exec(raw);
  if (inner) {
    try {
      raw = decodeURIComponent(inner[1]);
    } catch {
      // keep the outer URL
    }
  }
  const whole = raw.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/([?&])(w|h|width|height|q|quality|format|fm|fit|auto|dpr|rect|crop)=[^&#]*/g, '$1');
  let s = raw.toLowerCase();
  s = s.replace(/^[a-z]+:\/\/[^/]+/, '').split('?')[0].split('#')[0];
  // Storyblok puts its resize after the file (".../galerie-11.jpg/m/1920x0")
  s = s.replace(/\/m(\/[^/]*)?$/, '');
  s = s.replace(/\/(max|square|sq)?\d{2,4}(x\d{2,4})?\//g, '/');
  s = s.replace(/\/(large|medium|small|thumb|thumbnail|original|orig)\//g, '/');
  s = s.replace(/\.(jpe?g|png|webp|avif|gif)$/, '');
  s = s.replace(/(_w_\d+_\d+(_r\d+)?(_q\d+)?)$/, '');
  s = s.replace(/[-_]\d{2,4}x\d{2,4}$/, '');
  s = s.replace(/_(z|b|t|s|m|l|y|o|n)$/, '');
  s = s.replace(/^.*\//, '');
  // nothing telling left of the file name (".../transform/<id>/?io=…", "image"): the whole address without its size parts
  return s && s !== 'image' && s !== 'index' ? s : whole;
}

/** The hotel id behind a card photo URL (…/assets/card-photos/<id>.webp), else null. */
function cardPhotoId(url: string | null | undefined): string | null {
  const m = url ? /\/card-photos\/([a-z0-9-]+)\.webp/i.exec(url) : null;
  return m ? m[1].toLowerCase() : null;
}

/**
 * The gallery without the photo the hero already shows: the hero's own URL (any size of it) and, when the hero is
 * one of our card photos, the gallery photo it was cut from.
 */
export function galleryWithoutHero(hotelId: string | null | undefined, hero: string | null | undefined, gallery: (string | null | undefined)[] | null | undefined): string[] {
  const drop = new Set<string>();
  if (hero) drop.add(photoKey(hero));
  for (const id of [hotelId, cardPhotoId(hero)]) {
    const src = id ? SOURCES[id] : undefined;
    if (src) drop.add(photoKey(src));
  }
  drop.delete('');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of gallery || []) {
    if (!u || typeof u !== 'string') continue;
    const k = photoKey(u);
    if (drop.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(u);
  }
  return out;
}
