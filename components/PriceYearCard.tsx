/**
 * "A year of prices" on the hotel page (mock-ups 1 and 2, approved by Oliver 25 Dec 2026): what this hotel usually costs,
 * week by week, why the dear weeks are dear, and how the chosen dates compare. Typical prices from a weekly file, so no
 * live lookup is spent here; the live price for the dates stays in the box above.
 */
import { Ionicons } from '../lib/SystemIcon';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { dayMonth, dayName, dayNumber, monthLetter, todayIso, useGuideMoney, useHotelYear, usePriceYearFile, weekSpan, monthsLabel, num1 } from '../lib/priceYear';
import { bandColors } from '../lib/priceYearColors';
import { addDays, afterPeak, band, eventsFor, extremes, hotelYear, peaks, placeOf, startDays, stayPrice } from '../lib/priceYearMath';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import type { SectionColors } from './HotelSections';
import { PriceBars, PriceKey } from './PriceBars';

type Dates = { checkin: string; checkout: string } | null;

/** `chart` sits at the top of Prices, `dates` (how good the chosen dates are) under the box where they are chosen */
export function PriceYearCard({ part, hotel, c: base, dates, onPickDates }: { part: 'chart' | 'dates'; hotel: Hotel; c: SectionColors; dates: Dates; onPickDates: (checkin: string, checkout: string) => void }) {
  // white in the light theme, so the sand bars show
  const c = useMemo(() => (base.isDark ? base : { ...base, card: '#FFFFFF' }), [base]);
  const y = useHotelYear(hotel.id);
  const money = useGuideMoney();
  const { fontScale } = useWindowDimensions();
  const [at, setAt] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const tone = bandColors(c.isDark);
  const named = useMemo(() => {
    if (!y) return [];
    const y0 = Number(y.weeks[0].from.slice(0, 4));
    return peaks(y, eventsFor(hotel, [y0 - 1, y0, y0 + 1]));
  }, [y, hotel]);
  if (!y || !money) return null;

  if (part === 'dates') {
    return (
      <View style={{ gap: 12, marginTop: 12 }}>
        <YourDates hotel={hotel} c={c} dates={dates} money={money} onPickDates={onPickDates} />
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, paddingHorizontal: 4 }}>
          {t('Typical prices a night for two, checked every week. For the price today, pick your dates above.')}
        </Text>
      </View>
    );
  }

  const today = todayIso();
  const { low, high } = extremes(y, today);
  const times = high.gbp / low.gbp;
  const top = named.length ? named.reduce((a, b) => (b.gbp > a.gbp ? b : a)) : null;
  const best = getBestMonths(hotel);
  const highMonth = Number(addDays(high.from, 3).slice(5, 7));
  const inBest = best.months.length < 12 && best.months.includes(highMonth);
  const dearIsNamed = top && y.weeks[top.week].from === high.from;
  const after = afterPeak(y, today);
  const n = y.weeks.length;
  const pick = at != null ? y.weeks[at] : null;
  const chartH = w >= 620 ? 170 : 128;
  // month letters sit under the middle of their own weeks
  const months: { m: number; at: number }[] = [];
  y.weeks.forEach((wk, i) => {
    const m = Number(addDays(wk.from, 3).slice(5, 7)) - 1;
    if (!months.length || months[months.length - 1].m !== m) months.push({ m, at: i });
  });
  const mids = months.map((x, i) => ({ m: x.m, at: (x.at + (months[i + 1]?.at ?? n)) / 2, wide: (months[i + 1]?.at ?? n) - x.at })).filter((x) => x.wide >= 2);
  const fs = Math.min(1.3, fontScale);
  // names over the peaks: each gets its own room, pushed aside (never on top of each other) when two peaks are close;
  // when they can't all fit, the dearest ones stay
  const short = (name: string) => t(name === 'Christmas and New Year' ? 'Christmas' : name);
  const longest = Math.max(0, ...named.flatMap((p) => short(p.name).split(/\s+/)).map((x) => x.length));
  const labelW = Math.min(150 * fs, Math.max(78 * fs, longest * 8.6 * fs, (w * 12) / n));
  const room = Math.max(1, Math.floor((w + 6) / (labelW + 6)));
  const labels = [...named].sort((p, q) => q.gbp - p.gbp).slice(0, room).sort((p, q) => p.week - q.week).map((p) => {
    const x = ((p.week + 0.5) / n) * w;
    return { name: short(p.name), x, left: Math.max(0, Math.min(w - labelW, x - labelW / 2)) };
  });
  for (let i = 1; i < labels.length; i++) labels[i].left = Math.max(labels[i].left, labels[i - 1].left + labelW + 6);
  for (let i = labels.length - 1; i >= 0; i--) labels[i].left = Math.min(labels[i].left, i === labels.length - 1 ? w - labelW : labels[i + 1].left - labelW - 6);
  const showLabels = w > 0 && named.length > 0;
  const card = [st.card, { backgroundColor: c.card, borderColor: c.border }];
  const goWeek = (from: string) => {
    lightImpact();
    const a = from > today ? from : addDays(today, 1);
    onPickDates(a, addDays(a, 2));
  };

  return (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={card}>
        <Text style={[st.h, { color: c.ink }]} accessibilityRole="header">{t('A year of prices')}</Text>
        <Text style={[st.sub, { color: c.sub }]}>
          {t('Usually about {0} a night.', { 0: money(y.usual) })}{' '}
          {times >= 1.3 ? t('The dearest week costs {0} times the cheapest.', { 0: num1(times) }) : t('It stays close to that all year.')}
        </Text>
        <View style={{ marginTop: showLabels ? 46 * fs : 16 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {showLabels
            ? labels.map((p) => {
                const off = p.x - (p.left + labelW / 2);
                return (
                  <View key={p.name} style={{ position: 'absolute', height: 36 * fs, top: -40 * fs, justifyContent: 'flex-end', width: labelW, left: p.left }}>
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ textAlign: off < -8 ? 'left' : off > 8 ? 'right' : 'center', fontSize: 13.5, lineHeight: 17, fontWeight: '700', color: c.ink }}>
                      {p.name}
                    </Text>
                  </View>
                );
              })
            : null}
          <Pressable
            accessibilityRole="image"
            accessibilityLabel={`${t('A year of prices')}. ${t('Cheapest week')}: ${weekSpan(low.from, addDays(low.from, 6))}, ${money(low.gbp)}. ${t('Dearest week')}: ${weekSpan(high.from, addDays(high.from, 6))}, ${money(high.gbp)}.`}
            onPress={(e) => {
              const i = Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / Math.max(1, w)) * n)));
              selectionTick();
              setAt(i === at ? null : i);
            }}
          >
            <View pointerEvents="none">
              <PriceBars values={y.weeks.map((x) => x.gbp)} usual={y.usual} height={chartH} gap={w >= 620 ? 4 : 2} radius={w >= 620 ? 3 : 2} isDark={c.isDark} on={at} line />
            </View>
          </Pressable>
          <View style={{ height: 20 * fs, marginTop: 5 }}>
            {w > 0 ? mids.map((x) => (
              <Text key={`${x.m}-${x.at}`} style={{ position: 'absolute', width: 26, left: (x.at / n) * w - 13, textAlign: 'center', fontSize: 13, color: c.muted }} maxFontSizeMultiplier={1.3}>{monthLetter(x.m)}</Text>
            )) : null}
          </View>
        </View>
        {pick ? (
          <View style={[st.pick, { backgroundColor: c.isDark ? '#2B2521' : '#FAF6F0' }]}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }}>{weekSpan(pick.from, addDays(pick.from, 6))}</Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: pick.gbp ? tone.text[band(pick.gbp, y.usual)] : c.muted }}>
              {pick.gbp ? t('about {0} a night', { 0: money(pick.gbp) }) : t('No price found')}
            </Text>
          </View>
        ) : null}
        <View style={{ marginTop: 10 }}><PriceKey isDark={c.isDark} color={c.sub} /></View>
        {y.weeks.some((k) => k.gbp == null) ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 8 }}>{t('A gap means no price was found.')}</Text> : null}
      </View>

      {times >= 1.15 ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {([[t('Cheapest week'), low, 'low'], [t('Dearest week'), high, 'high']] as const).map(([l, wk, b]) => (
            <Pressable key={b} style={({ pressed }) => [...card, { flex: 1, paddingVertical: 14, paddingHorizontal: 16 }, pressed && { opacity: 0.7 }]} onPress={() => goWeek(wk.from)} accessibilityRole="button" accessibilityHint={t('See live prices for these dates')}>
              <Text style={[st.sub, { color: c.sub, marginTop: 0 }]}>{l}</Text>
              <Text style={{ fontSize: 25, fontWeight: '800', color: tone.text[b], marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit>{money(wk.gbp)}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: c.ink }}>{weekSpan(wk.from, addDays(wk.from, 6))}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {times >= 1.3 && (dearIsNamed || inBest) ? (
        <View style={card}>
          <Text style={[st.h2, { color: c.ink }]}>{t('Why it is dear then')}</Text>
          <Text style={[st.sub, { color: c.sub }]}>
            {dearIsNamed ? `${t(top.name)}. ` : `${t('These are the best months to go: {0}.', { 0: monthsLabel(best.shortLabel) })} `}
            {after && after.saves >= y.usual * 0.1
              ? after.weeks === 1
                ? t('Go a week later and save about {0} a night.', { 0: money(after.saves) })
                : t('Go {0} weeks later and save about {1} a night.', { 0: after.weeks, 1: money(after.saves) })
              : t('Book early for those dates.')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function YourDates({ hotel, c, dates, money, onPickDates }: { hotel: Hotel; c: SectionColors; dates: Dates; money: (n: number) => string; onPickDates: (a: string, b: string) => void }) {
  const y = useHotelYear(hotel.id);
  const { file } = usePriceYearFile();
  const { hotels } = useStayOdds();
  const { fontScale } = useWindowDimensions();
  const tone = bandColors(c.isDark);
  const stay = y && dates ? stayPrice(y, dates.checkin, dates.checkout) : null;
  const a = dates?.checkin;
  const b = dates?.checkout;
  // hotels in the same place that usually cost about the same (two thirds to one and a half times as much)
  const rivals = useMemo(() => {
    if (!y || !a || !b || stay == null) return [];
    const here = placeOf(hotel);
    if (!here) return [];
    return hotels
      .filter((h) => h.id !== hotel.id && h.country === hotel.country && placeOf(h) === here)
      .flatMap((h) => {
        const o = hotelYear(file, h.id, todayIso());
        if (!o || o.usual < y.usual / 1.5 || o.usual > y.usual * 1.5) return [];
        const p = stayPrice(o, a, b);
        return p ? [p] : [];
      });
  }, [y, a, b, stay, hotels, hotel, file]);
  if (!y || !dates || stay == null) return null;

  const days = startDays(y, dates.checkin, dates.checkout, todayIso());
  const priced = days.flatMap((d) => (d.gbp ? [{ ...d, gbp: d.gbp }] : []));
  const cheapest = priced.length ? priced.reduce((x, d) => (d.gbp < x.gbp ? d : x)) : null;
  const pct = Math.round((stay / y.usual - 1) * 100);
  const verdict = pct <= -5 ? 'low' : pct > 12 ? 'high' : 'usual';
  const beats = rivals.filter((r) => r > stay).length;
  const saves = cheapest ? stay - cheapest.gbp : 0;
  const isCheapest = !cheapest || saves < y.usual * 0.02;
  const box = verdict === 'low' ? (c.isDark ? ['#12332D', '#23564C'] : ['#EAF5F2', '#BFE0D8']) : verdict === 'high' ? (c.isDark ? ['#3A2116', '#6A3A22'] : ['#FFF1EA', '#FFD4C2']) : [c.card, c.border];
  const row = (good: boolean, head: string, sub: string, first?: boolean) => (
    <View style={{ flexDirection: 'row', gap: 11, alignItems: 'center', paddingVertical: 8, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: box[1] }}>
      <Ionicons name={good ? 'checkmark-circle' : 'remove-circle-outline'} size={25} color={good ? tone.bar.low : c.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: c.ink }}>{head}</Text>
        <Text style={{ fontSize: 14, color: c.sub, marginTop: 1 }}>{sub}</Text>
      </View>
    </View>
  );
  return (
    <>
      <View style={[st.card, { backgroundColor: box[0], borderColor: box[1], paddingBottom: 8 }]}>
        <Text style={[st.sub, { color: c.sub, marginTop: 0 }]}>{t('Your dates')}: {weekSpan(dates.checkin, dates.checkout)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 2, marginBottom: 6 }}>
          <Text style={{ flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: verdict === 'usual' ? c.ink : tone.text[verdict] }}>
            {verdict === 'low' ? t('Good dates for this hotel') : verdict === 'high' ? t('A dear time to go') : t('About the usual price')}
          </Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 23, fontWeight: '800', color: c.ink }}>{money(stay)}</Text>
            <Text style={{ fontSize: 13, color: c.sub }}>{t('typical night')}</Text>
          </View>
        </View>
        {row(
          verdict !== 'high',
          Math.abs(pct) < 3 ? t('Right at its usual price') : pct < 0 ? t('{0}% below its usual price', { 0: -pct }) : t('{0}% above its usual price', { 0: pct }),
          t('Usually about {0} a night.', { 0: money(y.usual) }),
          true
        )}
        {priced.length >= 4
          ? row(
              isCheapest,
              isCheapest ? t('Cheapest start day around then') : t('Start {0} to pay less', { 0: `${dayName(cheapest!.checkin)} ${dayMonth(cheapest!.checkin)}` }),
              isCheapest ? t('No day within three days is cheaper') : t('About {0} a night less', { 0: money(saves) })
            )
          : null}
        {rivals.length >= 4
          ? row(beats * 2 >= rivals.length, beats * 2 >= rivals.length ? t('Good value for {0}', { 0: placeOf(hotel) }) : t('Dear for {0} on these dates', { 0: placeOf(hotel) }), t('Cheaper than {0} of {1} similar hotels', { 0: beats, 1: rivals.length }))
          : null}
      </View>
      {priced.length >= 4 ? (
        <View style={[st.card, { backgroundColor: c.card, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 13 }]}>
          <Text style={[st.h2, { color: c.ink, paddingHorizontal: 8, marginBottom: 8 }]}>{t('Move your start day')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: fontScale > 1.3 ? 'wrap' : 'nowrap' }}>
            {days.map((d) => {
              const on = d.checkin === dates.checkin;
              const least = cheapest?.checkin === d.checkin;
              const ink = on ? '#FFFFFF' : c.ink;
              return (
                <Pressable
                  key={d.checkin}
                  disabled={!d.gbp || on}
                  onPress={() => {
                    lightImpact();
                    onPickDates(d.checkin, d.checkout);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${dayName(d.checkin)} ${dayMonth(d.checkin)}, ${d.gbp ? money(d.gbp) : t('No price found')}`}
                  style={({ pressed }) => [{ flex: 1, minWidth: 44, minHeight: 66, alignItems: 'center', borderRadius: 13, paddingVertical: 8 }, on && { backgroundColor: '#0B7A7A' }, pressed && { opacity: 0.6 }]}
                >
                  <Text style={{ fontSize: 13, color: on ? '#FFFFFF' : c.sub }}>{dayName(d.checkin)}</Text>
                  <Text style={{ fontSize: 18, fontWeight: '700', color: ink }}>{dayNumber(d.checkin)}</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', marginTop: 2, color: on ? '#FFFFFF' : least ? tone.text.low : c.sub }} numberOfLines={1} adjustsFontSizeToFit>{d.gbp ? money(d.gbp) : ' '}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 },
  h: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  h2: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 15, lineHeight: 21, marginTop: 3 },
  pick: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, marginTop: 6 },
});
