/**
 * Settings, "Check my flights" (Oliver, 26 Dec 2026: "a button in settings to double check data if it doesn't look
 * correct"). One flight at a time, because each check can spend one of the month's paid lookups. On the day it asks for
 * the gate, delay and landing time; before that, for that date's own timetable. A trip only changes when the person says so.
 */
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { setFamilyFlightTimes } from '../../lib/familyFlights';
import { compareFlight, type Compared } from '../../lib/flightCheckRules';
import { fetchFlightSchedule, fetchLiveFlight, type LiveFlight, legEnds } from '../../lib/flightStatus';
import { setFlightTimes } from '../../lib/flightTrips';
import { legTimes, useHomeTimeZone } from '../../lib/homeTime';
import { getLanguage, t } from '../../lib/i18n';
import { Text } from '../../lib/TText';
import { AirlineBadge } from '../AirlineBadge';
import { loadAllFlights, loadFamilyFlightItems, type FlightItem } from '../FlightsScreen';
import { ORANGE, useSettingsPalette } from '../SettingsList';

type Done = { r: Compared; at: number | null; live: LiveFlight | null; /** the answer is from now, not one kept earlier */ fresh: boolean };
const HOUR = 3600_000;
/** codes and times stay left to right inside Arabic and Farsi */
const ltr = (v: string) => `\u2066${v}\u2069`;

export function CheckFlights() {
  const c = useSettingsPalette();
  const home = useHomeTimeZone();
  const [list, setList] = useState<FlightItem[] | null>(null);
  const read = useCallback(async () => {
    const all = [...(await loadAllFlights(home)), ...(await loadFamilyFlightItems(home))];
    const now = Date.now();
    return all.filter((f) => !f.demo && !f.logId && f.leg.carrier && f.leg.date && f.arr > now - 2 * HOUR).sort((a, b) => a.dep - b.dep);
  }, [home]);
  useEffect(() => {
    let on = true;
    void read().then((l) => on && setList(l));
    return () => {
      on = false;
    };
  }, [read]);
  if (!list) return <ActivityIndicator color={ORANGE} style={{ margin: 20 }} />;
  if (!list.length)
    return (
      <View style={{ padding: 10, gap: 12 }}>
        <Text style={{ fontSize: 17, lineHeight: 23, color: c.label }}>{t('No flights coming up. Add one and you can check it here.')}</Text>
        <Btn label={t('Open Flights')} onPress={() => router.push('/flights' as never)} />
      </View>
    );
  return (
    <>
      {list.map((f, i) => (
        <Row key={f.key} f={f} first={i === 0} home={home} reload={() => read().then(setList)} />
      ))}
    </>
  );
}

function Btn({ label, onPress, busy, quiet }: { label: string; onPress: () => void; busy?: boolean; quiet?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [{ alignSelf: 'flex-start', minHeight: 44, minWidth: 84, paddingHorizontal: 18, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ORANGE, backgroundColor: quiet ? 'transparent' : ORANGE }, pressed && { opacity: 0.7 }]}
    >
      {busy ? <ActivityIndicator color={quiet ? ORANGE : '#FFFFFF'} /> : <Text style={{ fontSize: 16, fontWeight: '700', color: quiet ? ORANGE : '#FFFFFF' }}>{label}</Text>}
    </Pressable>
  );
}

function Row({ f, first, home, reload }: { f: FlightItem; first: boolean; home: string; reload: () => Promise<void> }) {
  const c = useSettingsPalette();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [saved, setSaved] = useState(false);
  const { leg } = f;

  const check = async () => {
    setBusy(true);
    setSaved(false);
    // the timetable moments, not the ones already moved by a delay
    const lt = legTimes(leg, home);
    let live: LiveFlight | null = null;
    let r: Compared = { kind: 'none' };
    let at: number | null = null;
    if (lt.depart && lt.depart.getTime() - Date.now() <= 8 * HOUR) {
      live = await fetchLiveFlight(leg.carrier, leg.date, lt.depart, lt.arrive, true, legEnds(leg));
      if (live) {
        at = Date.parse(live.fetchedAt) || null;
        r = compareFlight(leg, { fromCode: leg.fromCode, toCode: leg.toCode, departTime: live.depart.scheduled?.slice(11, 16) || leg.departTime, arriveTime: live.arrive.scheduled?.slice(11, 16) });
      }
    } else {
      const s = await fetchFlightSchedule(leg.carrier, leg.date, true);
      if (s) {
        at = s.at ? Date.parse(s.at) : null;
        r = compareFlight(leg, s);
      }
    }
    // the usual times it went in with turned out to be that day's own
    if (r.kind === 'same' && leg.usualTimes) {
      if (f.familyId) await setFamilyFlightTimes(f.familyId, r.dep, r.arr);
      else await setFlightTimes(f.key, r.dep, r.arr);
      await reload();
    }
    setDone({ r, at, live, fresh: at != null && Date.now() - at < 10 * 60_000 });
    setBusy(false);
  };

  const use = async (dep: string, arr: string | null) => {
    if (f.familyId) await setFamilyFlightTimes(f.familyId, dep, arr);
    else await setFlightTimes(f.key, dep, arr);
    setSaved(true);
    await reload();
  };

  const day = new Date(`${leg.date}T12:00:00Z`).toLocaleDateString(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const text = { fontSize: 16, lineHeight: 22, color: c.label } as const;
  const small = { fontSize: 15, lineHeight: 20, color: c.secondary } as const;
  const r = done?.r;
  const clock = done?.at ? new Date(done.at).toLocaleString(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  // the monthly limit or the 12 hour rule can hand back an older answer: say when it is from, never "just now"
  const recent = done?.fresh;
  const live = done?.live;
  const lands = live?.arrive.estimated?.slice(11, 16);
  const leaves = (live?.depart.actual || live?.depart.estimated)?.slice(11, 16);
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 12, gap: 10, borderTopWidth: first ? 0 : 1, borderTopColor: c.pressed }}>
      {/* the logo above the words: beside them a long one (AEROMEXICO) left a strip one word wide on the closed Duo (Oliver, 29 Dec 2026) */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4, marginBottom: 2 }}>
            <AirlineBadge carrier={leg.carrier} height={28} orCode />
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.label }}>{[leg.carrier, f.who].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={{ fontSize: 20, fontWeight: '800', color: c.label }}>{ltr(`${leg.fromCode} → ${leg.toCode}`)}</Text>
          <Text style={small}>{[day, leg.departTime ? ltr(`${leg.departTime}${leg.arriveTime ? ` → ${leg.arriveTime}` : ''}`) : null].filter(Boolean).join(' · ')}</Text>
        </View>
        <Btn label={t('Check')} busy={busy} quiet onPress={() => void check()} />
      </View>
      {r ? (
        <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
          {saved ? <Text style={text}>{t('Saved. Your trip, widgets and watch use the new times.')}</Text> : null}
          {!saved && r.kind === 'same' ? <Text style={text}>{t('This matches the airline’s timetable.')}</Text> : null}
          {!saved && r.kind === 'times' ? (
            <>
              <Text style={text}>{r.arr ? t('The timetable for that day says {times}.', { times: ltr(`${r.dep} → ${r.arr}`) }) : t('The timetable for that day says it leaves at {dep}.', { dep: r.dep })}</Text>
              <Btn label={t('Use these times')} onPress={() => void use(r.dep, r.arr)} />
            </>
          ) : null}
          {r.kind === 'route' ? <Text style={text}>{t('That day this number flies {route}. Check the flight number on your booking.', { route: ltr(`${r.from} → ${r.to}`) })}</Text> : null}
          {r.kind === 'none' ? <Text style={text}>{t('We couldn’t get an answer for this flight just now. Your details stay as they are, so check with the airline.')}</Text> : null}
          {live?.flightStatus === 'cancelled' ? <Text style={[text, { fontWeight: '700' }]}>{t('Cancelled')}</Text> : null}
          {live && live.flightStatus !== 'cancelled' && (live.depart.gate || leaves || lands) ? (
            <Text style={text}>{[live.depart.gate ? t('Gate {gate}', { gate: live.depart.gate }) : null, leaves ? t('leaves {time}', { time: leaves }) : null, lands ? t('lands {time}', { time: lands }) : null].filter(Boolean).join(' · ')}</Text>
          ) : null}
          {r.kind !== 'none' && clock ? <Text style={small}>{recent ? t('Checked just now') : t('Last checked {when}. Nothing newer yet.', { when: clock })}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
