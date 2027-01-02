import type { Photo } from '../components/HotelPhotoWall';
import { resolveHotelPhotoSource } from './bundledMedia';
import { airportCountry } from './airports';
import { kmBetween } from './planeMath';
import { countryName } from './regionFlags';
import { REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';
import type { WxStopInput } from './weatherDetail';
import { widePhotoUri } from './widePhotos';

/**
 * A real photo of the place you land in (Oliver, 28 Dec 2026), always a bright daytime one
 * ("light and airy"). Only places whose picture is truly of that place: our country
 * photos can be hundreds of miles away (Thailand's is a beach by Phuket, wrong for Bangkok).
 */
const PLACES: { lat: number; lng: number; km: number; photo: Photo; credit: string }[] = [
  {
    // Suvarnabhumi and Don Mueang
    lat: 13.75, lng: 100.6, km: 60,
    photo: { source: { uri: 'https://stayodds.com/assets/places/bangkok.webp' } },
    credit: 'Wat Arun. Photo: กสิณธร ราชโอรส, CC BY-SA 4.0, Wikimedia Commons',
  },
  { lat: 55.95, lng: -3.28, km: 20, photo: { source: { uri: 'https://stayodds.com/assets/places/edinburgh.webp' } }, credit: 'Edinburgh Castle. Photo: Saffron Blaze, CC BY-SA 3.0, Wikimedia Commons' },
  { lat: -8.55, lng: 115.17, km: 70, photo: { source: REGIONAL_PHOTO_ASSETS.indonesia }, credit: 'Rice terraces, Bali. Photo: Vyacheslav Argenberg, CC BY 4.0, Wikimedia Commons' },
  // looked at one by one: each shows the city itself. The circles stop short of Johor Bahru, Batam, Shenzhen and Zhuhai
  { lat: 1.32, lng: 103.87, km: 19, photo: { source: REGIONAL_PHOTO_ASSETS.singapore }, credit: 'Marina Bay Sands. Photo: dronepicr, CC BY 2.0, Wikimedia Commons' },
  { lat: 22.29, lng: 114.08, km: 24, photo: { source: REGIONAL_PHOTO_ASSETS['hong-kong'] }, credit: 'Hong Kong Island. Photo: Matti Blume, CC BY-SA 4.0, Wikimedia Commons' },
  { lat: 22.16, lng: 113.56, km: 8, photo: { source: REGIONAL_PHOTO_ASSETS.macau }, credit: 'Nam Van Lake, Macau. Photo: Diego Delso, CC BY-SA 3.0, Wikimedia Commons' },
  { lat: 25.29, lng: 51.53, km: 30, photo: { source: REGIONAL_PHOTO_ASSETS.qatar }, credit: 'Doha. Photo: Sebbe xy, CC BY-SA 3.0, Wikimedia Commons' },
  { lat: 25.18, lng: 55.27, km: 22, photo: { source: REGIONAL_PHOTO_ASSETS['united-arab-emirates'] }, credit: 'Madinat Jumeirah, Dubai. Photo: Diego Delso, CC BY-SA 3.0, Wikimedia Commons' },
  { lat: 25.04, lng: 121.5, km: 36, photo: { source: REGIONAL_PHOTO_ASSETS.taiwan }, credit: 'Taipei. Photo: AngMoKio, CC BY-SA 3.0, Wikimedia Commons' },
];

export function arrivalPhoto(lat?: number | null, lng?: number | null): { photo: Photo; credit: string } | null {
  if (lat == null || lng == null) return null;
  const hit = PLACES.find((p) => Math.hypot((p.lat - lat) * 111, (p.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180)) <= p.km);
  return hit ? { photo: hit.photo, credit: hit.credit } : null;
}

/** anywhere else you land: the best scored hotel within 40 km, by its own photo, in the same country when we know it */
export function nearHotelPhoto(hotels: Hotel[], stop: Pick<WxStopInput, 'key' | 'lat' | 'lng'>): { uri: string } | number | undefined {
  const iso = airportCountry(/^(?:fly|land)-([A-Z]{3})[@-]/.exec(stop.key)?.[1] ?? '');
  const near = hotels.filter((h) => typeof h.lat === 'number' && typeof h.lng === 'number' && kmBetween(stop, { lat: h.lat, lng: h.lng }) <= 40);
  const home = iso ? near.filter((h) => h.country === countryName(iso)) : [];
  const own = (h: Hotel) => {
    const wide = widePhotoUri(h.id);
    return wide ? { uri: wide } : (resolveHotelPhotoSource(h.id, h.thumbnail) as { uri: string } | number | undefined);
  };
  const best = (home.length ? home : near).map((h) => ({ h, s: computeStayOdds(h).greatStayOdds ?? -1 })).sort((a, b) => b.s - a.s);
  for (const { h } of best) {
    const p = own(h);
    if (p) return p;
  }
  return undefined;
}

/** the place round a stay, for its weather card: the city's own photo, else a well scored hotel close by. Never the hotel you
 *  stay at, whose photo is on the card above (Oliver: never the same thing twice) */
export function aroundPhoto(hotels: Hotel[], at: { lat?: number | null; lng?: number | null; country?: string | null; hotelId?: string }): { uri: string } | number | undefined {
  const city = arrivalPhoto(at.lat, at.lng)?.photo.source as { uri: string } | number | undefined;
  if (city || at.lat == null || at.lng == null) return city;
  const here = { lat: at.lat, lng: at.lng };
  const near = hotels
    .filter((h) => h.id !== at.hotelId && typeof h.lat === 'number' && typeof h.lng === 'number' && (!at.country || h.country === at.country))
    .map((h) => ({ h, km: kmBetween(here, { lat: h.lat, lng: h.lng }) }))
    .filter((x) => x.km <= 40)
    .map((x) => ({ ...x, s: computeStayOdds(x.h).greatStayOdds ?? -1 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .sort((a, b) => a.km - b.km);
  for (const { h } of near) {
    const wide = widePhotoUri(h.id);
    if (wide) return { uri: wide };
  }
  for (const { h } of near) {
    const own = resolveHotelPhotoSource(h.id, h.thumbnail) as { uri: string } | number | undefined;
    if (own) return own;
  }
  return undefined;
}
