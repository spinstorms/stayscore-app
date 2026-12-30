import React, { useEffect, useState } from 'react';
import { fmtNum } from '../../lib/format';
import { Pressable, View } from 'react-native';
import { AirlineBadge } from '../AirlineBadge';
import { Text } from '../../lib/TText';
import { aircraftName } from '../../lib/aircraft';
import { airportTimeZone, formatInZone } from '../../lib/airports';
import { BRAND } from '../../lib/brand';
import { knowAirports, lookupFlightRoute, ourTrips } from '../../lib/flightLookup';
import { flightFromText, flightWays } from '../../lib/flightText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { usesMiles } from '../../lib/units';

/**
 * Everything free about a flight number, as soon as it is typed and before any date (Oliver, 26 Dec 2026: "it's important
 * that I can type the flight number and it brings the details first. The date can even come after"). The route comes from
 * adsbdb.com and the plane itself from adsb.lol, through our own server, so no paid lookup is spent; the website's
 * flight-tracker page shows the same card.
 */
export interface NumberInfo {
  flight: string;
  from: string;
  to: string;
  /** a number that makes two flights or more: each of them */
  parts?: { from: string; to: string }[];
  /** the plane, when it is flying this route right now */
  now?: { done: number; left: number; gateAt: number | null; at: number; type: string | null };
}
/** codes keep their place in Arabic and Farsi sentences */
const iso = (x: string) => `\u2068${x}\u2069`;
const kept: Record<string, { at: number; info: NumberInfo }> = {};

async function look(flight: string): Promise<NumberInfo | null> {
  const had = kept[flight];
  if (had && Date.now() - had.at < 4 * 60_000) return had.info;
  let info: NumberInfo | null = null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(`${BRAND.supabaseUrl}/functions/v1/plane-position?mode=number&flight=${flight}`, { headers: { apikey: BRAND.supabasePublishableKey }, signal: ctl.signal });
    const j = r.ok ? await r.json() : null;
    if (j?.status === 'found' && j.from?.code && j.to?.code) info = { flight, from: j.from.code, to: j.to.code, now: j.now?.on && !j.now.ground ? j.now : undefined };
  } catch {
    // no answer from our server: the route alone, straight from the free list
  }
  clearTimeout(timer);
  const trips = await ourTrips(flight).catch(() => []);
  // a plane heard on a route settles it; without one our own list goes before the free lookup's older answer
  const parts = flightWays(trips, info?.from, info?.to, !!info?.now);
  if (parts.length) {
    await knowAirports(parts.flatMap((x) => [x.from, x.to]));
    const at = parts.find((x) => x.from === info?.from && x.to === info?.to) ?? parts[0];
    info = { flight, now: info?.now, ...at, parts: parts.length > 1 ? parts : undefined };
  } else {
    const own = await lookupFlightRoute(flight).catch(() => null);
    if (own) info = { flight, from: own.fromCode, to: own.toCode };
  }
  if (info) kept[flight] = { at: Date.now(), info };
  return info;
}

/** the flight for what has been typed so far, half a second after the last letter */
export function useFlightNumber(text: string, on: boolean): { info: NumberInfo | null; looking: boolean; /** a whole number was typed and nobody knows it */ unknown?: boolean } {
  const flight = on ? flightFromText(text) : null;
  const [got, setGot] = useState<{ flight: string; info: NumberInfo | null } | null>(null);
  useEffect(() => {
    if (!flight) return;
    let live = true;
    const wait = setTimeout(() => void look(flight).then((info) => live && setGot({ flight, info })), 500);
    return () => { live = false; clearTimeout(wait); };
  }, [flight]);
  const mine = flight && got?.flight === flight ? got : null;
  return { info: mine?.info ?? null, looking: !!flight && !mine, unknown: !!mine && !mine.info };
}

/** the answer with the chosen part of the flight in front; a plane heard on another part is left out */
export function withPart<T extends { info: NumberInfo | null; looking: boolean; unknown?: boolean }>(got: T, part: { flight: string; from: string; to: string } | null): T {
  if (!part || (got.info?.from === part.from && got.info?.to === part.to)) return got;
  return { ...got, looking: false, unknown: false, info: { ...part, parts: got.info?.parts?.some((x) => x.from === part.from && x.to === part.to) ? got.info.parts : undefined } };
}

/** the day it left, at the airport it left from (a plane up there now may have left yesterday) */
export function leftOn(info: NumberInfo): string | null {
  const zone = airportTimeZone(info.from);
  if (!info.now || !zone) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(info.now.at - (info.now.done / 850 + 0.25) * 3_600_000);
}

/** the plane up there now is this flight only on the day it left: TG 917 in July 2027 said "In the air now" (30 Dec 2026) */
export function onDay<T extends { info: NumberInfo | null }>(got: T, day?: string | null): T {
  if (!day || !got.info?.now || leftOn(got.info) === day) return got;
  return { ...got, info: { ...got.info, now: undefined } };
}

export function NumberFound({ info, looking, ink, sub, tile, line, onPart, onOther, unpicked }: { /** nobody has chosen yet: none of them is ticked */ unpicked?: boolean; /** "Not your route?" */ onOther?: () => void; /** the part chosen, for a number that makes two flights */ onPart?: (part: { from: string; to: string }) => void; info: NumberInfo | null; looking: boolean; ink: string; sub: string; tile: string; line: string }) {
  if (info?.parts && onPart) {
    return (
      <View style={{ marginTop: 12, borderRadius: 18, padding: 14, backgroundColor: tile, borderWidth: 1, borderColor: line, gap: 9 }}>
        <View style={{ flexDirection: 'row' }}><AirlineBadge carrier={info.flight} height={24} /></View>
        <Text style={{ color: ink, fontSize: 18, fontWeight: '900' }}>{t('Which flight is yours?')}</Text>
        {info.parts.map((x) => {
          const on = !unpicked && x.from === info.from && x.to === info.to;
          return (
            <Pressable key={`${x.from}${x.to}`} onPress={() => { lightImpact(); onPart(x); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ minHeight: 50, borderRadius: 16, borderWidth: 2, borderColor: on ? '#E8501A' : line, paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'center' }}>
              <Text style={{ color: ink, fontSize: 17, fontWeight: '800' }}>{airportTown(x.from)} {t('to')} {airportTown(x.to)}</Text>
              {on && info.now ? <Text style={{ color: sub, fontSize: 14.5, fontWeight: '600' }}>{t('In the air now')}</Text> : null}
            </Pressable>
          );
        })}
        {onOther ? <Pressable onPress={() => { lightImpact(); onOther(); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start', marginTop: 4 }}><Text style={{ color: sub, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' }}>{t('Not your route? Change it')}</Text></Pressable> : null}
      </View>
    );
  }
  if (!info) return looking ? <Text style={{ color: sub, fontSize: 15, fontWeight: '600', marginTop: 10 }}>{t('Finding your flight…')}</Text> : null;
  const n = info.now;
  const zone = airportTimeZone(info.to);
  const far = (km: number) => (usesMiles() ? `${fmtNum(Math.round(km / 1.609344))} mi` : `${fmtNum(Math.round(km))} km`);
  return (
    <View style={{ marginTop: 12, borderRadius: 18, padding: 14, backgroundColor: tile, borderWidth: 1, borderColor: line, gap: 5 }}>
      <View style={{ flexDirection: 'row' }}>
        <AirlineBadge carrier={info.flight} height={24} />
      </View>
      <Text style={{ color: ink, fontSize: 21, fontWeight: '900' }}>{airportTown(info.from)} {t('to')} {airportTown(info.to)}</Text>
      <Text style={{ color: sub, fontSize: 15, fontWeight: '600' }}>{`${iso(info.flight.replace(/^(..)/, '$1 '))}, ${iso(info.from)} ${t('to')} ${iso(info.to)}`}</Text>
      {n ? (
        <View style={{ marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: line, gap: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#E8501C' }} />
            <Text style={{ color: ink, fontSize: 16, fontWeight: '800' }}>{t('In the air now')}</Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: line, overflow: 'hidden', marginVertical: 4 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: '#E8501C', width: `${Math.round((100 * n.done) / Math.max(1, n.done + n.left))}%` }} />
          </View>
          <Text style={{ color: sub, fontSize: 15, fontWeight: '600' }}>{t('{done} flown, {left} to go', { done: far(n.done), left: far(n.left) })}</Text>
          {n.gateAt && zone ? <Text style={{ color: sub, fontSize: 15, fontWeight: '600' }}>{t('Should land about {t}, local time', { t: formatInZone(new Date(Math.round(n.gateAt / 300_000) * 300_000), zone).split(' ')[0] })}</Text> : null}
          {n.type ? <Text style={{ color: sub, fontSize: 15, fontWeight: '600' }}>{`${t('Plane')}: ${aircraftName(n.type)}`}</Text> : null}
        </View>
      ) : null}
      {onOther ? <Pressable onPress={() => { lightImpact(); onOther(); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start', marginTop: 4 }}><Text style={{ color: sub, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' }}>{t('Not your route? Change it')}</Text></Pressable> : null}
    </View>
  );
}
