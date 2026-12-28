import { calendarDaysUntil, timeLength, upper } from '../lib/countdown';
import { tripLeaves } from '../lib/pastTrips';
import { ScorePlate } from './GapChip';
import { countryFilter } from '../lib/countrySearch';
import { Image as ExpoImage } from './SafeImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SmoothShade } from './SmoothShade';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { hasHeroPhoto } from '../lib/collections';
import { facePhoto } from '../lib/photoSharp';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { fmtNum } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { computeStayOdds } from '../lib/scoring';
import { Fonts, useThemeColors } from '../lib/theme';
import type { TripCollection } from '../lib/store';
import type { Hotel } from '../lib/types';
import { ScoreRing } from './ScoreRing';
import { BrandPlate } from './BrandPlate';
import { ScoreLogo } from './ScoreLogo';
import { logoTier, weStayed } from '../lib/scoreLogo';
import { readTripMeta } from '../lib/demoTrip';
import { dkTone } from '../lib/appearance';

function sourceNames(h: Hotel): string[] {
  return (((h.verifiedGuest?.licensed as { sources?: { name: string }[] } | undefined)?.sources ?? []) as { name: string }[]).map((s) => s.name);
}

/** Score of the Day needs the strongest evidence: Tripadvisor AND Google (booking guests too when we have them). */
function bestEvidence(h: Hotel): boolean {
  const n = sourceNames(h);
  return n.includes('Tripadvisor') && n.includes('Google') && Boolean(h.thumbnail);
}

/** A hotel only shows on Home when its score rests on at least two guest sources (Google, Tripadvisor, booking guests). */
export function hasDetailedScore(h: Hotel): boolean {
  const srcs = ((h.verifiedGuest?.licensed as { sources?: unknown[] } | undefined)?.sources ?? []) as unknown[];
  return srcs.length >= 2 && Boolean(h.thumbnail);
}

/**
 * Home's hero: one hotel a day with its StayOdds % and the three sides behind it (guests, critics, our stay).
 * Picked from fully sourced hotels that have critics or our own stay as well, rotating by date so it changes daily.
 * iOS: warm card with a photo. Android: Material You tonal card (28 dp corners, no shadow, system font).
 */
/** Today's Score of the Day pick (shared by the card and the photo tile). */
export function useSotdPick(hotels: Hotel[]) {
  return useMemo(() => {
    // Only hotels rated on Tripadvisor AND Google, scoring 90%+ and backed by critics or our own stay.
    // Hotels we stayed in and filmed alternate with critics' favourites, and the pick moves on every day.
    // Only hotels with a checked face photo (usually outside): Element Bali's bathroom shower came up on 21 Dec.
    const pickable = hotels.filter((h) => bestEvidence(h) && ((h.officialAwards?.length ?? 0) > 0 || h.visitedByUs));
    const withFace = pickable.filter((h) => hasHeroPhoto(h.id));
    const ranked = (withFace.length >= 10 ? withFace : pickable)
      .map((h) => ({ h, odds: computeStayOdds(h).greatStayOdds ?? 0, n: sourceNames(h).length }))
      .filter((x) => x.odds >= 90)
      .sort((a, b) => b.n - a.n || b.odds - a.odds || a.h.id.localeCompare(b.h.id));
    const ours = ranked.filter((x) => x.h.visitedByUs).slice(0, 20);
    const critics = ranked.filter((x) => !x.h.visitedByUs).slice(0, 20);
    const pool: typeof ranked = [];
    for (let i = 0; i < Math.max(ours.length, critics.length); i++) {
      if (ours[i]) pool.push(ours[i]);
      if (critics[i]) pool.push(critics[i]);
    }
    if (!pool.length) return null;
    // eslint-disable-next-line react-hooks/purity
    const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
    return pool[day % pool.length];
  }, [hotels]);
}

export function ScoreOfTheDay({ hotels, onOpen }: { hotels: Hotel[]; onOpen: (h: Hotel) => void }) {
  const { isDark } = useThemeColors();
  const pick = useSotdPick(hotels);
  if (!pick) return null;
  const { h, odds } = pick;
  const g = h.verifiedGuest?.licensed;
  const names = sourceNames(h).map((n) => (n === 'Verified booking guests' ? t('booking guests') : n));
  const guests = g
    ? `${Number(g.rating).toFixed(1)}/10${g.reviewCount ? ` · ${fmtNum(Number(g.reviewCount))} ${t('reviews')}` : ''}\n${names.join(' · ')}`
    : '';
  // Oliver 16 Dec: only show what someone actually said; a side with nothing to say is left out, never "not yet"
  const critics = (h.officialAwards ?? []).slice(0, 2).map((a) => a.label).filter(Boolean).join(' · ');
  const ours = weStayed(h) ? t('Stayed & filmed') : '';
  const android = Platform.OS === 'android';
  const ink = isDark ? '#F5EDE2' : android ? '#2B160C' : '#141210';
  const sub = isDark ? '#C9BFB3' : android ? '#5C4033' : '#5E554B';
  const accent = isDark ? '#FF8B5E' : android ? '#A33A0C' : '#E8501A';
  const surface = isDark ? (android ? '#2E2420' : '#221E1B') : android ? '#FFF1EA' : '#FFFFFF';
  const open = () => {
    lightImpact();
    onOpen(h);
  };
  return (
    <View style={{ marginTop: 4, marginBottom: 14 }}>
      <Text style={[styles.eyebrow, { color: isDark ? '#E3A07F' : android ? '#8A3A14' : '#8A4A2C' }]}>{t('SCORE OF THE DAY')}</Text>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${t('Score of the day')}: ${h.name}, ${odds} percent StayOdds`}
        android_ripple={{ color: 'rgba(163,58,12,0.12)' }}
        style={[
          styles.card,
          { backgroundColor: surface, borderRadius: android ? 28 : 24 },
          android ? null : [styles.iosShadow, { borderColor: isDark ? dkTone('#383029') : '#E8DDD0', borderWidth: 1 }],
        ]}
      >
        <View style={{ height: 180 }}>
          {(() => {
            const p = facePhoto(h);
            return <ExpoImage source={p.source} placeholder={p.placeholder} placeholderContentFit="cover" transition={0} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />;
          })()}
          <View style={[styles.scorePill, { backgroundColor: android ? (isDark ? dkTone('#3B2A22') : '#FFDBC9') : '#FFFFFF', borderRadius: android ? 20 : 18, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
            <ScoreLogo tier={logoTier(odds, h)} size={30} specialOnly />
            <Text style={[styles.scoreBig, { color: accent }]}>{odds}%</Text>
          </View>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <View>
            <Text style={[styles.name, { color: ink }]} numberOfLines={2}>
              {h.name}
            </Text>
            <Text style={[styles.place, { color: sub }]} numberOfLines={1}>
              {h.location ? `${h.location}, ${h.country}` : h.country}
            </Text>
          </View>
          {[
            { k: t('Guests'), v: guests },
            { k: t('Critics'), v: critics },
            { k: t('Our stay'), v: ours },
          ].filter((r) => r.v).map((r) => (
            <View key={r.k} style={styles.row}>
              <Text style={[styles.rowKey, { color: sub }]}>{r.k}</Text>
              <Text style={[styles.rowVal, { color: ink }]} numberOfLines={2}>
                {r.v}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
      <Pressable
        onPress={() => {
          lightImpact();
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          (require('expo-router') as typeof import('expo-router')).router.push('/higher-lower' as never);
        }}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, paddingVertical: 12, borderRadius: 18, backgroundColor: isDark ? dkTone('#3B2A22') : '#FFDBC9' }}
      >
        <Text style={{ fontSize: 16 }}>🎲</Text>
        <Text style={{ color: isDark ? '#FFE9DE' : '#8A3A14', fontSize: 15, fontWeight: '800' }}>{t('Play Higher or Lower')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2, marginBottom: 8 },
  card: { overflow: 'hidden' },
  iosShadow: { shadowColor: '#141210', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  scorePill: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingHorizontal: 14, paddingVertical: 7 },
  scoreBig: { fontSize: 40, fontWeight: '900', letterSpacing: -1 },
  scoreTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  name: { fontSize: 18, fontWeight: '800' },
  place: { fontSize: 13, marginTop: 2 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rowKey: { width: 72, fontSize: 13, fontWeight: '600' },
  rowVal: { flex: 1, fontSize: 13, fontWeight: '700' },
});

/**
 * Home's trip tile (both platforms): your next trip and its trip score, the average StayOdds of its hotels,
 * on a Material-style tonal card. Opens My Trips.
 */
export function TripScoreTile({ hotels, trips, onOpen }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void }) {
  const { isDark } = useThemeColors();
  const info = useMemo(() => {
    const own = trips.filter((tr) => tr.id !== 'trip_showcase_asia_maldives' && tr.hotelIds.length > 0);
    const trip = own[0] ?? trips.find((tr) => tr.hotelIds.length > 0);
    if (!trip) return null;
    const byId = new Map(hotels.map((h) => [h.id, h] as const));
    const stops = trip.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
    const scores = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((s): s is number => typeof s === 'number');
    const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    return { trip, stops, score, example: trip.id === 'trip_showcase_asia_maldives' };
  }, [hotels, trips]);
  if (!info) return null;
  const { trip, stops, score, example } = info;
  const bg = isDark ? dkTone('#3B2A22') : '#FFDBC9';
  const ink = isDark ? '#FFE9DE' : '#2B160C';
  const names = stops.slice(0, 2).map((h) => h.name.split(',')[0]).join(', ');
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={[styles.eyebrow, { color: isDark ? '#E3A07F' : '#8A3A14' }]}>{(example ? t('Demo trip') : t('Your trip')).toUpperCase()}</Text>
      <Pressable
        onPress={() => {
          lightImpact();
          onOpen();
        }}
        android_ripple={{ color: 'rgba(163,58,12,0.12)' }}
        accessibilityRole="button"
        accessibilityLabel={`${trip.name}. ${t('Trip score')} ${score ?? ''} percent, the average of ${stops.length} hotels`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: bg, borderRadius: 28, padding: 16, overflow: 'hidden' }}
      >
        <ScoreRing value={score} size={92} thickness={9} fill={bg} track={isDark ? dkTone('#5A4035') : '#FFC4A8'} color={isDark ? '#FF8B5E' : '#C2410C'} caption={t('Trip score')} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: ink, fontSize: 20, fontWeight: '900' }} numberOfLines={2}>
            {trip.name}
          </Text>
          <Text style={{ color: ink, fontSize: 13, fontWeight: '700', marginTop: 3 }} numberOfLines={1}>
            {`${stops.length} ${stops.length === 1 ? t('hotel') : t('hotels')} · ${t('average score')}`}
          </Text>
          {names ? (
            <Text style={{ color: ink, opacity: 0.75, fontSize: 12, marginTop: 4 }} numberOfLines={2}>
              {names}
              {stops.length > 2 ? ` +${stops.length - 2}` : ''}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/** Short "how long until" for tile labels: TODAY, 1 DAY, 45 DAYS, then 7 MONTHS (Oliver 4 Dec: "218 DAYS" got cut
 *  to "218 D…" on narrow tiles, and months read better that far out). */
export function untilLabel(days: number): string {
  if (days <= 0) return t('TODAY');
  return days === 1 ? `1 ${t('DAY')}` : upper(timeLength(days));
}

/** Soft dark shade at the top and bottom of a photo (smooth: no stripes). */
function PhotoShade() {
  return <SmoothShade stops={[[0, 0.7], [0.46, 0], [0.55, 0], [1, 0.74]]} />;
}

function PhotoTile({
  gapHotel,
  photo,
  photoPlaceholder,
  label,
  pct,
  caption,
  title,
  sub,
  height,
  onPress,
  a11y,
  badge,
  brand,
  stretch = false,
}: {
  /** grow taller than `height` to match the column beside it (iPad Home: no empty gap under the photo) */
  stretch?: boolean;
  photo: ReturnType<typeof resolveHotelPhotoSource>;
  /** bundled photo shown at once while the sharp one loads */
  photoPlaceholder?: ReturnType<typeof resolveHotelPhotoSource>;
  label: string;
  pct: number | null;
  /** only the trip's own score needs a word beside it */
  caption?: string;
  title: string;
  sub: string;
  height: number;
  onPress: () => void;
  a11y: string;
  /** small box in the bottom-right corner, e.g. "203 reviews" */
  badge?: string;
  /** hotel brand, for its logo plate in the top-right corner */
  brand?: string | null;
  /** show the StayOdds Gap chip (guests vs critics / our stay) under the score */
  gapHotel?: Hotel;
}) {
  // the score block hangs from the top and the name block stands on the bottom; on a short tile they met and the
  // "Guests +5 vs critics" chip sat on the brand logo (QA 12 Dec, shot 34). Measure both: when they would touch, the
  // logo plate goes first (the name says the hotel), then the reviews box.
  const [tileH, setTileH] = useState(0);
  const [tileW, setTileW] = useState(0);
  // a narrow column (Duo in tent mode, ~165 pt): name and chip get more lines rather than "Mandapa, a Ritz-Carlt…"
  const narrow = tileW > 0 && tileW < 230;
  const longestWord = Math.max(4, ...title.split(/\s+/).map((w) => w.length));
  // half a tablet: the words as big, and as far in, as on the cards around it
  const big = tileW >= 380;
  const pad = big ? 16 : 12;
  const titleSize = big ? 22 : tileW > 0 ? Math.max(11, Math.min(narrow ? 14 : 15.5, (tileW - 24) / (longestWord * 0.64))) : narrow ? 14 : 15.5;
  const [topH, setTopH] = useState(0);
  // the name block (always shown) is measured on its own, so what we hide never changes what we measure
  const [nameH, setNameH] = useState(0);
  const plateRoom = (height > 270 ? 15 : 12) + 8;
  const badgeRoom = badge ? 36 : 0;
  const free = tileH - 24 - 10 - topH; // room between the two blocks' edges, less a small gap
  const measured = tileH > 0 && topH > 0 && nameH > 0;
  const hide = {
    plate: measured && nameH + plateRoom + badgeRoom > free,
    badge: measured && nameH + badgeRoom > free,
  };
  return (
    <Pressable
      onLayout={(e) => { setTileH(Math.round(e.nativeEvent.layout.height)); setTileW(Math.round(e.nativeEvent.layout.width)); }}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ flex: 1, ...(stretch ? { minHeight: height } : { height }), borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: '#1D1916' }}
    >
      {photo ? <ExpoImage source={photo} placeholder={photoPlaceholder} placeholderContentFit="cover" transition={0} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <PhotoShade />
      <View style={{ position: 'absolute', left: pad, right: pad, top: pad }} onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))}>
        {/* readable on any photo: the label on its own shade, the score on the white plate every other page uses (28 Dec 2026:
            orange figures straight on a pale building could hardly be read) */}
        {label ? (
          <View style={{ alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: 'rgba(20,17,15,0.62)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: '#FFFFFF', fontSize: big ? 13 : 12, fontWeight: '800', letterSpacing: 0.4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {label}
            </Text>
          </View>
        ) : null}
        {pct != null ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginTop: label ? 8 : 0 }}>
            <ScorePlate value={Math.round(pct)} size={narrow ? 26 : height > 270 ? 36 : 30} hotel={gapHotel} />
            {caption ? (
              <View style={{ flexShrink: 1, backgroundColor: 'rgba(20,17,15,0.62)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {caption}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* bottom: brand logo, name, then the reviews box, stacked so nothing covers the label or the name on narrow tiles */}
      <View style={{ position: 'absolute', left: pad, right: pad, bottom: pad, gap: 6 }}>
        {hide.plate ? null : <BrandPlate brand={brand} height={big ? 18 : height > 270 ? 15 : 12} maxWidth={90} />}
        <View style={{ gap: 2 }} onLayout={(e) => setNameH(Math.round(e.nativeEvent.layout.height))}>
          {/* never a word broken across lines ("Mandapa" / ", a Ritz-" on Oliver's open Duo, 12 Dec): the size comes down
              until the longest word fits the tile */}
          <Text style={{ color: '#FFFFFF', fontSize: titleSize + (Fonts.serif ? 1 : 0), fontWeight: '900', fontFamily: Fonts.serif }} numberOfLines={narrow ? 4 : 2}>
            {title}
          </Text>
          {sub ? (
            <Text style={{ color: '#E5DED6', fontSize: big ? 15 : 11.5, fontWeight: '600' }} numberOfLines={2}>
              {sub}
            </Text>
          ) : null}
        </View>
        {badge && !hide.badge ? (
          <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The trip Home features (your first own trip, else the example), its stops, average score and days to go. */
export function useHomeTrip(hotels: Hotel[], trips: TripCollection[], skip = 0, pickId?: string) {
  const [tripInfo, setTripInfo] = useState<{ days: number | null; flight?: string; leg?: { carrier?: string; departTime?: string; fromCode?: string; toCode?: string } }>({ days: null });
  const own = trips.filter((tr) => tr.id !== 'trip_showcase_asia_maldives' && tr.hotelIds.length > 0);
  const withStops = [...own, ...trips.filter((tr) => tr.id === 'trip_showcase_asia_maldives' && tr.hotelIds.length > 0)];
  const trip = (pickId ? withStops.find((tr) => tr.id === pickId) : undefined) ?? withStops[skip];
  const tripId = trip?.id;
  useEffect(() => {
    if (!tripId) return;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const m = readTripMeta(raw)[tripId];
        // calendar days to the trip's first day, like every other countdown (lib/countdown; the noon-and-ceil sum
        // said 211 when the trip card said 210, QA 12 Dec)
        const days = calendarDaysUntil(tripLeaves(m));
        setTripInfo({ days, flight: m?.arrivalLeg?.carrier || undefined, leg: m?.arrivalLeg?.mode === 'flight' ? m.arrivalLeg : undefined });
      })
      .catch(() => undefined);
  }, [tripId]);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const stops = (trip?.hotelIds ?? []).map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
  const scores = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
  const tripScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  return { trip, stops, tripScore, days: tripInfo.days, flight: tripInfo.flight, leg: tripInfo.leg };
}

export function SotdPhotoTile({ hotels, onOpenHotel, height = 250, stretch = false, hideLabel = false }: { hotels: Hotel[]; onOpenHotel: (h: Hotel) => void; height?: number; stretch?: boolean; /** the title already sits above the photo (iPad) */ hideLabel?: boolean }) {
  const sotd = useSotdPick(hotels);
  if (!sotd) return null;
  return (
    <PhotoTile
      stretch={stretch}
      photo={facePhoto(sotd.h).source}
      photoPlaceholder={facePhoto(sotd.h).placeholder}
      label={hideLabel ? '' : t('SCORE OF THE DAY')}
      pct={sotd.odds}
      title={sotd.h.name}
      brand={sotd.h.brand}
      gapHotel={sotd.h}
      sub=""
      badge={(() => {
        const n = Number(sotd.h.verifiedGuest?.licensed?.reviewCount || 0);
        return n > 0 ? `${fmtNum(n)} ${t('reviews')}` : undefined;
      })()}
      height={height}
      onPress={() => onOpenHotel(sotd.h)}
      a11y={`${t('Score of the day')}: ${sotd.h.name}, ${sotd.odds} percent`}
    />
  );
}

export function TripPhotoTile({ hotels, trips, onOpenTrips, height = 250, skip = 0, label, showFlight = false, tripId, stretch = false }: {
  /** taller than `height` when the column beside it is */
  stretch?: boolean;
  /** show this trip (the one on the map) instead of the first */
  tripId?: string;
  hotels: Hotel[];
  trips: TripCollection[];
  onOpenTrips: () => void;
  height?: number;
  skip?: number;
  label?: string;
  /** show the trip's first flight (time, code, route) under the name */
  showFlight?: boolean;
}) {
  const { trip, stops, tripScore, days, flight, leg } = useHomeTrip(hotels, trips, skip, tripId);
  const covers = useTripCovers();
  if (!trip) return null;
  const first = stops[0];
  const cover = tripCover(covers[trip.id], stops);
  const when = days == null || days < 0 ? '' : ` · ${untilLabel(days)}`;
  return (
    <PhotoTile
      stretch={stretch}
      photo={cover?.source}
      photoPlaceholder={cover?.placeholder}
      label={`${label ?? (trip.id === 'trip_showcase_asia_maldives' ? t('DEMO TRIP') : t('YOUR TRIP'))}${when}`}
      pct={tripScore}
      title={trip.name}
      brand={first?.brand}
      sub={
        showFlight && leg?.departTime
          ? `✈ ${leg.departTime} · ${[leg.carrier, leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : null].filter(Boolean).join(' · ')}`
          : [first?.name, flight].filter(Boolean).join(' · ') || `${stops.length} ${t('hotels')}`
      }
      height={height}
      onPress={onOpenTrips}
      a11y={`${trip.name}. ${t('Trip score')} ${tripScore ?? ''} percent`}
    />
  );
}

/** Home's two tall photo tiles side by side (phones): Score of the Day and your trip, % at the top of each photo. */
export function ScoreAndTripTiles({ hotels, trips, onOpenHotel, onOpenTrips, height = 250 }: {
  hotels: Hotel[];
  trips: TripCollection[];
  onOpenHotel: (h: Hotel) => void;
  onOpenTrips: () => void;
  height?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
      <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={height} />
      <TripPhotoTile hotels={hotels} trips={trips} onOpenTrips={onOpenTrips} height={height} />
    </View>
  );
}

/**
 * The second card beside your trips (Duo, wide screens): the hotel you last looked at, else the best match for your
 * last search, else a high-scoring hidden gem that changes every day.
 */
export function RecentPickTile({ hotels, recentIds, lastSearch, exclude = [], onOpenHotel, height = 300 }: {
  hotels: Hotel[];
  recentIds: string[];
  lastSearch?: string;
  exclude?: string[];
  onOpenHotel: (h: Hotel) => void;
  height?: number;
}) {
  const pick = useMemo(() => {
    const byId = new Map(hotels.map((h) => [h.id, h] as const));
    const seen = recentIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h));
    if (seen) return { h: seen, label: t('YOU LOOKED AT') };
    const scored = (list: Hotel[]) =>
      list
        .map((h) => ({ h, o: computeStayOdds(h).greatStayOdds ?? 0 }))
        .filter((x) => x.o > 0)
        .sort((a, b) => b.o - a.o);
    const cf = countryFilter(lastSearch || '', hotels);
    const q = (lastSearch || '').trim().toLowerCase();
    if (q.length >= 3) {
      const words = cf.rest.trim().toLowerCase().split(/\s+/).filter((w) => w.length >= 3 && !/^\d|[£$€]/.test(w));
      const hits = words.length || cf.country
        ? scored(hotels.filter((h) => cf.keep(h) && words.every((w) => `${h.name} ${h.location} ${h.country} ${h.region || ''} ${h.brand || ''}`.toLowerCase().includes(w))))
        : [];
      if (hits[0]) return { h: hits[0].h, label: `${t('FROM YOUR SEARCH')} · ${lastSearch!.trim().toUpperCase()}` };
    }
    const skip = new Set(exclude);
    const gems = scored(hotels.filter((h) => !skip.has(h.id) && h.thumbnail)).slice(8, 48);
    if (!gems.length) return null;
    // eslint-disable-next-line react-hooks/purity
    const day = Math.floor(Date.now() / 86400000);
    return { h: gems[day % gems.length].h, label: t('HIDDEN GEM') };
  }, [hotels, recentIds, lastSearch, exclude]);
  if (!pick) return null;
  const odds = computeStayOdds(pick.h).greatStayOdds;
  return (
    <PhotoTile
      photo={facePhoto(pick.h).source}
      photoPlaceholder={facePhoto(pick.h).placeholder}
      label={pick.label}
      pct={odds}
      title={pick.h.name}
      brand={pick.h.brand}
      gapHotel={pick.h}
      sub={[pick.h.location, pick.h.country].filter(Boolean).join(', ')}
      height={height}
      onPress={() => onOpenHotel(pick.h)}
      a11y={`${pick.label}: ${pick.h.name}${odds != null ? `, ${odds} percent` : ''}`}
    />
  );
}
