/** "Is it worth it?" on Compare (Oliver, 2 Jan 2027): what a night costs at each hotel with breakfast for two, and free where your status
 *  gives it. Points are named beside it, never taken off. The answer first; what was counted behind a tap; what you paid and your status are yours to add, and stay on the phone. */
import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { shortMoney } from '../lib/datePrices';
import { useUserCurrency } from '../lib/deviceCurrency';
import { fmtNum } from '../lib/format';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { programmeForHotel, useLoyaltyStatuses } from '../lib/loyalty';
import { savePaid, saveOut, usePaid, type Paid } from '../lib/paid';
import { PAGE } from '../lib/palette';
import { convert, loadAllFx } from '../lib/perksRates';
import { isoForCountry } from '../lib/regionFlags';
import { placeFacts } from '../lib/placeGuide';
import { monthLetter, monthLong, todayIso, usePriceYearFile } from '../lib/priceYear';
import { addDays, hotelYear } from '../lib/priceYearMath';
import { useSafeAreaInsets } from '../lib/safeArea';
import { computeStayOdds } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text, TextInput } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { benefitOf, breakfastOut, pointsOf, worthOf, type Benefit, type Worth } from '../lib/worthMath';
import { shortHotel } from './CompareMapSheet';
import { ScorePlate } from './GapChip';
import { useLoyaltySheets } from './Loyalty';
import { BoxIn, PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { Modal } from './SheetModal';
import { SmoothShade } from './SmoothShade';

interface Row { h: Hotel; score: number; paid: Paid | null; /** the usual price of the month, pounds */ usual: number | null; w: Worth | null; b: Benefit | null; tier?: string; scheme?: string; points?: string; out: number }

const pointsText = (r: Row) => `${fmtNum(Math.round((r.w?.points?.points ?? 0) / 100) * 100)} ${r.points ?? r.scheme ?? ''}`.trim();

/** the middle price of the weeks that fall in each of the next twelve months */
function monthPrices(y: ReturnType<typeof hotelYear>, keys: string[]): (number | null)[] {
  return keys.map((k) => {
    const v = (y?.weeks ?? []).filter((w) => w.gbp && addDays(w.from, 3).startsWith(k)).map((w) => w.gbp!).sort((a, b) => a - b);
    return v.length ? v[v.length >> 1] : null;
  });
}

export function CompareWorth({ hotels, style }: { hotels: Hotel[]; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useThemeColors(), c = isDark ? PAGE.dark : PAGE.light, soft = isDark ? '#3A342F' : '#EFE6D6';
  const { file } = usePriceYearFile(), statuses = useLoyaltyStatuses(), book = usePaid(), cur = useUserCurrency(), { width } = useWindowDimensions();
  const [fx, setFx] = useState<Record<string, number> | null>(null), [open, setOpen] = useState<string | null>(null), [picked, setPicked] = useState<number | null>(null);
  const { openLoyalty, loyaltySheets } = useLoyaltySheets();
  useEffect(() => { let on = true; void loadAllFx().then((x) => { if (on) setFx(x); }); return () => { on = false; }; }, []);
  const today = todayIso();
  const keys = useMemo(() => Array.from({ length: 12 }, (_, i) => { const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }), [today]);
  const prices = useMemo(() => hotels.map((h) => monthPrices(hotelYear(file, h.id, today, 1), keys)), [hotels, file, today, keys]);
  // the first month all of them have a price for, until another is tapped
  const first = keys.findIndex((_, k) => prices.every((p) => p[k])), at = picked ?? Math.max(0, first), month = Number(keys[at].slice(5)) - 1;
  const rows = useMemo<Row[]>(() => hotels.map((h, i) => {
    const gbp = (n: number, from: string) => (fx ? convert(n, from, 'GBP', fx) : null), paid = book.h[h.id] ?? null, mine = paid ? gbp(paid.amount / paid.nights, paid.currency) : null, usual = prices[i][at], room = mine ?? usual;
    const p = programmeForHotel(h), s = p ? statuses[p.id] : undefined, b = p ? benefitOf(p.id, s?.tier, h) : null, out = book.out[h.country] ?? breakfastOut(h.country);
    const points = p && b && room && fx ? pointsOf(p.id, b, h, room, (g, k) => convert(g, 'GBP', k, fx)) : null;
    return { h, score: computeStayOdds(h).greatStayOdds ?? 0, paid: mine ? paid : null, usual, b, tier: s?.tier, scheme: p?.name, points: p?.pointsName, out, w: room ? worthOf({ room, included: Boolean(mine && paid?.breakfast), out, benefit: b, points, nightCredit: b?.n ? gbp(b.n[0], b.n[1]) : null }) : null };
  }), [hotels, prices, at, fx, book, statuses]);
  const rate = cur === 'GBP' ? 1 : fx?.GBP && fx[cur] ? fx[cur] / fx.GBP : null;
  if (!fx && cur !== 'GBP') return null;
  const money = (g: number) => (rate ? shortMoney(Math.round(g * rate), cur) : shortMoney(Math.round(g), 'GBP'));
  const known = rows.filter((r): r is Row & { w: Worth } => Boolean(r.w)), cheap = [...known].sort((a, b) => a.w.real - b.w.real)[0], best = [...known].sort((a, b) => b.score - a.score || a.w.real - b.w.real)[0];
  const name = (r: Row) => shortHotel(r.h.name), gap = cheap && best ? Math.round(best.w.real * (rate ?? 1)) - Math.round(cheap.w.real * (rate ?? 1)) : 0;
  const same = known.length > 1 && (cheap === best || best.score === cheap.score), shown = open ? rows.find((r) => r.h.id === open) ?? null : null, any = rows.some((r) => !r.paid), side = rows.length === 2 || width >= 700, long = width < 700 && rows.some((r) => name(r).length > 15);
  const why = (r: Row & { w: Worth }) => {
    const a = r.paid ? t('You paid {price}', { price: money(r.w.room) }) : t('{price} for the room', { price: money(r.w.room) });
    return `${a}, ${r.w.free === 'rate' ? t('breakfast is in the price') : r.w.free === 'status' ? t('breakfast free with your {tier}', { tier: (r.tier ?? '').replace(/ (Elite|Member)$/, '') }) : t('plus breakfast out')}`;
  };
  return (
    <View style={[{ gap: 12 }, style]}>
      {known.length > 1 ? (
        <BoxIn style={{ borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, gap: 5, backgroundColor: isDark ? '#F5F2EC' : '#0F2B33' }}>
          <Text style={{ fontSize: same ? 33 : 50, lineHeight: same ? 38 : 55, fontWeight: '900', letterSpacing: -1.5, color: isDark ? '#0F2B33' : '#FFFFFF' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header" maxFontSizeMultiplier={1.15}>{same ? name(cheap) : shortMoney(gap, rate ? cur : 'GBP')}</Text>
          <Text style={{ fontSize: 17.5, lineHeight: 23, fontWeight: '700', color: isDark ? '#0F2B33' : '#FFFFFF' }} maxFontSizeMultiplier={1.3}>{same ? (cheap === best ? t('costs the least and scores the highest') : t('costs the least, with the same score')) : t('more a night for {a} than {b}, for {x}% instead of {y}%', { a: name(best), b: name(cheap), x: best.score, y: cheap.score })}</Text>
        </BoxIn>
      ) : null}
      {/* each block under its own hotel's photo, so no photo here; three hotels on a phone stand one under the other */}
      <View style={{ flexDirection: side ? 'row' : 'column', gap: side ? 12 : 10 }}>
        {rows.map((r) => {
          const price = r.w ? (
            <View style={side ? undefined : { alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -1.1, color: c.ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.15}>{money(r.w.real)}</Text>
              <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.15}>{t('a night, with breakfast')}</Text>
            </View>
          ) : null;
          const said = <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.25}>{r.w ? why(r as Row & { w: Worth }) : t('No price yet. Add what you paid.')}{r.w?.points && r.w.points.points >= 100 ? `\n${t('You earn {n}', { n: pointsText(r) })}` : ''}</Text>;
          const title = <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: '800', color: c.ink }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{name(r)}</Text>;
          return (
            <BoxIn key={r.h.id} style={side ? { flex: 1, minWidth: 0 } : undefined}>
            <PressableBounce scaleTo={0.98} wrapStyle={{ flexGrow: 1 }} onPress={() => { lightImpact(); setOpen(r.h.id); }} accessibilityRole="button" accessibilityLabel={`${r.h.name}. ${r.w ? `${money(r.w.real)} ${t('a night, with breakfast')}` : t('No price yet')}`}
              style={{ flexGrow: 1, borderRadius: 24, backgroundColor: c.box, paddingHorizontal: 15, paddingVertical: 13 }}>
              {/* the prices on one line, whichever name takes two */}
              {side ? <><View style={{ minHeight: long ? 42 : 21 }}>{title}</View>{price}<View style={{ marginTop: 6 }}>{said}</View></> : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1, minWidth: 0, gap: 3 }}>{title}{said}</View>{price}</View>}
              <View style={{ flexGrow: 1, justifyContent: 'flex-end' }}><Text style={{ marginTop: 8, fontSize: 15.5, fontWeight: '800', color: isDark ? '#FF8B5E' : '#B93E12' }} maxFontSizeMultiplier={1.2}>{t('See how')}</Text></View>
            </PressableBounce>
            </BoxIn>
          );
        })}
      </View>
      {any ? (
        <BoxIn style={{ borderRadius: 22, backgroundColor: c.box, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 8, gap: 6 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink, paddingHorizontal: 5 }} maxFontSizeMultiplier={1.25}>{t('A usual night in {month}', { month: monthLong(month) })}</Text>
          <View style={{ flexDirection: 'row' }}>
            {keys.map((k, i) => {
              const has = prices.some((p) => p[i]);
              return (
                <Pressable key={k} disabled={!has} onPress={() => { selectionTick(); setPicked(i); }} accessibilityRole="button" accessibilityState={{ selected: i === at, disabled: !has }} accessibilityLabel={monthLong(Number(k.slice(5)) - 1)} style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ minWidth: 26, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: i === at ? '#E8501A' : 'transparent' }}>
                    <Text style={{ fontSize: 15.5, fontWeight: '800', color: i === at ? '#FFFFFF' : has ? c.ink : c.soft, opacity: has ? 1 : 0.45 }} maxFontSizeMultiplier={1.05}>{monthLetter(Number(k.slice(5)) - 1)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </BoxIn>
      ) : null}
      <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); openLoyalty('hotel'); }} accessibilityRole="button" style={[st.button, { backgroundColor: c.box }]}>
        <Ionicons name="medal" size={19} color={c.ink} />
        <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.25}>{t('My hotel status')}</Text>
      </PressableBounce>
      {loyaltySheets}
      <WorthSheet row={shown} month={month} money={money} cur={rate ? cur : 'GBP'} rate={rate ?? 1} onClose={() => setOpen(null)} />
    </View>
  );
}

/** one hotel: what was counted, line by line, and what you paid, asked one thing at a time */
function WorthSheet({ row, month, money, cur, rate, onClose }: { row: Row | null; month: number; money: (g: number) => string; cur: string; rate: number; onClose: () => void }) {
  const { isDark } = useThemeColors(), c = isDark ? PAGE.dark : PAGE.light, soft = isDark ? '#3A342F' : '#EFE6D6', edges = useSafeAreaInsets(), { width: ww, height: wh } = useWindowDimensions(), sheetly = Platform.OS === 'ios' && Math.min(ww, wh) >= 600;
  // on a big screen it is a window in the middle, clear of the clock and the edges: their room pushed it all to one side (open Duo, 2 Jan 2027)
  const insets = sheetly ? { left: 0, right: 0, top: 0, bottom: 0 } : edges;
  // the folded Duo's clock ends beside the photo, and the photo stays put: under it the whole width is free
  const clock = Platform.OS === 'ios' && Math.max(insets.left, insets.right) > 40 && wh > ww;
  const [last, setLast] = useState<Row | null>(row), [step, setStep] = useState<'sum' | 'price' | 'nights' | 'breakfast' | 'out'>('sum'), [text, setText] = useState(''), [coin, setCoin] = useState(cur), [nights, setNights] = useState(3), [was, setWas] = useState<string | null>(null);
  if (row && row !== last) setLast(row);
  if ((row?.h.id ?? null) !== was) { setWas(row?.h.id ?? null); if (row) setStep('sum'); }
  const r = row ?? last;
  if (!r) return null;
  const w = r.w, b = r.b, tier = (r.tier ?? '').replace(/ Elite$/, ''), there = placeFacts(isoForCountry(r.h.country) ?? '')?.coin;
  const coins = [...new Set([there, cur, 'GBP', 'USD', 'EUR'].filter((x): x is string => Boolean(x)))].slice(0, 4), typed = Number(text.replace(/[^\d.]/g, ''));
  const big = (s: string) => <Text style={{ fontSize: 27, lineHeight: 33, fontWeight: '900', letterSpacing: -0.7, color: c.ink }} accessibilityRole="header" maxFontSizeMultiplier={1.25}>{s}</Text>;
  const button = (word: string, run: () => void, main?: boolean, off?: boolean) => (
    <PressableBounce key={word} disabled={off} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); run(); }} accessibilityRole="button" style={[st.button, { backgroundColor: main ? '#E8501A' : soft, opacity: off ? 0.45 : 1 }]}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: main ? '#FFFFFF' : c.ink, textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{word}</Text>
    </PressableBounce>
  );
  const line = (a: string, v: string, sub?: string, strong?: boolean) => (
    <View key={a} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10, borderTopWidth: a === t('The room') ? 0 : 1.5, borderColor: soft }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: strong ? 20 : 17.5, fontWeight: strong ? '900' : '800', color: c.ink }} maxFontSizeMultiplier={1.3}>{a}</Text>
        {sub ? <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      <Text style={{ fontSize: strong ? 27 : 21, fontWeight: '900', color: c.ink }} maxFontSizeMultiplier={1.2}>{v}</Text>
    </View>
  );
  const maybe = b ? [b.u ? (b.u === 2 ? t('A better room, maybe a suite') : t('A better room')) : null, b.l && !b.l[1] ? (b.l[0] ? t('Checkout at {time}', { time: b.l[0] }) : t('Late checkout')) : null, b.maybe ? t('Free breakfast: ask the hotel') : null].filter((x): x is string => Boolean(x)) : [];
  const sure = b ? [b.l && b.l[1] && b.l[0] ? t('Checkout at {time}', { time: b.l[0] }) : null, b.g ? t('The lounge, where there is one') : null, b.f === 'weekend' ? t('Breakfast free at weekends') : null, b.one && b.f === 'always' ? t('Breakfast free for one') : null].filter((x): x is string => Boolean(x)) : [];
  const note = (title: string, l: string[], good?: boolean, when?: string) => l.length ? (
    <BoxIn style={{ borderRadius: 22, paddingHorizontal: 17, paddingVertical: 14, gap: 3, backgroundColor: good ? '#0F7A5C' : c.box }}>
      <Text style={{ fontSize: 17.5, fontWeight: '900', color: good ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.3}>{title}</Text>
      <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '700', color: good ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.3}>{l.join('\n')}</Text>
      {when ? <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.3}>{when}</Text> : null}
    </BoxIn>
  ) : null;
  const finish = (breakfast: boolean) => { void savePaid(r.h.id, { amount: typed, currency: coin, nights, breakfast }); setStep('sum'); };
  const field = (word: string) => <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={c.soft} accessibilityLabel={word} style={{ fontSize: 40, fontWeight: '900', color: c.ink, backgroundColor: c.box, borderRadius: 22, paddingHorizontal: 18, height: 84 }} maxFontSizeMultiplier={1.1} />;
  return (
    <Modal visible={Boolean(row)} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={() => (step === 'sum' ? onClose() : setStep('sum'))}>
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <View style={{ height: 210, justifyContent: 'flex-end', paddingLeft: insets.left + 18, paddingRight: insets.right + 18, paddingBottom: 14, backgroundColor: '#1D3557' }}>
          <Image source={resolveHotelPhotoSource(r.h.id, r.h.thumbnail) as never} style={StyleSheet.absoluteFill} contentFit="cover" />
          <SmoothShade stops={[[0, 0], [0.4, 0], [0.85, 0.66], [1, 0.74]]} />
          <Text style={{ color: '#FFFFFF', fontSize: 30, lineHeight: 35, fontWeight: '900', letterSpacing: -0.8 }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header" maxFontSizeMultiplier={1.15}>{shortHotel(r.h.name)}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }} maxFontSizeMultiplier={1.2}>{r.paid ? t('What you paid') : t('A usual night in {month}', { month: monthLong(month) })}</Text>
          {r.score ? <View style={{ position: 'absolute', left: insets.left + 16, top: Platform.OS === 'ios' ? 16 : insets.top + 10 }}><ScorePlate value={r.score} size={22} /></View> : null}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ position: 'absolute', right: insets.right + 12, top: Platform.OS === 'ios' ? 12 : insets.top + 6, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(12,20,26,0.72)' }}><Ionicons name="close" size={23} color="#FFFFFF" /></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ width: '100%', maxWidth: 620, alignSelf: 'center', paddingTop: 14, paddingBottom: insets.bottom + 28, paddingLeft: clock ? 16 : insets.left + 16, paddingRight: clock ? 16 : insets.right + 16, gap: 12 }}>
          {step === 'sum' ? (
            <>
              {w ? (
                <>
                  {/* the answer in full words, then how it adds up (Oliver, 2 Jan 2027: "it's just got random information, but we don't know what it means") */}
                  <BoxIn style={{ borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: isDark ? '#F5F2EC' : '#0F2B33' }}>
                    <Text style={{ fontSize: 46, lineHeight: 52, fontWeight: '900', letterSpacing: -1.5, color: isDark ? '#0F2B33' : '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{money(w.real)}</Text>
                    <Text style={{ fontSize: 17.5, lineHeight: 23, fontWeight: '700', color: isDark ? '#0F2B33' : '#FFFFFF' }} maxFontSizeMultiplier={1.3}>{t('is what a night here costs you, with breakfast for two')}</Text>
                  </BoxIn>
                  <BoxIn style={{ borderRadius: 24, backgroundColor: c.box, paddingHorizontal: 17, paddingVertical: 3 }}>
                    {line(t('The room'), money(w.room), r.paid ? (r.usual ? t('A usual night is {price}', { price: money(r.usual) }) : undefined) : t('A usual night in {month}', { month: monthLong(month) }))}
                    {line(t('Breakfast for two'), w.breakfast < 0.5 ? t('Free') : `+${money(w.breakfast)}`, w.free === 'rate' ? t('It is in the price') : w.free === 'status' ? (b?.f === 'choice' ? t('Your {tier} status lets you pick this or extra points', { tier }) : b?.f === 'guests' ? t('Free for every guest') : t('Free with your {tier} status', { tier })) : w.free === 'credit' ? t('Your {tier} credit pays towards it', { tier }) : t('Going out, about {price}', { price: money(r.out) }))}
                  </BoxIn>
                  {w.points && w.points.points >= 100 ? (
                    <BoxIn accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 24, backgroundColor: c.box, paddingHorizontal: 17, paddingVertical: 13 }}>
                      <Ionicons name="gift" size={26} color={c.ink} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 19, lineHeight: 24, fontWeight: '900', color: c.ink }} maxFontSizeMultiplier={1.3}>{t('You earn {n}', { n: pointsText(r) })}</Text>
                        <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.3}>{t('Each night. Worth about {price} off a later stay, not this one', { price: money(w.points.gbp) })}</Text>
                      </View>
                    </BoxIn>
                  ) : null}
                </>
              ) : <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.3}>{t('No price yet. Add what you paid.')}</Text>}
              {note(t('Also yours with {tier}', { tier }), sure, true)}
              {note(t('You might also get'), maybe, false, t('If the hotel has room that day. It costs nothing extra'))}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {button(r.paid ? t('Change what I paid') : t('Add what I paid'), () => { setText(r.paid ? String(r.paid.amount) : ''); setCoin(r.paid?.currency ?? coins[0]); setNights(r.paid?.nights ?? 3); setStep('price'); }, true)}
                {w && !w.free ? button(t('Breakfast price'), () => { setText(String(Math.round(r.out * rate))); setStep('out'); }) : null}
              </View>
              {r.paid ? <View style={{ flexDirection: 'row' }}>{button(t('Use the usual price'), () => { void savePaid(r.h.id, null); })}</View> : null}
              {b ? <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: '600', color: c.soft, textAlign: 'center' }} maxFontSizeMultiplier={1.25}>{t('Status counts only when you book with the hotel itself. {scheme} rules, checked 2 January 2027.', { scheme: r.scheme ?? '' })}</Text> : null}
            </>
          ) : step === 'price' ? (
            <>
              {big(t('What did you pay for the whole stay?'))}
              {field(t('What did you pay for the whole stay?'))}
              <View style={{ flexDirection: 'row', gap: 8 }}>{coins.map((k) => (
                <Pressable key={k} onPress={() => { selectionTick(); setCoin(k); }} accessibilityRole="button" accessibilityState={{ selected: k === coin }} style={{ flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: k === coin ? '#E8501A' : soft }}><Text style={{ fontSize: 16.5, fontWeight: '800', color: k === coin ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.15}>{k}</Text></Pressable>
              ))}</View>
              <View style={{ flexDirection: 'row' }}>{button(t('Next'), () => { Keyboard.dismiss(); setStep('nights'); }, true, !(typed > 0))}</View>
            </>
          ) : step === 'nights' ? (
            <>
              {big(t('How many nights?'))}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 22, backgroundColor: c.box, padding: 12 }}>
                {([['remove', -1], ['add', 1]] as const).map(([icon, d], i) => (
                  <React.Fragment key={icon}>
                    {i ? <Text style={{ fontSize: 46, fontWeight: '900', color: c.ink }} maxFontSizeMultiplier={1.1}>{nights}</Text> : null}
                    <PressableBounce onPress={() => { selectionTick(); setNights((n) => Math.min(60, Math.max(1, n + d))); }} accessibilityRole="button" accessibilityLabel={d > 0 ? t('More') : t('Less')} style={{ width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}><Ionicons name={icon} size={28} color={c.ink} /></PressableBounce>
                  </React.Fragment>
                ))}
              </View>
              <View style={{ flexDirection: 'row' }}>{button(t('Next'), () => setStep('breakfast'), true)}</View>
            </>
          ) : step === 'breakfast' ? (
            <>
              {big(t('Is breakfast in that price?'))}
              <View style={{ flexDirection: 'row', gap: 10 }}>{button(t('Yes'), () => finish(true), true)}{button(t('No'), () => finish(false), true)}</View>
            </>
          ) : (
            <>
              {big(t('Breakfast out for two, in {currency}', { currency: cur }))}
              {field(t('Breakfast price'))}
              <View style={{ flexDirection: 'row' }}>{button(t('Save'), () => { Keyboard.dismiss(); void saveOut(r.h.country, typed / rate); setStep('sum'); }, true, !(typed >= 0) || !text)}</View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
const st = StyleSheet.create({ button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 } });
