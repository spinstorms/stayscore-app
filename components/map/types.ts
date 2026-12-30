import type { Hotel } from '../../lib/types';

export type MapStyleMode = 'hybrid' | 'satellite' | 'standard';

export type PinKind = 'ours' | 'global' | 'saved';

export interface MapBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface MapCameraState {
  latitude: number;
  longitude: number;
  zoom: number;
  latitudeDelta?: number;
  longitudeDelta?: number;
}

export interface NativeHotelMapHandle {
  /** where a place is on the screen right now, in points; null when the map has not come to rest yet or it is round the back of the globe */
  project?(lat: number, lng: number): { x: number; y: number } | null;
  /** `exact`: on iPhone, fit with Apple's own zoom and safe area (appleCameraForView), so the box's centre lands in
   *  the middle of the open part of the map. Used by Around [hotel]; the older fits keep their tuned framing. */
  flyToBounds: (bounds: MapBounds, opts?: { exact?: boolean }) => void;
  flyToHotel: (hotel: Hotel, zoom?: number) => void;
  flyToCoordinates?: (latitude: number, longitude: number, zoom: number) => void;
}

export interface HotelMapProps {
  hotels: Hotel[];
  /** show the blue "you are here" dot (location permission already granted) */
  showUserLocation?: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  colorFor: (h: Hotel) => string;
  /** bounds of the chosen region, used for the starting camera */
  bounds: MapBounds;
  /** optional persisted camera state restored across fold/unfold transitions */
  initialCamera?: MapCameraState | null;
  /** called as the user pans/zooms so camera state can be preserved */
  onCameraMove?: (cam: MapCameraState) => void;
  /** StayOdds % score (0-100) for zoomed-in score-pill pins */
  scoreFor?: (h: Hotel) => number | null;
  /** a short price a night for the chosen dates ("£480"), shown on the pin; null when not priced */
  priceFor?: (h: Hotel) => string | null;
  /** map imagery style: hybrid (satellite + labels), satellite (imagery only), or standard streets */
  mapStyle?: MapStyleMode;
  /** legacy boolean alias for satellite/hybrid vs street */
  satellite?: boolean;
  /** which StayOdds pin to draw: our filmed stays (orange), every other hotel (teal), or saved (rose) */
  pinKind?: (h: Hotel) => PinKind;
  /**
   * How much of each edge our own panels cover (points): the side panel on iPad / open Duo, the bottom sheet on
   * phones. flyToBounds / flyToHotel fit the place into the part of the map you can see, never under a panel.
   */
  coverInsets?: CoverInsets;
  /** Around [hotel] places (Map tab): numbered dots in each category's colour; a tap calls onPlacePress */
  places?: MapPlace[];
  onPlacePress?: (id: string) => void;
  /** the hotel the map is about (the Around [hotel] stay): its plate always shows and everything else makes way */
  focusId?: string | null;
  /** other things floating over the map (the "Search this area" pill), in screen points: pins keep out from under them */
  avoidRects?: { x: number; y: number; w: number; h: number }[];
  /** iOS: points a full-height side panel covers on the map's left (iPad landscape, open Duo), 0 without one. The
   * native map keeps them out of its safe area, so MapKit centres right of the panel and Apple's Legal stays clear */
  leadingInset?: number;
}

export interface MapPlace {
  id: string;
  lat: number;
  lng: number;
  /** short text on the dot, e.g. "3" */
  label: string;
  name: string;
  about?: string | null;
  color: string;
  /** the number's colour on it (white when left out) */
  ink?: string;
}

export interface CoverInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function cameraFor(b: MapBounds) {
  const lat = (b.minLat + b.maxLat) / 2;
  const lng = (b.minLng + b.maxLng) / 2;
  const span = Math.max(b.maxLat - b.minLat, (b.maxLng - b.minLng) / 2);
  // rough zoom from the region's size: world ~1.4, a country ~5, an island group ~7
  const zoom = Math.max(1.2, Math.min(9.5, Math.log2(360 / Math.max(span, 0.4)) - 0.4));
  return { coordinates: { latitude: lat, longitude: lng }, zoom };
}

// Web Mercator, 0..1 across the world (256-point tiles at zoom 0, as Apple and Google maps use)
export const mx = (lng: number) => (lng + 180) / 360;
export const my = (lat: number) => {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return (1 - Math.log(Math.tan(Math.PI / 4 + r / 2)) / Math.PI) / 2;
};
export const lngOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Camera that shows the whole of `b` inside the part of the map our panels leave open (Oliver, 6 Dec 2026: "Map of
 * Bali" put Bali under the side panel). Falls back to cameraFor() when the map's size isn't known.
 */
export function cameraForView(b: MapBounds, w: number, h: number, cover?: CoverInsets, maxZoom = 15) {
  if (!(w > 0 && h > 0)) return cameraFor(b);
  const c = cover ?? { top: 0, right: 0, bottom: 0, left: 0 };
  // a small picture of a map (Make a widget) is itself less than 120 high: its hotels stood outside it
  const visW = Math.max(Math.min(120, w * 0.3), w - c.left - c.right);
  const visH = Math.max(Math.min(120, h * 0.3), h - c.top - c.bottom);
  const dx = Math.max(1e-6, Math.abs(mx(b.maxLng) - mx(b.minLng)));
  const dy = Math.max(1e-6, Math.abs(my(b.minLat) - my(b.maxLat)));
  // 88% of the open area, so the edge hotels aren't flush against a panel
  const zoom = Math.max(1.2, Math.min(maxZoom, Math.log2(Math.min((visW * 0.88) / (dx * 256), (visH * 0.88) / (dy * 256)))));
  return shiftForCover((b.minLat + b.maxLat) / 2, (b.minLng + b.maxLng) / 2, zoom, cover);
}

/** Camera centre that puts (lat, lng) in the middle of the open part of the map at this zoom. */
export function shiftForCover(lat: number, lng: number, zoom: number, cover?: CoverInsets) {
  const c = cover ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const world = 256 * Math.pow(2, zoom);
  // the open area's centre sits (left-right)/2 right of and (top-bottom)/2 below the map's centre
  const x = mx(lng) - (c.left - c.right) / 2 / world;
  const y = my(lat) - (c.top - c.bottom) / 2 / world;
  return { coordinates: { latitude: latOf(Math.max(0.001, Math.min(0.999, y))), longitude: lngOf(((x % 1) + 1) % 1) }, zoom };
}

/**
 * Google's map stops zooming out at about 3 on a phone, however far out it is asked to go, so a long route does not fit
 * and the middle worked out for the wider view left the plane cut off at the edge (London to Bangkok on the flight board,
 * 29 Dec 2026). The camera for the zoom it really has: the whole route when it fits, else `keep` (the plane) a fifth of the
 * way into the open part of the map with the way to `to` in front of it.
 */
export function cameraHeldAt(pts: { lat: number; lng: number }[], keep: { lat: number; lng: number }, to: { lat: number; lng: number }, zoom: number, w: number, h: number, cover: CoverInsets) {
  const world = 256 * Math.pow(2, zoom);
  const visW = Math.max(Math.min(120, w * 0.3), w - cover.left - cover.right) / world;
  const xs = pts.map((p) => mx(p.lng));
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  let cx = (lo + hi) / 2;
  if (hi - lo > visW) {
    const dir = mx(to.lng) >= mx(keep.lng) ? 1 : -1;
    cx = mx(keep.lng) + dir * visW * 0.3;
    // near the end the destination is the edge, so there is never empty map beyond it
    const last = mx(to.lng) - dir * visW * 0.45;
    cx = dir > 0 ? Math.min(cx, Math.max(last, mx(keep.lng))) : Math.max(cx, Math.min(last, mx(keep.lng)));
  }
  const ys = pts.filter((_, i) => Math.abs(xs[i] - cx) <= visW / 2).map((p) => my(p.lat)).concat(my(keep.lat));
  let cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // a short wide board (a phone stood like a tent): what is in sight can still be taller than the open part, and the middle
  // of it put the plane under the title pill (AM 8, 30 Dec 2026). The plane stays inside the open part
  const visH = Math.max(Math.min(120, h * 0.3), h - cover.top - cover.bottom) / world;
  if (Math.max(...ys) - Math.min(...ys) > visH) cy = Math.max(my(keep.lat) - visH / 2, Math.min(my(keep.lat) + visH / 2, cy));
  return shiftForCover(latOf(cy), lngOf(cx), zoom, cover);
}

/**
 * expo-maps on iPhone turns `zoom` into an MKCoordinateRegion with BOTH spans 360 / 2^zoom degrees, and MapKit then
 * fits that square-in-degrees region inside the map (its latitude span stretched by 1 / cos(latitude) on the
 * Mercator map). So the same number frames very differently from Google's 256-point tile zoom, and depends on the
 * map's size and shape. This turns a tile zoom (what cameraForView and the fit maths here work in) into the number
 * Apple Maps needs to show the same scale in a map `w` × `h` points at latitude `lat`.
 */
export function appleZoomFor(tileZoom: number, w: number, h: number, lat: number): number {
  if (!(w > 0 && h > 0)) return tileZoom;
  // points per degree of longitude the tile zoom means
  const want = (256 * Math.pow(2, tileZoom)) / 360;
  const c = Math.max(-84, Math.min(84, lat));
  const rad = Math.PI / 180;
  // Mercator height of a latitude, in degrees of longitude
  const Y = (phi: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-89.5, Math.min(89.5, phi)) * rad) / 2)) / rad;
  // MapKit shows the whole S × S degree region, so its scale is set by whichever side is tighter
  const scaleFor = (S: number) => Math.min(w / S, h / Math.max(1e-9, Y(c + S / 2) - Y(c - S / 2)));
  // a region past a pole isn't valid (MapKit then frames something else entirely: the book view showed only Europe for
  // a London to Thailand trip), so the span stops short of it
  const maxS = Math.max(0.001, Math.min(359, 2 * (89.5 - Math.abs(c))));
  if (scaleFor(maxS) >= want) return Math.log2(360 / maxS);
  let lo = 1e-7;
  let hi = maxS;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (scaleFor(mid) > want) lo = mid;
    else hi = mid;
  }
  return Math.log2(360 / ((lo + hi) / 2));
}

/**
 * Apple's map (SwiftUI Map) centres and fits its camera inside its own safe area, not the whole view. On the iPhone
 * Duo the clock and wifi column down the right edge is safe area, so every fitted Apple map sat 70 to 90pt left of
 * where we meant and a little too far out (Oliver 11 Dec: the plane under the flight board's buttons). Fit in the
 * part MapKit really uses: the view less `safe` (the window's safe area where it overlaps the map, from
 * useMapSafeArea), with the covers measured from that part, then convert to Apple's zoom.
 */
export function appleCameraForView(b: MapBounds, w: number, h: number, cover: CoverInsets, maxZoom: number, safe?: CoverInsets | null, held?: { zoom: number; pts: { lat: number; lng: number }[]; keep: { lat: number; lng: number }; to: { lat: number; lng: number } } | null) {
  const s = safe ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const { w: W, h: H } = applePart(w, h, safe);
  const c = {
    top: Math.max(0, cover.top - s.top),
    right: Math.max(0, cover.right - s.right),
    bottom: Math.max(0, cover.bottom - s.bottom),
    left: Math.max(0, cover.left - s.left),
  };
  let cam = cameraForView(b, W, H, c, maxZoom);
  // Apple's map has a furthest view too (`held.zoom`, once it has shown it): frame for the view it really gives
  if (held && cam.zoom < held.zoom) cam = cameraHeldAt(held.pts, held.keep, held.to, held.zoom, W, H, c);
  return { ...cam, zoom: appleZoomFor(cam.zoom, W, H, cam.coordinates.latitude) };
}

/** The part of the view Apple's map works in: the view less the safe area. */
export function applePart(w: number, h: number, safe?: CoverInsets | null) {
  const s = safe ?? { top: 0, right: 0, bottom: 0, left: 0 };
  return { w: Math.max(Math.min(120, w), w - s.left - s.right), h: Math.max(Math.min(120, h), h - s.top - s.bottom) };
}

/** The tile zoom Apple's map really shows, from the degrees of longitude it says are across a map `w` points wide. */
export function tileZoomOfSpan(longitudeDelta: number, w: number): number {
  return Math.log2((360 * w) / (256 * longitudeDelta));
}

/** The tile zoom an Apple zoom stands for (the other way round from appleZoomFor). */
export function tileZoomOfApple(appleZoom: number, w: number, h: number, lat: number): number {
  let lo = -2;
  let hi = 22;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    // (<=: past the furthest region MapKit takes, many tile zooms share one Apple zoom, and the closest is the one shown)
    if (appleZoomFor(mid, w, h, lat) <= appleZoom) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
