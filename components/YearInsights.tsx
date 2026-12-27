/**
 * The Prices and Weather tabs of Insights (Oliver, 26 Dec 2026: "add weather insights and price insights ... maybe it should go
 * under a different tab"). The numbers are worked out by the website build (scripts/year_insights.py there, D.year in the page),
 * so the app and stayodds.com/insights/ always say the same.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { runs } from '../lib/climateMath';
import { daylight } from '../lib/daylight';
import { bandColors } from '../lib/priceYearColors';
import { t } from '../lib/i18n';
import { monthLetter, monthLong, monthShort, num1, useGuideMoney } from '../lib/priceYear';
import type { YearInsightsData, YearPlace } from '../lib/siteInsights';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Ionicons } from '../lib/SystemIcon';
import { Text, TextInput } from '../lib/TText';
import { selectionTick } from '../lib/haptics';
import { GrowFill, PressableBounce, Rise } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

type PanelProps = { eyebrow: string; title: string; sub: string; children: React.ReactNode; plain?: boolean };
export type YearProps = {
  y: YearInsightsData;
  Panel: React.ComponentType<PanelProps>;
  photoFor: (id: string) => React.ComponentProps<typeof Image>['source'];
  open: (id: string) => void;
  isDark: boolean;
  /** width of one panel, for how many photos go across */
  panelW: number;
  /** two columns: the width of one; null in one column */
  colW: number | null;
  /** scrolls the page so this is above the keyboard */
  reveal?: (v: React.ComponentRef<typeof View> | null) => void;
};

/** Two columns side by side, each filled from the top, so a short card never leaves an empty gap under it. */
function Columns({ colW, left, right }: { colW: number | null; left: React.ReactNode; right: React.ReactNode }) {
  if (!colW) return <Rise style={{ width: '100%', gap: 16 }}>{left}{right}</Rise>;
  return (
    <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Rise style={{ width: colW, gap: 16 }}>{left}</Rise>
      <Rise i={1} style={{ width: colW, gap: 16 }}>{right}</Rise>
    </View>
  );
}

const INK = (d: boolean) => (d ? '#F7F3ED' : '#141210');
const BODY = (d: boolean) => (d ? '#D4CBC1' : '#2F2A25');
const LINE = (d: boolean) => (d ? '#3A322B' : '#EBE0D4');
const TRACK = (d: boolean) => (d ? '#3A322B' : '#F2E7DA');

/** a place with its favourite hotel's photo, a bold line and whatever shows it */
function Row({ x, p, first, right, rightColor, children }: { x: YearPlace; p: YearProps; first: boolean; right?: string; rightColor?: string; children?: React.ReactNode }) {
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => p.open(x.id)}
      accessibilityRole="button"
      accessibilityLabel={`${t(x.place)}${right ? `, ${right}` : ''}. ${x.hotel}`}
      style={[st.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: LINE(p.isDark) }]}
    >
      <Image source={p.photoFor(x.id)} style={st.thumb} contentFit="cover" cachePolicy="memory-disk" />
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: INK(p.isDark) }}>{x.place}</Text>
          {right ? <Text style={{ fontSize: 15, fontWeight: '800', color: rightColor }}>{right}</Text> : null}
        </View>
        {children}
      </View>
    </PressableBounce>
  );
}

function Cards<T extends YearPlace>({ list, p, badge, up, tint, line }: { list: T[]; p: YearProps; badge: (x: T) => string; up?: (x: T) => boolean; tint?: string; line: (x: T) => string }) {
  const across = p.panelW >= 620 ? 4 : p.panelW >= 480 ? 3 : 2;
  // the last photo takes the room that is left, so no gap stays open
  const rows: T[][] = [];
  const n = list.length <= across ? list.length : across;
  for (let i = 0; i < list.length; i += n) rows.push(list.slice(i, i + n));
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r) => (
        <View key={r[0].place} style={{ flexDirection: 'row', gap: 10 }}>
          {r.map((x) => (
            <PressableBounce key={x.place} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => p.open(x.id)} accessibilityRole="button" accessibilityLabel={`${t(x.place)}, ${badge(x)}, ${line(x)}`} style={st.card}>
              <Image source={p.photoFor(x.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              <SmoothShade stops={[[0.0, 0.1], [0.3, 0.0], [0.5, 0.15], [0.75, 0.55], [1.0, 0.85]]} />
              <View style={[st.badge, { backgroundColor: tint ?? (up?.(x) ? '#B45309' : '#15803D') }]}>
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>{badge(x)}</Text>
              </View>
              <View style={{ padding: 11, gap: 1 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 19, lineHeight: 23, fontWeight: '900' }} numberOfLines={2}>{x.place}</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 18, fontWeight: '600' }}>{line(x)}</Text>
              </View>
            </PressableBounce>
          ))}
        </View>
      ))}
    </View>
  );
}

export function YearPrices(p: YearProps & { left?: React.ReactNode; right?: React.ReactNode }) {
  const { y, Panel, isDark } = p;
  const money = useGuideMoney();
  const tone = bandColors(isDark);
  const low = Math.max(...y.swing.map((x) => -x.loP)), all = low + Math.max(...y.swing.map((x) => x.hiP));
  const we = [...y.more, ...[...y.less].reverse()];
  const wm = Math.max(...we.map((x) => Math.abs(x.p)));
  const pc = (v: number) => `${(v / all) * 100}%` as const;
  const months = (
      <Panel plain eyebrow="Cheapest months" title="The same hotels, half the price in the right month" sub="Places where the month you go changes the price most, against their own usual price.">
        <View>
          {y.swing.map((x, i) => (
            <Row key={x.place} x={x} p={p} first={!i}>
              <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '800', color: tone.text.low }}>
                {t('{0}: {1}% less', { 0: monthShort(x.lo), 1: -x.loP })}
                <Text style={{ color: BODY(isDark) }}>{'  ·  '}</Text>
                <Text style={{ color: tone.text.high }}>{t('{0}: {1}% more', { 0: monthShort(x.hi), 1: x.hiP })}</Text>
              </Text>
              <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
                <GrowFill style={[st.fill, { left: pc(low + x.loP), width: pc(-x.loP), backgroundColor: tone.bar.low }]} />
                <GrowFill style={[st.fill, { left: pc(low), width: pc(x.hiP), backgroundColor: tone.bar.high }]} />
              </View>
              {money ? (
                <Text style={{ fontSize: 13.5, lineHeight: 18, color: BODY(isDark) }}>
                  {t('About {0} a night in {1}, {2} in {3}', { 0: money(x.gbp * (1 + x.loP / 100)), 1: monthLong(x.lo), 2: money(x.gbp * (1 + x.hiP / 100)), 3: monthLong(x.hi) })}
                </Text>
              ) : null}
            </Row>
          ))}
        </View>
      </Panel>
  );
  const newYear = (
      <Panel plain eyebrow="New Year" title="Where New Year's week costs the most" sub="How many times the usual price a night costs in the week of New Year's Eve.">
        <Cards list={y.ny} p={p} badge={(x) => `${num1(x.x)}×`} up={() => true} line={(x) => t('{0} times the usual price', { 0: num1(x.x) })} />
      </Panel>
  );
  const weekends = (
      <Panel plain eyebrow="Weekends" title="Weekend or weekday?" sub="Friday and Saturday nights against Sunday to Thursday.">
        <View>
          {we.map((x, i) => (
            <Row key={x.place} x={x} p={p} first={!i} right={t(x.p > 0 ? '{0}% more at the weekend' : '{0}% less at the weekend', { 0: Math.abs(x.p) })} rightColor={x.p > 0 ? tone.text.high : tone.text.low}>
              <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
                <GrowFill style={[st.fill, { left: 0, width: `${(Math.abs(x.p) / wm) * 100}%`, backgroundColor: x.p > 0 ? tone.bar.high : tone.bar.low }]} />
              </View>
            </Row>
          ))}
        </View>
      </Panel>
  );
  return <Columns colW={p.colW} left={<>{months}{p.colW ? null : newYear}{weekends}{p.left}</>} right={<>{p.colW ? newYear : null}{p.right}</>} />;
}

/** the newest copy of these lists: the website's, or the one built into the app while the site has none yet */
export function withBuiltIn(y: YearInsightsData): YearInsightsData {
  if (y.wx?.length && y.snow?.length) return y;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const b = (require('../assets/data/insights.json') as { year?: YearInsightsData }).year;
    return b?.wx ? { ...b, ...y, ...(y.snow ? null : { wx: b.wx }) } : y;
  } catch {
    return y;
  }
}

const HEAT = (c: number, d: boolean) =>
  c < 8 ? (d ? '#27414F' : '#CFE3F2') : c < 16 ? (d ? '#2F4544' : '#DDEBEC') : c < 24 ? (d ? '#4A4032' : '#F3E9D6') : c < 30 ? (d ? '#6B4A1E' : '#FBDDB0') : c < 35 ? (d ? '#8A4A16' : '#F8C08A') : d ? '#9A3412' : '#F2996B';
const RAIN_BLUE = '#0284C7';
/** 16 h 38 min, or what it means where the sun does not set or rise */
const hours = (min: number) => (min >= 1440 ? t('All night too') : min <= 0 ? t('No sunrise') : t('{0} h {1} min', { 0: Math.floor(min / 60), 1: min % 60 }));

/** Any of our places: its year of weather and prices on one card */
function LookUp({ p, wx, rain }: { p: YearProps; wx: NonNullable<YearInsightsData['wx']>; rain: (mm: number) => string }) {
  const d = p.isDark;
  const [name, setName] = useState('Bali');
  const [q, setQ] = useState('');
  const field = useRef<React.ComponentRef<typeof View>>(null);
  const x = wx.find((w) => w.place === name) ?? wx[0];
  const words = q.trim().toLowerCase();
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const list = words ? wx.filter((w) => [w.place, t(w.place), w.country, t(w.country)].some((s) => plain(s).includes(plain(words)))) : [x, ...wx.filter((w) => w !== x)];
  const ok = x.h.map((h, m) => m).filter((m) => x.h[m] >= 21 && x.h[m] <= 33 && x.r[m] <= 60);
  const span = (ms: number[]) => runs(ms, true).map(([a, b]) => (a === b ? monthLong(a) : t('{0} to {1}', { 0: monthLong(a), 1: monthLong(b) }))).join(', ');
  const dry = x.r.indexOf(Math.min(...x.r));
  const cheap = ok.filter((m) => x.p?.[m] != null).sort((a, b) => (x.p![a] as number) - (x.p![b] as number))[0];
  const top = Math.max(120, ...x.r);
  const [m0, setM0] = useState(() => (new Date().getMonth() + 1) % 12);
  type Fact = { icon: React.ComponentProps<typeof Ionicons>['name']; tint: string; name: string; value: string };
  const facts: Fact[] = [
    { icon: 'sunny', tint: '#EA580C', name: t('Afternoon'), value: showTemp(x.h[m0]) },
    ...(x.lo ? [{ icon: 'moon', tint: '#6D5BD0', name: t('Night-time'), value: showTemp(x.lo[m0]) } as Fact] : []),
    ...(x.sea ? [{ icon: 'water', tint: '#0284C7', name: t('Sea'), value: showTemp(x.sea[m0]) } as Fact] : []),
    ...(x.rh ? [{ icon: 'cloud-outline', tint: '#0F766E', name: t('Humidity'), value: `${x.rh[m0]}%` } as Fact] : []),
    ...(x.clear ? [{ icon: 'partly-sunny', tint: '#CA8A04', name: t('Clear sky'), value: `${x.clear[m0]}%` } as Fact] : []),
    ...(x.lat != null ? [{ icon: 'time-outline', tint: '#B45309', name: t('Daylight'), value: hours(daylight(x.lat, m0 * 30.4 + 15)) } as Fact] : []),
  ];
  // inland there is no sea, so the rain takes its place and the row stays full
  if (facts.length === 5) facts.splice(2, 0, { icon: 'rainy', tint: '#0284C7', name: t('Rain'), value: rain(x.r[m0]).replace(/^([\d.,]+ \S+).*$/, '$1') });
  return (
    <View style={{ gap: 12 }}>
      <View ref={field} collapsable={false} style={[st.find, { borderColor: LINE(d), backgroundColor: d ? '#2B2521' : '#FFFFFF' }]}>
        <Ionicons name="search" size={18} color={BODY(d)} />
        <TextInput onFocus={() => p.reveal?.(field.current)} value={q} onChangeText={setQ} placeholder={t('Type a place')} placeholderTextColor={d ? '#A59B90' : '#75695C'} style={{ flex: 1, fontSize: 17, fontWeight: '600', color: INK(d), paddingVertical: 10 }} autoCorrect={false} returnKeyType="done" accessibilityLabel={t('Type a place')} />
        {q ? (
          <PressableBounce onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Clear search')}>
            <Ionicons name="close-circle" size={20} color={BODY(d)} />
          </PressableBounce>
        ) : null}
      </View>
      {list.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7 }}>
          {list.slice(0, 40).map((w) => (
            <PressableBounce
              key={w.place}
              scaleTo={0.94}
              onPress={() => { selectionTick(); setName(w.place); setQ(''); Keyboard.dismiss(); }}
              accessibilityRole="button"
              accessibilityState={{ selected: w.place === x.place }}
              style={[st.chip, { borderColor: LINE(d), backgroundColor: w.place === x.place ? '#0369A1' : d ? '#2B2521' : '#FFFFFF' }]}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: w.place === x.place ? '#FFFFFF' : INK(d) }}>{w.place}</Text>
            </PressableBounce>
          ))}
        </ScrollView>
      ) : (
        <Text style={{ fontSize: 15, color: BODY(d) }}>{t('We have no weather for that place yet.')}</Text>
      )}
      <PressableBounce scaleTo={0.98} onPress={() => p.open(x.id)} style={[st.card, { height: 170 }]} accessibilityRole="button" accessibilityLabel={`${t(x.place)}. ${x.hotel}`}>
        <Image source={p.photoFor(x.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <SmoothShade stops={[[0.0, 0.0], [0.35, 0.05], [0.7, 0.6], [1.0, 0.9]]} />
        <View style={{ padding: 13, gap: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>{x.place}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '700' }}>
            {ok.length === 12 ? t('Warm and mostly dry every month') : ok.length ? t('Warm and mostly dry: {0}', { 0: span(ok) }) : t('No month is both warm and mostly dry. The driest is {0}.', { 0: monthLong(dry) })}
          </Text>
        </View>
      </PressableBounce>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {x.h.map((h, m) => {
          const good = ok.includes(m);
          const pr = x.p?.[m];
          return (
            <PressableBounce
              key={m}
              scaleTo={0.92}
              wrapStyle={{ flex: 1 }}
              onPress={() => { selectionTick(); setM0(m); }}
              accessibilityRole="button"
              accessibilityState={{ selected: m === m0 }}
              accessibilityLabel={`${monthLong(m)}: ${showTemp(h)}, ${rain(x.r[m])}`}
              style={{ gap: 4, borderRadius: 10, paddingVertical: 3, marginHorizontal: -1, paddingHorizontal: 1, backgroundColor: m === m0 ? (d ? '#4A3F35' : '#E3D3BF') : 'transparent' }}
            >
              <View style={{ alignItems: 'center', borderRadius: 8, paddingVertical: 6, backgroundColor: HEAT(h, d) }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', letterSpacing: -0.4, color: INK(d) }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{showTemp(h).replace(/[CF]$/, '')}</Text>
              </View>
              <View style={{ height: 64, borderRadius: 8, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: TRACK(d) }}>
                <View style={{ height: Math.max(2, Math.round((x.r[m] / top) * 64)), backgroundColor: RAIN_BLUE, borderRadius: 3 }} />
              </View>
              <Text style={{ textAlign: 'center', fontSize: 13, fontWeight: good ? '900' : '600', color: good ? (d ? '#FFB38F' : '#B45309') : BODY(d) }} maxFontSizeMultiplier={1.15}>{monthLetter(m)}</Text>
              {pr != null ? (
                <Text style={{ textAlign: 'center', fontSize: 11.5, fontWeight: '800', letterSpacing: -0.4, color: pr <= 0 ? (d ? '#6EE7A0' : '#15803D') : d ? '#FFB38F' : '#B45309' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
                  {pr > 0 ? `+${pr}` : pr}
                </Text>
              ) : null}
            </PressableBounce>
          );
        })}
      </View>
      {facts.length > 2 ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: INK(d) }}>{t('{0} in {1}', { 0: t(x.place), 1: monthLong(m0) })}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {facts.map((f) => (
              <View key={f.name} accessible accessibilityLabel={`${f.name}: ${f.value}`} style={[st.fact, { flexBasis: p.panelW >= 620 ? '15%' : '30%', backgroundColor: d ? '#2B2521' : '#FBF5EC' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name={f.icon} size={15} color={d ? '#FFC79B' : f.tint} />
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: BODY(d) }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{f.name}</Text>
                </View>
                <Text style={{ fontSize: 20, fontWeight: '900', color: INK(d) }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25}>{f.value}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <Text style={{ fontSize: 14, lineHeight: 20, color: BODY(d) }}>
        {x.p ? t('Usual afternoon high, rain (the tallest bar is {0}), and the price in per cent above or below usual.', { 0: rain(Math.max(...x.r)) }) : t('Usual afternoon high and rain (the tallest bar is {0}).', { 0: rain(Math.max(...x.r)) })}
        {` ${t('Tap a month for more.')}`}
        {cheap != null ? ` ${t('Good weather for the lowest price: {0}.', { 0: monthLong(cheap) })}` : ''}
      </Text>
    </View>
  );
}

type Topic = 'all' | 'sea' | 'snow' | 'warm' | 'rain' | 'air';

export function YearWeather(p: YearProps & { /** opened from a fact: straight to its subject */ start?: string }) {
  const { Panel, isDark } = p;
  const y = useMemo(() => withBuiltIn(p.y), [p.y]);
  const inches = useTempUnit() === 'F';
  const rain = (mm: number) => `${inches ? num1(mm / 25.4) : mm} ${inches ? t('inches of rain') : t('mm of rain')}`;
  const [next] = useState(() => (new Date().getMonth() + 1) % 12);
  const [month, setMonth] = useState(next);
  const [topic, setTopic] = useState<Topic>((['sea', 'snow', 'warm', 'rain', 'air'].find((x) => x === p.start) as Topic | undefined) ?? 'all');
  const list = y.months[month] ?? [];
  const fast = list.filter((x) => x.ramadan).map((x) => t(x.place));
  const heat = (c: number) => (isDark ? (c < 24 ? '#4A4032' : c < 30 ? '#6B4A1E' : '#8A4A16') : c < 24 ? '#F3E9D6' : c < 30 ? '#FBDDB0' : '#F8C08A');
  const blue = isDark ? '#7CC4EE' : '#0369A1';
  const monthChips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
      {Array.from({ length: 12 }, (_, i) => (next + i) % 12).map((m) => (
        <PressableBounce
          key={m}
          scaleTo={0.94}
          onPress={() => { selectionTick(); setMonth(m); }}
          accessibilityRole="button"
          accessibilityLabel={monthLong(m)}
          accessibilityState={{ selected: m === month }}
          style={[st.chip, { borderColor: LINE(isDark), backgroundColor: m === month ? '#0369A1' : isDark ? '#2B2521' : '#FFFFFF' }]}
        >
          <Text style={{ fontSize: 15, fontWeight: '800', color: m === month ? '#FFFFFF' : INK(isDark) }}>{monthShort(m)}</Text>
        </PressableBounce>
      ))}
    </ScrollView>
  );
  const good = (
      <Panel plain eyebrow="Where to go each month" title="Good weather, and not at its most expensive" sub="Warm afternoons and little rain, cheapest against their own usual price first.">
        {monthChips}
        <Cards
          list={list}
          p={p}
          badge={(x) => (Math.abs(x.p) < 3 ? t('Usual price') : x.p < 0 ? t('{0}% below usual', { 0: -x.p }) : t('{0}% above usual', { 0: x.p }))}
          up={(x) => x.p >= 3}
          line={(x) => `${showTemp(x.t)} · ${rain(x.r)}`}
        />
        {fast.length ? (
          <Text style={{ fontSize: 14, lineHeight: 20, color: BODY(isDark) }}>
            {t('{0}: cheaper partly because of Ramadan, when many restaurants open only after sunset.', { 0: fast.join(', ') })}
          </Text>
        ) : null}
      </Panel>
  );
  const warm = (
      <Panel plain eyebrow="Warm all year" title="Places you can go in almost any month" sub="Coloured months are warm and mostly dry. The number is the usual afternoon high.">
        <View>
          {y.sun.map((x, i) => (
            <Row key={x.place} x={x} p={p} first={!i} right={x.n === 12 ? t('Every month') : t('{0} months', { 0: x.n })} rightColor={isDark ? '#FFB38F' : '#B45309'}>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {x.high.map((h, m) => {
                  const ok = h >= 21 && h <= 32 && x.rain[m] <= 60;
                  return (
                    <View key={m} accessible accessibilityLabel={`${monthLong(m)}: ${showTemp(h)}, ${rain(x.rain[m])}`} style={{ flex: 1, alignItems: 'center', borderRadius: 7, paddingVertical: 4, backgroundColor: ok ? heat(h) : isDark ? '#2B2521' : '#F7F2EB' }}>
                      <Text style={{ fontSize: 12.5, fontWeight: ok ? '800' : '500', letterSpacing: -0.4, color: ok ? INK(isDark) : isDark ? '#A59B90' : '#75695C' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{showTemp(h, false).replace('°', '')}</Text>
                      <Text style={{ fontSize: 11, color: ok ? BODY(isDark) : isDark ? '#A59B90' : '#75695C' }} maxFontSizeMultiplier={1.1}>{monthLetter(m)}</Text>
                    </View>
                  );
                })}
              </View>
            </Row>
          ))}
        </View>
      </Panel>
  );
  const wettest = (
      <Panel plain eyebrow="Wettest months" title="When it really pours" sub="The wettest month in each place, and the driest month to go instead.">
        <View>
          {y.wet.map((x, i) => (
            <Row key={x.place} x={x} p={p} first={!i} right={`${monthLong(x.m)}: ${rain(x.mm)}`} rightColor={blue}>
              <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
                <GrowFill style={[st.fill, { left: 0, width: `${(x.mm / y.wet[0].mm) * 100}%`, backgroundColor: '#0284C7' }]} />
              </View>
              <Text style={{ fontSize: 13.5, color: BODY(isDark) }}>{t('Driest in {0}', { 0: monthLong(x.dry) })} · {rain(x.dmm)}</Text>
            </Row>
          ))}
        </View>
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: BODY(isDark) }}>{t('Usual weather over past years, not a forecast.')}</Text>
      </Panel>
  );
  const months3 = (m: number[]) => m.map((i) => monthShort(i)).join(', ');
  const green = isDark ? '#6EE7A0' : '#15803D';
  const coral = isDark ? '#FFB38F' : '#B45309';
  const look = y.wx?.length ? (
    <Panel plain eyebrow="Any place, all year" title="Look up the weather where you want to go" sub="Heat, sea, humidity, daylight, rain and hotel prices for each month.">
      <LookUp p={p} wx={y.wx} rain={rain} />
    </Panel>
  ) : null;
  const save = y.save?.length ? (
    <Panel plain eyebrow="Rain and prices" title="What the rainy months save you" sub="Hotel prices in the three wettest months, against the three driest. Only places that are warm all year.">
      <View>
        {y.save.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={t('{0}% less', { 0: -x.p })} rightColor={green}>
            <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
              <GrowFill style={[st.fill, { left: 0, width: `${-x.p}%`, backgroundColor: '#15803D' }]} />
            </View>
            <Text style={{ fontSize: 14, color: BODY(isDark) }}>{t('Rainiest: {0}', { 0: months3(x.m) })}</Text>
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const swap = y.swaps?.length ? (
    <Panel plain eyebrow="Swap the rain" title="Same country, much less rain" sub="When one place is at its wettest, the other can be far drier.">
      <View style={{ gap: 12 }}>
        {y.swaps.map((x) => (
          <View key={x.place + x.to.place} style={{ gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: INK(isDark) }}>{monthLong(x.m)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[{ ...x, wet: true }, { ...x.to, wet: false }].map((s) => (
                <PressableBounce key={s.place} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => p.open(s.id)} accessibilityRole="button" accessibilityLabel={`${t(s.place)}, ${monthLong(x.m)}, ${rain(s.mm)}`} style={[st.card, { height: 128 }]}>
                  <Image source={p.photoFor(s.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                  <SmoothShade stops={[[0.0, 0.05], [0.35, 0.1], [0.7, 0.6], [1.0, 0.9]]} />
                  <View style={{ padding: 11, gap: 2 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: '900' }} numberOfLines={2}>{s.place}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name={s.wet ? 'rainy' : 'sunny'} size={15} color={s.wet ? '#8FD3F7' : '#FFC36B'} />
                      <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '700', flex: 1 }}>{rain(s.mm)}</Text>
                    </View>
                  </View>
                </PressableBounce>
              ))}
            </View>
          </View>
        ))}
      </View>
    </Panel>
  ) : null;
  const cool = y.cool?.length ? (
    <Panel plain eyebrow="Cool summers" title="July and August without the heat" sub="Mild afternoons and modest rain in both months, cheapest in August against their own usual price first.">
      <Cards
        list={y.cool}
        p={p}
        badge={(x) => (Math.abs(x.p) < 3 ? t('Usual price') : x.p < 0 ? t('{0}% below usual', { 0: -x.p }) : t('{0}% above usual', { 0: x.p }))}
        up={(x) => x.p >= 3}
        line={(x) => `${showTemp(x.t)} · ${rain(x.r)}`}
      />
    </Panel>
  ) : null;
  const hot = y.hot?.length ? (
    <Panel plain eyebrow="Hottest months" title="When it is too hot to sit outside" sub="The hottest month in each place, by its usual afternoon high.">
      <View>
        {y.hot.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={`${monthLong(x.m)}: ${showTemp(x.t)}`} rightColor={isDark ? '#FF9D73' : '#C2410C'}>
            <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
              <GrowFill style={[st.fill, { left: 0, width: `${Math.round((x.t / 50) * 100)}%`, backgroundColor: '#EA580C' }]} />
            </View>
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const range = (x: { lo: number; hi: number }, color: string) => (
    <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
      <GrowFill style={[st.fill, { left: `${((x.lo + 10) / 50) * 100}%`, width: `${Math.max(3, ((x.hi - x.lo) / 50) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
  const rangeRows = (list: NonNullable<YearInsightsData['steady']>, color: string) =>
    list.map((x, i) => (
      <Row key={x.place} x={x} p={p} first={!i} right={t('{0} to {1}', { 0: showTemp(x.lo), 1: showTemp(x.hi) })} rightColor={INK(isDark)}>
        {range(x, color)}
      </Row>
    ));
  const both = y.steady?.length && y.changes?.length ? { steady: y.steady, changes: y.changes } : null;
  const changeSub = 'The usual afternoon high in the coldest month and in the hottest month.';
  // side by side the two halves go one in each column, so both columns end about level
  const steady = both ? (
    <Panel plain eyebrow="Hot and cold" title="Hardly changes" sub={changeSub}>
      <View>{rangeRows(both.steady, '#EA580C')}</View>
    </Panel>
  ) : null;
  const changes = both ? (
    <Panel plain eyebrow="Hot and cold" title="Changes the most" sub={changeSub}>
      <View>{rangeRows(both.changes, RAIN_BLUE)}</View>
    </Panel>
  ) : null;
  const change = both ? (
    <Panel plain eyebrow="Hot and cold" title="The same all year, or two places in one" sub={changeSub}>
      <View>
        <Text style={{ fontSize: 16, fontWeight: '800', color: coral, marginTop: 2 }}>{t('Hardly changes')}</Text>
        {rangeRows(both.steady, '#EA580C')}
        <Text style={{ fontSize: 16, fontWeight: '800', color: blue, marginTop: 12 }}>{t('Changes the most')}</Text>
        {rangeRows(both.changes, RAIN_BLUE)}
      </View>
    </Panel>
  ) : null;
  // ---- snow, sea, humidity, sky and daylight (Oliver, 27 Dec 2026) ----
  const bar = (share: number, color: string) => (
    <View style={[st.bar, { backgroundColor: TRACK(isDark) }]}>
      <GrowFill style={[st.fill, { left: 0, width: `${Math.max(2, Math.min(100, share * 100))}%`, backgroundColor: color }]} />
    </View>
  );
  const note = (s: string) => <Text style={{ fontSize: 14, lineHeight: 19, color: BODY(isDark) }}>{s}</Text>;
  const deep = (cm: number) => (inches ? t('{0} inches', { 0: Math.round(cm / 2.54) }) : t('{0} cm', { 0: cm }));
  const swimNow = y.swim?.[month] ?? [];
  const swim = swimNow.length ? (
    <Panel plain eyebrow="Swimming" title="Where the sea is warm each month" sub="Warm sea, warm afternoons and not much rain. Warmest water first.">
      {monthChips}
      <Cards list={swimNow} p={p} tint="#0369A1" badge={(x) => t('Sea {0}', { 0: showTemp(x.t) })} line={(x) => `${showTemp(x.h)} · ${rain(x.r)}`} />
    </Panel>
  ) : null;
  const sea = y.sea?.length ? (
    <Panel plain eyebrow="Warmest sea" title="Water as warm as a bath" sub="The sea in its warmest month, and how cool it gets in the coldest.">
      <View>
        {y.sea.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={`${monthLong(x.m)}: ${showTemp(x.t)}`} rightColor={blue}>
            {bar(x.t / 36, '#0891B2')}
            {note(t('Coldest month: {0}', { 0: showTemp(x.lo) }))}
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const snow = y.snow?.length ? (
    <Panel plain eyebrow="Snowiest places" title="Where the snow stays longest" sub="Days a year with at least an inch of snow on the ground, measured in or beside the town.">
      <View>
        {y.snow.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={t('{0} days', { 0: x.d })} rightColor={blue}>
            {bar(x.d / 240, isDark ? '#7CC4EE' : '#38A3D8')}
            {note(t('Deepest in a usual winter: {0}', { 0: deep(x.top) }))}
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const xmas = y.xmas?.length ? (
    <Panel plain eyebrow="White Christmas" title="Will there be snow on Christmas Day?" sub="How often there was snow on the ground on 25 December, since 1991.">
      <Cards list={y.xmas} p={p} tint="#B91C1C" badge={(x) => `${x.x}%`} line={(x) => (x.x >= 99 ? t('Snow every year') : x.x >= 60 ? t('Snow most years') : x.x >= 25 ? t('Snow some years') : t('Snow now and then'))} />
    </Panel>
  ) : null;
  const teal = isDark ? '#5EEAD4' : '#0F766E';
  const damp = (dp: number) => (dp >= 24 ? (isDark ? '#0F766E' : '#5CC9BC') : dp >= 21 ? (isDark ? '#1F5A55' : '#B5E6DF') : isDark ? '#2B2521' : '#F7F2EB');
  const sticky = y.sticky?.length ? (
    <Panel plain eyebrow="Humidity" title="When the air feels sticky" sub="Coloured months are damp enough to feel sticky even in the shade. The darkest are the worst.">
      <View>
        {y.sticky.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={t('{0} months', { 0: x.n })} rightColor={teal}>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {x.dp.map((v, m) => (
                <View key={m} style={{ flex: 1, alignItems: 'center', borderRadius: 7, paddingVertical: 5, backgroundColor: damp(v) }}>
                  <Text style={{ fontSize: 12, fontWeight: v >= 21 ? '900' : '500', color: v >= 21 ? INK(isDark) : isDark ? '#A59B90' : '#75695C' }} maxFontSizeMultiplier={1.1}>{monthLetter(m)}</Text>
                </View>
              ))}
            </View>
            {note(t('Stickiest in {0}: {1}% humidity', { 0: monthLong(x.m), 1: x.rh }))}
          </Row>
        ))}
      </View>
      {y.always?.length ? note(t('Sticky all year: {0}.', { 0: y.always.map((x) => t(x)).join(', ') })) : null}
    </Panel>
  ) : null;
  const dry = y.dry?.length ? (
    <Panel plain eyebrow="Dry heat" title="Hot, but not sticky" sub="Hot months with the driest air, so the shade feels cool.">
      <Cards list={y.dry} p={p} tint="#B45309" badge={(x) => t('{0}% humidity', { 0: x.rh })} line={(x) => `${monthLong(x.m)} · ${showTemp(x.t)}`} />
    </Panel>
  ) : null;
  const clear = y.clear?.length ? (
    <Panel plain eyebrow="Blue skies" title="The clearest skies" sub="How much of the daytime sky is usually free of cloud over the whole year, seen from space by NASA.">
      <View>
        {y.clear.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={t('{0}% clear', { 0: x.c })} rightColor={isDark ? '#FCD34D' : '#A16207'}>
            {bar(x.c / 100, '#EAB308')}
            {note(t('Clearest in {0}: {1}%', { 0: monthLong(x.m), 1: x.best }))}
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const fresh = y.fresh?.length ? (
    <Panel plain eyebrow="Cool nights" title="Warm days, cool nights" sub="Dry months with a warm afternoon and a real drop after dark. Take a jumper.">
      <View>
        {y.fresh.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i} right={monthLong(x.m)} rightColor={INK(isDark)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sunny" size={16} color="#F59E0B" />
              <Text style={{ fontSize: 15.5, fontWeight: '800', color: INK(isDark) }}>{showTemp(x.t)}</Text>
              <View style={{ width: 8 }} />
              <Ionicons name="moon" size={15} color={isDark ? '#A99BF5' : '#6D5BD0'} />
              <Text style={{ fontSize: 15.5, fontWeight: '800', color: INK(isDark) }}>{showTemp(x.lo)}</Text>
            </View>
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const light = y.light?.length ? (
    <Panel plain eyebrow="Daylight" title="The longest summer days" sub="From sunrise to sunset on the longest day of the year, and on the shortest.">
      <View>
        {y.light.map((x, i) => (
          <Row key={x.place} x={x} p={p} first={!i}>
            {[{ v: x.hi, c: '#F59E0B', i: 'sunny' as const, n: 'Longest' }, { v: x.lo, c: '#6D5BD0', i: 'moon' as const, n: 'Shortest' }].map((s) => (
              <View key={s.n} accessible accessibilityLabel={`${t(s.n)}: ${hours(s.v)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Ionicons name={s.i} size={14} color={s.c} />
                <View style={{ flex: 1 }}>{bar(s.v / 1440, s.c)}</View>
                <Text style={{ minWidth: 92, textAlign: 'right', fontSize: 14, fontWeight: '800', color: INK(isDark) }}>{hours(s.v)}</Text>
              </View>
            ))}
          </Row>
        ))}
      </View>
    </Panel>
  ) : null;
  const topics = [
    { k: 'all', n: 'Everything', i: 'apps' },
    { k: 'sea', n: 'Sea', i: 'water' },
    { k: 'snow', n: 'Snow', i: 'snow' },
    { k: 'warm', n: 'Heat', i: 'sunny' },
    { k: 'rain', n: 'Rain', i: 'rainy' },
    { k: 'air', n: 'Air and light', i: 'partly-sunny' },
  ] as const;
  const pick = y.snow?.length ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 2 }} style={{ width: '100%' }}>
      {topics.map((x) => (
        <PressableBounce
          key={x.k}
          scaleTo={0.94}
          onPress={() => { selectionTick(); setTopic(x.k); }}
          accessibilityRole="button"
          accessibilityState={{ selected: topic === x.k }}
          accessibilityLabel={t(x.n)}
          style={[st.chip, { flexDirection: 'row', gap: 6, borderColor: LINE(isDark), backgroundColor: topic === x.k ? '#0369A1' : isDark ? '#2B2521' : '#FFFFFF' }]}
        >
          <Ionicons name={x.i} size={16} color={topic === x.k ? '#FFFFFF' : blue} />
          <Text style={{ fontSize: 15, fontWeight: '800', color: topic === x.k ? '#FFFFFF' : INK(isDark) }}>{x.n}</Text>
        </PressableBounce>
      ))}
    </ScrollView>
  ) : null;
  const wide = !!p.colW;
  const sets: Record<Exclude<Topic, 'all'>, [React.ReactNode, React.ReactNode]> = {
    sea: [swim, sea],
    snow: [snow, xmas],
    warm: [<React.Fragment key="l">{warm}{hot}{wide ? steady : null}</React.Fragment>, <React.Fragment key="r">{good}{cool}{wide ? changes : change}</React.Fragment>],
    rain: [<React.Fragment key="l">{save}{swap}</React.Fragment>, wettest],
    air: [<React.Fragment key="l">{sticky}{clear}</React.Fragment>, <React.Fragment key="r">{dry}{fresh}{light}</React.Fragment>],
  };
  if (topic !== 'all') return <>{pick}<Columns key={topic} colW={p.colW} left={sets[topic][0]} right={sets[topic][1]} /></>;
  // two columns about as tall as each other; in one column the most useful first
  if (p.colW) return <>{pick}<Columns key={topic} colW={p.colW} left={<>{look}{sea}{snow}{save}{warm}{sticky}{hot}{steady}{light}</>} right={<>{good}{swim}{xmas}{swap}{clear}{cool}{dry}{wettest}{fresh}{changes}</>} /></>;
  return <>{pick}{look}{good}{swim}{sea}{snow}{xmas}{save}{swap}{warm}{cool}{hot}{sticky}{dry}{clear}{fresh}{light}{change}{wettest}</>;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  thumb: { width: 62, height: 62, borderRadius: 14, backgroundColor: '#E7DCC8' },
  bar: { height: 11, borderRadius: 99, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 99 },
  card: { height: 190, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' },
  badge: { position: 'absolute', left: 9, top: 9, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13 },
  fact: { flexGrow: 1, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9, gap: 3 },
  chip: { minHeight: 44, minWidth: 54, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 },
});
