import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { cameraFor, type HotelMapProps, type MapBounds, type NativeHotelMapHandle } from './types';

/**
 * Web 3D satellite Earth globe using MapLibre GL JS v5 (globe projection + Esri World Imagery),
 * mirroring Apple Maps' 3D satellite globe on iOS for web previews and App Store screenshots.
 * Native iOS and Android always bundle NativeHotelMap.native.tsx instead of this file.
 */
export const nativeMapAvailable = true;

const MAPLIBRE_JS = 'https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.js';
const MAPLIBRE_CSS = 'https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.css';

let maplibrePromise: Promise<any> | null = null;
function loadMapLibre(): Promise<any> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const w = window as any;
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  if (maplibrePromise) return maplibrePromise;

  maplibrePromise = new Promise((resolve) => {
    if (!document.querySelector('link[data-so-ml]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = MAPLIBRE_CSS;
      link.setAttribute('data-so-ml', '1');
      document.head.appendChild(link);
    }
    const existing = document.querySelector('script[data-so-ml]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).maplibregl || null));
      existing.addEventListener('error', () => resolve(null));
      return;
    }
    const script = document.createElement('script');
    script.src = MAPLIBRE_JS;
    script.async = true;
    script.setAttribute('data-so-ml', '1');
    script.onload = () => resolve((window as any).maplibregl || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return maplibrePromise;
}

export const NativeHotelMap = forwardRef<NativeHotelMapHandle, HotelMapProps>(
  function NativeHotelMapWeb({ hotels, selectedId, onSelect, pinKind, bounds }, ref) {
    const hostRef = useRef<any>(null);
    const mapRef = useRef<any>(null);
    const onSelectRef = useRef(onSelect);
    onSelectRef.current = onSelect;
    const { width: winW, height: winH } = useWindowDimensions();

    const geojson = useMemo(() => {
      const features = hotels
        .filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat !== 0 || h.lng !== 0))
        .map((h) => {
          const kind = pinKind ? pinKind(h) : h.visitedByUs ? 'ours' : 'global';
          return {
            type: 'Feature',
            properties: {
              id: h.id,
              kind,
              sortKey: h.id === selectedId ? 3 : kind === 'ours' ? 2 : kind === 'saved' ? 1 : 0,
              selected: h.id === selectedId ? 1 : 0,
            },
            geometry: { type: 'Point', coordinates: [h.lng, h.lat] },
          };
        });
      return { type: 'FeatureCollection', features };
    }, [hotels, pinKind, selectedId]);

    const geojsonRef = useRef(geojson);
    geojsonRef.current = geojson;

    const getPadding = () => {
      if (winW >= 600) {
        return {
          top: 20,
          bottom: 20,
          left: Math.min(460, Math.round(winW * 0.44)),
          right: 16,
        };
      }
      return { top: 75, bottom: 265, left: 0, right: 0 };
    };

    useImperativeHandle(ref, () => ({
      flyToBounds(nextBounds: MapBounds) {
        const m = mapRef.current;
        if (!m) return;
        const isWorld = nextBounds.maxLng - nextBounds.minLng > 240;
        if (isWorld) {
          m.easeTo({
            center: [winW >= 600 ? 42 : 30, 21],
            zoom: winW >= 950 ? 1.55 : winW >= 600 ? 1.15 : 1.28,
            padding: getPadding(),
            duration: 600,
          });
          return;
        }
        const cam = cameraFor(nextBounds);
        m.easeTo({
          center: [cam.coordinates.longitude, cam.coordinates.latitude],
          zoom: Math.max(1.3, cam.zoom - 0.3),
          padding: getPadding(),
          duration: 600,
        });
      },
      flyToHotel(hotel, zoom = 6) {
        const m = mapRef.current;
        if (!m) return;
        m.easeTo({
          center: [hotel.lng, hotel.lat],
          zoom: Math.min(12, zoom),
          padding: getPadding(),
          duration: 700,
        });
      },
    }));

    useEffect(() => {
      let alive = true;
      loadMapLibre().then((ml) => {
        if (!alive || !ml || !hostRef.current) return;
        const container = hostRef.current as HTMLElement;
        const isWorld = bounds.maxLng - bounds.minLng > 240;
        const cam = cameraFor(bounds);
        const startCenter: [number, number] = isWorld
          ? [winW >= 600 ? 42 : 30, 21]
          : [cam.coordinates.longitude, cam.coordinates.latitude];
        const startZoom = isWorld
          ? winW >= 950
            ? 1.55
            : winW >= 600
              ? 1.15
              : 1.28
          : Math.max(1.3, cam.zoom - 0.3);

        const map = new ml.Map({
          container,
          style: {
            version: 8,
            sky: {
              'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
            },
            sources: {
              sat: {
                type: 'raster',
                tiles: [
                  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                ],
                tileSize: 256,
                maxzoom: 17,
              },
            },
            layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
          },
          center: startCenter,
          zoom: startZoom,
          pixelRatio: Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2),
          fadeDuration: 0,
          attributionControl: false,
          dragRotate: true,
        });
        mapRef.current = map;

        map.on('style.load', () => {
          if (!alive) return;
          try {
            map.setProjection({ type: 'globe' });
          } catch {}
          map.setPadding(getPadding());
          map.addSource('so-pins', { type: 'geojson', data: geojsonRef.current });
          map.addLayer({
            id: 'so-pins-layer',
            type: 'circle',
            source: 'so-pins',
            layout: { 'circle-sort-key': ['get', 'sortKey'] },
            paint: {
              'circle-radius': [
                'case',
                ['==', ['get', 'selected'], 1],
                8,
                ['==', ['get', 'kind'], 'ours'],
                6,
                4.2,
              ],
              'circle-color': [
                'case',
                ['==', ['get', 'kind'], 'ours'],
                '#EA580C',
                ['==', ['get', 'kind'], 'saved'],
                '#EC4899',
                '#0F766E',
              ],
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': [
                'case',
                ['==', ['get', 'selected'], 1],
                2.5,
                ['==', ['get', 'kind'], 'ours'],
                1.8,
                1.2,
              ],
            },
          });
          map.on('click', 'so-pins-layer', (e: any) => {
            const id = e?.features?.[0]?.properties?.id;
            if (id) onSelectRef.current(String(id));
          });
        });
      });

      return () => {
        alive = false;
        if (mapRef.current) {
          try {
            mapRef.current.remove();
          } catch {}
          mapRef.current = null;
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const m = mapRef.current;
      if (!m) return;
      const src = m.getSource?.('so-pins');
      if (src?.setData) src.setData(geojson);
    }, [geojson]);

    useEffect(() => {
      const m = mapRef.current;
      if (!m) return;
      try {
        m.resize();
        m.setPadding(getPadding());
      } catch {}
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [winW, winH]);

    return (
      <View
        ref={hostRef}
        style={[StyleSheet.absoluteFill, { backgroundColor: '#040B14' }]}
      />
    );
  }
);
