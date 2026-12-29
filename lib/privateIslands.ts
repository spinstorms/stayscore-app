import { distanceKm, type LatLng } from './nearby';

/**
 * A resort's own second island (Oliver, 27 Dec 2026: "for any of the Maldives islands, you should look for private islands
 * ... which belongs to them and they use"). Only islands the resort itself, or a trusted source, says are its own;
 * positions from OpenStreetMap. Wikipedia knows none of them, so they are kept here.
 */
export type PrivateIsland = { name: string; /** a real picture of this very island, never of the hotel's main one */ photo?: string; /** all our pictures of it, whole, for the island's own page */ photos?: string[]; /** only when the map is sure which island it is */ at?: LatLng; /** the hotel's own, let as a whole island, or shared by a few hotels of one group */ use: 'guests' | 'rent' | 'shared' };

const ISLANDS: Record<string, PrivateIsland[]> = {
  'w-maldives': [// Novi's photo of the island (Oliver gave the yes, 29 Dec 2026)
    { name: 'Gaathafushi', photo: 'https://uncharteditinerary.com/assets/places/gaathafushi-beach.webp', photos: ['https://uncharteditinerary.com/assets/places/gaathafushi-1.webp', 'https://uncharteditinerary.com/assets/places/gaathafushi-2.webp', 'https://uncharteditinerary.com/assets/places/gaathafushi-3.webp'], at: { lat: 4.0237, lng: 72.8107 }, use: 'guests' }],
  'ja-manafaru': [
    { name: 'Medhafushi', at: { lat: 7.0107, lng: 72.9347 }, use: 'guests' },
    { name: 'Govvafushi', at: { lat: 7.0126, lng: 72.9194 }, use: 'guests' },
  ],
  'six-senses-kanuhura': [{ name: 'Masleggihuraa', at: { lat: 5.5439, lng: 73.501 }, use: 'guests' }],
  'como-maalifushi': [{ name: 'Lavadhoo', at: { lat: 2.3056, lng: 73.2913 }, use: 'guests' }],
  'outrigger-maldives-maafushivaru-resort': [{ name: 'Lonubo', at: { lat: 3.6034, lng: 72.9007 }, use: 'guests' }],
  'four-seasons-kuda-huraa': [{ name: 'Urja Naturopathy Island', at: { lat: 4.3306, lng: 73.5965 }, use: 'guests' }],
  'coco-palm-dhuni-kolhu-maldives': [{ name: 'Embudhoo', use: 'guests' }],
  'here-baa-atoll': [{ name: 'Nowhere', use: 'rent' }],
  'anantara-dhigu-maldives': [{ name: 'Gulhifushi', use: 'shared' }],
  'anantara-veli-maldives': [{ name: 'Gulhifushi', use: 'shared' }],
  'cheval-blanc-randheli': [{ name: 'Cheval Blanc Private Island', at: { lat: 5.6989, lng: 73.3354 }, use: 'rent' }],
  'waldorf-astoria-maldives': [{ name: 'Ithaafushi, The Private Island', at: { lat: 4.0088, lng: 73.4034 }, use: 'rent' }],
  'four-seasons-landaa-giraavaru': [{ name: 'Voavah', at: { lat: 5.3165, lng: 73.0778 }, use: 'rent' }],
};

export function privateIslands(hotel: LatLng & { id: string }): (PrivateIsland & { km: number | null })[] {
  return (ISLANDS[hotel.id] ?? []).map((x) => ({ ...x, km: x.at ? distanceKm(hotel, x.at) : null })).sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
}

export const ISLAND_USE = { guests: "The hotel's own private island", rent: 'A whole island to rent', shared: 'A picnic island shared with its sister hotels' } as const;
