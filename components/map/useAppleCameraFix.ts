import { useCallback, useRef, useState } from 'react';
import { latOf, lngOf, mx, my } from './types';

type Cam = { coordinates: { latitude?: number; longitude?: number }; zoom?: number };
type MoveEvent = { coordinates?: { latitude?: number; longitude?: number }; zoom?: number; longitudeDelta?: number };

/**
 * Apple's map doesn't put the camera's centre in the middle of the view: it uses the middle of its own safe area,
 * which on the iPhone Duo (clock column, sheets) we can't read from JS. So measure it: after we move the camera, the
 * map reports the region it really shows; the gap between that region's centre and the centre we sent is a fixed
 * offset in points. Every camera sent afterwards is shifted by it, and the first one is sent again (`version` ticks).
 * Only the first report after each move we made counts, so a pan by hand never changes it.
 */
export function useAppleCameraFix(width: number) {
  const corr = useRef<{ x: number; y: number; world: number; zoom: number } | null>(null);
  const sent = useRef<{ lat: number; lng: number; zoom: number; at: number } | null>(null);
  const [version, setVersion] = useState(0);

  const adjust = useCallback(<T extends Cam>(cam: T): T => {
    const c = corr.current;
    const lat = cam.coordinates.latitude;
    const lng = cam.coordinates.longitude;
    if (!c || lat == null || lng == null) return cam;
    const world = c.world * Math.pow(2, (cam.zoom ?? c.zoom) - c.zoom);
    const x = mx(lng) - c.x / world;
    const y = Math.max(0.001, Math.min(0.999, my(lat) - c.y / world));
    return { ...cam, coordinates: { latitude: latOf(y), longitude: lngOf(((x % 1) + 1) % 1) } };
  }, []);

  /** call with the camera actually sent (after adjust) */
  const markSent = useCallback((cam: Cam) => {
    const { latitude, longitude } = cam.coordinates;
    if (latitude == null || longitude == null) return;
    sent.current = { lat: latitude, lng: longitude, zoom: cam.zoom ?? 0, at: Date.now() };
  }, []);

  const onCameraMove = useCallback(
    (e: MoveEvent) => {
      const s = sent.current;
      const lat = e.coordinates?.latitude;
      const lng = e.coordinates?.longitude;
      if (!s || lat == null || lng == null || !(width > 0) || Date.now() - s.at > 2500) return;
      sent.current = null;
      const lonDelta = e.longitudeDelta ?? (e.zoom != null ? 360 / Math.pow(2, e.zoom) : 0);
      if (!(lonDelta > 0) || lonDelta >= 360) return;
      const world = (width * 360) / lonDelta;
      let dx = mx(lng) - mx(s.lng);
      if (dx > 0.5) dx -= 1;
      if (dx < -0.5) dx += 1;
      const ex = dx * world;
      const ey = (my(lat) - my(s.lat)) * world;
      // already right, or too far out to be this offset (someone moved the map)
      const prev = corr.current;
      if (Math.abs(ex) < 3 && Math.abs(ey) < 3) return;
      if (Math.abs(ex) > 400 || Math.abs(ey) > 400) return;
      // the offset doesn't depend on where we aim, so it's measured whole each time (not added up)
      corr.current = { x: ex, y: ey, world, zoom: s.zoom };
      if (!prev || Math.abs(prev.x - ex) > 2 || Math.abs(prev.y - ey) > 2) setVersion((v) => v + 1);
    },
    [width],
  );

  return { adjust, markSent, onCameraMove, version };
}
