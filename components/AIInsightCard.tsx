/**
 * Rate Scout on the hotel page: checks the live price for several weeks and lists them cheapest first (real prices from the app's rate
 * lookup; the AI only adds a one-line summary when the phone has it). It needs a bookable listing. And, for Compare, why one of two
 * hotels wins, written on the phone. Questions about one hotel are in AskHotel.tsx.
 */
import { Ionicons } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { rateScout, scoutWindows, seasonWindows, useOnDeviceAI, type ScoutWindow } from '../lib/onDeviceAI';
import { userCurrency } from '../lib/deviceCurrency';
import { cleanPerks, perksIdFor } from '../lib/perksRates';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { AnswerBlocks, WaitingBlocks } from './AskHotel';
import { Group, type SectionColors } from './HotelSections';
import { Private } from './Private';
import { privateText, usePrivacyFold } from '../lib/privacyFold';

const ACCENT = '#C2410C';


const sym = (c: string) => TRIP_CURRENCIES.find((x) => x.code === c)?.symbol || `${c} `;
const fmtDate = (s: string) => {
  try {
    return new Date(`${s}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return s;
  }
};

export function AIInsightCard({ hotel, c }: { hotel: Hotel; c: SectionColors }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [nights, setNights] = useState(4);
  const [range, setRange] = useState<'weeks' | 'season'>('weeks');
  const best = getBestMonths(hotel);
  const inBest = (d: string) => best.months.includes(+d.slice(5, 7));
  const [scout, setScout] = useState<{ results: ScoutWindow[]; summary?: string } | null>(null);
  // privacy fold: amounts masked while a foldable is partly closed
  const { hidden: priceHidden } = usePrivacyFold();
  const hasPerks = Boolean(perksIdFor(hotel.id));
  if (!hotel.nuiteeHotelId && !hasPerks) return null;

  const runScout = async () => {
    lightImpact();
    setBusy('scout');
    setScout(null);
    try {
      const start = new Date(Date.now() + 21 * 86400000);
      const wins = range === 'season' ? seasonWindows(start, nights, 8) : scoutWindows(start, nights, 6);
      const r = await rateScout(hotel, wins, await userCurrency(), 2, { months: best.months, label: best.shortLabel });
      setScout(r);
    } catch {
      setScout({ results: [] });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Group title={t('Rate Scout')} c={c}>
        <View style={{ paddingVertical: 12 }}>
          <Text style={[s.body, { color: c.sub }]}>
            {range === 'season'
              ? t('Checks live prices across the next six months and marks the best months to visit ({0}).', { 0: t(best.shortLabel) })
              : t('Checks live prices for the next six weeks and finds the cheapest dates.')}
            {hasPerks ? ` ${t('It checks the VIP perks rate (breakfast, credit, upgrades) as well as the standard rate, and shows whichever is cheaper.')}` : ''}
          </Text>
          <View style={s.chips}>
            {(['weeks', 'season'] as const).map((k) => (
              <Pressable key={k} onPress={() => setRange(k)} style={[s.chip, { borderColor: c.border, backgroundColor: range === k ? ACCENT : 'transparent' }]}>
                <Text style={[s.chipTxt, { color: range === k ? '#fff' : c.ink }]}>{k === 'weeks' ? t('Next 6 weeks') : t('Best value this season')}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.chips}>
            {[3, 4, 5, 7].map((n) => (
              <Pressable key={n} onPress={() => setNights(n)} style={[s.chip, { borderColor: c.border, backgroundColor: nights === n ? ACCENT : 'transparent' }]}>
                <Text style={[s.chipTxt, { color: nights === n ? '#fff' : c.ink }]}>{t('{0} nights', { 0: n })}</Text>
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
            const moneyRaw = (n: number, cur = r.currency) => `${sym(cur)}${fmtNum(Math.round(n))}`;
            const money = (n: number, cur = r.currency) => privateText(moneyRaw(n, cur), priceHidden);
            const pk = r.perks;
            const pkCheaper = pk?.total != null && (r.std == null || pk.total <= r.std);
            const diff = pk?.total != null && r.std != null ? pk.total - r.std : null;
            // never the hotel's own currency (baht, yen...): when it can't be converted, the booking page has the price
            const pkPrice = pk ? (pk.total != null ? money(pk.total) : t('price on the booking page')) : '';
            const what = pk ? cleanPerks(pk.rate.perks) : '';
            return (
            <View key={r.checkIn} style={[s.rateBlock, { borderBottomColor: c.border }]}>
              <View style={s.rateRow}>
                <Text style={[s.rateDate, { color: c.ink, fontWeight: i === 0 || bestValue ? '700' : '500' }]}>
                  {t('{0} to {1}', { 0: fmtDate(r.checkIn), 1: fmtDate(r.checkOut) })}
                  {range === 'season' && inBest(r.checkIn) ? <Text style={{ color: '#0F7A5C', fontSize: 13, fontWeight: '700' }}>{'  '}{bestValue ? t('Best value') : t('Best months')}</Text> : null}
                </Text>
                <Private align="right">
                  <Text style={[s.ratePrice, { color: i === 0 ? '#0F7A5C' : c.ink }]}>{moneyRaw(r.total)}</Text>
                </Private>
                <Text style={[s.rateNight, { color: c.muted }]}>
                  {money(r.perNight)}/{t('night')}
                </Text>
              </View>
              {pk ? (
                <Pressable
                  onPress={() => openExternalUrl(pk.rate.url)}
                  accessibilityRole="link"
                  accessibilityLabel={t('Book with VIP perks')}
                  style={[s.perks, { borderColor: i === 0 ? ACCENT : c.border, backgroundColor: i === 0 ? (c.isDark ? 'rgba(232,80,26,0.14)' : '#FFF4EC') : 'transparent' }]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="ribbon-outline" size={15} color={ACCENT} />
                    <Text style={[s.perksHead, { color: ACCENT }]}>
                      {t('VIP perks rate')} · {pkPrice}
                    </Text>
                    {pkCheaper ? <Text style={[s.perksTag]}>{t('Cheapest')}</Text> : null}
                  </View>
                  <Text style={[s.perksBody, { color: c.sub }]}>{what ? `${t('Includes')}: ${what}` : t('Perks for this hotel are listed on the WhataHotel! booking page.')}</Text>
                  {diff != null ? (
                    <Text style={[s.perksBody, { color: diff <= 0 ? '#0F7A5C' : c.sub, fontWeight: '600' }]}>
                      {diff < 0
                        ? t('{0} less than the standard rate, and the perks are included.', { 0: money(-diff) })
                        : diff === 0
                          ? t('Same price as the standard rate, with the perks included.')
                          : t('{0} more than the standard rate for the perks.', { 0: money(diff) })}
                    </Text>
                  ) : null}
                  {i === 0 ? (
                    <View style={s.perksBtn}>
                      <Text style={s.perksBtnTxt}>{t('Book with VIP perks')} ↗</Text>
                    </View>
                  ) : null}
                </Pressable>
              ) : null}
            </View>
            );
          })}
          {scout?.results.length ? <Text style={[s.note, { color: c.muted }]}>{t('Prices are in your currency at today’s exchange rate, so they’re a close guide, not exact. Tap through to see the exact amount before you book.')}</Text> : null}
          {scout?.summary ? <Text style={[s.answer, { color: c.ink }]}>{privateText(scout.summary, priceHidden)}</Text> : null}
        </View>
    </Group>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 8 : 7 },
  chipTxt: { fontSize: 15, fontWeight: '600' },
  answer: { fontSize: 16, lineHeight: 23, marginTop: 12 },
  note: { fontSize: 12, marginTop: 6 },
  rateBlock: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rateRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  perks: { marginTop: 8, borderWidth: 1, borderRadius: 14, padding: 10, gap: 4 },
  perksHead: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  perksTag: { fontSize: 12, fontWeight: '800', color: '#fff', backgroundColor: '#0F7A5C', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  perksBody: { fontSize: 14, lineHeight: 20 },
  perksBtn: { marginTop: 6, backgroundColor: ACCENT, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  perksBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  rateDate: { flex: 1, fontSize: 16 },
  ratePrice: { fontSize: 17, fontWeight: '700' },
  rateNight: { fontSize: 13, minWidth: 82, textAlign: 'right' },
});

/** Compare tab: "Why one wins" for the two hotels picked, written on the phone from both hotels' StayOdds data. */
export function AICompareVerdict({ a, b, sc }: { a: Hotel; b: Hotel; sc: { bg: string; border: string; ink: string; sub: string; muted: string; pill: string } }) {
  const { isDark } = useThemeColors();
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
      {busy ? <WaitingBlocks isDark={isDark} inBox /> : null}
      {text ? <AnswerBlocks text={text} isDark={isDark} inBox note={t('Written on your device from both hotels’ StayOdds data.')} /> : null}
    </View>
  );
}
