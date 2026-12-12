import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import ViewShot from 'react-native-view-shot';
import { Text } from '../lib/TText';
import { airlineCode } from '../lib/aircraft';
import { airportByCode } from '../lib/airports';
import { buildPointsMapLayout } from '../lib/staticRouteMap';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import type { LiveFlight, LiveLegTimes } from '../lib/flightStatus';
import { lightImpact } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import type { ShareFormat } from '../lib/shareCard';
import { shareImageFile } from '../lib/shareImage';
import type { Hotel } from '../lib/types';
import { useSheetTop } from '../lib/useSheetTop';
import { BrandPlate } from './BrandPlate';
import { cardSize } from './ShareCardV2';

/**
 * Share a flight with friends and family (Oliver 11 Dec, "like Flighty"): a picture card in square, story or wide
 * size, plus a short text with a free live-tracking link so they can follow it and see when you land.
 * The card is dark like the Live Activity, with the hotel you're flying to as the photo, the airline's own logo,
 * the route big, departure and landing in local time (the new time and "was" when it's late), terminal and gate,
 * and the stay with its StayOdds score. Pure JS (view-shot + share sheet are in every build), so it ships by OTA.
 * Three designs (Oliver 11 Dec): Trip (flight + hotel), Flight (just the flight, with the route drawn as an arc)
 * and Hotel (the stay full-bleed, with the arrival as one line).
 */
export type FlightCardStyle = 'trip' | 'flight' | 'hotel';

const INK = '#FFFFFF';
const SUB = '#C9BFB3';
const AMBER = '#FFB547';
const CORAL = '#FF8B5E';
const TILE = 'rgba(255,255,255,0.08)';

export interface FlightShareInfo {
  lt: LiveLegTimes;
  live: LiveFlight | null;
  carrier?: string;
  date?: string;
  fromCode?: string;
  toCode?: string;
  stayHotel?: Hotel | null;
}

function flightLabel(carrier?: string) {
  const c = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const m = /^([A-Z0-9]{2})0*(\d{1,4}[A-Z]?)$/.exec(c);
  return m ? `${m[1]} ${m[2]}` : c;
}

function whenLabel(date?: string) {
  if (!date) return '';
  const d = new Date(`${date}T12:00:00Z`);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function statusOf(info: FlightShareInfo): { text: string; color: string } {
  const { lt, live } = info;
  if (lt.cancelled) return { text: 'Cancelled', color: '#F87171' };
  if (live?.flightStatus === 'diverted') return { text: 'Diverted', color: '#F87171' };
  if (lt.delayMin) return { text: `Delayed ${lt.delayMin >= 60 ? `${Math.floor(lt.delayMin / 60)}h ${lt.delayMin % 60}m` : `${lt.delayMin}m`}`, color: AMBER };
  if (live) return { text: 'On time', color: '#4ADE80' };
  return { text: whenLabel(info.date) || 'Flight', color: CORAL };
}

/** The text that goes with the picture: what friends need, and a free link to follow it live. */
export function flightShareText(info: FlightShareInfo): string {
  const { lt, live } = info;
  const code = flightLabel(info.carrier);
  const from = lt.departPlace || info.fromCode || '';
  const to = lt.arrivePlace || info.toCode || '';
  const when = whenLabel(info.date);
  const dep = (lt.departLocal || '').split(' ')[0];
  const arr = (lt.arriveLocal || '').split(' ')[0];
  const term = live?.depart.terminal ? ` from Terminal ${live.depart.terminal}` : '';
  const gate = live?.depart.gate ? `, gate ${live.depart.gate}` : '';
  const late = lt.delayMin ? ` (${lt.delayMin} min late)` : '';
  const lines = [
    `✈️ ${code} ${from} → ${to}${when ? `, ${when}` : ''}`,
    lt.cancelled ? 'This flight is cancelled.' : dep ? `Leaves ${dep}${late}${term}${gate}.` : '',
    !lt.cancelled && arr ? `Lands ${arr} ${to} time.` : '',
    info.stayHotel ? `Staying at ${info.stayHotel.name}.` : '',
    code ? `Follow it live: https://www.flightradar24.com/data/flights/${code.replace(/\s+/g, '').toLowerCase()}` : '',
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

function FlightCardCanvas({ info, format, w }: { info: FlightShareInfo; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const wide = format === '16:9';
  const story = format === '9:16';
  const { lt, live, stayHotel } = info;
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(info.carrier)];
  const photo = stayHotel ? resolveHotelPhotoSource(stayHotel.id, stayHotel.thumbnail) : undefined;
  const score = stayHotel ? computeStayOdds(stayHotel).greatStayOdds : null;
  const st = statusOf(info);
  const dep = (lt.departLocal || '').split(' ')[0];
  const [arr, arrDay] = (lt.arriveLocal || '').split(' ');
  const pad = (wide ? 64 : story ? 64 : 56) * u;
  const photoH = wide ? H : H * (story ? 0.46 : 0.42);
  const panelW = wide ? W * 0.58 : W;
  const big = (story ? 150 : wide ? 120 : 128) * u;
  const time = (story ? 92 : wide ? 76 : 80) * u;
  const label = (story ? 24 : 22) * u;
  const tiles = [
    live?.depart.terminal ? { k: 'TERMINAL', v: live.depart.terminal } : null,
    live?.depart.gate ? { k: 'GATE', v: live.depart.gate } : null,
    lt.durationLabel ? { k: 'FLIGHT', v: lt.durationLabel } : null,
  ].filter((x): x is { k: string; v: string } => Boolean(x));

  return (
    <View style={{ width: W, height: H, backgroundColor: '#0B0A09', overflow: 'hidden' }}>
      {/* the hotel you're flying to: top band (square/story) or the right side (wide), fading into the board */}
      {photo ? (
        <View style={wide ? { position: 'absolute', right: 0, top: 0, bottom: 0, width: W * 0.5 } : { position: 'absolute', left: 0, right: 0, top: 0, height: photoH }}>
          <Image source={photo as never} style={StyleSheet.absoluteFill} resizeMode="cover" />
          {[0.15, 0.35, 0.6, 0.85, 1].map((o, i, arr) => (
            <View
              key={i}
              style={
                wide
                  ? { position: 'absolute', top: 0, bottom: 0, left: `${(i / arr.length) * 40}%` as `${number}%`, width: '40%', backgroundColor: `rgba(11,10,9,${0.95 - o * 0.9})`, opacity: 0.35 }
                  : { position: 'absolute', left: 0, right: 0, bottom: `${(i / arr.length) * 45}%` as `${number}%`, height: '45%', backgroundColor: `rgba(11,10,9,${0.95 - o * 0.9})`, opacity: 0.35 }
              }
            />
          ))}
          {wide ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 6 * u, backgroundColor: '#0B0A09' }} /> : null}
        </View>
      ) : null}

      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: panelW, padding: pad }}>
        {/* airline plate and status */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14 * u, paddingHorizontal: 18 * u, paddingVertical: 10 * u }}>
            {airline ? (
              <Image source={airline.src} style={{ height: 34 * u, width: Math.min(34 * u * airline.ratio, 300 * u) }} resizeMode="contain" />
            ) : (
              <Text style={{ color: '#1B1A17', fontSize: 30 * u, fontWeight: '900' }}>{flightLabel(info.carrier) || 'Flight'}</Text>
            )}
          </View>
          <View style={{ backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 22 * u, paddingVertical: 10 * u, flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
            <View style={{ width: 14 * u, height: 14 * u, borderRadius: 7 * u, backgroundColor: st.color }} />
            <Text style={{ color: st.color, fontSize: 30 * u, fontWeight: '900' }}>{st.text}</Text>
          </View>
        </View>

        {/* below the photo: route, times, tiles, the stay */}
        <View style={{ flex: 1, justifyContent: wide ? 'space-evenly' : 'flex-end', gap: (story ? 44 : 30) * u, paddingTop: 24 * u }}>
        <View>
          <Text style={{ color: AMBER, fontSize: label, fontWeight: '900', letterSpacing: 2 * u }}>
            {[flightLabel(info.carrier), whenLabel(info.date)].filter(Boolean).join('  ·  ').toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22 * u }}>
            <Text style={{ color: INK, fontSize: big, fontWeight: '900', letterSpacing: -2 * u }}>{info.fromCode || '???'}</Text>
            <Ionicons name="airplane" size={big * 0.5} color={CORAL} />
            <Text style={{ color: INK, fontSize: big, fontWeight: '900', letterSpacing: -2 * u }}>{info.toCode || '???'}</Text>
          </View>
          <Text style={{ color: SUB, fontSize: 30 * u, fontWeight: '800' }} numberOfLines={1}>
            {[lt.departPlace, lt.arrivePlace].filter(Boolean).join('  to  ')}
          </Text>
        </View>

        {/* times, each airport's local time */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text style={{ color: lt.departWas ? AMBER : SUB, fontSize: label, fontWeight: '900', letterSpacing: 1.6 * u }}>{lt.departWas ? 'NEW TIME' : 'DEPARTS'}</Text>
            <Text style={{ color: lt.departWas ? AMBER : INK, fontSize: time, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{dep || '--:--'}</Text>
            {lt.departWas ? <Was time={lt.departWas} size={26 * u} /> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: SUB, fontSize: label, fontWeight: '900', letterSpacing: 1.6 * u }}>{arrDay === '+1d' ? 'LANDS · NEXT DAY' : 'LANDS'}</Text>
            <Text style={{ color: CORAL, fontSize: time, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{arr || '--:--'}</Text>
            {lt.arriveWas ? <Was time={lt.arriveWas} size={26 * u} /> : <Text style={{ color: SUB, fontSize: 22 * u, fontWeight: '800' }}>local time</Text>}
          </View>
        </View>

        {tiles.length ? (
          <View style={{ flexDirection: 'row', gap: 16 * u }}>
            {tiles.map((x) => (
              <View key={x.k} style={{ flex: 1, backgroundColor: TILE, borderRadius: 22 * u, paddingVertical: 16 * u, paddingHorizontal: 20 * u }}>
                <Text style={{ color: SUB, fontSize: 20 * u, fontWeight: '900', letterSpacing: 1.4 * u }}>{x.k}</Text>
                <Text style={{ color: INK, fontSize: 40 * u, fontWeight: '900' }} numberOfLines={1}>{x.v}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* the stay, as on the Live Activity's hotel line */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 * u }}>
          {photo ? (
            <View style={{ width: 76 * u, height: 76 * u, borderRadius: 38 * u, borderWidth: 4 * u, borderColor: '#E8501A', padding: 3 * u }}>
              <Image source={photo as never} style={{ flex: 1, borderRadius: 38 * u }} resizeMode="cover" />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            {stayHotel ? (
              <Text style={{ color: INK, fontSize: 30 * u, fontWeight: '800' }} numberOfLines={1}>
                {stayHotel.name}
                {score != null ? <Text style={{ color: CORAL, fontWeight: '900' }}>{`  ${score}%`}</Text> : null}
              </Text>
            ) : null}
            <Text style={{ color: SUB, fontSize: 22 * u, fontWeight: '800', letterSpacing: 1.2 * u }}>STAYODDS.COM</Text>
          </View>
        </View>
        </View>
      </View>
    </View>
  );
}


/**
 * The route on a real map (Carto's free dark basemap, Oliver 11 Dec: "a physical map, not just a line"): the two
 * airports framed, a dotted curved flight path between them, the plane on it, and the airport codes.
 */
function RouteMap({ width, height, u, from, to }: { width: number; height: number; u: number; from?: string; to?: string }) {
  const A = airportByCode(from);
  const B = airportByCode(to);
  const layout = A && B ? buildPointsMapLayout([{ id: 'a', lat: A.lat, lng: A.lng }, { id: 'b', lat: B.lat, lng: B.lng }], width, height, 'dark', 0.6) : null;
  if (!layout) return null;
  const [pa, pb] = layout.points;
  const dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 1;
  // curve toward the top of the map, like a flight path on a flat map
  let nx = -dy / dist, ny = dx / dist;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const lift = dist * 0.22;
  const cp = { x: (pa.x + pb.x) / 2 + nx * lift, y: (pa.y + pb.y) / 2 + ny * lift };
  const pt = (t: number) => ({
    x: (1 - t) ** 2 * pa.x + 2 * (1 - t) * t * cp.x + t ** 2 * pb.x,
    y: (1 - t) ** 2 * pa.y + 2 * (1 - t) * t * cp.y + t ** 2 * pb.y,
  });
  const n = Math.max(14, Math.round(dist / (16 * u)));
  const dot = 7 * u;
  const end = 24 * u;
  const mid = pt(0.5);
  const tan = { x: pb.x - pa.x, y: pb.y - pa.y };
  const angle = (Math.atan2(tan.y, tan.x) * 180) / Math.PI;
  const tag = (p: { x: number; y: number }, code: string, color: string) => (
    <View key={code} style={{ position: 'absolute', left: p.x - 60 * u, top: p.y + 18 * u, width: 120 * u, alignItems: 'center' }}>
      <View style={{ backgroundColor: 'rgba(11,10,9,0.75)', borderRadius: 10 * u, paddingHorizontal: 12 * u, paddingVertical: 4 * u }}>
        <Text style={{ color, fontSize: 26 * u, fontWeight: '900', letterSpacing: 1.5 * u }}>{code}</Text>
      </View>
    </View>
  );
  return (
    <View style={{ width, height, borderRadius: 28 * u, overflow: 'hidden', backgroundColor: '#1A1D21' }}>
      {layout.tiles.map((t) => (
        <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.left, top: t.top, width: t.size, height: t.size }} />
      ))}
      {Array.from({ length: n + 1 }, (_, i) => i / n).filter((t) => t > 0.04 && t < 0.96 && Math.abs(t - 0.5) > 0.07).map((t) => {
        const p = pt(t);
        return <View key={t} style={{ position: 'absolute', left: p.x - dot / 2, top: p.y - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: CORAL }} />;
      })}
      {[pa, pb].map((p, i) => (
        <View key={i} style={{ position: 'absolute', left: p.x - end / 2, top: p.y - end / 2, width: end, height: end, borderRadius: end / 2, borderWidth: 6 * u, borderColor: i ? INK : CORAL, backgroundColor: '#0B0A09' }} />
      ))}
      <View style={{ position: 'absolute', left: mid.x - 34 * u, top: mid.y - 34 * u, width: 68 * u, height: 68 * u, borderRadius: 34 * u, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${angle}deg` }] }}>
        <Ionicons name="airplane" size={38 * u} color="#FFFFFF" />
      </View>
      {from ? tag(pa, from, CORAL) : null}
      {to ? tag(pb, to, INK) : null}
    </View>
  );
}

/** Just the flight: big route, the arc, the times and the airport details. No hotel. */
function FlightOnlyCanvas({ info, format, w }: { info: FlightShareInfo; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const wide = format === '16:9';
  const story = format === '9:16';
  const { lt, live } = info;
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(info.carrier)];
  const st = statusOf(info);
  const dep = (lt.departLocal || '').split(' ')[0];
  const [arr, arrDay] = (lt.arriveLocal || '').split(' ');
  const pad = (story ? 70 : 60) * u;
  const label = (story ? 24 : 22) * u;
  const time = (story ? 104 : wide ? 84 : 86) * u;
  const tiles = [
    live?.depart.terminal ? { k: 'TERMINAL', v: live.depart.terminal } : null,
    live?.depart.gate ? { k: 'GATE', v: live.depart.gate } : null,
    lt.durationLabel ? { k: 'FLIGHT TIME', v: lt.durationLabel } : null,
    live?.arrive.baggage ? { k: 'BELT', v: live.arrive.baggage } : null,
  ].filter((x): x is { k: string; v: string } => Boolean(x));
  const arcW = wide ? W * 0.5 : W - pad * 2;
  const arcH = (story ? 640 : wide ? 760 : 380) * u;
  return (
    <View style={{ width: W, height: H, backgroundColor: '#0B1220', overflow: 'hidden', padding: pad }}>
      {/* night-sky glow behind the arc */}
      <View style={{ position: 'absolute', width: W * 1.2, height: W * 1.2, borderRadius: W * 0.6, left: -W * 0.1, top: -W * 0.75, backgroundColor: 'rgba(232,80,26,0.10)' }} />
      <View style={{ position: 'absolute', width: W * 0.9, height: W * 0.9, borderRadius: W * 0.45, right: -W * 0.35, bottom: -W * 0.45, backgroundColor: 'rgba(56,189,248,0.08)' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14 * u, paddingHorizontal: 18 * u, paddingVertical: 10 * u }}>
          {airline ? (
            <Image source={airline.src} style={{ height: 34 * u, width: Math.min(34 * u * airline.ratio, 300 * u) }} resizeMode="contain" />
          ) : (
            <Text style={{ color: '#1B1A17', fontSize: 30 * u, fontWeight: '900' }}>{flightLabel(info.carrier) || 'Flight'}</Text>
          )}
        </View>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 999, paddingHorizontal: 22 * u, paddingVertical: 10 * u, flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
          <View style={{ width: 14 * u, height: 14 * u, borderRadius: 7 * u, backgroundColor: st.color }} />
          <Text style={{ color: st.color, fontSize: 30 * u, fontWeight: '900' }}>{st.text}</Text>
        </View>
      </View>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', justifyContent: 'space-evenly', gap: 20 * u }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 8 * u }}>
          <Text style={{ color: AMBER, fontSize: label, fontWeight: '900', letterSpacing: 2 * u }}>
            {[flightLabel(info.carrier), whenLabel(info.date)].filter(Boolean).join('  ·  ').toUpperCase()}
          </Text>
          <Text style={{ color: INK, fontSize: (story ? 76 : 64) * u, fontWeight: '900', lineHeight: (story ? 82 : 70) * u }} numberOfLines={2}>
            {[lt.departPlace || info.fromCode, lt.arrivePlace || info.toCode].filter(Boolean).join(' to ')}
          </Text>
          {wide ? (
            <View style={{ marginTop: 30 * u, flexDirection: 'row', gap: 60 * u }}>
              <TimeBlock label={lt.departWas ? 'NEW TIME' : 'DEPARTS'} value={dep} was={lt.departWas} color={lt.departWas ? AMBER : INK} u={u} size={time} />
              <TimeBlock label={arrDay === '+1d' ? 'LANDS · NEXT DAY' : 'LANDS'} value={arr} was={lt.arriveWas} color={CORAL} u={u} size={time} />
            </View>
          ) : null}
        </View>
        <RouteMap width={arcW} height={arcH} u={u} from={info.fromCode} to={info.toCode} />
        {!wide ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <TimeBlock label={lt.departWas ? 'NEW TIME' : 'DEPARTS'} value={dep} was={lt.departWas} color={lt.departWas ? AMBER : INK} u={u} size={time} />
            <TimeBlock label={arrDay === '+1d' ? 'LANDS · NEXT DAY' : 'LANDS'} value={arr} was={lt.arriveWas} color={CORAL} u={u} size={time} right />
          </View>
        ) : null}
      </View>
      {tiles.length ? (
        <View style={{ flexDirection: 'row', gap: 16 * u, marginBottom: 22 * u }}>
          {tiles.map((x) => (
            <View key={x.k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 22 * u, paddingVertical: 16 * u, paddingHorizontal: 20 * u }}>
              <Text style={{ color: SUB, fontSize: 20 * u, fontWeight: '900', letterSpacing: 1.4 * u }} numberOfLines={1}>{x.k}</Text>
              <Text style={{ color: INK, fontSize: 40 * u, fontWeight: '900' }} numberOfLines={1}>{x.v}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={{ color: SUB, fontSize: 22 * u, fontWeight: '800', letterSpacing: 1.2 * u }}>LOCAL TIMES  ·  STAYODDS.COM</Text>
    </View>
  );
}

function TimeBlock({ label, value, was, color, u, size, right }: { label: string; value?: string; was?: string; color: string; u: number; size: number; right?: boolean }) {
  return (
    <View style={{ alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text style={{ color: was ? AMBER : SUB, fontSize: 22 * u, fontWeight: '900', letterSpacing: 1.6 * u }}>{label}</Text>
      <Text style={{ color, fontSize: size, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value || '--:--'}</Text>
      {was ? <Was time={was} size={26 * u} /> : null}
    </View>
  );
}

/** Just the stay: the hotel full-bleed, its brand, name and StayOdds score, with the arrival as one line. */
function HotelOnlyCanvas({ info, format, w }: { info: FlightShareInfo; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const story = format === '9:16';
  const wide = format === '16:9';
  const h = info.stayHotel!;
  const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
  const score = computeStayOdds(h).greatStayOdds;
  const pad = (story ? 70 : 60) * u;
  const arr = (info.lt.arriveLocal || '').split(' ')[0];
  const when = whenLabel(info.date);
  const arrival = [when ? `Arriving ${when}` : 'Arriving', flightLabel(info.carrier) ? `on ${flightLabel(info.carrier)}` : '', arr ? `· lands ${arr}` : ''].filter(Boolean).join(' ');
  return (
    <View style={{ width: W, height: H, backgroundColor: '#0B0A09', overflow: 'hidden' }}>
      {photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      {/* darken the lower part so the name reads on any photo */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(wide ? 70 : 58) - i * 8}%` as `${number}%`, backgroundColor: 'rgba(11,10,9,0.22)' }} />
      ))}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 170 * u, backgroundColor: 'rgba(11,10,9,0.28)' }} />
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
  const { width: winW } = useWindowDimensions();
  const previewW = Math.min(winW - 36, format === '16:9' ? 560 : format === '9:16' ? 300 : 400);
  const title = `${flightLabel(info.carrier)} ${info.fromCode || ''} → ${info.toCode || ''}`.trim();

  const shareImage = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    try {
      const uri = await shot.current?.capture?.();
      if (!uri || !(await shareImageFile(uri, { title, mimeType: 'image/jpeg', UTI: 'public.jpeg' }))) {
        await Share.share({ message: flightShareText(info) });
      }
    } catch {
      await Share.share({ message: flightShareText(info) }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  const shareText = async () => {
    lightImpact();
    await Share.share({ message: flightShareText(info) }).catch(() => {});
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, sheetTop ? { paddingTop: sheetTop } : null]}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>SHARE YOUR FLIGHT</Text>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={22} color="#1B1A17" />
          </Pressable>
        </View>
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
        <ScrollView contentContainerStyle={styles.previewWrap} showsVerticalScrollIndicator={false}>
          <View style={styles.shotFrame}>
            <ViewShot ref={shot} options={{ format: 'jpg', quality: 0.92, result: 'tmpfile', width: format === '16:9' ? 1920 : 1080 }}>
              {design === 'flight' ? (
                <FlightOnlyCanvas info={info} format={format} w={previewW} />
              ) : design === 'hotel' && info.stayHotel ? (
                <HotelOnlyCanvas info={info} format={format} w={previewW} />
              ) : (
                <FlightCardCanvas info={info} format={format} w={previewW} />
              )}
            </ViewShot>
          </View>
          <Text style={styles.note}>The text comes with a free link so they can follow the flight live and see when you land.</Text>
        </ScrollView>
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" onPress={shareImage} style={styles.shareBtn} disabled={busy}>
            {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="image-outline" size={18} color="#FFFFFF" />}
            <Text style={styles.shareBtnText}>{busy ? 'Making the card…' : 'Share card'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={shareText} style={styles.textBtn}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#1B1A17" />
            <Text style={styles.textBtnText}>Send text + live link</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#FAF6F0', paddingTop: 14 },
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
  note: { fontSize: 13, fontWeight: '700', color: '#6B6257', textAlign: 'center', maxWidth: 340 },
  footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, gap: 10, borderTopWidth: 1, borderColor: '#F2D7C3', backgroundColor: '#FAF6F0' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', borderRadius: 999, paddingVertical: 14 },
  shareBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  textBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F2D7C3', borderRadius: 999, paddingVertical: 13 },
  textBtnText: { color: '#1B1A17', fontSize: 15, fontWeight: '800' },
});
