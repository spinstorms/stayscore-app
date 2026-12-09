/**
 * Hotel page: on-device AI (Apple Intelligence / Gemini Nano) and Rate Scout.
 * - "Is it right for me?" chips and a free question, answered only from this hotel's StayOdds data.
 * - Rate Scout: checks the live price for several weeks and lists them cheapest first (real prices from the app's
 *   rate lookup; the AI only adds a one-line summary when the phone has it). Rate Scout works on every phone.
 * Hidden parts: the AI rows don't appear on phones without on-device AI; Rate Scout needs a bookable listing.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { askAboutHotel, rateScout, rightForMe, scoutWindows, seasonWindows, useOnDeviceAI, type ScoutWindow } from '../lib/onDeviceAI';
import { Text, TextInput } from '../lib/TText';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { Group, type SectionColors } from './HotelSections';

const ACCENT = '#C2410C';

function deviceCurrency(): TripCurrencyCode {
  try {
    const loc = Intl.NumberFormat().resolvedOptions().locale || 'en-GB';
    const region = (loc.split('-')[1] || '').toUpperCase();
    const map: Record<string, TripCurrencyCode> = {
      GB: 'GBP', US: 'USD', AU: 'AUD', CA: 'CAD', CH: 'CHF', JP: 'JPY', SG: 'SGD', AE: 'AED',
      DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', PT: 'EUR', NL: 'EUR', IE: 'EUR', AT: 'EUR', BE: 'EUR', GR: 'EUR', FI: 'EUR',
    };
    return map[region] || 'GBP';
  } catch {
    return 'GBP';
  }
}

const sym = (c: string) => TRIP_CURRENCIES.find((x) => x.code === c)?.symbol || `${c} `;
const fmtDate = (s: string) => {
  try {
    return new Date(`${s}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return s;
  }
};

export function AIInsightCard({ hotel, c }: { hotel: Hotel; c: SectionColors }) {
  const ai = useOnDeviceAI();
  const [busy, setBusy] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [nights, setNights] = useState(4);
  const [range, setRange] = useState<'weeks' | 'season'>('weeks');
  const best = getBestMonths(hotel);
  const inBest = (d: string) => best.months.includes(+d.slice(5, 7));
  const [scout, setScout] = useState<{ results: ScoutWindow[]; summary?: string } | null>(null);
  const canScout = Boolean(hotel.nuiteeHotelId);
  if (!ai.available && !canScout) return null;

  const run = async (key: string, fn: () => Promise<string>) => {
    lightImpact();
    setBusy(key);
    setAnswer(null);
    try {
      setAnswer(await fn());
    } catch {
      setAnswer(t('Couldn’t answer that just now. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const runScout = async () => {
    lightImpact();
    setBusy('scout');
    setScout(null);
    try {
      const start = new Date(Date.now() + 21 * 86400000);
      const wins = range === 'season' ? seasonWindows(start, nights, 8) : scoutWindows(start, nights, 6);
      const r = await rateScout(hotel, wins, deviceCurrency(), 2, { months: best.months, label: best.shortLabel });
      setScout(r);
    } catch {
      setScout({ results: [] });
    } finally {
      setBusy(null);
    }
  };

  const who: [string, string][] = [
    ['couple', t('Couples')],
    ['honeymoon', t('Honeymoon')],
    ['family', t('Families')],
    ['solo', t('Solo')],
    ['business', t('Business')],
  ];
  const engine = ai.engine === 'gemini-nano' ? 'Gemini Nano' : 'Apple Intelligence';

  return (
    <Group title={ai.available ? t('Ask about this hotel') : t('Rate Scout')} sub={ai.available ? t('On your phone · {0}', { 0: engine }) : undefined} c={c}>
      {ai.available ? (
        <View style={{ paddingVertical: 12 }}>
          <Text style={[s.label, { color: c.sub }]}>{t('Is it right for me?')}</Text>
          <View style={s.chips}>
            {who.map(([k, label]) => (
              <Pressable
                key={k}
                onPress={() => run(k, () => rightForMe(hotel, k))}
                style={[s.chip, { borderColor: c.border, backgroundColor: busy === k ? ACCENT : 'transparent' }]}
                accessibilityRole="button"
              >
                <Text style={[s.chipTxt, { color: busy === k ? '#fff' : c.ink }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[s.askRow, { borderColor: c.border }]}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={t('Ask anything about this hotel')}
              placeholderTextColor={c.muted}
              style={[s.input, { color: c.ink }]}
              returnKeyType="send"
              onSubmitEditing={() => q.trim() && run('q', () => askAboutHotel(hotel, q.trim()))}
              maxLength={300}
            />
            <Pressable onPress={() => q.trim() && run('q', () => askAboutHotel(hotel, q.trim()))} hitSlop={10} accessibilityLabel={t('Ask')}>
              <Ionicons name="arrow-up-circle" size={30} color={q.trim() ? ACCENT : c.muted} />
            </Pressable>
          </View>
          {busy && busy !== 'scout' ? <ActivityIndicator style={{ marginTop: 12 }} color={ACCENT} /> : null}
          {answer ? <Text style={[s.answer, { color: c.ink }]}>{answer}</Text> : null}
          {answer ? <Text style={[s.note, { color: c.muted }]}>{t('Written on your phone from this page’s StayOdds data.')}</Text> : null}
        </View>
      ) : null}
      {canScout ? (
        <View style={[{ paddingVertical: 12 }, ai.available && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
          {ai.available ? <Text style={[s.label, { color: c.sub }]}>{t('Rate Scout')}</Text> : null}
          <Text style={[s.body, { color: c.sub }]}>
            {range === 'season'
              ? t('Checks live prices across the next six months and marks the best months to visit ({0}).', { 0: t(best.shortLabel) })
              : t('Checks live prices for the next six weeks and finds the cheapest dates.')}
          </Text>
          <View style={s.chips}>
            {(['weeks', 'season'] as const).map((k) => (
              <Pressable key={k} onPress={() => setRange(k)} style={[s.chip, { borderColor: c.border, backgroundColor: range === k ? c.ink : 'transparent' }]}>
                <Text style={[s.chipTxt, { color: range === k ? (c.isDark ? '#111' : '#fff') : c.ink }]}>{k === 'weeks' ? t('Next 6 weeks') : t('Best value this season')}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.chips}>
            {[3, 4, 5, 7].map((n) => (
              <Pressable key={n} onPress={() => setNights(n)} style={[s.chip, { borderColor: c.border, backgroundColor: nights === n ? c.ink : 'transparent' }]}>
                <Text style={[s.chipTxt, { color: nights === n ? (c.isDark ? '#111' : '#fff') : c.ink }]}>{t('{0} nights', { 0: n })}</Text>
              </Pressable>
            ))}
            <Pressable onPress={runScout} style={[s.chip, { backgroundColor: ACCENT, borderColor: ACCENT }]} accessibilityRole="button">
              <Text style={[s.chipTxt, { color: '#fff' }]}>{t('Find cheapest dates')}</Text>
            </Pressable>
          </View>
          {busy === 'scout' ? <ActivityIndicator style={{ marginTop: 12 }} color={ACCENT} /> : null}
          {scout && !scout.results.length ? <Text style={[s.body, { color: c.sub, marginTop: 10 }]}>{t('No rooms came back for these dates. The hotel may be full then (holidays sell out first), or our live-rate partner doesn’t sell those nights. Try other nights or Best value this season.')}</Text> : null}
          {scout?.results.map((r, i) => {
            const bestValue = range === 'season' && scout.results.find((x) => inBest(x.checkIn))?.checkIn === r.checkIn;
            return (
            <View key={r.checkIn} style={[s.rateRow, { borderBottomColor: c.border }]}>
              <Text style={[s.rateDate, { color: c.ink, fontWeight: i === 0 || bestValue ? '700' : '500' }]}>
                {fmtDate(r.checkIn)} – {fmtDate(r.checkOut)}
                {range === 'season' && inBest(r.checkIn) ? <Text style={{ color: '#0F7A5C', fontSize: 13, fontWeight: '700' }}>{'  '}{bestValue ? t('Best value') : t('Best months')}</Text> : null}
              </Text>
              <Text style={[s.ratePrice, { color: i === 0 ? '#0F7A5C' : c.ink }]}>
                {sym(r.currency)}
                {r.total.toLocaleString()}
              </Text>
              <Text style={[s.rateNight, { color: c.muted }]}>
                {sym(r.currency)}
                {r.perNight.toLocaleString()}/{t('night')}
              </Text>
            </View>
            );
          })}
          {scout?.summary ? <Text style={[s.answer, { color: c.ink }]}>{scout.summary}</Text> : null}
        </View>
      ) : null}
    </Group>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase', marginBottom: 8 },
  body: { fontSize: 15, lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 8 : 7 },
  chipTxt: { fontSize: 15, fontWeight: '600' },
  askRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingLeft: 12, paddingRight: 6, marginTop: 12 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  answer: { fontSize: 16, lineHeight: 23, marginTop: 12 },
  note: { fontSize: 12, marginTop: 6 },
  rateRow: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  rateDate: { flex: 1, fontSize: 16 },
  ratePrice: { fontSize: 17, fontWeight: '700' },
  rateNight: { fontSize: 13, minWidth: 82, textAlign: 'right' },
});

/** Compare tab: "Why one wins" for the two hotels picked, written on the phone from both hotels' StayOdds data. */
export function AICompareVerdict({ a, b, sc }: { a: Hotel; b: Hotel; sc: { bg: string; border: string; ink: string; sub: string; muted: string; pill: string } }) {
  const ai = useOnDeviceAI();
  const [who, setWho] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  React.useEffect(() => {
    setText(null);
    setWho(null);
  }, [a.id, b.id]);
  if (!ai.available) return null;
  const go = async (k: string) => {
    lightImpact();
    setWho(k);
    setBusy(true);
    setText(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { whyAbeatsB } = require('../lib/onDeviceAI') as typeof import('../lib/onDeviceAI');
      setText(await whyAbeatsB(a, b, k === 'any' ? undefined : k));
    } catch {
      setText(t('Couldn’t answer that just now. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const opts: [string, string][] = [
    ['any', t('Which is better?')],
    ['couple', t('Couples')],
    ['family', t('Families')],
    ['value for money', t('Best value')],
  ];
  return (
    <View style={{ backgroundColor: sc.bg, borderColor: sc.border, borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="sparkles" size={18} color={ACCENT} />
        <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: sc.ink }}>{t('Why one wins')}</Text>
      </View>
      <View style={s.chips}>
        {opts.map(([k, label]) => (
          <Pressable key={k} onPress={() => go(k)} style={[s.chip, { borderColor: sc.border, backgroundColor: who === k ? ACCENT : sc.pill }]}>
            <Text style={[s.chipTxt, { color: who === k ? '#fff' : sc.ink }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {busy ? <ActivityIndicator style={{ marginTop: 12 }} color={ACCENT} /> : null}
      {text ? <Text style={[s.answer, { color: sc.ink }]}>{text}</Text> : null}
      {text ? <Text style={[s.note, { color: sc.muted }]}>{t('Written on your phone from both hotels’ StayOdds data.')}</Text> : null}
    </View>
  );
}
