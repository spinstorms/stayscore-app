import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Image as RNImage, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { airportByCode, airportCountry, airportTimeZone } from '../../lib/airports';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { countryPhoto, countryPhotoCredit, countryPhotoOnline } from '../../lib/countryPhotos';
import { countryStats, homeCountry, type CountryStats, type StatLeg } from '../../lib/countryStats';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { placeCountries, usePastPlaces, type SavedVisit } from '../../lib/pastPlaces';
import { countryName, flagEmoji, isoForCountry } from '../../lib/regionFlags';
import { computeStayOdds } from '../../lib/scoring';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { AirlineBadge } from '../AirlineBadge';
import { flightMiles, FlightRow, useFS, type FlightItem } from '../FlightsScreen';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import { visitDates } from './PhotoTrips';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (ms: number) => `${t(MONTHS[new Date(ms).getMonth()])} ${new Date(ms).getFullYear()}`;
const airlineCode = (f: FlightItem) => (f.leg.carrier || '').toUpperCase().match(/^[A-Z0-9]{2}(?=\s?\d)/)?.[0] ?? '';

function Flag({ iso, size }: { iso: string; size: number }) {
  return FLAG_IMAGES[iso] ? (
    <RNImage source={{ uri: FLAG_IMAGES[iso] }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' }} />
  ) : (
    <Text allowFontScaling={false} style={{ fontSize: size * 0.8 }}>{flagEmoji(iso)}</Text>
  );
}

const went = (c: CountryStats) =>
  c.visits ? (c.home ? (c.visits === 1 ? t('Home once') : t('Home {n} times', { n: c.visits })) : c.visits === 1 ? t('1 visit') : t('{n} visits', { n: c.visits })) : c.stopovers ? (c.stopovers === 1 ? t('1 stopover') : t('{n} stopovers', { n: c.stopovers })) : c.next ? t('Coming up') : t('Flown from here');

// none: only booked so far
const fromPhotos = (n: number) => (!n ? t('Coming up') : n === 1 ? t('1 trip from your photos') : t('{n} trips from your photos', { n }));
/** the country you live in: where your home clock's airport is, else the one your flights keep coming back to */
export function homeIso(list: FlightItem[], homeZone: string): string | null {
  const codes = list.filter((f) => !f.who).flatMap((f) => [f.leg.fromCode, f.leg.toCode]).filter((c): c is string => !!c);
  const ap = codes.find((c) => airportTimeZone(c) === homeZone);
  if (ap) return airportCountry(ap);
  return homeCountry(list.filter((f) => !f.who && f.leg.fromCode && f.leg.toCode).map((f) => ({ from: f.leg.fromCode!, to: f.leg.toCode!, dep: f.dep, arr: f.arr, airline: '', miles: 0 })), airportCountry);
}

/** every country in the Passport, most visited first; a tap opens its page */
export function PassportCountries({ open, setOpen, list, year, now, homeZone, onOpen }: { open: string | null; setOpen: (iso: string | null) => void; list: FlightItem[]; year: number | 'all'; now: number; homeZone: string; onOpen: (key: string) => void }) {
  const { s, p } = useFS();
  const [all, setAll] = useState(false);
  const places = usePastPlaces();
  const legs = useMemo<StatLeg[]>(
    () => list.filter((f) => !f.who && f.leg.fromCode && f.leg.toCode).map((f) => ({ from: f.leg.fromCode!.toUpperCase(), to: f.leg.toCode!.toUpperCase(), dep: f.dep, arr: f.arr, airline: airlineCode(f), miles: flightMiles(f.leg) ?? 0, lateMin: f.lateMin })),
    [list],
  );
  const { rows, home } = useMemo(() => {
    const homeAp = legs.flatMap((l) => [l.from, l.to]).find((c) => airportTimeZone(c) === homeZone);
    const home = (homeAp ? airportCountry(homeAp) : null) ?? homeCountry(legs, airportCountry);
    const inYear = year === 'all' ? legs : legs.filter((l) => new Date(l.dep).getFullYear() === year);
    const isos = [...new Set([...inYear.flatMap((l) => [airportCountry(l.from), airportCountry(l.to)]).filter((c): c is string => !!c), ...placeCountries(places, year)])];
    const rows = isos.map((iso) => countryStats(iso, inYear, now, airportCountry, home)).sort((a, b) => Number(a.home) - Number(b.home) || b.visits - a.visits || b.days - a.days || b.flights - a.flights || a.iso.localeCompare(b.iso));
    return { rows, home };
  }, [legs, year, now, homeZone, places]);
  if (!rows.length) return null;
  const photos = (iso: string) => places.filter((v) => v.country === iso);
  const sub = (c: CountryStats) => (c.flights ? [went(c), c.days ? (c.days === 1 ? t('1 day') : t('{n} days', { n: c.days })) : null].filter(Boolean).join(' · ') : fromPhotos(photos(c.iso).length));
  const shown = all ? rows : rows.slice(0, 8);
  return (
    <View style={{ marginTop: 6 }}>
      <View style={[s.rowBetween, { marginBottom: 8, paddingRight: 4 }]}>
        <Text style={s.section}>{t('Your countries')}</Text>
        <Text style={[s.small, { fontWeight: '700' }]}>{rows.length}</Text>
      </View>
      <View style={{ backgroundColor: p.CARD, borderRadius: 24, borderWidth: 1, borderColor: p.LINE, paddingHorizontal: 16 }}>
        {shown.map((c, i) => (
          <Pressable key={c.iso} onPress={() => { lightImpact(); setOpen(c.iso); }} accessibilityRole="button" accessibilityLabel={`${t(countryName(c.iso))}, ${sub(c)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 60, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: p.LINE, opacity: pressed ? 0.6 : 1 })}>
            <Flag iso={c.iso} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '700' }} numberOfLines={1}>{t(countryName(c.iso))}</Text>
              <Text style={[s.small, { fontSize: 13.5, marginTop: 1 }]} numberOfLines={1}>{sub(c)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={p.SUB} />
          </Pressable>
        ))}
        {rows.length > shown.length ? (
          <Pressable onPress={() => { lightImpact(); setAll(true); }} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 52, justifyContent: 'center', borderTopWidth: 1, borderTopColor: p.LINE, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: p.CORAL, fontSize: 15.5, fontWeight: '800' }}>{t('Show all {n} countries', { n: rows.length })}</Text>
          </Pressable>
        ) : null}
      </View>
      {open ? <CountrySheet iso={open} photos={photos(open)} legs={legs} home={home} now={now} flights={list} onClose={() => setOpen(null)} onOpen={(k) => { setOpen(null); onOpen(k); }} /> : null}
    </View>
  );
}

function CountrySheet({ iso, photos, legs, home, now, flights, onClose, onOpen }: { iso: string; photos: SavedVisit[]; legs: StatLeg[]; home: string | null; now: number; flights: FlightItem[]; onClose: () => void; onOpen: (key: string) => void }) {
  const { s, p } = useFS();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hotels } = useStayOdds();
  const [more, setMore] = useState(false);
  // the page is always all time, whichever year the Passport shows
  const c = useMemo(() => countryStats(iso, legs, now, airportCountry, home), [iso, legs, now, home]);
  const stays = useMemo(() => hotels.filter((h) => isoForCountry(h.country) === iso).map((h) => ({ h, odds: computeStayOdds(h).greatStayOdds ?? 0 })).sort((a, b) => b.odds - a.odds || a.h.name.localeCompare(b.h.name)), [hotels, iso]);
  const mine = useMemo(() => flights.filter((f) => !f.who && (airportCountry(f.leg.fromCode) === iso || airportCountry(f.leg.toCode) === iso)).sort((a, b) => b.dep - a.dep), [flights, iso]);
  const name = t(countryName(iso));
  const credit = countryPhotoCredit(iso);
  // the photo built into the app can't be read: the same one from the website
  const [noFile, setNoFile] = useState(false);
  const openHotel = (h: Hotel) => { lightImpact(); onClose(); router.push({ pathname: '/hotel/[id]', params: { id: h.id } } as never); };
  const tiles: [string, string][] = !c.flights ? [] : ([
    [c.home ? t('Times home') : c.visits === 1 ? t('Visit') : t('Visits'), String(c.visits)],
    c.days ? [c.days === 1 ? t('Day there') : t('Days there'), String(c.days)] : null,
    c.stopovers ? [c.stopovers === 1 ? t('Stopover') : t('Stopovers'), String(c.stopovers)] : null,
    [c.flights === 1 ? t('Flight') : t('Flights'), String(c.flights)],
    c.domestic ? [t('Domestic'), String(c.domestic)] : null,
    [t('Miles flown'), c.miles.toLocaleString('en-GB')],
  ] as ([string, string] | null)[]).filter((x): x is [string, string] => !!x);
  const bestMonth = Math.max(...c.months);
  const usual = !c.home && c.visits >= 3 && bestMonth >= 2 ? c.months.map((n, i) => (n === bestMonth ? t(MONTHS[i]) : null)).filter(Boolean).slice(0, 3).join(', ') : null;
  const facts = [
    c.longest && c.visits > 1 ? t('Longest visit: {n} days in {when}', { n: c.longest.days, when: monthYear(c.longest.from) }) : null,
    usual ? t('You usually go in {when}', { when: usual }) : null,
    c.late != null ? (c.late > 0 ? t('Your flights here land {n} min late on average', { n: c.late }) : t('Your flights here land on time on average')) : null,
    c.next ? t('Next: {when}', { when: monthYear(c.next) }) : null,
  ].filter((x): x is string => !!x);
  const card = { backgroundColor: p.CARD, borderRadius: 24, borderWidth: 1, borderColor: p.LINE, padding: 18, marginTop: 14 } as const;
  const barRow = (key: string, label: React.ReactNode, n: number, top: number) => (
    <View key={key} style={{ marginTop: 13 }}>
      <View style={[s.rowBetween, { alignItems: 'center', gap: 12 }]}>
        <View style={{ flexShrink: 1 }}>{label}</View>
        <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{n}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: p.TILE, marginTop: 6, overflow: 'hidden' }}>
        <View style={{ height: 8, borderRadius: 4, width: `${Math.max(4, (n / top) * 100)}%`, backgroundColor: p.CORAL }} />
      </View>
    </View>
  );
  const most = Math.max(1, ...c.years.map((y) => y.n));
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 16 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + insets.bottom, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          {/* a landmark everyone knows, never a hotel or a house (Oliver 25 Dec) */}
          <View style={{ height: 230, borderRadius: 26, overflow: 'hidden', backgroundColor: '#0D1740', justifyContent: 'flex-end' }}>
            <Image source={noFile ? countryPhotoOnline(iso) : countryPhoto(iso)} onError={() => setNoFile(true)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" />
            <View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.78) 100%)' } as never]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 }}>
              <Flag iso={iso} size={50} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{name}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14.5, fontWeight: '600', marginTop: 1 }} numberOfLines={1}>
                  {!c.flights ? fromPhotos(photos.length) : c.first == null ? went(c) : monthYear(c.first) === monthYear(c.last!) ? monthYear(c.first) : t('First {a}, last {b}', { a: monthYear(c.first), b: monthYear(c.last!) })}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={{ position: 'absolute', top: 12, right: 12, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,14,10,0.62)' }}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            {tiles.map(([k, v]) => (
              <View key={k} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: p.CARD, borderRadius: 20, borderWidth: 1, borderColor: p.LINE, paddingVertical: 13, paddingHorizontal: 12 }}>
                <Text style={{ color: p.INK, fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.6 }} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
                <Text style={[s.small, { fontSize: 13, marginTop: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{k}</Text>
              </View>
            ))}
          </View>
          {facts.length ? (
            <View style={[card, { gap: 10, paddingVertical: 15 }]}>
              {facts.map((f) => (
                <View key={f} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Ionicons name="sparkles" size={16} color={p.CORAL} />
                  <Text style={{ flex: 1, color: p.INK, fontSize: 15.5, fontWeight: '600', lineHeight: 21 }}>{f}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {c.years.length > 1 ? (
            <View style={card}>
              <Text style={[s.section, { marginLeft: 0 }]}>{c.home ? t('Times home by year') : t('Visits by year')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 126, marginTop: 10 }}>
                {c.years.map((y) => (
                  <View key={y.year} accessible accessibilityLabel={`${y.year}: ${y.n}`} style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={{ color: p.INK, fontSize: 13, fontWeight: '800' }}>{y.n || ''}</Text>
                    <View style={{ alignSelf: 'stretch', maxWidth: 46, height: y.n ? Math.max(8, (y.n / most) * 76) : 3, borderRadius: y.n ? 7 : 1.5, backgroundColor: y.n ? p.CORAL : p.TILE, marginTop: 4, marginHorizontal: 'auto', width: '100%' }} />
                    <Text allowFontScaling={false} style={{ color: p.SUB, fontSize: 12, fontWeight: '600', marginTop: 5 }}>{c.years.length > 7 ? `'${String(y.year).slice(2)}` : y.year}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {c.airports.length ? (
            <View style={card}>
              <Text style={[s.section, { marginLeft: 0 }]}>{t('Airports you used')}</Text>
              {c.airports.slice(0, 8).map((a) =>
                barRow(a.key, <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '600' }} numberOfLines={1}><Text style={{ fontWeight: '900' }}>{a.key}</Text>{`  ${airportByCode(a.key)?.name ?? ''}`}</Text>, a.n, c.airports[0].n),
              )}
            </View>
          ) : null}
          {c.airlines.length ? (
            <View style={card}>
              <Text style={[s.section, { marginLeft: 0 }]}>{t('Airlines you flew')}</Text>
              {c.airlines.slice(0, 6).map((a) => barRow(a.key, <AirlineBadge carrier={`${a.key} 1`} height={26} orCode />, a.n, c.airlines[0].n))}
            </View>
          ) : null}
          {photos.length ? (
            <View style={card}>
              <Text style={[s.section, { marginLeft: 0 }]}>{t('From your photos')}</Text>
              {photos.map((v) => (
                <View key={v.id} style={{ marginTop: 12 }}>
                  <Text style={{ color: p.INK, fontSize: 16, fontWeight: '700' }}>{visitDates(v)}</Text>
                  {v.stayed.map((id) => hotels.find((h) => h.id === id)).filter((h): h is Hotel => !!h).map((h) => (
                    <Pressable key={h.id} onPress={() => openHotel(h)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 9, opacity: pressed ? 0.7 : 1 })}>
                      <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={{ width: 64, height: 50, borderRadius: 13, backgroundColor: p.TILE }} contentFit="cover" cachePolicy="memory-disk" />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800' }} numberOfLines={2}>{h.name}</Text>
                        <Text style={[s.small, { marginTop: 1 }]} numberOfLines={1}>{t('Stayed here')}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={17} color={p.SUB} />
                    </Pressable>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
          {stays.length ? (
            <View style={{ marginTop: 24 }}>
              <View style={[s.rowBetween, { marginBottom: 10 }]}>
                <Text style={s.section}>{t('Best hotels here')}</Text>
                <Text style={[s.small, { fontWeight: '700' }]}>{stays.length === 1 ? t('1 hotel') : t('{n} hotels', { n: stays.length })}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
                {stays.slice(0, 10).map(({ h, odds }) => (
                  <Pressable key={h.id} onPress={() => openHotel(h)} accessibilityRole="button" accessibilityLabel={`${h.name}, ${odds}%`} style={({ pressed }) => ({ width: 210, borderRadius: 22, overflow: 'hidden', backgroundColor: p.CARD, borderWidth: 1, borderColor: p.LINE, opacity: pressed ? 0.8 : 1 })}>
                    <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={{ width: '100%', height: 128, backgroundColor: p.TILE }} contentFit="cover" cachePolicy="memory-disk" />
                    {odds ? <View style={{ position: 'absolute', top: 10, right: 10, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' }}>{odds}%</Text></View> : null}
                    <View style={{ padding: 12 }}>
                      <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800' }} numberOfLines={2}>{h.name}</Text>
                      <Text style={[s.small, { marginTop: 2 }]} numberOfLines={1}>{h.location}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {mine.length ? (
            <View style={{ marginTop: 24 }}>
              <Text style={[s.section, { marginBottom: 2 }]}>{t('Your flights')}</Text>
              {(more ? mine : mine.slice(0, 5)).map((f) => <FlightRow key={f.key} f={f} now={now} selected={false} onPress={() => onOpen(f.key)} />)}
              {mine.length > 5 && !more ? (
                <Pressable onPress={() => { lightImpact(); setMore(true); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, marginTop: 12, opacity: pressed ? 0.7 : 1 }]}>
                  <Text style={[s.famGoText, { color: p.INK }]}>{t('Show all {n} flights', { n: mine.length })}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {credit ? (
            <Text onPress={credit.page ? () => void Linking.openURL(credit.page!).catch(() => undefined) : undefined} style={[s.small, { fontSize: 12.5, textAlign: 'center', marginTop: 24 }]}>{t('Photo: {who}', { who: credit.text })}</Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
