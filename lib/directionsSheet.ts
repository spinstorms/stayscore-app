import { openDirections } from './directions';

/**
 * Opens the in-app directions sheet (components/DirectionsSheet.tsx, mounted once in app/_layout.tsx) from anywhere:
 * hotel page, trip board, Around you. Widgets, Siri and deep links still go straight to the maps app
 * (app/+native-intent.tsx calls openDirections in lib/directions.ts).
 */
export type DirectionsTarget = {
  lat: number;
  lng: number;
  name: string;
  /** a StayOdds hotel: its brand logo shows on the sheet and on the map */
  hotelId?: string | null;
  brand?: string | null;
  /** StayOdds % for the map plate */
  pct?: number | null;
  /** a picture for places that have no logo (Around you) */
  photo?: string | null;
  /** a short line under the name, e.g. "Reykjavik, Iceland" */
  subtitle?: string | null;
};

type Listener = (t: DirectionsTarget | null) => void;
const listeners = new Set<Listener>();

export function showDirections(target: DirectionsTarget): void {
  if (!Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
  // no sheet mounted (web preview, or a screen drawn before the root layout): the maps app, as before
  if (!listeners.size) {
    void openDirections(target.lat, target.lng, target.name);
    return;
  }
  listeners.forEach((l) => l(target));
}

export function hideDirections(): void {
  listeners.forEach((l) => l(null));
}

export function onDirections(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** True once the sheet is mounted (it is from app start); callers can fall back to the maps app otherwise. */
export function directionsSheetReady(): boolean {
  return listeners.size > 0;
}

/** Directions to a StayOdds hotel: its brand logo on the sheet and the map. */
export function directionsToHotel(h: { id: string; name: string; lat: number; lng: number; brand?: string | null; location?: string | null; country?: string | null }, pct?: number | null): void {
  showDirections({
    lat: h.lat,
    lng: h.lng,
    name: h.name,
    hotelId: h.id,
    brand: h.brand ?? null,
    pct: pct ?? null,
    subtitle: [h.location, h.country].filter(Boolean).join(', ') || null,
  });
}

/** Directions to an Around you place (lib/aroundYou.ts): its own photo instead of a logo. */
export function directionsToPlace(p: { lat: number; lng: number; name: string; photo?: string | null; about?: string | null }): void {
  showDirections({ lat: p.lat, lng: p.lng, name: p.name, photo: p.photo ?? null, subtitle: p.about ?? null });
}
