/**
 * Free search by city (Oliver, 26 Dec 2026: "can we also make it so we can search by the city airports?"): the flight
 * numbers between two airports, by airline, as soon as both are picked. The list is a free public one kept on
 * stayodds.com (scripts/build_flight_routes.py in the website repo), so no paid lookup is spent; the times are only
 * looked up for the flight that is tapped, once it has a day.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AirlineBadge } from '../AirlineBadge';
import { groupNumbers, type RouteNumber } from '../../lib/routeNumbers';
import { t } from '../../lib/i18n';
import { Text } from '../../lib/TText';

type File = Record<string, Record<string, string>>;
const files: Record<string, Promise<File | null>> = {};
function fileFor(code: string): Promise<File | null> {
  const k = code.slice(0, 2);
  files[k] = files[k] ?? fetch(`https://stayodds.com/assets/flight/routes/${k}.json`).then((r) => (r.ok ? (r.json() as Promise<File>) : null)).catch(() => null).then((f) => {
    // no internet just now: ask again next time
    if (!f) delete files[k];
    return f;
  });
  return files[k];
}

const SOME = 8;

export function RouteNumbers({ from, to, onPick, ink, sub, tile, line, label, note = true, onNone }: { /** nothing known between these two */ onNone?: () => void; from: string; to: string; onPick: (flight: string, via: string | null) => void; ink: string; sub: string; tile: string; line: string; label: object; note?: boolean }) {
  const key = `${from}|${to}`;
  const [got, setGot] = useState<{ key: string; list: [string, RouteNumber[]][] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void fileFor(from).then((f) => on && setGot({ key, list: groupNumbers(f?.[from]?.[to]) }));
    return () => { on = false; };
  }, [from, to, key]);
  const none = got?.key === key && !got.list.length;
  useEffect(() => { if (none) onNone?.(); }, [none]); // eslint-disable-line react-hooks/exhaustive-deps
  // nothing known, or no internet: the page stays as it was, with Find flights
  if (got?.key !== key || !got.list.length) return null;
  return (
    <View style={{ marginTop: 14, gap: 10 }}>
      <Text style={label}>FLIGHTS ON THIS ROUTE</Text>
      {got.list.map(([code, all]) => {
        const id = `${key}|${code}`;
        const shown = open === id ? all : all.slice(0, SOME);
        return (
          <View key={code} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ width: 122, minHeight: 44, justifyContent: 'center' }}>
              <AirlineBadge carrier={code} height={24} orCode />
            </View>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {shown.map((x) => (
                <Pressable key={x.flight} onPress={() => onPick(x.flight, x.via)} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: line, backgroundColor: pressed ? line : tile })}>
                  <Text style={{ color: ink, fontSize: 16, fontWeight: '800' }}>{`\u2066${x.flight.slice(0, 2)} ${x.flight.slice(2)}\u2069`}</Text>
                  {x.via ? <Text style={{ color: sub, fontSize: 13, fontWeight: '600' }}>{`${t('via')} ${x.via}`}</Text> : null}
                </Pressable>
              ))}
              {all.length > shown.length ? (
                <Pressable onPress={() => setOpen(id)} accessibilityRole="button" accessibilityLabel={t('Show all')} style={({ pressed }) => ({ minHeight: 44, minWidth: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: sub, opacity: pressed ? 0.6 : 1 })}>
                  <Text style={{ color: sub, fontSize: 16, fontWeight: '800' }}>{`+${all.length - shown.length}`}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
      {note ? <Text style={{ color: sub, fontSize: 14, lineHeight: 19, fontWeight: '600' }}>Tap yours, then pick the day. A flight may be missing or have changed. Find flights shows every one on your date, with its times.</Text> : null}
    </View>
  );
}
