import type { TransportLeg } from '../lib/tripExport';
import { fmtNum } from '../lib/format';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { lightImpact } from '../lib/haptics';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { dkTone } from '../lib/appearance';

export interface TripRouteMapProps {
  stops: Hotel[];
  totalNights: number;
  estimatedTotal: number | null;
  estimatedTotalLabel?: string | null;
  avgOdds: number | null;
  height?: number;
  fullBleed?: boolean;
  fillParent?: boolean;
  rightInset?: number;
  bottomInset?: number;
  /** native full-bleed: Fly My Trip's left edge */
  flyLeft?: number;
  /** change it to aim the map at the whole trip again */
  refitToken?: number;
  clockPending?: boolean;
  searchPins?: Hotel[];
  focusHotel?: Hotel | null;
  here?: { lat: number; lng: number } | null;
  hereHotel?: Hotel | null;
  onBackToHotel?: (hotel: Hotel) => void;
  onAroundHere?: () => void;
  onSelectStop?: (hotel: Hotel) => void;
  onSelectSearchPin?: (hotel: Hotel) => void;
  onOpenFullMap?: () => void;
  onTapMap?: () => void;
  /** drawn on the native map only */
  journeys?: TripJourney[];
  /** native only: "Edit" on a flight's details card */
  onEditJourney?: (journey: TripJourney) => void;
  /** native only: half-folded (tent / tabletop) map-first glance view; ignored on web */
  /** native only: fit inside the measured map box */
  fitView?: boolean;
  /** native only: leave out the flight-data note */
  noFlightNote?: boolean;
  glance?: boolean;
  /** native only: satellite photo map */
  satellite?: boolean;
  /** native only: hotel cards over the Home map */
  hotelCards?: boolean;
  /** native only: brand-logo plates for each stop */
  logoPins?: boolean;
  flipClockStrip?: boolean;
  /** start the flight clock as its small pill (a phone on its side; native only) */
  clockMini?: boolean;
  coverRight?: number;
  /** native only: where Fly my trip sits from the top (iPad Home) */
  flyTop?: number;
  plain?: boolean;
  /** native only: points covered at the top and bottom (the web map ignores them) */
  coverTop?: number;
  coverBottom?: number;
  /** a panel standing in the map's bottom-left corner (native only) */
  coverPanel?: { w: number; h: number } | null;
  flipClockTop?: number;
  clockAbove?: boolean;
  /** native only: the Trips screen's map: the route and the stops' logo plates (no clock or flight labels) */
  routeOnly?: boolean;
  /** native only: change it to start (or stop) the 3D flyover from outside the map */
  flyRequest?: number;
  /** native only: the flyover started or stopped */
  onTourChange?: (touring: boolean) => void;
  /** native only: the day's plans with a place (trip journal), numbered as in the plan list */
  planPins?: { id: string; num: number; /** shown on the pin instead of num: A, B, C so a day's plans never share a number with the trip's stops (Oliver 18 Dec) */ label?: string; lat: number; lng: number; title: string }[];
}

/** Same shape as the native map's journeys (TripRouteMap.native.tsx). */
export interface TripJourney {
  id: string;
  kind: 'flight' | 'ground';
  from: { lat: number; lng: number; code?: string };
  to: { lat: number; lng: number; code?: string };
  progress?: number;
  estimated?: boolean;
  leg?: TransportLeg;
  editSlot?: unknown;
}

/** Web fallback route visualizer for Trip Builder. Native iOS/Android use TripRouteMap.native.tsx. */
export function TripRouteMap({
  stops,
  totalNights,
  estimatedTotal,
  estimatedTotalLabel,
  avgOdds,
  height = 220,
  fullBleed = false,
  fillParent = false,
  rightInset = 0,
  bottomInset = 34,
  onSelectStop,
  onOpenFullMap,
}: TripRouteMapProps) {
  const { isDark } = useThemeColors();
  const geoStops = stops.filter(
    (h) => typeof h.lat === 'number' && typeof h.lng === 'number' && Number.isFinite(h.lat) && Number.isFinite(h.lng)
  );
  if (!geoStops.length) return null;

  const lats = geoStops.map((h) => h.lat);
  const lngs = geoStops.map((h) => h.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(0.5, maxLat - minLat);
  const spanLng = Math.max(0.5, maxLng - minLng);

  const sc = {
    bg: isDark ? dkTone('#1A1714') : '#F3ECE2',
    border: isDark ? dkTone('#342B24') : '#F2D7C3',
    pillBg: isDark ? dkTone('#1F1B18') : '#FFEFE4',
    btnBg: isDark ? dkTone('#2B2521') : '#FFFFFF',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    deep: isDark ? '#FF7A47' : '#C2410C',
    orange: '#E8501A',
  };

  const summaryBits = [
    `${stops.length} ${stops.length === 1 ? 'Stop' : 'Stops'}`,
    `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}`,
    estimatedTotalLabel
      ? `Est. ${estimatedTotalLabel}`
      : estimatedTotal != null && estimatedTotal > 0
        ? `Est. $${fmtNum(estimatedTotal)}`
        : null,
    avgOdds != null ? `${avgOdds}% Avg` : null,
  ].filter(Boolean);

  return (
    <View
      style={[
        styles.wrap,
        { height, backgroundColor: sc.bg, borderColor: sc.border },
        fullBleed && { borderRadius: 0, borderWidth: 0 },
      ]}
    >
      {geoStops.map((h, i) => {
        const xPct = geoStops.length === 1 ? 50 : 18 + ((h.lng - minLng) / spanLng) * 64;
        const yPct = geoStops.length === 1 ? 45 : 22 + (1 - (h.lat - minLat) / spanLat) * 48;
        return (
          <Pressable accessibilityRole="button"
            key={h.id}
            onPress={() => {
              if (onSelectStop) {
                lightImpact();
                onSelectStop(h);
              }
            }}
            style={[styles.pinWrap, { left: `${xPct}%`, top: `${yPct}%` }]}
          >
            <View style={styles.pinCircle}>
              <Text style={styles.pinNum}>{i + 1}</Text>
            </View>
            <Text style={[styles.pinLbl, { color: sc.ink, backgroundColor: sc.btnBg }]} numberOfLines={1}>
              {h.location}
            </Text>
          </Pressable>
        );
      })}

      {onOpenFullMap ? (
        <Pressable accessibilityRole="button"
          onPress={() => {
            lightImpact();
            onOpenFullMap();
          }}
          style={[
            styles.fullMapBtn,
            { backgroundColor: sc.btnBg, borderColor: sc.border },
            fullBleed
              ? { top: undefined, bottom: bottomInset, right: 14 + rightInset }
              : null,
          ]}
        >
          <Text style={[styles.fullMapText, { color: sc.ink }]}>Full Map →</Text>
        </Pressable>
      ) : null}

      {!fullBleed ? (
        <View style={[styles.summaryStrip, { backgroundColor: sc.pillBg, borderColor: sc.border }]}>
          <Text style={[styles.summaryText, { color: sc.ink }]} numberOfLines={1}>
            {summaryBits.join(' · ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  pinWrap: {
    position: 'absolute',
    alignItems: 'center',
    transform: [{ translateX: -16 }, { translateY: -16 }],
  },
  pinCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E8501A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  pinNum: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  pinLbl: {
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '800',
    maxWidth: 100,
    overflow: 'hidden',
  },
  fullMapBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  fullMapText: { fontSize: 12, fontWeight: '800' },
  summaryStrip: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  summaryText: { fontSize: 12.5, fontWeight: '800' },
});
