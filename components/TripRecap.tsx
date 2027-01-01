import { Ionicons } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal } from './SheetModal';
import ViewShot from 'react-native-view-shot';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { airportByCode } from '../lib/airports';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { tripSpan } from '../lib/tripSpan';
import { useOwnStays, type OwnStay } from '../lib/ownStays';
import { lightImpact } from '../lib/haptics';
import { getLanguage, t } from '../lib/i18n';
import { usesMiles } from '../lib/units';
import { flagForCountry } from '../lib/regionFlags';
import { computeStayOdds } from '../lib/scoring';
import { shareImageFile } from '../lib/shareImage';
import { buildPointsMapLayout } from '../lib/staticRouteMap';
import { SHOWCASE_TRIP_ID, type TripCollection } from '../lib/store';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { baseHotelId, legFlights, legPairKey, type ScheduledStop, type TransportLeg, type TripPlanMeta } from '../lib/tripExport';
import { useSheetTop } from '../lib/useSheetTop';
import { BrandPlate } from './BrandPlate';
import { ScorePlate } from './GapChip';
import { Image as Photo } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { homeFlightLanded } from '../lib/tripEnded';
import { useHomeTimeZone } from '../lib/homeTime';

/**
 * Trip recap (Oliver 11 Dec): when the last stay of a trip has ended, a recap to share when you get home. The trip
 * name and dates, the route on a real map with every hotel's logo as its pin, each stay with its photo, logo,
 * StayOdds % and nights, the flights (airline logos, distance flown), the countries with flags, the best stay and
 * your own score when you rated the stays. Share makes one tall picture with a small "Made with StayOdds" footer.
 * Pure JS (view-shot and the share sheet are in every build), so it ships over the air.
 */

const RATINGS_KEY = 'stayodds_stay_ratings_v1';
const SHOWN_KEY = 'stayodds_trip_recap_shown_v1';
const CORAL = '#FF8B5E';
const ORANGE = '#E8501A';
const GOLD = '#FFB547';

interface Palette {
  bg: string;
  card: string;
  line: string;
  ink: string;
  sub: string;
  tile: string;
  dark: boolean;
}

const DARK: Palette = { bg: '#0F0D0C', card: '#1C1917', line: 'rgba(255,255,255,0.08)', ink: '#FFFFFF', sub: '#C9BFB3', tile: 'rgba(255,255,255,0.06)', dark: true };
const LIGHT: Palette = { bg: '#FBF7F2', card: '#FFFFFF', line: '#EADFD2', ink: '#1B1A17', sub: '#6B6158', tile: '#F4ECE2', dark: false };

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtDay(iso: string, opts: Intl.DateTimeFormatOptions) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { ...opts, timeZone: 'UTC' });
  } catch {
    return d.toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
  }
}

/** "10 to 26 Jul 2027", "28 Jun to 3 Jul 2027", "28 Dec 2026 to 3 Jan 2027" (our copy has no dashes; QA 12 Dec 2026) */
function dateRange(a: string, b: string) {
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  const sameMonth = sameYear && a.slice(5, 7) === b.slice(5, 7);
  const from = fmtDay(a, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return t('{a} to {b}', { a: from, b: fmtDay(b, { day: 'numeric', month: 'short', year: 'numeric' }) });
}

function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
}

/** a flown distance in the phone's unit (lib/units): the recap said "17,225 KM FLOWN" where the app shows miles */
function fmtKm(km: number) {
  return fmtNum(Math.round(usesMiles() ? km / 1.609344 : km));
}

function flightLabel(carrier?: string) {
  const c = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const m = /^([A-Z0-9]{2})0*(\d{1,4}[A-Z]?)$/.exec(c);
  return m ? `${m[1]} ${m[2]}` : (carrier || '').trim();
}

interface RecapFlight {
  key: string;
  leg: TransportLeg;
  from?: string;
  to?: string;
  km: number | null;
  logo?: { src: number | { uri: string }; ratio: number };
}

export interface RecapData {
  stops: ScheduledStop[];
  start: string;
  end: string;
  nights: number;
  flights: RecapFlight[];
  kmFlown: number;
  countries: { name: string; flag?: string }[];
  avgOdds: number | null;
  /** hotels StayOdds does not have, that the person added from a booking */
  own: OwnStay[];
}

export function buildRecap(schedule: ScheduledStop[], meta: TripPlanMeta, own: OwnStay[] = []): RecapData | null {
  if (!schedule.length) return null;
  const between = schedule.slice(0, -1).map((s, i) => meta.legsByPair?.[legPairKey(s.hotel.id, schedule[i + 1].hotel.id)]);
  const legs = [...legFlights(meta.arrivalLeg), ...between.flatMap((l) => legFlights(l)), ...legFlights(meta.departureLeg)].filter((l): l is TransportLeg => Boolean(l && (l.mode === 'flight' || l.mode === 'seaplane')));
  const flights: RecapFlight[] = legs.map((leg, i) => {
    const A = airportByCode(leg.fromCode);
    const B = airportByCode(leg.toCode);
    return {
      key: `${i}-${leg.carrier || ''}-${leg.fromCode || ''}-${leg.toCode || ''}`,
      leg,
      from: leg.fromCode?.toUpperCase(),
      to: leg.toCode?.toUpperCase(),
      km: A && B ? kmBetween(A.lat, A.lng, B.lat, B.lng) : null,
      logo: AIRLINE_LOGO_ASSETS[airlineCode(leg.carrier)],
    };
  });
  const seen = new Set<string>();
  const countries: { name: string; flag?: string }[] = [];
  for (const s of schedule) {
    const c = (s.hotel.country || '').trim();
    if (!c || seen.has(c.toLowerCase())) continue;
    seen.add(c.toLowerCase());
    countries.push({ name: c, flag: flagForCountry(c) });
  }
  const odds = schedule.map((s) => computeStayOdds(s.hotel).greatStayOdds).filter((x): x is number => typeof x === 'number');
  return {
    stops: schedule,
    // a hotel of the person's own counts too: with one booked to 3 January, the recap came up on the 1st (1 Jan 2027)
    ...tripSpan(schedule, own),
    own,
    flights,
    kmFlown: flights.reduce((a, f) => a + (f.km || 0), 0),
    countries,
    avgOdds: odds.length ? Math.round(odds.reduce((a, b) => a + b, 0) / odds.length) : null,
  };
}

/**
 * Where to aim a crop on photos whose subject isn't in the middle (CSS object-position). The Sira's photo is half
 * open sky with the hotel on the right, so a wide banner or a narrow thumbnail showed only sky (QA 12 Dec 2026).
 */
const PHOTO_FOCUS: Record<string, { left: string; top: string }> = {
  'the-sira-lombok': { left: '88%', top: '62%' },
};
const focusFor = (hotelId: string) => PHOTO_FOCUS[hotelId] ?? 'center';

/** Every place slept, in the order of the nights: our hotels by number, your own by letter (A, B), as on the trip page. */
function recapPlaces(stops: ScheduledStop[], own: OwnStay[]) {
  type Place = { id: string; lat: number; lng: number; mark: string; from: string; hotel?: ScheduledStop['hotel'] };
  const out: Place[] = stops.map((s) => ({ id: s.hotel.id, lat: s.hotel.lat as number, lng: s.hotel.lng as number, mark: String(s.stopNumber), from: s.checkIn, hotel: s.hotel }));
  own.forEach((o, i) => {
    const from = o.checkIn || '';
    const at = from ? out.findIndex((p) => p.from > from) : -1;
    out.splice(at < 0 ? out.length : at, 0, { id: `own-${i}`, lat: o.lat as number, lng: o.lng as number, mark: String.fromCharCode(65 + i), from });
  });
  return out.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

/** The route on a real map (Carto, free), every hotel shown by its own brand logo, joined in order. */
function RecapMap({ stops, own, width, height, u, pal }: { stops: ScheduledStop[]; own: OwnStay[]; width: number; height: number; u: number; pal: Palette }) {
  const geo = recapPlaces(stops, own);
  const layout = useMemo(
    () => (geo.length ? buildPointsMapLayout(geo.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng })), width, height, pal.dark ? 'dark' : 'voyager', 0.55) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geo.map((s) => `${s.id}${s.lat}`).join('|'), width, height, pal.dark]
  );
  if (!layout) return null;
  const pts = layout.points;
  const dot = 5 * u;
  const dots: { x: number; y: number; k: string }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.floor(d / (11 * u)));
    for (let j = 1; j < n; j++) dots.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n, k: `${i}-${j}` });
  }
  return (
    <View style={{ width, height, borderRadius: 22 * u, overflow: 'hidden', backgroundColor: pal.dark ? '#1A1D21' : '#E6EFF4' }}>
      {layout.tiles.map((tl) => (
        <Image key={tl.key} source={{ uri: tl.url }} style={{ position: 'absolute', left: tl.left, top: tl.top, width: tl.size, height: tl.size }} />
      ))}
      {dots.map((p) => (
        <View key={p.k} style={{ position: 'absolute', left: p.x - dot / 2, top: p.y - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: ORANGE }} />
      ))}
      {/* every stop: its number on the point, its logo plate beside it on the first side where it doesn't cover another
          stop's plate or number (QA 12 Dec 2026, iPad: Lombok 3 and Labuan Bajo 4 sat on top of each other). Stops so
          close that their numbers touch share one pill ("3, 4"), and a plate with no free spot near its stop is left
          off (the hotels are all listed just below) rather than piled on another (QA 12 Dec 2026, iPhone: 2, 3, 4) */}
      {(() => {
        const PW = 100 * u; // widest plate (84 logo + padding + border)
        const PH = 30 * u;
        const gapP = 12 * u;
        type R = { x: number; y: number; w: number; h: number };
        const hits = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        const inside = (r: R) => r.x >= 2 && r.y >= 2 && r.x + r.w <= width - 2 && r.y + r.h <= height - 2;
        // number pills, one per group of stops whose numbers would touch
        const groups: { p: { x: number; y: number }; nums: string[]; ids: string[] }[] = [];
        geo.forEach((s, i) => {
          const p = pts[i];
          if (!p) return;
          const g = groups.find((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < 20 * u);
          if (g) {
            // the pill sits in the middle of its stops
            const n = g.nums.length;
            g.p = { x: (g.p.x * n + p.x) / (n + 1), y: (g.p.y * n + p.y) / (n + 1) };
            g.nums.push(s.mark);
            g.ids.push(s.id);
          } else groups.push({ p, nums: [s.mark], ids: [s.id] });
        });
        const pill = groups.map((g) => {
          const text = g.nums.join(', ');
          const w = Math.max(18 * u, (8 + text.length * 6) * u);
          return { g, text, r: { x: g.p.x - w / 2, y: g.p.y - 9 * u, w, h: 18 * u } };
        });
        const placed: R[] = [];
        const spots = geo.map((s, i) => {
          const p = pts[i];
          // a hotel we do not have has no logo: its letter marks it, as on the trip page
          if (!p || !s.hotel) return null;
          const hotel = s.hotel;
          const mine = pill.find((q) => q.g.ids.includes(s.id));
          const tries: R[] = [];
          for (const k of [1, 2.2]) {
            const g = gapP * k;
            tries.push(
              { x: p.x - PW / 2, y: p.y - g - PH, w: PW, h: PH }, // above
              { x: p.x - PW / 2, y: p.y + g, w: PW, h: PH }, // below
              { x: p.x + g, y: p.y - PH / 2, w: PW, h: PH }, // right
              { x: p.x - g - PW, y: p.y - PH / 2, w: PW, h: PH }, // left
              { x: p.x + g * 0.6, y: p.y - g - PH, w: PW, h: PH }, // above right
              { x: p.x - g * 0.6 - PW, y: p.y + g, w: PW, h: PH }, // below left
            );
          }
          const ok = (r: R) => inside(r) && !placed.some((q) => hits(r, q)) && !pill.some((c) => c !== mine && hits(r, c.r));
          const r = tries.find(ok);
          if (!r) return null;
          placed.push(r);
          return { hotel, p, r };
        });
        return (
          <>
            {spots.map((sp) =>
              sp && (sp.hotel.brand || baseHotelId(sp.hotel.id)) ? (
                <View key={`plate-${sp.hotel.id}`} style={{ position: 'absolute', left: sp.r.x, top: sp.r.y, width: sp.r.w, height: sp.r.h, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }}>
                    <BrandPlate brand={sp.hotel.brand} hotelId={baseHotelId(sp.hotel.id)} height={18 * u} maxWidth={84 * u} style={{ alignSelf: 'center', borderWidth: 1.5 * u, borderColor: ORANGE }} />
                  </View>
                </View>
              ) : null,
            )}
            {pill.map((q) => (
              <View key={`num-${q.g.ids.join('-')}`} style={{ position: 'absolute', left: q.r.x, top: q.r.y, width: q.r.w, height: q.r.h, borderRadius: 9 * u, backgroundColor: ORANGE, borderWidth: 2 * u, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 9.5 * u, fontWeight: '900' }}>{q.text}</Text>
              </View>
            ))}
          </>
        );
      })()}
      <View style={{ position: 'absolute', right: 8 * u, bottom: 6 * u, backgroundColor: pal.dark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.85)', borderRadius: 999, paddingHorizontal: 6 * u, paddingVertical: 1.5 * u }}>
        <Text style={{ fontSize: 7.5 * u, fontWeight: '700', color: pal.sub }}>© OpenStreetMap · CARTO</Text>
      </View>
    </View>
  );
}

function Stars({ value, size, onRate, showEmpty, color = GOLD, empty }: { value: number; size: number; onRate?: (n: number) => void; showEmpty: boolean; color?: string; empty: string }) {
  if (!value && !showEmpty) return null;
  return (
    <View style={{ flexDirection: 'row', gap: size * 0.12 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value >= n;
        const icon = <Ionicons name={on ? 'star' : 'star-outline'} size={size} color={on ? color : empty} />;
        return onRate ? (
          <Pressable
            key={n}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t('Rate {n} out of 5', { n })}
            onPress={() => {
              lightImpact();
              onRate(value === n ? 0 : n);
            }}
          >
            {icon}
          </Pressable>
        ) : (
          <View key={n}>{icon}</View>
        );
      })}
    </View>
  );
}

function Stat({ value, label, u, pal, accent }: { value: string; label: string; u: number; pal: Palette; accent?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: pal.card, borderRadius: 18 * u, borderWidth: 1, borderColor: pal.line, paddingVertical: 12 * u, paddingHorizontal: 8 * u, alignItems: 'center' }}>
      {/* one height for every number: "5,533" shrinks to fit, and its label stood higher than the others */}
      <View style={{ height: 37 * u, justifyContent: 'center' }}>
      <Text style={{ color: accent || pal.ink, fontSize: 30 * u, fontWeight: '900', letterSpacing: -0.8 * u }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {value}
      </Text>
      </View>
      <Text style={{ color: pal.sub, fontSize: 10.5 * u, fontWeight: '900', letterSpacing: 0.8 * u, marginTop: 2 * u }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </Text>
    </View>
  );
}

function SectionTitle({ text, u, pal }: { text: string; u: number; pal: Palette }) {
  return <Text style={{ color: pal.sub, fontSize: 12 * u, fontWeight: '900', letterSpacing: 1.4 * u, marginTop: 22 * u, marginBottom: 10 * u }}>{text}</Text>;
}

/** The very cover the trip has on its own page. It was the best stay's photo: Mexico City's recap opened on a hotel at night, and
 *  the same photo came again further down (1 Jan 2027) */
function useRecapCover(trip: TripCollection | null, data: RecapData | null) {
  const covers = useTripCovers();
  return trip && data ? tripCover(covers[trip.id], data.stops.map((s) => ({ ...s.hotel, id: baseHotelId(s.hotel.id) }))) : null;
}

function RecapCanvas({
  trip,
  data,
  width,
  pal,
  ratings,
  onRate,
  capturing,
}: {
  trip: TripCollection;
  data: RecapData;
  width: number;
  pal: Palette;
  ratings: Record<string, number>;
  onRate: (stopId: string, n: number) => void;
  capturing: boolean;
}) {
  const u = width / 390;
  const pad = 18 * u;
  const inner = width - pad * 2;
  const rated = data.stops.map((s) => ratings[`${trip.id}:${s.hotel.id}`] || 0);
  const ratedVals = rated.filter((r) => r > 0);
  const yourScore = ratedVals.length ? Math.round((ratedVals.reduce((a, b) => a + b, 0) / ratedVals.length) * 10) / 10 : null;
  const bestIdx = (() => {
    let best = 0;
    let bestV = -1;
    data.stops.forEach((s, i) => {
      // your own stars first; StayOdds % breaks ties and picks when nothing is rated
      const v = (ratedVals.length ? rated[i] * 1000 : 0) + (computeStayOdds(s.hotel).greatStayOdds ?? 0);
      if (v > bestV) {
        bestV = v;
        best = i;
      }
    });
    return best;
  })();
  const best = data.stops[bestIdx];
  const bestOdds = computeStayOdds(best.hotel).greatStayOdds;
  const heroPhoto = resolveHotelPhotoSource(baseHotelId(best.hotel.id), best.hotel.thumbnail);
  const cover = useRecapCover(trip, data);
  const hotels = data.stops.length + data.own.length;
  const places = recapPlaces(data.stops, data.own).length;
  const stats = [
    { value: String(data.nights), label: data.nights === 1 ? t('NIGHT') : t('NIGHTS') },
    { value: String(hotels), label: hotels === 1 ? t('HOTEL') : t('HOTELS') },
    data.countries.length ? { value: String(data.countries.length), label: data.countries.length === 1 ? t('COUNTRY') : t('COUNTRIES') } : null,
    data.kmFlown > 0 ? { value: fmtKm(data.kmFlown), label: usesMiles() ? t('MI FLOWN') : t('KM FLOWN') } : data.avgOdds != null ? { value: `${data.avgOdds}%`, label: 'STAYODDS', accent: pal.dark ? CORAL : ORANGE } : null,
  ].filter((x): x is { value: string; label: string; accent?: string } => Boolean(x));

  return (
    <View style={{ width, backgroundColor: pal.bg }}>
      {/* hero: the trip's own cover, the trip name big, the dates and the flags */}
      {/* overflow hidden: the photo spilled ~50 pt past the shade, under the number tiles (QA 12 Dec 2026, iPad) */}
      <View style={{ width, height: 330 * u, backgroundColor: '#1D1916', overflow: 'hidden' }}>
        {/* expo-image: React Native's Image drew this bundled photo at full width pinned to the top on iOS (a black
            band under it here, only sky in the banner below) instead of filling the frame (QA 12 Dec 2026) */}
        {cover ? <Photo source={cover.source as never} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focusFor(cover.k.replace(/^hotel:/, '')) as never} transition={0} /> : null}
        {/* one smooth fade (GPU-stretched gradient images), dark at the top for the pills and at the foot for the name;
            the stacked see-through bands showed as steps across the photo (Oliver 11 Dec) */}
        <SmoothShade stops={[[0, 0.55], [0.28, 0.2], [0.42, 0.2], [1, 0.95]]} />
        <View style={{ position: 'absolute', top: 16 * u, left: pad, right: pad, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ backgroundColor: ORANGE, borderRadius: 999, paddingHorizontal: 11 * u, paddingVertical: 4 * u, flexDirection: 'row', alignItems: 'center', gap: 5 * u }}>
            <Ionicons name="sparkles" size={12 * u} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 11.5 * u, fontWeight: '900', letterSpacing: 1.2 * u }}>{t('TRIP RECAP')}</Text>
          </View>
          {data.avgOdds != null ? (
            <ScorePlate value={data.avgOdds} size={22 * u} />
          ) : null}
        </View>
        <View style={{ position: 'absolute', left: pad, right: pad, bottom: 18 * u }}>
          {data.countries.length ? (
            <Text style={{ fontSize: 26 * u, marginBottom: 4 * u }} numberOfLines={1}>
              {data.countries.map((c) => c.flag || '').filter(Boolean).join(' ')}
            </Text>
          ) : null}
          <Text style={{ color: '#FFFFFF', fontSize: 40 * u, fontWeight: '900', letterSpacing: -1 * u, lineHeight: 44 * u }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
            {trip.name}
          </Text>
          <Text style={{ color: '#FFE4D6', fontSize: 15 * u, fontWeight: '800', marginTop: 4 * u }} numberOfLines={1}>
            {dateRange(data.start, data.end)}
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: pad, paddingBottom: pad }}>
        {/* the numbers */}
        <View style={{ flexDirection: 'row', gap: 8 * u, marginTop: 14 * u }}>
          {stats.map((s) => (
            <Stat key={s.label} value={s.value} label={s.label} u={u} pal={pal} accent={s.accent} />
          ))}
        </View>

        {/* countries with flags */}
        {data.countries.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 * u, marginTop: 12 * u }}>
            {data.countries.map((c) => (
              <View key={c.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * u, backgroundColor: pal.tile, borderRadius: 999, paddingHorizontal: 11 * u, paddingVertical: 5 * u }}>
                {c.flag ? <Text style={{ fontSize: 17 * u }}>{c.flag}</Text> : null}
                <Text style={{ color: pal.ink, fontSize: 14 * u, fontWeight: '800' }}>{t(c.name)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* the route */}
        {places > 0 ? (
          <>
            <SectionTitle text={t('YOUR ROUTE')} u={u} pal={pal} />
            <RecapMap stops={data.stops} own={data.own} width={inner} height={(places > 1 ? 250 : 190) * u} u={u} pal={pal} />
          </>
        ) : null}

        {/* the best stay */}
        {data.stops.length > 1 ? (
          <>
            <SectionTitle text={ratedVals.length ? t('YOUR FAVOURITE STAY') : t('BEST-RATED STAY')} u={u} pal={pal} />
            <View style={{ borderRadius: 22 * u, overflow: 'hidden', height: 150 * u, backgroundColor: '#1D1916' }}>
              {heroPhoto ? <Photo source={heroPhoto as never} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focusFor(baseHotelId(best.hotel.id)) as never} transition={0} /> : null}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,8,6,0.42)' }]} />
              <View style={{ flex: 1, padding: 14 * u, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 * u }}>
                <View style={{ flex: 1, gap: 6 * u }}>
                  <BrandPlate brand={best.hotel.brand} hotelId={baseHotelId(best.hotel.id)} height={18 * u} maxWidth={110 * u} />
                  <Text style={{ color: '#FFFFFF', fontSize: 21 * u, fontWeight: '900', lineHeight: 24 * u }} numberOfLines={2}>
                    {best.hotel.name}
                  </Text>
                  {rated[bestIdx] ? <Stars value={rated[bestIdx]} size={15 * u} showEmpty={false} empty="#FFFFFF" /> : null}
                </View>
                {bestOdds != null ? (
                  <ScorePlate value={bestOdds} size={30 * u} logoFor={best.hotel} />
                ) : null}
              </View>
            </View>
          </>
        ) : null}

        {/* every stay */}
        {/* before the trip it's a preview, so the future tense (QA 12 Dec 2026: "Where you stayed" on a trip next July) */}
        <SectionTitle
          text={
            data.end <= todayIso()
              ? hotels === 1
                ? t('WHERE YOU STAYED')
                : t('WHERE YOU STAYED · {n} HOTELS', { n: hotels })
              : hotels === 1
                ? t("WHERE YOU'LL STAY")
                : t("WHERE YOU'LL STAY · {n} HOTELS", { n: hotels })
          }
          u={u}
          pal={pal}
        />
        <View style={{ gap: 10 * u }}>
          {data.stops.map((s, i) => {
            const hid = baseHotelId(s.hotel.id);
            const photo = resolveHotelPhotoSource(hid, s.hotel.thumbnail);
            const odds = computeStayOdds(s.hotel).greatStayOdds;
            const flag = flagForCountry(s.hotel.country);
            return (
              <View key={s.hotel.id} style={{ flexDirection: 'row', backgroundColor: pal.card, borderRadius: 20 * u, borderWidth: 1, borderColor: pal.line, overflow: 'hidden' }}>
                {/* overflow hidden: an aspect-fill photo drew past its square, behind the hotel's name and dates (QA 12 Dec 2026, iPad) */}
                <View style={{ width: 118 * u, minHeight: 118 * u, alignSelf: 'stretch', backgroundColor: '#1D1916', overflow: 'hidden', borderTopLeftRadius: 19 * u, borderBottomLeftRadius: 19 * u }}>
                  {/* the photo's own frame is pinned to the square too (width and height, not only absoluteFill), so a
                      cover-scaled photo can never draw across the name, dates and stars (QA 12 Dec 2026, iPhone dark) */}
                  {photo ? <Photo source={photo as never} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 118 * u, overflow: 'hidden' }} contentFit="cover" contentPosition={focusFor(hid) as never} transition={0} /> : null}
                  <View style={{ position: 'absolute', left: 7 * u, top: 7 * u, width: 22 * u, height: 22 * u, borderRadius: 11 * u, backgroundColor: ORANGE, borderWidth: 2 * u, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 11 * u, fontWeight: '900' }}>{i + 1}</Text>
                  </View>
                  {odds != null ? (
                    <View style={{ position: 'absolute', right: 6 * u, bottom: 6 * u }}>
                      <ScorePlate value={odds} size={17 * u} logoFor={s.hotel} />
                    </View>
                  ) : null}
                </View>
                {/* solid card colour behind the words: light text never sits on a photo's sky */}
                <View style={{ flex: 1, padding: 11 * u, gap: 5 * u, justifyContent: 'center', backgroundColor: pal.card }}>
                  <BrandPlate brand={s.hotel.brand} hotelId={hid} height={15 * u} maxWidth={96 * u} style={pal.dark ? undefined : { borderWidth: 1, borderColor: pal.line }} />
                  <Text style={{ color: pal.ink, fontSize: 16.5 * u, fontWeight: '900', lineHeight: 20 * u }} numberOfLines={2}>
                    {s.hotel.name}
                  </Text>
                  <Text style={{ color: pal.sub, fontSize: 12.5 * u, fontWeight: '700' }} numberOfLines={1}>
                    {[flag, [s.hotel.location, s.hotel.country].filter(Boolean).join(', ')].filter(Boolean).join(' ')}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * u, flexWrap: 'wrap' }}>
                    <View style={{ backgroundColor: pal.dark ? 'rgba(232,80,26,0.18)' : '#FFEDE3', borderRadius: 999, paddingHorizontal: 8 * u, paddingVertical: 2 * u }}>
                      <Text style={{ color: pal.dark ? CORAL : '#C2410C', fontSize: 12 * u, fontWeight: '900' }}>{s.nights === 1 ? t('1 night') : t('{n} nights', { n: s.nights })}</Text>
                    </View>
                    <Text style={{ color: pal.sub, fontSize: 11.5 * u, fontWeight: '700' }} numberOfLines={1}>
                      {`${fmtDay(s.checkIn, { day: 'numeric', month: 'short' })} · ${fmtDay(s.checkOut, { day: 'numeric', month: 'short' })}`}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * u, marginTop: 1 * u }}>
                    <Stars value={rated[i]} size={17 * u} showEmpty={!capturing} onRate={capturing ? undefined : (n) => onRate(s.hotel.id, n)} empty={pal.dark ? '#5A524B' : '#D6C9BA'} />
                    {!capturing && !rated[i] ? <Text style={{ color: pal.sub, fontSize: 11 * u, fontWeight: '700' }}>{t('Tap to rate')}</Text> : null}
                  </View>
                </View>
              </View>
            );
          })}
          {data.own.map((s, i) => (
            <View key={`${s.hotelName}-${s.checkIn}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * u, padding: 12 * u, backgroundColor: pal.card, borderRadius: 20 * u, borderWidth: 1, borderColor: pal.line }}>
              <View style={{ width: 44 * u, height: 44 * u, borderRadius: 14 * u, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="bed" size={22 * u} color="#FFFFFF" />
                <Text style={{ position: 'absolute', left: 5 * u, top: 2 * u, color: '#FFFFFF', fontSize: 10 * u, fontWeight: '900' }}>{String.fromCharCode(65 + i)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 * u }}>
                <Text style={{ color: pal.ink, fontSize: 16.5 * u, fontWeight: '900', lineHeight: 20 * u }} numberOfLines={2}>{s.hotelName}</Text>
                {s.checkIn && s.checkOut ? <Text style={{ color: pal.sub, fontSize: 12.5 * u, fontWeight: '700' }} numberOfLines={1}>{`${fmtDay(s.checkIn, { day: 'numeric', month: 'short' })} · ${fmtDay(s.checkOut, { day: 'numeric', month: 'short' })}`}</Text> : null}
              </View>
            </View>
          ))}
        </View>

        {/* flights */}
        {data.flights.length ? (
          <>
            <SectionTitle
              text={data.kmFlown > 0 ? usesMiles() ? t('FLIGHTS · {km} MI', { km: fmtKm(data.kmFlown) }) : t('FLIGHTS · {km} KM', { km: fmtKm(data.kmFlown) }) : t('FLIGHTS')}
              u={u}
              pal={pal}
            />
            <View style={{ backgroundColor: pal.card, borderRadius: 20 * u, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 12 * u }}>
              {data.flights.map((f, i) => (
                <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u, paddingVertical: 11 * u, borderTopWidth: i ? 1 : 0, borderTopColor: pal.line }}>
                  <View style={{ width: 92 * u, height: 34 * u, backgroundColor: '#FFFFFF', borderRadius: 10 * u, alignItems: 'center', justifyContent: 'center', borderWidth: pal.dark ? 0 : 1, borderColor: pal.line, paddingHorizontal: 6 * u }}>
                    {f.logo ? (
                      <Image source={f.logo.src} style={{ height: 20 * u, width: Math.min(20 * u * f.logo.ratio, 80 * u) }} resizeMode="contain" />
                    ) : (
                      <Ionicons name="airplane" size={18 * u} color={ORANGE} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: pal.ink, fontSize: 18 * u, fontWeight: '900', letterSpacing: 0.5 * u }} numberOfLines={1}>
                      {f.from && f.to ? `${f.from}  ✈  ${f.to}` : flightLabel(f.leg.carrier) || t('Flight')}
                    </Text>
                    <Text style={{ color: pal.sub, fontSize: 12 * u, fontWeight: '700' }} numberOfLines={1}>
                      {[f.from && f.to ? flightLabel(f.leg.carrier) : '', f.leg.date ? fmtDay(f.leg.date, { weekday: 'short', day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {f.km ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: pal.ink, fontSize: 16 * u, fontWeight: '900' }}>{fmtKm(f.km)}</Text>
                      <Text style={{ color: pal.sub, fontSize: 9.5 * u, fontWeight: '900', letterSpacing: 0.8 * u }}>{usesMiles() ? 'MI' : 'KM'}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        ) : null}

        {/* your score, when you rated the stays */}
        {yourScore != null ? (
          <View style={{ marginTop: 22 * u, borderRadius: 22 * u, backgroundColor: pal.dark ? '#2A1B12' : '#FFF1E8', borderWidth: 1, borderColor: pal.dark ? '#4A2C1C' : '#FFD4C2', padding: 16 * u, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 6 * u }}>
              <Text style={{ color: pal.dark ? '#FFB38F' : '#C2410C', fontSize: 12 * u, fontWeight: '900', letterSpacing: 1.4 * u }}>{t('YOUR SCORE')}</Text>
              <Stars value={Math.round(yourScore)} size={22 * u} showEmpty empty={pal.dark ? '#5A524B' : '#E7C9B5'} />
              <Text style={{ color: pal.sub, fontSize: 12 * u, fontWeight: '700' }}>
                {ratedVals.length === 1 ? t('from 1 stay you rated') : t('from {n} stays you rated', { n: ratedVals.length })}
              </Text>
            </View>
            <Text style={{ color: pal.dark ? CORAL : ORANGE, fontSize: 54 * u, fontWeight: '900', letterSpacing: -2 * u }}>
              {yourScore.toFixed(1)}
              <Text style={{ fontSize: 22 * u, color: pal.sub, letterSpacing: 0 }}>/5</Text>
            </Text>
          </View>
        ) : null}

        {/* footer */}
        <View style={{ marginTop: 22 * u, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 * u }}>
          <Image source={require('../assets/images/icon-main.png')} style={{ width: 20 * u, height: 20 * u, borderRadius: 5 * u }} />
          <Text style={{ color: pal.sub, fontSize: 12.5 * u, fontWeight: '800' }}>
            {t('Made with StayOdds')}
            <Text style={{ color: pal.dark ? CORAL : ORANGE, fontWeight: '900' }}>{'  ·  stayodds.com'}</Text>
          </Text>
        </View>
      </View>
    </View>
  );
}

function useRatings() {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  useEffect(() => {
    AsyncStorage.getItem(RATINGS_KEY)
      .then((s) => {
        if (s) setRatings(JSON.parse(s) as Record<string, number>);
      })
      .catch(() => {});
  }, []);
  const rate = useCallback((key: string, n: number) => {
    setRatings((cur) => {
      const next = { ...cur };
      if (n > 0) next[key] = n;
      else delete next[key];
      AsyncStorage.setItem(RATINGS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  return { ratings, rate };
}

export function TripRecapModal({ visible, onClose, trip, data }: { visible: boolean; onClose: () => void; trip: TripCollection; data: RecapData }) {
  const { isDark } = useThemeColors();
  const pal = isDark ? DARK : LIGHT;
  const sheetTop = useSheetTop();
  const { width: winW } = useWindowDimensions();
  // the iPhone Duo keeps its clock and wifi column down the right edge, over this sheet: keep the close button and
  // the card clear of it (Oliver 11 Dec: the ✕ and the card's score pill were under it)
  const side = useSafeAreaInsets();
  // Android's back, home and recent buttons stand over the foot of this page: Share sits above them (1 Jan 2027)
  const under = Platform.OS === 'android' ? Math.max(28, side.bottom + 12) : 28;
  // the sheet's own width (an iPad page sheet is narrower than the window): the card fills it, up to 720 pt, instead of
  // a phone-width card between black gutters (QA 12 Dec 2026, iPad)
  const [sheetW, setSheetW] = useState(0);
  const cardW = Math.min((sheetW || winW) - 32, 720);
  const { ratings, rate } = useRatings();
  const [capturing, setCapturing] = useState(false);
  const [busy, setBusy] = useState(false);
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);

  const shareText = `${trip.name}: ${data.nights === 1 ? t('1 night') : t('{n} nights', { n: data.nights })}, ${data.stops.length + data.own.length === 1 ? t('1 hotel') : t('{n} hotels', { n: data.stops.length + data.own.length })}${data.countries.length ? ` ${data.countries.map((c) => c.flag || '').join('')}` : ''}. ${t('Made with StayOdds')} https://stayodds.com`;

  const onShare = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setCapturing(true);
    try {
      if (Platform.OS === 'web') {
        await Share.share({ message: shareText });
        return;
      }
      // let the card redraw without the "tap to rate" bits first
      await new Promise((r) => setTimeout(r, 160));
      const uri = await shot.current?.capture?.();
      if (!uri) throw new Error('no picture');
      if (!(await shareImageFile(uri, { title: `${trip.name} · StayOdds`, mimeType: 'image/jpeg', UTI: 'public.jpeg' }))) {
        await Share.share({ message: shareText, url: uri });
      }
    } catch {
      await Share.share({ message: shareText }).catch(() => {});
    } finally {
      setCapturing(false);
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* a page sheet leaves the status bar over the black strip above the sheet: white text there (Oliver 11 Dec). Not on a folded
          Duo or Android, where the clock stands on this pale sheet itself: it was white on cream (1 Jan 2027) */}
      {visible && Platform.OS === 'ios' && side.left <= 40 && side.right <= 40 ? <StatusBar style="light" /> : null}
      {/* an iPhone/iPad page sheet already starts below the status bar, so the window's top inset only added an empty
          band above the header (QA 12 Dec, shot 20); Android's full-screen modal still needs it */}
      {/* the native view measures what really lies over the sheet: a folded Duo's clock column does, an open one's does not, and
          keeping clear of it there pushed the whole recap to the left (1 Jan 2027) */}
      <SafeAreaView edges={['left', 'right']} mode="padding" style={{ flex: 1, backgroundColor: isDark ? '#0A0908' : '#F1EAE1', paddingTop: Platform.OS === 'ios' ? 0 : sheetTop || 0 }}>
      <View onLayout={(e) => setSheetW(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: ORANGE, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 }}>{t('TRIP RECAP')}</Text>
            <Text style={{ color: pal.ink, fontSize: 22, fontWeight: '900' }} numberOfLines={1}>
              {trip.name}
            </Text>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={8} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: pal.tile, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={22} color={pal.ink} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: under + 82, paddingTop: 4 }}>
          <View style={{ borderRadius: 26, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}>
            <ViewShot ref={shot} options={{ format: 'jpg', quality: 0.92, result: 'tmpfile' }}>
              <RecapCanvas trip={trip} data={data} width={cardW} pal={pal} ratings={ratings} onRate={(stopId, n) => rate(`${trip.id}:${stopId}`, n)} capturing={capturing} />
            </ViewShot>
          </View>
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: under, alignItems: 'center' }}>
          <Pressable
            onPress={() => void onShare()}
            accessibilityRole="button"
            accessibilityLabel={t('Share trip recap')}
            disabled={busy}
            style={{ width: cardW, backgroundColor: ORANGE, borderRadius: 18, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="share-outline" size={20} color="#FFFFFF" />}
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>{t('Share')}</Text>
          </Pressable>
        </View>
      </View>
      </SafeAreaView>
    </Modal>
  );
}

/**
 * The trip page's recap entry: a photo banner once the trip is over (and the recap opens by itself once, in the
 * three weeks after the last check-out), a slim button before that so you can preview it.
 */
/** `part`: 'pill' renders only the small pill (nothing once the trip has ended), 'card' only the big after-trip card */
export function TripRecapButton({ trip, meta, schedule, part = 'auto' }: { trip: TripCollection | null; meta: TripPlanMeta; schedule: ScheduledStop[]; part?: 'auto' | 'pill' | 'card' }) {
  const { isDark } = useThemeColors();
  const pal = isDark ? DARK : LIGHT;
  const own = useOwnStays(trip?.id);
  const data = useMemo(() => buildRecap(schedule, meta, own), [schedule, meta, own]);
  const [open, setOpen] = useState(false);
  const today = todayIso();
  const homeZone = useHomeTimeZone();
  // the last check-out day isn't the end while the flight home is still in the air (Oliver 13 Dec): wait for the
  // landing, the flight data or the phone at the arrival airport (lib/tripEnded.ts); checked again every minute
  const [homeDone, setHomeDone] = useState<boolean | null>(null);
  const dayOver = Boolean(data && data.end <= today);
  useEffect(() => {
    if (!dayOver) return;
    let on = true;
    const check = () => void homeFlightLanded(meta, homeZone).then((x) => on && setHomeDone(x)).catch(() => on && setHomeDone(true));
    check();
    const id = setInterval(check, 60000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, [dayOver, meta, homeZone]);
  const ended = dayOver && homeDone === true;
  const realDates = Boolean(meta.startDate || meta.arrivalLeg?.date);

  useEffect(() => {
    if (part === 'pill' || !trip || !data || !ended || !realDates || trip.id === SHOWCASE_TRIP_ID) return;
    const daysSince = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${data.end}T00:00:00Z`)) / 86400000;
    if (!(daysSince >= 0 && daysSince <= 21)) return;
    let cancelled = false;
    AsyncStorage.getItem(SHOWN_KEY)
      .then((s) => {
        const shown = s ? (JSON.parse(s) as string[]) : [];
        const tag = `${trip.id}:${data.end}`;
        if (cancelled || shown.includes(tag)) return;
        AsyncStorage.setItem(SHOWN_KEY, JSON.stringify([...shown, tag].slice(-50))).catch(() => {});
        setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 900);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trip?.id, data?.end, ended, realDates, today]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip || !data) return null;
  if ((part === 'pill' && ended) || (part === 'card' && !ended)) return null;
  const photos = data.stops.slice(0, 3).map((s) => resolveHotelPhotoSource(baseHotelId(s.hotel.id), s.hotel.thumbnail));
  const go = () => {
    lightImpact();
    setOpen(true);
  };

  return (
    <>
      {ended ? (
        <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={t('Trip recap')} style={{ marginHorizontal: 12, marginTop: 8, marginBottom: 4, height: 86, borderRadius: 20, overflow: 'hidden', backgroundColor: '#1D1916' }}>
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            {photos.map((p, i) => (p ? <Image key={i} source={p as never} style={{ flex: 1, height: '100%', overflow: 'hidden' }} resizeMode="cover" /> : null))}
          </View>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,8,6,0.5)' }]} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="sparkles" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }} numberOfLines={1}>
                {t('Your trip recap')}
              </Text>
              <Text style={{ color: '#FFE4D6', fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                {`${data.countries.map((c) => c.flag || '').join(' ')}${data.countries.length ? '  ' : ''}${data.nights === 1 ? t('1 night') : t('{n} nights', { n: data.nights })} · ${t('Share where you stayed')}`}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </View>
        </Pressable>
      ) : (
        <View style={part === 'pill' ? null : { flexDirection: 'row', justifyContent: 'flex-end', marginHorizontal: 12, marginTop: 6 }}>
          <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={t('Trip recap')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: pal.card, borderColor: pal.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Ionicons name="sparkles" size={14} color={ORANGE} />
            <Text style={{ color: pal.ink, fontSize: 13, fontWeight: '800' }}>{t('Trip recap')}</Text>
          </Pressable>
        </View>
      )}
      {open ? (
        <TripRecapModal
          visible={open}
          onClose={() => {
            setOpen(false);
            // 1.3.6: a happy moment for the store rating sheet, after a real trip has ended. The rules in
            // lib/storeReview.ts still apply (2 days after install, once per version, 120 days apart; the OS caps it too)
            if (ended && realDates && trip.id !== SHOWCASE_TRIP_ID) {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              void (require('../lib/nearby') as typeof import('../lib/nearby')).noteGoodMoment('trip-recap');
            }
          }}
          trip={trip}
          data={data}
        />
      ) : null}
    </>
  );
}
