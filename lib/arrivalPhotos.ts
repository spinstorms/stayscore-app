import type { Photo } from '../components/HotelPhotoWall';
import { REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';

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
  { lat: -8.55, lng: 115.17, km: 70, photo: { source: REGIONAL_PHOTO_ASSETS.indonesia }, credit: 'Rice terraces, Bali. Photo: Vyacheslav Argenberg, CC BY 4.0, Wikimedia Commons' },
];

export function arrivalPhoto(lat?: number | null, lng?: number | null): { photo: Photo; credit: string } | null {
  if (lat == null || lng == null) return null;
  const hit = PLACES.find((p) => Math.hypot((p.lat - lat) * 111, (p.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180)) <= p.km);
  return hit ? { photo: hit.photo, credit: hit.credit } : null;
}
