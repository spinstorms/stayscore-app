/**
 * Rate Scout on the hotel page: checks the live price for several weeks and lists them cheapest first (real prices from the app's rate
 * lookup; the AI only adds a one-line summary when the phone has it). It needs a bookable listing. And, for Compare, why one of two
 * hotels wins, written on the phone. Questions about one hotel are in AskHotel.tsx.
 */
import { Ionicons } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { rateScout, scoutWindows, seasonWindows, useOnDeviceAI, type ScoutWindow } from '../lib/onDeviceAI';
import { userCurrency } from '../lib/deviceCurrency';
import { cleanPerks, perksIdFor } from '../lib/perksRates';
import { PAGE, PICKED, shade, SUBJECT, TAP } from '../lib/palette';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { liveRatesBusy, TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { AnswerBlocks, PhotoPanel, WaitingBlocks } from './AskHotel';
import type { Photo } from './HotelPhotoWall';
import { type SectionColors } from './HotelSections';
import { PressableBounce, Rise } from './Motion';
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

export function AIInsightCard({ hotel, c, photo, tall }: { /** the height of the box beside it on a wide screen */ tall?: number; hotel: Hotel; c: SectionColors; photo: Photo }) {
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    setScout(null);
    try {
      const start = new Date(Date.now() + 21 * 86400000);
      const wins = range === 'season' ? seasonWindows(start, nights, 8) : scoutWindows(start, nights, 6);
      const r = await rateScout(hotel, wins, await userCurrency(), 2, { months: best.months, label: best.shortLabel });
      setScout(r);
    } catch {
      setScout({ results: [] });
    } finally {
      setBusy(false);
    }
  };

  const p = PAGE[c.isDark ? 'dark' : 'light'];
  const tap = TAP[c.isDark ? 'dark' : 'light'];
  const most = scout?.results.length ? scout.results.reduce((a, b) => (b.currency === a.currency && b.total > a.total ? b : a)) : null;
  const money = (n: number, cur: string) => privateText(`${sym(cur)}${fmtNum(Math.round(n))}`, priceHidden);
  const bestValue = range === 'season' ? scout?.results.find((x) => inBest(x.checkIn))?.checkIn : undefined;

  return (
    <View style={{ marginTop: 14 }}>
      <PhotoPanel photo={photo} minHeight={scout || busy ? undefined : tall} title={t('Rate Scout')} sub={range === 'season' ? t('Checks live prices across the next six months and marks the best months to visit ({0}).', { 0: t(best.shortLabel) }) : t('Checks live prices for the next six weeks and finds the cheapest dates.')}>
        <View style={s.line}>
          {(['weeks', 'season'] as const).map((k) => <Pill key={k} on={range === k} label={k === 'weeks' ? t('Next 6 weeks') : t('Best value this season')} onPress={() => setRange(k)} />)}
        </View>
        <View style={s.line}>
          {[3, 4, 5, 7].map((n) => <Pill key={n} on={nights === n} label={t('{0} nights', { 0: n })} onPress={() => setNights(n)} />)}
        </View>
        <PressableBounce onPress={runScout} disabled={busy} style={s.go} accessibilityRole="button">
          <Ionicons name="search" size={20} color="#FFFFFF" />
          <Text style={s.goTxt} maxFontSizeMultiplier={1.3}>{t('Find cheapest dates')}</Text>
        </PressableBounce>
      </PhotoPanel>
      {busy ? <WaitingBlocks isDark={c.isDark} /> : null}
      {scout && !scout.results.length ? <Text style={[s.none, { color: p.soft }]}>{liveRatesBusy() ? t('Live prices are busy right now. Try again later.') : t('No rooms came back for these dates. The hotel may be full then (holidays sell out first), or our live-rate partner doesn’t sell those nights. Try other nights or Best value this season.')}</Text> : null}
      {scout?.results.length ? (
        <View style={s.blocks}>
          {scout.results.map((r, i) => {
            const first = i === 0;
            const about = first ? 'guests' : bestValue === r.checkIn ? 'sun' : 'plain';
            const k = shade(about, c.isDark);
            const link = about === 'plain' ? tap : k.ink;
            const pk = r.perks;
            const diff = pk?.total != null && r.std != null ? pk.total - r.std : null;
            const what = pk ? cleanPerks(pk.rate.perks) : '';
            const saves = first && most ? most.total - r.total : 0;
            return (
              <Rise key={r.checkIn} i={i} style={[s.block, first && s.firstBlock, { backgroundColor: k.bg }]}>
                <View style={s.top}>
                  <Ionicons name={first ? 'pricetag' : inBest(r.checkIn) ? 'sunny' : 'calendar'} size={19} color={k.ink} />
                  <Text style={[s.date, { color: k.ink }]}>{t('{0} to {1}', { 0: fmtDate(r.checkIn), 1: fmtDate(r.checkOut) })}</Text>
                  {first ? <Text style={[s.tag, { color: k.ink }]}>{t('Cheapest')}</Text> : range === 'season' && inBest(r.checkIn) ? <Text style={[s.tag, { color: k.ink }]}>{bestValue === r.checkIn ? t('Best value') : t('Best months')}</Text> : null}
                </View>
                <View style={s.price}>
                  <Private><Text style={[first ? s.huge : s.big, { color: k.ink }]}>{`${sym(r.currency)}${fmtNum(Math.round(r.total))}`}</Text></Private>
                  <Text style={[s.night, { color: k.ink }]}>{money(r.perNight, r.currency)}/{t('night')}</Text>
                </View>
                {saves > 0 && most ? <Text style={[s.small, { color: k.ink, fontWeight: '700' }]}>{t('{0} less than {1}', { 0: money(saves, r.currency), 1: `${fmtDate(most.checkIn)}` })}</Text> : null}
                {pk ? (
                  <Pressable onPress={() => openExternalUrl(pk.rate.url)} accessibilityRole="link" accessibilityLabel={t('Book with VIP perks')} style={{ gap: 3 }}>
                    <Text style={[s.small, { color: link, fontWeight: '800' }]}>
                      {/* never the hotel's own currency (baht, yen...): when it can't be converted, the booking page has the price */}
                      {t('VIP perks rate')} · {pk.total != null ? money(pk.total, r.currency) : t('price on the booking page')} ↗
                    </Text>
                    <Text style={[s.small, { color: k.ink }]} numberOfLines={first ? undefined : 2}>{what ? `${t('Includes')}: ${what}` : t('Perks for this hotel are listed on the WhataHotel! booking page.')}</Text>
                    {diff != null ? (
                      <Text style={[s.small, { color: k.ink, fontWeight: '600' }]}>
                        {diff < 0
                          ? t('{0} less than the standard rate, and the perks are included.', { 0: money(-diff, r.currency) })
                          : diff === 0
                            ? t('Same price as the standard rate, with the perks included.')
                            : t('{0} more than the standard rate for the perks.', { 0: money(diff, r.currency) })}
                      </Text>
                    ) : null}
                    {first ? <View style={s.book}><Text style={s.bookTxt}>{t('Book with VIP perks')} ↗</Text></View> : null}
                  </Pressable>
                ) : null}
              </Rise>
            );
          })}
        </View>
      ) : null}
      {scout?.summary ? <Text style={[s.none, { color: p.ink }]}>{privateText(scout.summary, priceHidden)}</Text> : null}
      {scout?.results.length ? <Text style={[s.note, { color: p.soft }]}>{t('Prices are in your currency at today’s exchange rate, so they’re a close guide, not exact. Tap through to see the exact amount before you book.')}{hasPerks ? ` ${t('It checks the VIP perks rate (breakfast, credit, upgrades) as well as the standard rate, and shows whichever is cheaper.')}` : ''}</Text> : null}
    </View>
  );
}

/** a choice on the photo: white, our pale orange with an edge once picked, so only the main button is full orange */
function Pill({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <PressableBounce wrapStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} style={[s.pill, on && { backgroundColor: PICKED.light.bg, borderColor: PICKED.light.edge }]} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={s.pillTxt} numberOfLines={2} maxFontSizeMultiplier={1.25}>{label}</Text>
    </PressableBounce>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 8 : 7 },
  chipTxt: { fontSize: 15, fontWeight: '600' },
  line: { flexDirection: 'row', gap: 8 },
  pill: { flexGrow: 1, minHeight: 46, borderWidth: 2.5, borderColor: '#FFFFFF', borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 5 },
  pillTxt: { fontSize: 16, fontWeight: '700', color: '#0F2B33', textAlign: 'center' },
  go: { minHeight: 54, borderRadius: 27, backgroundColor: SUBJECT.ours.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  goTxt: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  blocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  block: { flexGrow: 1, flexShrink: 1, flexBasis: 230, borderRadius: 22, padding: 16, gap: 6 },
  firstBlock: { flexBasis: '100%' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { flex: 1, fontSize: 18, lineHeight: 23, fontWeight: '800' },
  tag: { fontSize: 14, fontWeight: '800' },
  price: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 },
  huge: { fontSize: 44, lineHeight: 50, fontWeight: '900', letterSpacing: -1 },
  big: { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  night: { fontSize: 15, fontWeight: '600' },
  small: { fontSize: 15, lineHeight: 20 },
  book: { marginTop: 8, borderRadius: 24, minHeight: 48, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  bookTxt: { color: ACCENT, fontSize: 17, fontWeight: '800' },
  none: { fontSize: 17, lineHeight: 24, fontWeight: '600', marginTop: 14, marginHorizontal: 4 },
  note: { fontSize: 13, lineHeight: 18, marginTop: 10, marginHorizontal: 4 },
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
