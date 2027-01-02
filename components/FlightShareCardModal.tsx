import { Ionicons, RoutePlane } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, type ImageSourcePropType, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal } from './SheetModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import type ViewShot from 'react-native-view-shot';
import { Text } from '../lib/TText';
import { airlineCode } from '../lib/aircraft';
import { airportByCode, flightTimeChange } from '../lib/airports';
import { airportTown } from '../lib/legSlots';
import { usesMiles } from '../lib/units';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { regionalKeyNear } from '../lib/regionalPhotos';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import type { LiveFlight, LiveLegTimes } from '../lib/flightStatus';
import { beforeDelay, flightLink } from '../lib/flightLink';
import { liveFlightAllowed, useFlightPlus } from '../lib/flightPlus';
import { flightPlusKey, manualLandingAt, manualLandingOf } from '../lib/flightStatus';
import { shareCode } from '../lib/flightShareBack';
import { FlightPlusCard } from './flights/FlightPlusCard';
import { lightImpact } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import type { ShareFormat } from '../lib/shareCard';
import { shareImageFile } from '../lib/shareImage';
import type { Hotel } from '../lib/types';
import { useSheetTop } from '../lib/useSheetTop';
import { BrandPlate } from './BrandPlate';
import { FullSizeShot } from './FullSizeShot';
import { SharePhoto, sharpPhotosReady, sharpUrlOf } from './ShareCardV2';
import { RouteSky, routeMiles, routeSkyReady } from './flights/RouteSky';
import { cardSize } from './ShareCardV2';
import { dateLocale, t } from '../lib/i18n';

/**
 * Share a flight with friends and family (Oliver 11 Dec, "like Flighty"): a picture card in square, story or wide
 * size, plus a short text with a free live-tracking link so they can follow it and see when you land.
 * The card is dark like the Live Activity, with the hotel you're flying to as the photo, the airline's own logo,
 * the route big, departure and landing in local time (the new time and "was" when it's late), terminal and gate,
 * and the stay with its StayOdds score. Pure JS (view-shot + share sheet are in every build), so it ships by OTA.
 * Three designs: Trip (the hotel full-bleed with the flight as a widget-style strip; Story, Square or Wide), Flight
 * (one wide card like the flight widget, Oliver 13 Dec) and Hotel (the stay full-bleed, with the arrival as one line).
 */
export type FlightCardStyle = 'trip' | 'flight' | 'hotel';

const INK = '#FFFFFF';
const SUB = '#C9BFB3';
const AMBER = '#FFB547';
const CORAL = '#FF8B5E';

export interface FlightShareInfo {
  lt: LiveLegTimes;
  live: LiveFlight | null;
  carrier?: string;
  date?: string;
  fromCode?: string;
  toCode?: string;
  stayHotel?: Hotel | null;
  /** the hotel this flight takes you away from (on the way home: the stay you had) */
  fromHotel?: Hotel | null;
}

function flightLabel(carrier?: string) {
  const c = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const m = /^([A-Z0-9]{2})0*(\d{1,4}[A-Z]?)$/.exec(c);
  return m ? `${m[1]} ${m[2]}` : c;
}

function whenLabel(date?: string) {
  if (!date) return '';
  const d = new Date(`${date}T12:00:00Z`);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function statusOf(info: FlightShareInfo): { text: string; color: string } {
  const { lt, live } = info;
  if (lt.cancelled) return { text: 'Cancelled', color: '#F87171' };
  if (live?.flightStatus === 'diverted') return { text: 'Diverted', color: '#F87171' };
  if (lt.delayMin) return { text: `Delayed ${lt.delayMin >= 60 ? `${Math.floor(lt.delayMin / 60)}h ${lt.delayMin % 60}m` : `${lt.delayMin}m`}`, color: AMBER };
  if (live) return { text: 'On time', color: '#4ADE80' };
  return { text: whenLabel(info.date) || 'Flight', color: CORAL };
}

/** a city, never a clock's name: "London", not "UK" */
const town = (place?: string, code?: string) => (place && place.length > 3 ? place : airportTown(code));

/** The text that goes with the picture: what friends need, and a free link to follow it live. */
export function flightShareText(info: FlightShareInfo, noLink = false): string {
  const { lt, live } = info;
  const code = flightLabel(info.carrier);
  const from = town(lt.departPlace, info.fromCode);
  const to = town(lt.arrivePlace, info.toCode);
  const when = whenLabel(info.date);
  const dep = (lt.departLocal || '').split(' ')[0];
  const arr = (lt.arriveLocal || '').split(' ')[0];
  const term = live?.depart.terminal ? ` from Terminal ${live.depart.terminal}` : '';
  const gate = live?.depart.gate ? `, gate ${live.depart.gate}` : '';
  const late = lt.delayMin ? ` (${lt.delayMin} min late)` : '';
  // our own page for this flight, like Flighty's (Oliver 25 Dec): live times, the map and when it lands in your time
  let link: string | null = null;
  if (!noLink && lt.depart && lt.arrive) {
    const arr0 = beforeDelay(lt.arrive.getTime(), lt.arriveLocal, lt.arriveWas);
    const mine = manualLandingOf(info.carrier, info.date);
    const planeKey = flightPlusKey(info.carrier, info.date);
    link = flightLink({
      flight: info.carrier, from: info.fromCode, to: info.toCode, dep: beforeDelay(lt.depart.getTime(), lt.departLocal, lt.departWas), arr: arr0, hotel: info.stayHotel?.id,
      code: planeKey ? shareCode(planeKey, arr0, mine) : undefined,
      ...(mine != null ? { land: arr0 + mine * 60_000, landAt: manualLandingAt(info.carrier, info.date) ?? undefined } : null),
    });
  }
  const lines = [
    `✈️ ${code ? `${code} ` : ''}${from} → ${to}${when ? `, ${when}` : ''}`,
    lt.cancelled ? 'This flight is cancelled.' : dep ? `Leaves ${dep}${late}${term}${gate}.` : '',
    !lt.cancelled && arr ? `Lands ${arr} ${to} time.` : '',
    info.stayHotel ? `Staying at ${info.stayHotel.name}.` : '',
    link ? `${t('Follow it live')}: ${link}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

function Was({ time, size }: { time: string; size: number }) {
  return (
    <Text style={{ color: SUB, fontSize: size, fontWeight: '800' }}>
      {'was '}
      <Text style={{ textDecorationLine: 'line-through' }}>{time}</Text>
    </Text>
  );
}

/** The destination's own photo (Big Ben for London…), as on the widgets and Live Activity; else the stay's photo. */
function destinationPhoto(info: FlightShareInfo): ImageSourcePropType | undefined {
  const B = airportByCode(info.toCode);
  const key = B ? regionalKeyNear(B.lat, B.lng) : null;
  if (key && REGIONAL_PHOTO_ASSETS[key]) return REGIONAL_PHOTO_ASSETS[key];
  const h = info.stayHotel;
  return h ? (resolveHotelPhotoSource(h.id, h.thumbnail) as ImageSourcePropType | undefined) : undefined;
}

/** Dark wash over a photo, stronger at the edges so white type reads, lighter in the middle so the photo stays colourful. */
function Wash({ strength = 1 }: { strength?: number }) {
  // one real gradient. It was 32 stacked see-through strips, and a clear sky showed every strip's edge as a stripe
  // (Oliver, 26 Dec 2026, Bangkok on an iPad: "a strange gradient on the share cards")
  const at = (a: number) => `rgba(8,8,10,${(a * strength).toFixed(3)})`;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { experimental_backgroundImage: `linear-gradient(to bottom, ${at(0.52)} 0%, ${at(0.33)} 14%, ${at(0.16)} 30%, ${at(0.13)} 40%, ${at(0.3)} 56%, ${at(0.53)} 74%, ${at(0.64)} 100%)` } as never]}
    />
  );
}

/** The dotted arc with the plane on it, from one airport code to the other (as on the flight widget). */
function Arc({ width, u, color = '#FFFFFF', progress = 0.5 }: { width: number; u: number; color?: string; progress?: number }) {
  const h = width * 0.12;
  const n = Math.max(18, Math.round(width / (26 * u)));
  const y = (t: number) => h - 4 * h * t * (1 - t);
  const dot = 8 * u;
  const plane = 64 * u;
  const pt = Math.min(0.92, Math.max(0.08, progress));
  const slope = (-4 * h * (1 - 2 * pt)) / width;
  return (
    <View style={{ width, height: h + plane / 2 }}>
      {Array.from({ length: n + 1 }, (_, i) => i / n).map((t) => (
        <View key={t} style={{ position: 'absolute', left: t * width - dot / 2, top: y(t) + plane / 4 - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color, opacity: t <= pt ? 0.95 : 0.55 }} />
      ))}
      <View style={{ position: 'absolute', right: -10 * u, top: h + plane / 4 - 10 * u, width: 20 * u, height: 20 * u, borderRadius: 10 * u, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute', left: pt * width - plane / 2, top: y(pt) + plane / 4 - plane / 2, width: plane, height: plane, borderRadius: plane / 2,
          backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
          transform: [{ rotate: `${(Math.atan(slope) * 180) / Math.PI}deg` }],
        }}
      >
        <RoutePlane size={38 * u} color={CORAL} />
      </View>
    </View>
  );
}

/** Airline logo on a white plate, else the flight number, else a plane. */
function AirlinePlate({ carrier, u }: { carrier?: string; u: number }) {
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(carrier)];
  const code = flightLabel(carrier);
  if (!airline && !code) return <Ionicons name="airplane" size={52 * u} color="#FFFFFF" />;
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14 * u, paddingHorizontal: 18 * u, paddingVertical: 10 * u }}>
      {airline ? (
        <Image source={airline.src} style={{ height: 36 * u, width: Math.min(36 * u * airline.ratio, 300 * u) }} resizeMode="contain" />
      ) : (
        <Text style={{ color: '#1B1A17', fontSize: 32 * u, fontWeight: '900' }}>{code}</Text>
      )}
    </View>
  );
}

function StatusPill({ info, u }: { info: FlightShareInfo; u: number }) {
  const st = statusOf(info);
  // before the day there is no status yet (statusOf falls back to the date, already in the header)
  if (!info.live && !info.lt.cancelled && !info.lt.delayMin) return null;
  return (
    <View style={{ backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 3 * u, borderColor: st.color, borderRadius: 999, paddingHorizontal: 24 * u, paddingVertical: 10 * u, flexDirection: 'row', alignItems: 'center', gap: 12 * u }}>
      <View style={{ width: 18 * u, height: 18 * u, borderRadius: 9 * u, backgroundColor: st.color }} />
      <Text style={{ color: '#FFFFFF', fontSize: 34 * u, fontWeight: '900' }}>{st.text}</Text>
    </View>
  );
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } } as const;

/**
 * The flight card (Oliver 13 Dec: "a flight card which looks just like the widget would be fine, that's what Flighty
 * does"): one wide size, in full colour on the destination photo, the two airport codes big with their times, the
 * flight time between them, the dotted arc with the plane, terminal and gate. Nothing else.
 */
const FLIGHT_CARD_RATIO = 2;
function FlightWidgetCanvas({ info, w }: { info: FlightShareInfo; w: number }) {
  const W = w;
  const H = w / FLIGHT_CARD_RATIO;
  const u = w / 1920;
  const { lt, live } = info;
  const photo = destinationPhoto(info);
  const dep = (lt.departLocal || '').split(' ')[0];
  const [arr, arrDay] = (lt.arriveLocal || '').split(' ');
  const pad = 80 * u;
  const code = 190 * u;
  const time = 86 * u;
  const kicker = [flightLabel(info.carrier), whenLabel(info.date)].filter(Boolean).join('  ·  ').toUpperCase();
  const term = live?.depart.terminal;
  const gate = live?.depart.gate;
  return (
    <View style={{ width: W, height: H, backgroundColor: '#1E3A5F', overflow: 'hidden' }}>
      {photo ? <Image source={photo} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} resizeMode="cover" /> : null}
      <Wash strength={photo ? 1 : 0.4} />
      <View style={{ flex: 1, padding: pad, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22 * u }}>
            <AirlinePlate carrier={info.carrier} u={u} />
            <StatusPill info={info} u={u} />
          </View>
          {kicker ? <Text style={[{ color: '#FFFFFF', fontSize: 34 * u, fontWeight: '900', letterSpacing: 2 * u }, shadow]}>{kicker}</Text> : null}
        </View>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View>
              <Text style={[{ color: '#FFFFFF', fontSize: code, fontWeight: '900', letterSpacing: -4 * u, lineHeight: code * 1.02 }, shadow]}>{info.fromCode || '???'}</Text>
              <Text style={[{ color: lt.departWas ? AMBER : CORAL, fontSize: time, fontWeight: '900', fontVariant: ['tabular-nums'] }, shadow]}>{dep || '--:--'}</Text>
            </View>
            <View style={{ alignItems: 'center', paddingBottom: 18 * u }}>
              <Text style={[{ color: '#FFFFFF', fontSize: 108 * u, fontWeight: '900', fontVariant: ['tabular-nums'] }, shadow]}>{lt.durationLabel || whenLabel(info.date) || ''}</Text>
              <Text style={[{ color: '#FFFFFF', fontSize: 34 * u, fontWeight: '800', opacity: 0.9 }, shadow]}>
                {lt.cancelled ? 'cancelled' : lt.durationLabel ? 'flight time' : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[{ color: '#FFFFFF', fontSize: code, fontWeight: '900', letterSpacing: -4 * u, lineHeight: code * 1.02 }, shadow]}>{info.toCode || '???'}</Text>
              <Text style={[{ color: CORAL, fontSize: time, fontWeight: '900', fontVariant: ['tabular-nums'] }, shadow]}>
                {arr || '--:--'}
                {arrDay === '+1d' ? <Text style={{ fontSize: 40 * u }}> +1</Text> : null}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 18 * u, paddingHorizontal: 30 * u }}>
            <Arc width={W - pad * 2 - 60 * u} u={u} progress={0.06} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[{ color: '#FFFFFF', fontSize: 38 * u, fontWeight: '800', letterSpacing: 2 * u }, shadow]}>
            {term ? <>{'TERMINAL '}<Text style={{ fontSize: 50 * u, fontWeight: '900' }}>{term}</Text></> : (lt.departPlace || '').toUpperCase()}
          </Text>
          <Text style={[{ color: 'rgba(255,255,255,0.85)', fontSize: 26 * u, fontWeight: '900', letterSpacing: 2 * u }, shadow]}>STAYODDS.COM</Text>
          <Text style={[{ color: '#FFFFFF', fontSize: 38 * u, fontWeight: '800', letterSpacing: 2 * u }, shadow]}>
            {gate ? <>{'GATE '}<Text style={{ fontSize: 50 * u, fontWeight: '900' }}>{gate}</Text></> : town(lt.arrivePlace, info.toCode).toUpperCase()}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * The trip card (Oliver 13 Dec: the Trip story card came out black with no hotel on the flight home): the hotel
 * you're flying to, or on the way home the one you stayed at, full-bleed with its brand, name and StayOdds score,
 * and the flight as one widget-style strip underneath. With no hotel at all it's the destination photo, so it is
 * never a blank card.
 */
function TripCardCanvas({ info, format, w }: { info: FlightShareInfo; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const story = format === '9:16';
  const wide = format === '16:9';
  const { lt } = info;
  const goingHome = !info.stayHotel && !!info.fromHotel;
  const h = info.stayHotel ?? info.fromHotel ?? null;
  const photo = (h ? (resolveHotelPhotoSource(h.id, h.thumbnail) as ImageSourcePropType | undefined) : undefined) ?? destinationPhoto(info);
  const score = h ? computeStayOdds(h).greatStayOdds : null;
  const dep = (lt.departLocal || '').split(' ')[0];
  const [arr, arrDay] = (lt.arriveLocal || '').split(' ');
  const pad = (story ? 72 : 60) * u;
  const codeSize = (story ? 110 : wide ? 96 : 92) * u;
  const timeSize = (story ? 58 : 52) * u;
  // the place is the title already when there is no hotel
  const where = (h?.location || h?.country || '').toUpperCase();
  const stayKicker = h ? (goingHome ? 'WHERE WE STAYED' : 'STAYING AT') : 'FLYING TO';
  const flightKicker = [goingHome ? 'FLYING HOME' : 'THE FLIGHT', flightLabel(info.carrier), whenLabel(info.date)].filter(Boolean).join('  ·  ').toUpperCase();
  // tall: the route on the map fills the top and melts into the photo, which was mostly empty sky
  const from = airportByCode(info.fromCode), to = airportByCode(info.toCode);
  const sky = story && from && to ? Math.round(H * 0.5) : 0;
  const miles = routeMiles(info.fromCode, info.toCode);
  const shift = flightTimeChange(info.fromCode, info.toCode, info.date);
  const facts = [
    miles ? { k: t('Distance'), v: usesMiles() ? `${fmtNum(miles)} mi` : `${fmtNum(Math.round(miles * 1.609344))} km` } : null,
    shift ? { k: t('Time change'), v: shift } : null,
    info.live?.depart.gate ? { k: t('Gate'), v: info.live.depart.gate } : info.live?.depart.terminal ? { k: t('Terminal'), v: info.live.depart.terminal } : null,
  ].filter((x): x is { k: string; v: string } => !!x);
  return (
    <View style={{ width: W, height: H, backgroundColor: '#1E3A5F', overflow: 'hidden' }}>
      {h ? <SharePhoto hotel={h} fallback={destinationPhoto(info)} style={{ position: 'absolute', left: 0, top: sky ? sky - 170 * u : 0, width: W, height: sky ? H - sky + 170 * u : H }} /> : photo ? <Image source={photo} style={{ position: 'absolute', left: 0, top: sky ? sky - 170 * u : 0, width: W, height: sky ? H - sky + 170 * u : H }} resizeMode="cover" /> : null}
      <Wash strength={photo ? 1 : 0.4} />
      {sky ? (
        <>
          <RouteSky from={from!.code} to={to!.code} width={W} height={sky} u={u} box={{ x: 120 * u, y: 300 * u, w: W - 240 * u, h: sky - 480 * u }} />
          {/* a soft join: the map ends in a white line like a boarding pass fold rather than a hard cut */}
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260 * u, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(6,14,28,0.62), rgba(6,14,28,0))' } as never} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: sky - 5 * u, height: 10 * u, backgroundColor: '#FFFFFF' }} />
        </>
      ) : null}
      <View style={{ flex: 1, padding: pad, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {h?.brand ? <BrandPlate brand={h.brand} hotelId={h.id} height={46 * u} maxWidth={340 * u} /> : <AirlinePlate carrier={info.carrier} u={u} />}
          {where ? (
            <View style={{ backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 24 * u, paddingVertical: 10 * u }}>
              <Text style={{ color: '#FFFFFF', fontSize: 28 * u, fontWeight: '900', letterSpacing: 1.6 * u }} numberOfLines={1}>{where}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ gap: (story ? 40 : 26) * u }}>
          <View style={{ gap: 8 * u }}>
            <Text style={[{ color: AMBER, fontSize: 28 * u, fontWeight: '900', letterSpacing: 2.4 * u }, shadow]}>{stayKicker}</Text>
            {h ? (
              <>
                <Text style={[{ color: '#FFFFFF', fontSize: (story ? 80 : wide ? 70 : 66) * u, fontWeight: '900', lineHeight: (story ? 86 : 74) * u }, shadow]} numberOfLines={2}>{h.name}</Text>
                {score != null ? (
                  <Text style={[{ color: CORAL, fontSize: (story ? 96 : 80) * u, fontWeight: '900', letterSpacing: -2 * u }, shadow]}>
                    {`${score}%`}
                    <Text style={{ color: '#FFFFFF', fontSize: 26 * u, letterSpacing: 2 * u }}>{'  STAYODDS'}</Text>
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={[{ color: '#FFFFFF', fontSize: (story ? 92 : 76) * u, fontWeight: '900', lineHeight: (story ? 98 : 82) * u }, shadow]} numberOfLines={2}>
                {town(lt.arrivePlace, info.toCode)}
              </Text>
            )}
          </View>
          {/* the flight, as on the widget: codes, times, the arc */}
          <View style={{ backgroundColor: 'rgba(10,10,12,0.62)', borderRadius: 34 * u, padding: 34 * u, gap: 10 * u }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 24 * u, fontWeight: '900', letterSpacing: 2 * u, flex: 1 }} numberOfLines={1}>{flightKicker}</Text>
              <StatusPill info={info} u={u * 0.72} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Text style={{ color: '#FFFFFF', fontSize: codeSize, fontWeight: '900', letterSpacing: -2 * u }}>{info.fromCode || '???'}</Text>
                <Text style={{ color: CORAL, fontSize: timeSize, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{dep || '--:--'}</Text>
              </View>
              {lt.durationLabel ? (
                <View style={{ alignItems: 'center', paddingBottom: 10 * u }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 44 * u, fontWeight: '900' }}>{lt.durationLabel}</Text>
                  <Text style={{ color: SUB, fontSize: 22 * u, fontWeight: '800' }}>flight time</Text>
                </View>
              ) : null}
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: '#FFFFFF', fontSize: codeSize, fontWeight: '900', letterSpacing: -2 * u }}>{info.toCode || '???'}</Text>
                <Text style={{ color: CORAL, fontSize: timeSize, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                  {arr || '--:--'}
                  {arrDay === '+1d' ? <Text style={{ fontSize: 26 * u }}> +1</Text> : null}
                </Text>
              </View>
            </View>
            {sky ? (
              // the route is on the map above, so its place goes to what people ask about
              facts.length ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 * u, paddingTop: 24 * u, borderTopWidth: 2 * u, borderTopColor: 'rgba(255,255,255,0.22)' }}>
                  {facts.map((x, i) => (
                    <View key={x.k} style={{ alignItems: i === facts.length - 1 && i ? 'flex-end' : i ? 'center' : 'flex-start' }}>
                      <Text style={{ color: SUB, fontSize: 28 * u, fontWeight: '700' }}>{x.k}</Text>
                      <Text style={{ color: '#FFFFFF', fontSize: 46 * u, fontWeight: '900' }}>{x.v}</Text>
                    </View>
                  ))}
                </View>
              ) : null
            ) : (
              <View style={{ paddingHorizontal: 20 * u }}>
                <Arc width={W - pad * 2 - 108 * u} u={u * 0.8} progress={0.06} />
              </View>
            )}
          </View>
          <Text style={[{ color: 'rgba(255,255,255,0.85)', fontSize: 24 * u, fontWeight: '900', letterSpacing: 2 * u }, shadow]}>{sky ? 'LOCAL TIMES  ·  STAYODDS.COM  ·  MAP: ESRI' : 'LOCAL TIMES  ·  STAYODDS.COM'}</Text>
        </View>
      </View>
    </View>
  );
}

/** Just the stay: the hotel full-bleed, its brand, name and StayOdds score, with the arrival as one line. */
function HotelOnlyCanvas({ info, format, w }: { info: FlightShareInfo; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const story = format === '9:16';
  const wide = format === '16:9';
  const h = info.stayHotel!;
  const score = computeStayOdds(h).greatStayOdds;
  const pad = (story ? 70 : 60) * u;
  const arr = (info.lt.arriveLocal || '').split(' ')[0];
  const when = whenLabel(info.date);
  const arrival = [when ? `Arriving ${when}` : 'Arriving', flightLabel(info.carrier) ? `on ${flightLabel(info.carrier)}` : '', arr ? `· lands ${arr}` : ''].filter(Boolean).join(' ');
  return (
    <View style={{ width: W, height: H, backgroundColor: '#0B0A09', overflow: 'hidden' }}>
      <SharePhoto hotel={h} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
      <Wash />
      <View style={{ flex: 1, padding: pad, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {h.brand ? <BrandPlate brand={h.brand} hotelId={h.id} height={44 * u} maxWidth={320 * u} /> : <View />}
          <View style={{ backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 22 * u, paddingVertical: 10 * u }}>
            <Text style={{ color: INK, fontSize: 26 * u, fontWeight: '900', letterSpacing: 1.6 * u }}>{(h.location || h.country || '').toUpperCase()}</Text>
          </View>
        </View>
        <View style={{ gap: 14 * u }}>
          {score != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14 * u }}>
              <Text style={{ color: CORAL, fontSize: (story ? 170 : 140) * u, fontWeight: '900', letterSpacing: -4 * u, lineHeight: (story ? 172 : 142) * u }}>{`${score}%`}</Text>
              <Text style={{ color: INK, fontSize: 24 * u, fontWeight: '900', letterSpacing: 2 * u, marginBottom: 26 * u }}>STAYODDS</Text>
            </View>
          ) : null}
          <Text style={{ color: INK, fontSize: (story ? 72 : wide ? 64 : 60) * u, fontWeight: '900', lineHeight: (story ? 78 : 68) * u }} numberOfLines={2}>{h.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * u, marginTop: 6 * u }}>
            <View style={{ width: 52 * u, height: 52 * u, borderRadius: 26 * u, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="airplane" size={28 * u} color="#FFFFFF" />
            </View>
            <Text style={{ color: INK, fontSize: 32 * u, fontWeight: '800' }} numberOfLines={1}>{arrival}</Text>
          </View>
          <Text style={{ color: SUB, fontSize: 22 * u, fontWeight: '800', letterSpacing: 1.2 * u, marginTop: 10 * u }}>STAYODDS.COM</Text>
        </View>
      </View>
    </View>
  );
}

export function FlightShareCardModal({ visible, onClose, info }: { visible: boolean; onClose: () => void; info: FlightShareInfo }) {
  const [format, setFormat] = useState<ShareFormat>('9:16');
  const styles3: { k: FlightCardStyle; label: string }[] = [
    { k: 'trip', label: 'Trip' },
    { k: 'flight', label: 'Flight' },
    ...(info.stayHotel ? [{ k: 'hotel' as const, label: 'Hotel' }] : []),
  ];
  const [design, setDesign] = useState<FlightCardStyle>('trip');
  const [busy, setBusy] = useState(false);
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const sheetTop = useSheetTop();
  const { width: winW, height: winH } = useWindowDimensions();
  // an iPad has room for a bigger preview (it was a small card in an empty sheet)
  const big = Math.min(winW, winH) >= 700;
  // the story card fits the space between the pickers and the buttons, so it never runs under them (Oliver 13 Dec:
  // only the top of the Trip story showed, and it looked blank)
  const storyW = Math.max(180, Math.min(big ? 440 : 300, ((winH - 560) * 9) / 16));
  const previewW = Math.min(winW - 36, design === 'flight' || format === '16:9' ? (big ? 720 : design === 'flight' ? 620 : 560) : format === '9:16' ? storyW : big ? 600 : 400);
  const title = `${flightLabel(info.carrier)} ${info.fromCode || ''} → ${info.toCode || ''}`.trim();

  // off until it is sold (lib/flightPlus.ts): past the month's free flights there is no live link to send, only the picture
  const plusKey = flightPlusKey(info.carrier, info.date);
  const { locked } = useFlightPlus(plusKey);

  const shareImage = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    try {
      await routeSkyReady();
      if (design !== 'flight') await sharpPhotosReady([sharpUrlOf(info.stayHotel ?? info.fromHotel)]);
      const uri = await shot.current?.capture?.();
      if (!uri || !(await shareImageFile(uri, { title, mimeType: 'image/jpeg', UTI: 'public.jpeg' }))) {
        await Share.share({ message: flightShareText(info, locked) });
      }
    } catch {
      await Share.share({ message: flightShareText(info, locked) }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  const shareText = async () => {
    lightImpact();
    if (plusKey && !(await liveFlightAllowed(plusKey))) return;
    await Share.share({ message: flightShareText(info) }).catch(() => {});
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* the folded Duo's camera and clock sit in the sheet's top right corner: the X was under the camera (26 Dec 2026) */}
      <SafeAreaView edges={['left', 'right']} mode="padding" style={[styles.sheet, sheetTop ? { paddingTop: sheetTop } : null]}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>SHARE YOUR FLIGHT</Text>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={22} color="#1B1A17" />
          </Pressable>
        </View>
        {/* the live link at the very top, the pictures under it (Oliver, 28 Dec 2026: "the number one thing should be the live
            link at the top. And then you can share the images underneath that") */}
        <View style={styles.live}>
          {locked ? <FlightPlusCard flightKey={plusKey} p={{ INK: '#1B1A17', SUB: '#6B5E55', TILE: '#FFFFFF', LINE: '#C2410C' }} /> : <>
            <Pressable accessibilityRole="button" onPress={shareText} style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.85 }]}>
              <Ionicons name="navigate" size={20} color="#FFFFFF" />
              <Text style={styles.shareBtnText}>{t('Send the live tracking link')}</Text>
            </Pressable>
            <Text style={styles.note}>{t("Friends and family can follow your flight live on a map and see when you land, in their own time. It's free, and they don't need the app.")}</Text>
          </>}
        </View>
        <Text style={styles.orPicture}>{t('Or share a picture')}</Text>
        <View style={[styles.formatRow, { paddingBottom: 0 }]}>
          {styles3.map((d) => (
            <Pressable
              key={d.k}
              accessibilityRole="button"
              accessibilityLabel={`${d.label} card`}
              onPress={() => {
                lightImpact();
                setDesign(d.k);
              }}
              style={[styles.designPill, design === d.k && styles.designPillOn]}
            >
              <Ionicons name={d.k === 'trip' ? 'map-outline' : d.k === 'flight' ? 'airplane-outline' : 'bed-outline'} size={14} color={design === d.k ? '#FFFFFF' : '#1B1A17'} />
              <Text style={[styles.fmtText, design === d.k && styles.fmtTextOn]}>{d.label}</Text>
            </Pressable>
          ))}
        </View>
        {design !== 'flight' ? (
        <View style={styles.formatRow}>
          {(['9:16', '1:1', '16:9'] as ShareFormat[]).map((f) => (
            <Pressable
              key={f}
              accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setFormat(f);
              }}
              style={[styles.fmtPill, format === f && styles.fmtPillOn]}
            >
              <Text style={[styles.fmtText, format === f && styles.fmtTextOn]}>{f === '9:16' ? 'Story' : f === '1:1' ? 'Square' : 'Wide'}</Text>
            </Pressable>
          ))}
        </View>
        ) : <View style={{ height: 12 }} />}
        <ScrollView contentContainerStyle={styles.previewWrap} showsVerticalScrollIndicator={false}>
          <FullSizeShot shotRef={shot} dots={design === 'flight' || format === '16:9' ? 1920 : 1080} previewW={previewW} style={styles.shotFrame}>
            {(w) =>
              design === 'flight' ? (
                <FlightWidgetCanvas info={info} w={w} />
              ) : design === 'hotel' && info.stayHotel ? (
                <HotelOnlyCanvas info={info} format={format} w={w} />
              ) : (
                <TripCardCanvas info={info} format={format} w={w} />
              )
            }
          </FullSizeShot>
        </ScrollView>
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" onPress={shareImage} style={styles.textBtn} disabled={busy}>
            {busy ? <ActivityIndicator size="small" color="#1B1A17" /> : <Ionicons name="image-outline" size={18} color="#1B1A17" />}
            <Text style={styles.textBtnText}>{busy ? t('Making the card…') : t('Share the picture')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#F7F0E3', paddingTop: 14 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 10, borderBottomWidth: 1, borderColor: '#F2D7C3' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: '#C2410C' },
  title: { fontSize: 19, fontWeight: '900', color: '#1B1A17', marginTop: 2 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFEFE4', borderWidth: 1, borderColor: '#F2D7C3', alignItems: 'center', justifyContent: 'center' },
  formatRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 12 },
  fmtPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#F2D7C3', backgroundColor: '#FFFFFF' },
  fmtPillOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  fmtText: { fontSize: 13, fontWeight: '800', color: '#1B1A17' },
  fmtTextOn: { color: '#FFFFFF' },
  designPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 14, borderWidth: 1, borderColor: '#F2D7C3', backgroundColor: '#FFFFFF' },
  designPillOn: { backgroundColor: '#1B1A17', borderColor: '#1B1A17' },
  previewWrap: { alignItems: 'center', paddingHorizontal: 18, paddingBottom: 24, gap: 12 },
  shotFrame: { borderRadius: 20, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  note: { fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: '#4A4640', textAlign: 'center', alignSelf: 'center', maxWidth: 460 },
  live: { gap: 10, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, width: '100%', maxWidth: 620, alignSelf: 'center' },
  orPicture: { fontSize: 17, fontWeight: '800', color: '#1B1A17', textAlign: 'center', paddingTop: 14, borderTopWidth: 1, borderColor: '#F2D7C3' },
  footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, gap: 10, borderTopWidth: 1, borderColor: '#F2D7C3', backgroundColor: '#F7F0E3' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', borderRadius: 999, paddingVertical: 17 },
  shareBtnText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  textBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F2D7C3', borderRadius: 999, paddingVertical: 13 },
  textBtnText: { color: '#1B1A17', fontSize: 15, fontWeight: '800' },
});
