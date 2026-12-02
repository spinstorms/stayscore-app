import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { airportByCode, estimateFlightMinutes } from '../lib/airports';
import { lookupFlightRoute, normaliseFlightNumber } from '../lib/flightLookup';
import { fetchFlightSchedule } from '../lib/flightStatus';
import { HOME_ZONES, homeZoneLabel, legTimes, parseDurationMinutes } from '../lib/homeTime';
import { lightImpact } from '../lib/haptics';
import { openExternalUrl } from '../lib/api';
import { t } from '../lib/i18n';
import { TRANSPORT_MODES, type TransportLeg, type TransportMode } from '../lib/tripExport';
import FlightTimesStrip from './FlightTimesStrip';

export interface LegForm {
  mode: TransportMode;
  carrier: string;
  fromCode: string;
  toCode: string;
  date: string;
  departTime: string;
  arriveTime: string;
  duration: string;
  cost: string;
  notes: string;
  seat: string;
  terminal: string;
  bookingRef: string;
}

export interface LegEditorSeed {
  eyebrow: string;
  title: string;
  form: LegForm;
  /** codes we guessed (nearest airport, home): a flight-number lookup may replace them */
  guessedCodes: boolean;
  isNew: boolean;
}

type Colors = {
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  pillBg: string;
  ink: string;
  sub: string;
  muted: string;
  orange: string;
  deep: string;
  accent: string;
};

/** "0725", "7.25", "7:25" → "07:25"; anything else → "" */
export function normTime(v: string): string {
  const s = v.trim().replace(/[.h]/g, ':');
  let m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) m = s.match(/^(\d{1,2})(\d{2})$/);
  if (!m) return '';
  const h = +m[1];
  const mi = +m[2];
  return h < 24 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "2026-12-11", "11/12/2026", "11 Dec 2026", "11 Dec" → "2026-12-11"; anything else → "" */
export function normDate(v: string, fallbackYear = new Date().getFullYear()): string {
  const s = v.trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})\s*([a-z]{3})[a-z]*\.?\s*(\d{4})?$/);
  if (m && MONTHS.includes(m[2])) {
    if (m[3]) return iso(+m[3], MONTHS.indexOf(m[2]) + 1, +m[1]);
    // no year typed: the next time that date comes round (13 Jan typed in December means next January)
    const thisYear = iso(fallbackYear, MONTHS.indexOf(m[2]) + 1, +m[1]);
    return thisYear && thisYear < new Date().toISOString().slice(0, 10) ? iso(fallbackYear + 1, MONTHS.indexOf(m[2]) + 1, +m[1]) : thisYear;
  }
  return '';
}
function iso(y: number, mo: number, d: number): string {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function fmtMins(m: number): string {
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** What gets saved: arrival typed in wins (delays), else the flight length, else nothing (the app estimates). */
export function formToLeg(form: LegForm, base: TransportLeg | undefined, homeZone: string, costToUsd: (n: number) => number | undefined): TransportLeg {
  const date = normDate(form.date);
  const departTime = normTime(form.departTime);
  const arriveTyped = normTime(form.arriveTime);
  const code = (c: string) => (/^[A-Za-z]{3}$/.test(c.trim()) ? c.trim().toUpperCase() : undefined);
  const parsedCost = Number(form.cost.replace(/[^0-9.]/g, ''));
  const leg: TransportLeg = {
    ...(base || {}),
    mode: form.mode,
    carrier: form.carrier.trim() || undefined,
    notes: form.notes.trim() || undefined,
    date: date || undefined,
    departTime: departTime || undefined,
    fromCode: code(form.fromCode),
    toCode: code(form.toCode),
    seat: form.seat.trim() || undefined,
    terminal: form.terminal.trim().replace(/^t\s*/i, '') || undefined,
    bookingRef: form.bookingRef.trim().toUpperCase() || undefined,
    cost: Number.isFinite(parsedCost) && parsedCost > 0 ? costToUsd(parsedCost) : undefined,
    arriveTime: undefined,
    duration: undefined,
  };
  const durMins = parseDurationMinutes(form.duration);
  if (arriveTyped) {
    leg.arriveTime = arriveTyped;
    const lt = legTimes({ ...leg, duration: undefined }, homeZone);
    leg.duration = lt.durationLabel && !lt.estimated ? lt.durationLabel : durMins ? fmtMins(durMins) : undefined;
  } else if (durMins) {
    leg.duration = fmtMins(durMins);
    const lt = legTimes(leg, homeZone);
    if (lt.arriveHHMM) leg.arriveTime = lt.arriveHHMM;
  }
  return leg;
}

export default function LegEditorSheet({
  seed,
  base,
  homeZone,
  onChangeHomeZone,
  onSave,
  onClear,
  onClose,
  colors: c,
  curSymbol,
  costToUsd,
}: {
  seed: LegEditorSeed | null;
  base?: TransportLeg;
  homeZone: string;
  onChangeHomeZone: (zone: string) => void;
  onSave: (leg: TransportLeg) => void;
  onClear: () => void;
  onClose: () => void;
  colors: Colors;
  curSymbol: string;
  costToUsd: (n: number) => number | undefined;
}) {
  const [f, setF] = useState<LegForm | null>(seed?.form ?? null);
  const [more, setMore] = useState(false);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [routeNote, setRouteNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guessed = useRef(false);

  useEffect(() => {
    setF(seed?.form ?? null);
    setMore(Boolean(seed && (seed.form.seat || seed.form.terminal || seed.form.bookingRef || seed.form.cost || seed.form.notes)));
    setZonesOpen(false);
    setRouteNote(null);
    guessed.current = Boolean(seed?.guessedCodes);
  }, [seed]);

  const set = (patch: Partial<LegForm>) => setF((cur) => (cur ? { ...cur, ...patch } : cur));
  const flying = f?.mode === 'flight' || f?.mode === 'seaplane';
  const flightNo = f ? normaliseFlightNumber(f.carrier) : null;

  // the usual times for a flight number fill empty time boxes (never overwrites what you typed)
  const fillTimes = async (no: string) => {
    const sch = await fetchFlightSchedule(no);
    if (!sch?.departTime) return false;
    setF((cur) => {
      if (!cur || normaliseFlightNumber(cur.carrier) !== no || normTime(cur.departTime)) return cur;
      return {
        ...cur,
        departTime: sch.departTime || cur.departTime,
        arriveTime: normTime(cur.arriveTime) ? cur.arriveTime : sch.arriveTime || cur.arriveTime,
        fromCode: cur.fromCode || sch.fromCode || '',
        toCode: cur.toCode || sch.toCode || '',
      };
    });
    return true;
  };

  const findRoute = async (force: boolean) => {
    if (!f || !flightNo) return;
    const needTimes = !normTime(f.departTime);
    if (!force && f.fromCode && f.toCode && !guessed.current && !needTimes) return;
    setBusy(true);
    const [r, gotTimes] = await Promise.all([
      !force && f.fromCode && f.toCode && !guessed.current ? Promise.resolve(null) : lookupFlightRoute(flightNo),
      needTimes ? fillTimes(flightNo) : Promise.resolve(false),
    ]);
    setBusy(false);
    const timesNote = gotTimes ? ' ' + t('Times filled from its usual schedule; check against your booking.') : '';
    if (!r) {
      if (gotTimes) setRouteNote(t('{flight}: usual times filled in. Check against your booking.', { flight: flightNo }));
      else if (force) setRouteNote(t('Couldn’t find {flight}. Add the airports from your booking.', { flight: flightNo }));
      return;
    }
    guessed.current = false;
    set({ fromCode: r.fromCode, toCode: r.toCode });
    setRouteNote(
      t('{flight} usually flies {from} → {to}. Routes can change, so check your booking.', {
        flight: r.flight,
        from: r.fromCity || r.fromCode,
        to: r.toCity || r.toCode,
      }) + timesNote
    );
  };
  useEffect(() => {
    if (!flightNo || !flying) return;
    const tm = setTimeout(() => void findRoute(false), 700);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightNo, flying]);

  // live preview: typed arrival wins, then flight length, then a typical time for the distance
  const preview = useMemo(() => {
    if (!f) return null;
    const leg = formToLeg(f, undefined, homeZone, () => undefined);
    const lt = legTimes(leg, homeZone);
    const est = !leg.duration && !leg.arriveTime ? estimateFlightMinutes(leg.fromCode, leg.toCode) : null;
    return { leg, lt, est };
  }, [f, homeZone]);

  if (!seed || !f) return null;
  const inputStyle = [styles.input, { backgroundColor: c.pillBg, borderColor: c.cardBorder, color: c.ink }];
  const label = (s: string) => <Text style={[styles.label, { color: c.sub }]}>{s}</Text>;
  const lt = preview?.lt;
  const autoArrive = !normTime(f.arriveTime) && lt?.arriveLocal ? lt.arriveLocal : '';
  const durHint =
    normTime(f.arriveTime) && lt?.durationLabel && !lt.estimated
      ? t('{d} from your times', { d: lt.durationLabel })
      : preview?.est
        ? t('About {d} for this distance', { d: fmtMins(preview.est) })
        : '';

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: c.pageBg, borderColor: c.cardBorder }]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: c.deep }]}>{seed.eyebrow}</Text>
              <Text style={[styles.title, { color: c.ink }]} numberOfLines={1}>
                {seed.title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={24} color={c.ink} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 14, paddingBottom: 6 }}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. how */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
              {TRANSPORT_MODES.map((m) => {
                const on = f.mode === m.key;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => set({ mode: m.key })}
                    style={[styles.chip, { backgroundColor: on ? c.orange : c.cardBg, borderColor: on ? c.orange : c.cardBorder }]}
                  >
                    <Text style={{ color: on ? '#FFFFFF' : c.ink, fontWeight: '800', fontSize: 13 }}>
                      {m.emoji} {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 2. which flight */}
            <View style={{ gap: 6 }}>
              {label(flying ? t('Flight number') : t('Operator (optional)'))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={f.carrier}
                  onChangeText={(v) => set({ carrier: v })}
                  placeholder={flying ? 'BA 800' : t('e.g. Lomprayah ferry')}
                  placeholderTextColor={c.muted}
                  autoCapitalize={flying ? 'characters' : 'words'}
                  autoCorrect={false}
                  style={[...inputStyle, { flex: 1, fontSize: 17, fontWeight: '800' }]}
                />
                {flying && flightNo ? (
                  <Pressable
                    onPress={() => void findRoute(true)}
                    style={[styles.smallBtn, { backgroundColor: c.orange }]}
                    accessibilityRole="button"
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>{busy ? '…' : t('Find')}</Text>
                  </Pressable>
                ) : null}
              </View>
              {routeNote ? <Text style={{ color: c.sub, fontSize: 12 }}>{routeNote}</Text> : null}
            </View>

            {flying ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                {(['fromCode', 'toCode'] as const).map((k, i) => {
                  const ap = airportByCode(f[k]);
                  return (
                    <React.Fragment key={k}>
                      {i === 1 ? <Ionicons name="arrow-forward" size={18} color={c.muted} style={{ marginTop: 14 }} /> : null}
                      <View style={{ flex: 1, gap: 4 }}>
                        {label(k === 'fromCode' ? t('From') : t('To'))}
                        <TextInput
                          value={f[k]}
                          onChangeText={(v) => {
                            guessed.current = false;
                            set({ [k]: v.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() } as Partial<LegForm>);
                          }}
                          placeholder={k === 'fromCode' ? 'LHR' : 'KEF'}
                          placeholderTextColor={c.muted}
                          autoCapitalize="characters"
                          autoCorrect={false}
                          maxLength={3}
                          style={[...inputStyle, { fontSize: 17, fontWeight: '900', textAlign: 'center' }]}
                        />
                        <Text style={{ color: c.sub, fontSize: 11 }} numberOfLines={1}>
                          {ap ? ap.name : ' '}
                        </Text>
                      </View>
                    </React.Fragment>
                  );
                })}
              </View>
            ) : null}

            {/* 3. when (local times at each end) */}
            <View style={{ gap: 6 }}>
              {label(flying ? t('When (local time at each airport)') : t('When'))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1.3, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Date')}</Text>
                  <TextInput
                    value={f.date}
                    onChangeText={(v) => set({ date: v })}
                    onBlur={() => normDate(f.date) && set({ date: normDate(f.date) })}
                    placeholder="e.g. 13 Jan"
                    placeholderTextColor={c.muted}
                    autoCorrect={false}
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Departs')}</Text>
                  <TextInput
                    value={f.departTime}
                    onChangeText={(v) => set({ departTime: v })}
                    onBlur={() => normTime(f.departTime) && set({ departTime: normTime(f.departTime) })}
                    placeholder="hh:mm"
                    placeholderTextColor={c.muted}
                    keyboardType="numbers-and-punctuation"
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Lands')}</Text>
                  <TextInput
                    value={f.arriveTime}
                    onChangeText={(v) => set({ arriveTime: v })}
                    onBlur={() => normTime(f.arriveTime) && set({ arriveTime: normTime(f.arriveTime) })}
                    placeholder={autoArrive ? `≈${autoArrive}` : 'hh:mm'}
                    placeholderTextColor={c.muted}
                    keyboardType="numbers-and-punctuation"
                    style={inputStyle}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.mini, { color: c.muted }]}>{flying ? t('Flight time') : t('Journey time')}</Text>
                <TextInput
                  value={f.duration}
                  onChangeText={(v) => set({ duration: v, arriveTime: '' })}
                  placeholder={preview?.est ? fmtMins(preview.est) : '1h 05m'}
                  placeholderTextColor={c.muted}
                  style={[...inputStyle, { flex: 1, paddingVertical: 8 }]}
                />
              </View>
              {normDate(f.date) && normDate(f.date) < new Date().toISOString().slice(0, 10) ? (
                <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '700' }}>
                  {t('That date has already passed. Check the year.')}
                </Text>
              ) : null}
              {!normTime(f.departTime) && flying ? (
                <Text style={{ color: c.sub, fontSize: 11.5 }}>
                  {t('Add the departure time to see when you land, in local and {home} time, and to follow the flight on the map.', { home: homeZoneLabel(homeZone) })}
                </Text>
              ) : null}
              {durHint ? <Text style={{ color: c.sub, fontSize: 11.5 }}>{durHint}</Text> : null}
              {flying ? (
                <Text style={{ color: c.muted, fontSize: 11.5 }}>
                  {t('Delayed? Type the new landing time and the map and progress update.')}
                </Text>
              ) : null}
            </View>

            {/* 4. the result, in local and home time */}
            {flying && lt ? (
              <View style={{ gap: 6 }}>
                <FlightTimesStrip
                  lt={lt}
                  fromCode={preview?.leg.fromCode}
                  toCode={preview?.leg.toCode}
                  colors={{ ink: c.ink, sub: c.sub, accent: c.accent, bg: c.cardBg, border: c.cardBorder }}
                />
                <Pressable onPress={() => setZonesOpen((o) => !o)} hitSlop={6} accessibilityRole="button">
                  <Text style={{ color: c.sub, fontSize: 12 }}>
                    {t('Home time: {zone}', { zone: homeZoneLabel(homeZone) })}
                    <Text style={{ color: c.orange, fontWeight: '800' }}>  {zonesOpen ? t('Done') : t('Change')}</Text>
                  </Text>
                </Pressable>
                {zonesOpen ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {HOME_ZONES.map((z) => {
                      const on = z.zone === homeZone;
                      return (
                        <Pressable
                          key={z.zone}
                          onPress={() => {
                            lightImpact();
                            onChangeHomeZone(z.zone);
                            setZonesOpen(false);
                          }}
                          style={[styles.zoneChip, { backgroundColor: on ? c.orange : c.cardBg, borderColor: on ? c.orange : c.cardBorder }]}
                        >
                          <Text style={{ color: on ? '#FFFFFF' : c.ink, fontSize: 12, fontWeight: '700' }}>{z.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                {flightNo && f.mode === 'flight' ? (
                  <Pressable
                    onPress={() => void openExternalUrl(`https://www.google.com/search?q=${encodeURIComponent(`${flightNo} flight status`)}`)}
                    hitSlop={6}
                    accessibilityRole="link"
                  >
                    <Text style={{ color: c.orange, fontSize: 12.5, fontWeight: '800' }}>{t('Live status and delays on Google ↗')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* 5. extras, folded away */}
            <Pressable onPress={() => setMore((m) => !m)} style={styles.moreRow} accessibilityRole="button">
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14 }}>{t('Seat, terminal, booking ref, cost, notes')}</Text>
              <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
            </Pressable>
            {more ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={f.seat} onChangeText={(v) => set({ seat: v })} placeholder={t('Seat')} placeholderTextColor={c.muted} style={[...inputStyle, { flex: 1 }]} />
                  <TextInput value={f.terminal} onChangeText={(v) => set({ terminal: v })} placeholder={t('Terminal')} placeholderTextColor={c.muted} style={[...inputStyle, { flex: 1 }]} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={f.bookingRef}
                    onChangeText={(v) => set({ bookingRef: v })}
                    placeholder={t('Booking ref')}
                    placeholderTextColor={c.muted}
                    autoCapitalize="characters"
                    style={[...inputStyle, { flex: 1.3 }]}
                  />
                  <TextInput
                    value={f.cost}
                    onChangeText={(v) => set({ cost: v })}
                    placeholder={`${t('Cost')} (${curSymbol.trim()})`}
                    placeholderTextColor={c.muted}
                    keyboardType="numeric"
                    style={[...inputStyle, { flex: 1 }]}
                  />
                </View>
                <TextInput
                  value={f.notes}
                  onChangeText={(v) => set({ notes: v })}
                  placeholder={t('Notes (e.g. transfer included)')}
                  placeholderTextColor={c.muted}
                  style={inputStyle}
                />
              </View>
            ) : null}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => {
                lightImpact();
                onSave(formToLeg(f, base, homeZone, costToUsd));
              }}
              style={[styles.save, { backgroundColor: c.orange }]}
              accessibilityRole="button"
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 15.5 }}>{t('Save')}</Text>
            </Pressable>
            {!seed.isNew ? (
              <Pressable
                onPress={onClear}
                style={[styles.del, { backgroundColor: c.pillBg, borderColor: c.cardBorder }]}
                accessibilityRole="button"
                accessibilityLabel={t('Delete this transport')}
              >
                <Ionicons name="trash-outline" size={18} color="#DC2626" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(12,10,8,0.55)', justifyContent: 'flex-end' },
  card: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  mini: { fontSize: 11, fontWeight: '700' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontWeight: '700' },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  zoneChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  smallBtn: { paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  moreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  save: { flex: 1, borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  del: { width: 54, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
