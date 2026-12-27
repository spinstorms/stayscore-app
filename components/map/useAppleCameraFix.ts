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

  // Apple reports the camera all through an animated move, and a frame from the middle of one (the zoom already near the
  // aimed one, the centre still on the way from the last hotel) read as a ~400 pt offset that threw every later camera
  // off by kilometres (final test 12 Dec: Around Capella opened on Dao Khanong, Map of Capella on Samut Sakhon). So
  // only the report the map comes to rest on counts: every report restarts a short wait, and the last one is measured.
  const pending = useRef<{ e: MoveEvent | null; timer: ReturnType<typeof setTimeout> | null }>({ e: null, timer: null });
  const measure = useCallback(
    (e: MoveEvent) => {
      const s = sent.current;
      const lat = e.coordinates?.latitude;
      const lng = e.coordinates?.longitude;
      if (!s || lat == null || lng == null || !(width > 0) || Date.now() - s.at > 3000) return;
      // a long flight can pause on its way: that report still has the old zoom, and read as an offset it sent the map
      // hundreds of kilometres past Singapore (27 Dec 2026). Only a report at the zoom asked for is the landing.
      if (e.zoom != null && Math.abs(e.zoom - s.zoom) > 0.25) return;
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
  /** every camera report; `landed` says whether it may be the camera we sent (its zoom is the aimed one) */
  const onCameraMove = useCallback(
    (e: MoveEvent, landed = true) => {
      const p = pending.current;
      p.e = landed ? e : null;
      if (p.timer) clearTimeout(p.timer);
      p.timer = setTimeout(() => {
        p.timer = null;
        const last = p.e;
        p.e = null;
        if (last) measure(last);
      }, 350);
    },
    [measure],
  );

  /** the map is about to redraw (its safe area changed): an animated move it was making is cut short and reports where
   * it stopped, which is no measure of the offset, so forget the camera sent and any report waiting to be measured */
  const cancel = useCallback(() => {
    sent.current = null;
    const p = pending.current;
    p.e = null;
    if (p.timer) clearTimeout(p.timer);
    p.timer = null;
  }, []);
  return { adjust, markSent, onCameraMove, cancel, version };
}
