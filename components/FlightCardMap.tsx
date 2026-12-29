/** web: the flight card keeps its static map (the live satellite map is native only) */
export default function FlightCardMap(_: { flagNames?: boolean; from: { lat: number; lng: number }; to: { lat: number; lng: number }; width: number; height: number; progress: number | null; plane?: { lat: number; lng: number; name: string; trail?: [number, number][] } | null; color: string; onTap?: () => void; box?: { x: number; y: number; w: number; h: number }; open?: boolean; fly?: number; north?: number; flyLift?: number; flyZoomMin?: number; codes?: [string, string]; dark?: boolean; bleed?: { x: number; y: number; /** also while the whole globe shows */ always?: boolean }; onNear?: (near: boolean) => void; onSpots?: (s: import('../lib/mapCorner').MapSpots) => void }) {
  return null;
}
