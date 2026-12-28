import { File, Paths } from 'expo-file-system';
import { fmtNum } from '../../lib/format';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { iataAirline } from '../../lib/airlineCodes';
import { airportByCode, airportCountry } from '../../lib/airports';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { parseFlightFile, type FlightFile } from '../../lib/flightFile';
import { readPassportFile, writePassportFile, type VisitRow } from '../../lib/passportFile';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { addPastFlights, loadPastFlights, removePastFlightsFrom } from '../../lib/pastFlights';
import { loadPastPlaces, savePastPlaces } from '../../lib/pastPlaces';
import { mergeVisits } from '../../lib/photoTrips';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { AirlineBadge } from '../AirlineBadge';
import { flightMiles, useFS, type FlightItem } from '../FlightsScreen';
import { Modal } from '../SheetModal';

/**
 * Your flight history from Flighty or another app (Oliver 25 Dec): pick the file they send you, see what is in it, add
 * it. Read on the phone, sent nowhere. The file picker is in every build, so this works over the air.
 * `move` (Oliver 26 Dec) is the same page for carrying your own Passport between two phones, iPhone or Android: save a
 * file on one, open it on the other. Either page reads either file.
 */
export function FlightHistorySheet({ visible, uri, move, flown, onClose, onAdded }: { visible: boolean; move?: boolean; /** the flights in your Passport, trips included */ flown?: FlightItem[] | null; /** a file opened with StayOdds */ uri?: string | null; onClose: () => void; onAdded: () => void }) {
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<FlightFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [done, setDone] = useState<{ added: number; already: number; trips?: number } | null>(null);
  const [mine, setMine] = useState<{ flights: number; trips: number }>({ flights: 0, trips: 0 });
  const [kept, setKept] = useState<Record<string, number>>({});

  const countKept = useCallback(async () => {
    const by: Record<string, number> = {};
    for (const f of await loadPastFlights()) if (f.source && f.source !== 'pass') by[f.source] = (by[f.source] ?? 0) + 1;
    setKept(by);
  }, []);
  const read = useCallback(async (f: File) => {
    setBusy(true);
    setErr(null);
    setDone(null);
    try {
      const text = await f.text();
      const own = readPassportFile(text);
      const got: FlightFile | null = own ? { app: 'phone', flights: own.flights, cancelled: 0, unread: own.unread } : parseFlightFile(text, iataAirline);
      setVisits(own?.visits ?? []);
      const known = got?.flights.filter((x) => airportByCode(x.fromCode) && airportByCode(x.toCode)) ?? [];
      if (got && (known.length || own?.visits.length)) setFile({ ...got, unread: got.unread + got.flights.length - known.length, flights: known });
      else setErr(own ? t('There are no flights or trips in that file yet.') : t("That file isn't a list of flights. Pick the .csv file the other app sent you."));
    } catch {
      setErr(t("That file couldn't be opened. Save it to Files first, then pick it here."));
    }
    setBusy(false);
  }, []);
  useEffect(() => {
    if (!visible) return;
    setFile(null);
    setErr(null);
    setDone(null);
    setBusy(false);
    setVisits([]);
    void countKept();
    if (uri) void read(new File(uri));
  }, [visible, uri, read, countKept]);

  // what goes in the file: the kept flights, the ones flown in your trips, and the trips found in your photos
  const passport = useCallback(async () => {
    const kept = await loadPastFlights();
    const ids = new Set(kept.map((f) => f.id));
    const now = Date.now();
    const fromTrips = (flown ?? []).filter((f) => !f.demo && !f.who && f.arr < now && !ids.has(f.key)).map((f) => f.leg);
    return { flights: [...kept, ...fromTrips], visits: await loadPastPlaces() };
  }, [flown]);
  useEffect(() => {
    if (visible && move) void passport().then((x) => setMine({ flights: x.flights.length, trips: x.visits.length }));
  }, [visible, move, passport]);
  const saveFile = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setErr(null);
    try {
      const x = await passport();
      const f = new File(Paths.cache, 'StayOdds Passport.csv');
      if (f.exists) f.delete();
      f.create();
      f.write(writePassportFile(x.flights, x.visits));
      await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: t('Save my Passport file') });
    } catch {
      setErr(t("The file couldn't be saved. Please try again."));
    }
    setBusy(false);
  };
  const choose = async () => {
    lightImpact();
    // Mail and Drive hand the same file over under different types, so every type is offered and the file itself is checked
    const r = await File.pickFileAsync({ mimeTypes: ['text/csv', 'text/comma-separated-values', 'application/csv', 'application/vnd.ms-excel', 'text/plain', 'application/octet-stream'] }).catch(() => null);
    if (r && !r.canceled && r.result) await read(r.result);
  };
  const add = async () => {
    if (!file || busy) return;
    lightImpact();
    setBusy(true);
    const r = file.flights.length ? await addPastFlights(file.flights, file.app) : { added: 0, already: 0 };
    let trips = 0;
    if (visits.length) {
      const had = await loadPastPlaces();
      const all = mergeVisits(had, visits);
      trips = Math.max(0, all.length - had.length);
      await savePastPlaces(all);
    }
    setBusy(false);
    setDone({ ...r, trips });
    void countKept();
  };
  const undo = (source: string) =>
    Alert.alert(t('Remove these flights?'), t('The {n} flights from {app} come off your list. Flights in your trips stay.', { n: kept[source], app: appName(source) }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Remove'), style: 'destructive', onPress: () => void removePastFlightsFrom(source).then(() => { void countKept(); setDone(null); setFile(null); onAdded(); }) },
    ]);

  const years = file ? file.flights.map((f) => f.date.slice(0, 4)).sort() : [];
  const countries = file ? [...new Set(file.flights.flatMap((f) => [airportCountry(f.fromCode), airportCountry(f.toCode)]).filter((c): c is string => !!c))] : [];
  const miles = file ? file.flights.reduce((n, f) => n + (flightMiles({ mode: 'flight', ...f }) ?? 0), 0) : 0;
  const airlines = file ? topAirlines(file) : [];
  const go = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.CORAL }, (pressed || busy) && { opacity: 0.75 }]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.famGoText}>{label}</Text>}
    </Pressable>
  );
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 20 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + insets.bottom, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={s.rowBetween}>
            <Text style={[s.title, { fontSize: 24, flexShrink: 1 }]}>{move ? t('Copy your Passport') : t('Bring your flights with you')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.back}>
              <Ionicons name="close" size={22} color={p.INK} />
            </Pressable>
          </View>
          {done ? (
            <View style={[s.empty, { marginTop: 20 }]}>
              <Ionicons name="checkmark-circle" size={48} color="#16A34A" />
              <Text style={[s.emptyTitle, { fontSize: 22, textAlign: 'center' }]}>{done.added ? (done.added === 1 ? t('1 flight added') : t('{n} flights added', { n: done.added })) : done.trips ? tripsAdded(done.trips) : t('Nothing new to add')}</Text>
              {done.added && done.trips ? <Text style={[s.small, { fontSize: 14, textAlign: 'center' }]}>{tripsAdded(done.trips)}</Text> : null}
              {done.already ? <Text style={[s.small, { fontSize: 14, textAlign: 'center' }]}>{t('{n} were here already.', { n: done.already })}</Text> : null}
              <View style={{ alignSelf: 'stretch' }}>
                {go(t('See them on your globe'), () => { lightImpact(); onAdded(); })}
              </View>
            </View>
          ) : file ? (
            <View style={[s.empty, { marginTop: 20, alignItems: 'stretch', gap: 14 }]}>
              <View>
                <Text style={[s.logBigger, { color: p.INK }]}>{file.flights.length ? flightsLabel(file.flights.length) : tripsLabel(visits.length)}</Text>
                {file.flights.length ? <Text style={[s.small, { fontSize: 14.5, marginTop: 2 }]}>
                  {[years[0] === years[years.length - 1] ? years[0] : `${years[0]} ${t('to')} ${years[years.length - 1]}`, `${fmtNum(miles)} mi`, countries.length === 1 ? t('1 country') : t('{n} countries', { n: countries.length })].join(' · ')}
                </Text> : null}
                {file.flights.length && visits.length ? <Text style={[s.small, { fontSize: 14.5, marginTop: 2 }]}>{tripsLabel(visits.length)}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {countries.slice(0, 30).map((iso) => (FLAG_IMAGES[iso] ? <Image key={iso} source={{ uri: FLAG_IMAGES[iso] }} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: p.LINE }} /> : null))}
              </View>
              {airlines.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 10 }}>
                  {airlines.map((a) => <AirlineBadge key={a} carrier={a} height={22} />)}
                </View>
              ) : null}
              {file.cancelled || file.unread ? (
                <Text style={[s.small, { fontSize: 13.5 }]}>
                  {[file.cancelled ? t('Left out: {n} cancelled.', { n: file.cancelled }) : null, file.unread ? t('{n} had no airport or date we could read.', { n: file.unread }) : null].filter(Boolean).join(' ')}
                </Text>
              ) : null}
              {go(visits.length ? t('Add to my Passport') : file.flights.length === 1 ? t('Add this flight') : t('Add all {n}', { n: file.flights.length }), () => void add())}
              <Pressable onPress={() => void choose()} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'center' }}>
                <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>{t('Pick a different file')}</Text>
              </Pressable>
            </View>
          ) : move ? (
            <>
              <Text style={[s.featBody, { marginTop: 10, fontSize: 15 }]}>{t('From iPhone to Android, or the other way. No sign-in needed, and StayOdds never gets a copy.')}</Text>
              <View style={[s.empty, { marginTop: 18, alignItems: 'stretch', gap: 14 }]}>
                <Step n={1} title={t('On the phone that has your Passport')} body={t('Save the file to Google Drive, or anywhere your other phone can open it.')} />
                {mine.flights || mine.trips ? (
                  <>
                    <Text style={[s.small, { fontSize: 14.5 }]}>{[mine.flights ? flightsLabel(mine.flights) : null, mine.trips ? tripsLabel(mine.trips) : null].filter(Boolean).join(' · ')}</Text>
                    {go(t('Save my Passport file'), () => void saveFile())}
                  </>
                ) : <Text style={[s.small, { fontSize: 14.5 }]}>{t('There is nothing in the Passport on this phone yet.')}</Text>}
              </View>
              <View style={[s.empty, { marginTop: 14, alignItems: 'stretch', gap: 14 }]}>
                <Step n={2} title={t('On your other phone')} body={t('Open this page there and pick the file. Only what is missing is added.')} />
                {go(t('Open a Passport file'), () => void choose())}
              </View>
              {err ? <Text style={[s.small, { color: '#DC2626', fontSize: 14, marginTop: 14 }]}>{err}</Text> : null}
              <Text style={[s.small, { fontSize: 13.5, marginTop: 16 }]}>{t('The file lists your past flights and the trips from your photos. Booking codes are left out. You can delete it once it is on both phones.')}</Text>
              <Text style={[s.small, { fontSize: 13.5, marginTop: 8 }]}>{t('Your planned trips and saved hotels move with Sync my devices, in Trips.')}</Text>
            </>
          ) : (
            <>
              <Text style={[s.featBody, { marginTop: 10, fontSize: 15 }]}>{t('Your past flights from Flighty, myFlightradar24 or OpenFlights join your list, your globe and your Passport. The file is read on your phone and goes nowhere else.')}</Text>
              <View style={[s.empty, { marginTop: 18, alignItems: 'stretch', gap: 14 }]}>
                {[t('In Flighty, open Settings, then Account Data, then Export Your Flights.'), t('Flighty emails you a file. Save it to Files.'), t('Come back here and pick it.')].map((line, i) => (
                  <View key={line} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <View style={s.addPlus}><Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{String(i + 1)}</Text></View>
                    <Text style={{ flex: 1, color: p.INK, fontSize: 15.5, fontWeight: '600', lineHeight: 21 }}>{line}</Text>
                  </View>
                ))}
                {err ? <Text style={[s.small, { color: '#DC2626', fontSize: 14 }]}>{err}</Text> : null}
                {go(t('Pick the file'), () => void choose())}
              </View>
            </>
          )}
          {Object.keys(kept).map((k) => (
            <Pressable key={k} onPress={() => undo(k)} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'center', marginTop: 18 }}>
              <Text style={[s.small, { fontWeight: '700' }]}>{t('Remove the {n} flights from {app}', { n: kept[k], app: appName(k) })}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const appName = (s: string) => (s === 'file' ? t('your file') : s === 'phone' ? t('your other phone') : s);
const flightsLabel = (n: number) => (n === 1 ? t('1 flight') : t('{n} flights', { n }));
const tripsLabel = (n: number) => (n === 1 ? t('1 trip from your photos') : t('{n} trips from your photos', { n }));
const tripsAdded = (n: number) => (n === 1 ? t('1 trip from your photos added') : t('{n} trips from your photos added', { n }));

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  const { s, p } = useFS();
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={s.addPlus}><Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{String(n)}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '800' }}>{title}</Text>
        <Text style={[s.small, { fontSize: 14.5, lineHeight: 20, marginTop: 2 }]}>{body}</Text>
      </View>
    </View>
  );
}

/** the airlines flown most, first */
function topAirlines(f: FlightFile): string[] {
  const n = new Map<string, { c: string; n: number }>();
  for (const x of f.flights) {
    const code = (x.carrier || '').slice(0, 2);
    if (code) n.set(code, { c: x.carrier!, n: (n.get(code)?.n ?? 0) + 1 });
  }
  return [...n.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.c);
}
