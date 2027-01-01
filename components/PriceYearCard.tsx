/**
 * "A year of prices" on the hotel page (mock-ups 1 and 2, approved by Oliver 25 Dec 2026): what this hotel usually costs,
 * week by week, why the dear weeks are dear, and how the chosen dates compare. Typical prices from a weekly file, so no
 * live lookup is spent here; the live price for the dates stays in the box above.
 */
import { shade } from '../lib/palette';
import { PriceMonths } from './PriceMonths';
import { Ionicons } from '../lib/SystemIcon';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { dayMonth, dayName, dayNumber, monthLetter, todayIso, useGuideMoney, useHotelYear, usePriceYearFile, weekSpan, monthsLabel, num1 } from '../lib/priceYear';
import { bandColors } from '../lib/priceYearColors';
import { addDays, afterPeak, band, busyName, busyThen, chartNames, eventIn, eventsFor, extremes, holidayWeeks, hotelYear, nextPriced, peaks, perksYear, placeOf, startDays, stayPrice, SHORT_YEAR } from '../lib/priceYearMath';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import type { SectionColors } from './HotelSections';
import { PriceBars, PriceKey, VipMonths } from './PriceBars';

type Dates = { checkin: string; checkout: string } | null;

/** `chart` sits at the top of Prices, `dates` (how good the chosen dates are) under the box where they are chosen */
export function PriceYearCard({ part, hotel, c: base, dates, onPickDates, beside }: { part: 'chart' | 'dates'; /** next to the box the dates are picked in, not under it */ beside?: boolean; hotel: Hotel; c: SectionColors; dates: Dates; onPickDates: (checkin: string, checkout: string) => void }) {
  // white in the light theme, so the sand bars show
  const c = useMemo(() => (base.isDark ? base : { ...base, card: '#FFFFFF' }), [base]);
  const any = useHotelYear(hotel.id, 1);
  // enough weeks for a chart; fewer show as months (PriceMonths)
  const y = any && any.weeks.filter((x) => x.gbp != null).length >= SHORT_YEAR ? any : null;
  const money = useGuideMoney();
  const { fontScale } = useWindowDimensions();
  const [at, setAt] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const tone = bandColors(c.isDark);
  const events = useMemo(() => {
    if (!y) return [];
    const y0 = Number(y.weeks[0].from.slice(0, 4));
    return eventsFor(hotel, [y0 - 1, y0, y0 + 1]);
  }, [y, hotel]);
  const named = useMemo(() => (y ? peaks(y, events) : []), [y, events]);
  const hols = useMemo(() => (y ? holidayWeeks(y, hotel, todayIso()) : []), [y, hotel]);
  const { file } = usePriceYearFile();
  const perks = useMemo(() => perksYear(file, hotel.id, todayIso()), [file, hotel.id]);
  const names = useMemo(() => chartNames(named, hols), [named, hols]);
  if (!y && any && money && part === 'chart') return <PriceMonths year={any} today={todayIso()} c={c} money={money} onPickDates={onPickDates} />;
  if (!y || !money) return null;

  if (part === 'dates') {
    return (
      <View style={{ gap: 12, marginTop: 12 }}>
        <YourDates hotel={hotel} c={c} dates={dates} money={money} onPickDates={onPickDates} />
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, paddingHorizontal: 4 }}>
          {t(beside ? 'Typical prices a night for two, checked every week.' : 'Typical prices a night for two, checked every week. For the price today, pick your dates above.')}
        </Text>
      </View>
    );
  }

  const today = todayIso();
  const heading = y.months ? t('Prices for {0} months', { 0: y.months }) : t('A year of prices');
  const { low, high } = extremes(y, today);
  const times = high.gbp / low.gbp;
  const best = getBestMonths(hotel);
  const highMonth = Number(addDays(high.from, 3).slice(5, 7));
  const inBest = best.months.length < 12 && best.months.includes(highMonth);
  const dearEvent = band(high.gbp, y.usual) === 'high' ? eventIn(high, events) : undefined;
  const after = afterPeak(y, today);
  const n = y.weeks.length;
  const pick = at != null ? y.weeks[at] : null;
  const wins = perks?.filter((m) => m.win === 'perks') ?? [];
  const pickVip = pick ? wins.find((m) => m.date.slice(0, 7) === addDays(pick.from, 3).slice(0, 7)) : undefined;
  // room for cards side by side (open folding phones, tablets)
  const roomy = w >= 560;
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
  // when they can't all fit, the first ones (what makes weeks dear) stay
  // once Christmas has gone, the same dear weeks are New Year's (Oliver, 28 Dec 2026)
  const md = todayIso().slice(5);
  const newYear = md > '12-26' || md < '01-06';
  const short = (name: string) => t(name === 'Christmas and New Year' ? (newYear ? 'New Year' : 'Christmas') : name);
  // about how wide a name is drawn (Chinese, Japanese and Korean letters are wider); longer names take two lines
  const wide = (x: string) => [...x].reduce((a, ch) => a + (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 14.5 : 8.6), 0) * fs + 8;
  const widthOf = (x: string) => Math.min(w, 170 * fs, wide(x) <= 108 * fs ? wide(x) : Math.max(wide(x) * 0.62, ...x.split(/\s+/).map(wide)));
  const labels: { name: string; x: number; bar: number; left: number; wide: number }[] = [];
  let used = 0;
  for (const p of names) {
    const name = short(p.name);
    const lw = widthOf(name);
    if (used + lw > w) continue;
    used += lw + 8;
    const x = ((p.week + 0.5) / n) * w;
    labels.push({ name, x, wide: lw, bar: (p.gbp / Math.max(y.usual, ...y.weeks.map((k) => k.gbp ?? 0))) * chartH, left: Math.max(0, Math.min(w - lw, x - lw / 2)) });
  }
  labels.sort((p, q) => p.x - q.x);
  for (let i = 1; i < labels.length; i++) labels[i].left = Math.max(labels[i].left, labels[i - 1].left + labels[i - 1].wide + 8);
  for (let i = labels.length - 1; i >= 0; i--) labels[i].left = Math.min(labels[i].left, (i === labels.length - 1 ? w : labels[i + 1].left - 8) - labels[i].wide);
  const showLabels = w > 0 && names.length > 0;
  const card = [st.card, { backgroundColor: c.card, borderColor: c.border }];
  const goWeek = (from: string) => {
    lightImpact();
    const a = from > today ? from : addDays(today, 1);
    onPickDates(a, addDays(a, 2));
  };

  const extremesRow =
    times >= 1.15 ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {([[t('Cheapest week'), low, 'low'], [t('Most expensive week'), high, 'high']] as const).map(([l, wk, b]) => {
            // green for the good news, amber for the expensive week, as everywhere (lib/palette.ts)
            const k = shade(b === 'low' ? 'guests' : 'care', c.isDark);
            return (
            <Pressable key={b} style={({ pressed }) => [...card, { flex: 1, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 0, backgroundColor: k.bg }, pressed && { opacity: 0.7 }]} onPress={() => goWeek(wk.from)} accessibilityRole="button" accessibilityHint={t('See live prices for these dates')}>
              {/* one line, so the two prices stay level on the folded Duo */}
              <Text style={[st.sub, { color: k.ink, marginTop: 0 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{l}</Text>
              <Text style={{ fontSize: 27, fontWeight: '800', color: k.ink, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit>{money(wk.gbp)}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: k.ink }}>{weekSpan(wk.from, addDays(wk.from, 6))}</Text>
            </Pressable>
            );
          })}
        </View>
      ) : null;
  const why =
    times >= 1.3 && (dearEvent || inBest) ? (
        <View style={card}>
          <Text style={[st.h2, { color: c.ink }]}>{t('Why it costs more then')}</Text>
          <Text style={[st.sub, { color: c.sub }]}>
            {dearEvent ? `${t(dearEvent.name)}. ` : `${t('These are the best months to go: {0}.', { 0: monthsLabel(best.shortLabel) })} `}
            {after && after.saves >= y.usual * 0.1
              ? after.weeks === 1
                ? t('Go a week later and save about {0} a night.', { 0: money(after.saves) })
                : t('Go {0} weeks later and save about {1} a night.', { 0: after.weeks, 1: money(after.saves) })
              : t('Book early for those dates.')}
          </Text>
        </View>
      ) : null;
  const holidays =
    hols.length ? (
        <View style={card}>
          <Text style={[st.h2, { color: c.ink }]} accessibilityRole="header">{t('Holidays and events here')}</Text>
          {hols.slice(0, 6).map((h, i) => {
            const when = h.from === h.to ? dayMonth(h.from) : weekSpan(h.from, h.to);
            return (
              <Pressable
                key={`${h.name}-${h.from}`}
                onPress={() => goWeek(h.from)}
                accessibilityRole="button"
                accessibilityHint={t('See live prices for these dates')}
                style={({ pressed }) => [{ minHeight: 52, paddingVertical: 8 }, fontScale > 1.3 ? { gap: 2 } : { flexDirection: 'row', alignItems: 'center', gap: 12 }, i ? { borderTopWidth: 1, borderTopColor: c.border } : { marginTop: 4 }, pressed && { opacity: 0.6 }]}
              >
                <View style={fontScale > 1.3 ? null : { flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: c.ink }}>{t(h.name)}</Text>
                  <Text style={{ fontSize: 14.5, lineHeight: 20, color: c.sub }}>{h.about ? t('around {0}', { 0: when }) : when}</Text>
                </View>
                <Text style={{ flexShrink: 1, textAlign: fontScale > 1.3 ? 'left' : 'right', fontSize: 15, fontWeight: h.gbp ? '700' : '400', color: h.gbp ? tone.text[band(h.gbp, y.usual)] : c.muted }}>{h.gbp ? t('about {0} a night', { 0: money(h.gbp) }) : t('No price found')}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null;

  return (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={card}>
        <Text style={[st.h, { color: c.ink }]} accessibilityRole="header">{heading}</Text>
        <Text style={[st.sub, { color: c.sub }]}>
          {t('Usually about {0} a night.', { 0: money(y.usual) })}{' '}
          {times >= 1.3 ? t('The most expensive week costs {0} times the cheapest.', { 0: num1(times) }) : y.months ? '' : t('It stays close to that all year.')}
        </Text>
        <View style={{ marginTop: showLabels ? 46 * fs : 16 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {showLabels
            ? labels.map((p) => {
                const off = p.x - (p.left + p.wide / 2);
                return (
                  <View key={p.name} style={{ position: 'absolute', height: 36 * fs, top: -40 * fs, justifyContent: 'flex-end', width: p.wide, left: p.left }}>
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ textAlign: off < -8 ? 'left' : off > 8 ? 'right' : 'center', fontSize: 13.5, lineHeight: 17, fontWeight: '700', color: c.ink }}>
                      {p.name}
                    </Text>
                  </View>
                );
              })
            : null}
          {/* a name over a low bar gets a fine line down to it, so it is clear which week is meant */}
          {showLabels
            ? labels.map((p) => {
                // a name that had to move aside keeps its line, which bends across to meet it
                const to = p.x < p.left ? p.left + 10 : p.x > p.left + p.wide ? p.left + p.wide - 10 : p.x;
                const low = chartH - p.bar > 14;
                const line = { position: 'absolute' as const, backgroundColor: c.muted, opacity: 0.55 };
                return (
                  <React.Fragment key={`${p.name}-${p.x}`}>
                    {low ? <View pointerEvents="none" style={[line, { left: p.x - 0.5, top: 0, width: 1, height: chartH - p.bar - 4 }]} /> : null}
                    {low && to !== p.x ? <View pointerEvents="none" style={[line, { left: Math.min(p.x, to) - 0.5, top: 0, width: Math.abs(to - p.x), height: 1 }]} /> : null}
                  </React.Fragment>
                );
              })
            : null}
          <Pressable
            accessibilityRole="image"
            accessibilityLabel={`${heading}. ${t('Cheapest week')}: ${weekSpan(low.from, addDays(low.from, 6))}, ${money(low.gbp)}. ${t('Most expensive week')}: ${weekSpan(high.from, addDays(high.from, 6))}, ${money(high.gbp)}.`}
            onPress={(e) => {
              const i = Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / Math.max(1, w)) * n)));
              selectionTick();
              setAt(i === at ? null : i);
            }}
          >
            <View pointerEvents="none">
              <PriceBars values={y.weeks.map((x) => x.gbp)} usual={y.usual} height={chartH} gap={w >= 620 ? 4 : 2} radius={w >= 620 ? 3 : 2} isDark={c.isDark} on={at} line />
              <VipMonths weeks={y.weeks} perks={perks} isDark={c.isDark} gap={w >= 620 ? 4 : 2} />
            </View>
          </Pressable>
          <View style={{ height: 20 * fs, marginTop: 5 }}>
            {w > 0 ? mids.map((x) => (
              <Text key={`${x.m}-${x.at}`} style={{ position: 'absolute', width: 26, left: (x.at / n) * w - 13, textAlign: 'center', fontSize: 13, color: c.muted }} maxFontSizeMultiplier={1.3}>{monthLetter(x.m)}</Text>
            )) : null}
          </View>
        </View>
        {pick ? (
          <View style={[st.pick, { backgroundColor: c.isDark ? '#2B2521' : '#F7F0E3' }]}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }}>{weekSpan(pick.from, addDays(pick.from, 6))}</Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: pick.gbp ? tone.text[band(pick.gbp, y.usual)] : c.muted }}>
              {pick.gbp ? t('about {0} a night', { 0: money(pick.gbp) }) : t('No price found')}
            </Text>
            {pickVip ? <Text style={{ width: '100%', fontSize: 14, color: c.sub, marginTop: 2 }}>{t('VIP perks rate')}: {t('{0} less', { 0: money(-pickVip.diff) })}</Text> : null}
          </View>
        ) : null}
        <View style={{ marginTop: 10 }}><PriceKey isDark={c.isDark} color={c.sub} vip={wins.length > 0} /></View>
        {perks && wins.length ? (
          <Text style={{ fontSize: 15, lineHeight: 21, fontWeight: '700', color: c.ink, marginTop: 8 }}>{t('The VIP perks rate was cheaper in {0} of {1} months.', { 0: wins.length, 1: perks.length })}</Text>
        ) : null}
        {y.months || y.weeks.some((k) => k.gbp == null) ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 8 }}>{t(y.months ? 'We look for the other months every day.' : 'A gap means no price was found.')}</Text> : null}
      </View>

      {roomy && (extremesRow || why) && holidays ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
            {extremesRow}
            {why}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>{holidays}</View>
        </View>
      ) : (
        <>
          {extremesRow}
          {why}
          {holidays}
        </>
      )}
    </View>
  );
}

function YourDates({ hotel, c, dates, money, onPickDates }: { hotel: Hotel; c: SectionColors; dates: Dates; money: (n: number) => string; onPickDates: (a: string, b: string) => void }) {
  const y = useHotelYear(hotel.id, SHORT_YEAR);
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
  if (!y || !dates) return null;
  if (stay == null) {
    // nobody had a price for those weeks: say so, whether they are busy dates, and the nearest weeks we do know
    const busy = busyThen(hotel, dates.checkin, dates.checkout);
    const low = extremes(y, todayIso()).low;
    const next = nextPriced(y, dates.checkin);
    const weeks = [...(next && next.from !== low.from ? [{ l: t('Next week with a price'), w: next }] : []), { l: t('Cheapest week'), w: low }];
    return (
      <View style={[st.card, { backgroundColor: busy ? (c.isDark ? '#3A2116' : '#FFF1EA') : c.card, borderColor: busy ? (c.isDark ? '#6A3A22' : '#FFD4C2') : c.border }]}>
        <Text style={[st.sub, { color: c.sub, marginTop: 0 }]}>{t('Your dates')}: {weekSpan(dates.checkin, dates.checkout)}</Text>
        <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: busy ? tone.text.high : c.ink, marginTop: 2 }}>
          {busy ? t('Busy then: {0}', { 0: t(busyName(busy.name)) }) : t('No usual price for these dates')}
        </Text>
        <Text style={[st.sub, { color: c.sub, marginBottom: 6 }]}>{t('We have no typical price for these dates, so check the live one.')}</Text>
        {weeks.map(({ l, w }) => (
          <Pressable
            key={l}
            onPress={() => {
              lightImpact();
              onPickDates(w.from, addDays(w.from, 2));
            }}
            accessibilityRole="button"
            accessibilityHint={t('See live prices for these dates')}
            style={({ pressed }) => [{ minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: busy ? (c.isDark ? '#6A3A22' : '#FFD4C2') : c.border }, pressed && { opacity: 0.7 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, color: c.sub }}>{l}</Text>
              <Text style={{ fontSize: 16, fontWeight: '600', color: c.ink }}>{weekSpan(w.from, addDays(w.from, 6))}</Text>
            </View>
            <Text style={{ fontSize: 18, fontWeight: '800', color: tone.text[band(w.gbp, y.usual)] }}>{money(w.gbp)}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  const days = startDays(y, dates.checkin, dates.checkout, todayIso());
  const priced = days.flatMap((d) => (d.gbp ? [{ ...d, gbp: d.gbp }] : []));
  const cheapest = priced.length ? priced.reduce((x, d) => (d.gbp < x.gbp ? d : x)) : null;
  const pct = Math.round((stay / y.usual - 1) * 100);
  const verdict = pct <= -5 ? 'low' : pct > 12 ? 'high' : 'usual';
  const beats = rivals.filter((r) => r > stay).length;
  const saves = cheapest ? stay - cheapest.gbp : 0;
  const isCheapest = !cheapest || saves < y.usual * 0.02;
  // good dates in green, expensive ones in amber, usual ones plain (lib/palette.ts)
  const told = verdict === 'usual' ? null : shade(verdict === 'low' ? 'guests' : 'care', c.isDark);
  const box = told ? [told.bg, `${told.ink}33`] : [c.card, c.border];
  const ink = told?.ink ?? c.ink;
  const soft = told?.ink ?? c.sub;
  const row = (good: boolean, head: string, sub: string, first?: boolean) => (
    <View style={{ flexDirection: 'row', gap: 11, alignItems: 'center', paddingVertical: 8, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: box[1] }}>
      <Ionicons name={good ? 'checkmark-circle' : 'remove-circle-outline'} size={25} color={told ? ink : good ? tone.bar.low : c.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: ink }}>{head}</Text>
        <Text style={{ fontSize: 14, color: soft, marginTop: 1 }}>{sub}</Text>
      </View>
    </View>
  );
  return (
    <>
      <View style={[st.card, { backgroundColor: box[0], borderColor: box[1], paddingBottom: 8 }]}>
        <Text style={[st.sub, { color: soft, marginTop: 0 }]}>{t('Your dates')}: {weekSpan(dates.checkin, dates.checkout)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 2, marginBottom: 6 }}>
          <Text style={{ flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: ink }}>
            {verdict === 'low' ? t('Good dates for this hotel') : verdict === 'high' ? t('An expensive time to go') : t('About the usual price')}
          </Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 23, fontWeight: '800', color: ink }}>{money(stay)}</Text>
            <Text style={{ fontSize: 13, color: soft }}>{t('typical night')}</Text>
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
          ? row(beats * 2 >= rivals.length, beats * 2 >= rivals.length ? t('Good value for {0}', { 0: placeOf(hotel) }) : t('Expensive for {0} on these dates', { 0: placeOf(hotel) }), t('Cheaper than {0} of {1} similar hotels', { 0: beats, 1: rivals.length }))
          : null}
      </View>
      {priced.length >= 4 ? (
        <View style={[st.card, { backgroundColor: c.card, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 13 }]}>
          <Text style={[st.h2, { color: c.ink, paddingHorizontal: 8, marginBottom: 8 }]}>{t('Move your start day')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: fontScale > 1.3 ? 'wrap' : 'nowrap' }}>
            {days.map((d) => {
              const on = d.checkin === dates.checkin;
              const least = cheapest?.checkin === d.checkin;
              const dayInk = on ? '#FFFFFF' : c.ink;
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
                  style={({ pressed }) => [{ flex: 1, minWidth: 44, minHeight: 66, alignItems: 'center', borderRadius: 13, paddingVertical: 8 }, on && { backgroundColor: '#E8501A' }, pressed && { opacity: 0.6 }]}
                >
                  <Text style={{ fontSize: 13, color: on ? '#FFFFFF' : c.sub }}>{dayName(d.checkin)}</Text>
                  <Text style={{ fontSize: 18, fontWeight: '700', color: dayInk }}>{dayNumber(d.checkin)}</Text>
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
