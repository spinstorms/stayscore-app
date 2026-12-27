/**
 * The Prices and Weather tabs of Insights (Oliver, 26 Dec 2026: "add weather insights and price insights ... maybe it should go
 * under a different tab"). The numbers are worked out by the website build (scripts/year_insights.py there, D.year in the page),
 * so the app and stayodds.com/insights/ always say the same.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { bandColors } from '../lib/priceYearColors';
import { t } from '../lib/i18n';
import { monthLetter, monthLong, monthShort, num1, useGuideMoney } from '../lib/priceYear';
import type { YearInsightsData, YearPlace } from '../lib/siteInsights';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Text } from '../lib/TText';
import { selectionTick } from '../lib/haptics';
import { PressableBounce } from './Motion';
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
};

/** Two columns side by side, each filled from the top, so a short card never leaves an empty gap under it. */
function Columns({ colW, left, right }: { colW: number | null; left: React.ReactNode; right: React.ReactNode }) {
  if (!colW) return <>{left}{right}</>;
  return (
    <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <View style={{ width: colW, gap: 16 }}>{left}</View>
      <View style={{ width: colW, gap: 16 }}>{right}</View>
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

function Cards<T extends YearPlace>({ list, p, badge, up, line }: { list: T[]; p: YearProps; badge: (x: T) => string; up: (x: T) => boolean; line: (x: T) => string }) {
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
              <View style={[st.badge, { backgroundColor: up(x) ? '#B45309' : '#15803D' }]}>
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
                <View style={[st.fill, { left: pc(low + x.loP), width: pc(-x.loP), backgroundColor: tone.bar.low }]} />
                <View style={[st.fill, { left: pc(low), width: pc(x.hiP), backgroundColor: tone.bar.high }]} />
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
                <View style={[st.fill, { left: 0, width: `${(Math.abs(x.p) / wm) * 100}%`, backgroundColor: x.p > 0 ? tone.bar.high : tone.bar.low }]} />
              </View>
            </Row>
          ))}
        </View>
      </Panel>
  );
  return <Columns colW={p.colW} left={<>{months}{p.colW ? null : newYear}{weekends}{p.left}</>} right={<>{p.colW ? newYear : null}{p.right}</>} />;
}

export function YearWeather(p: YearProps) {
  const { y, Panel, isDark } = p;
  const inches = useTempUnit() === 'F';
  const rain = (mm: number) => `${inches ? num1(mm / 25.4) : mm} ${inches ? t('inches of rain') : t('mm of rain')}`;
  const [next] = useState(() => (new Date().getMonth() + 1) % 12);
  const [month, setMonth] = useState(next);
  const list = y.months[month] ?? [];
  const fast = list.filter((x) => x.ramadan).map((x) => t(x.place));
  const heat = (c: number) => (isDark ? (c < 24 ? '#4A4032' : c < 30 ? '#6B4A1E' : '#8A4A16') : c < 24 ? '#F3E9D6' : c < 30 ? '#FBDDB0' : '#F8C08A');
  const blue = isDark ? '#7CC4EE' : '#0369A1';
  const good = (
      <Panel plain eyebrow="Where to go each month" title="Good weather, and not at its most expensive" sub="Warm afternoons and little rain, cheapest against their own usual price first.">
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
                <View style={[st.fill, { left: 0, width: `${(x.mm / y.wet[0].mm) * 100}%`, backgroundColor: '#0284C7' }]} />
              </View>
              <Text style={{ fontSize: 13.5, color: BODY(isDark) }}>{t('Driest in {0}', { 0: monthLong(x.dry) })} · {rain(x.dmm)}</Text>
            </Row>
          ))}
        </View>
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: BODY(isDark) }}>{t('Usual weather over past years, not a forecast.')}</Text>
      </Panel>
  );
  return <Columns colW={p.colW} left={<>{good}{p.colW ? wettest : null}</>} right={<>{warm}{p.colW ? null : wettest}</>} />;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  thumb: { width: 62, height: 62, borderRadius: 14, backgroundColor: '#E7DCC8' },
  bar: { height: 11, borderRadius: 99, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 99 },
  card: { height: 190, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' },
  badge: { position: 'absolute', left: 9, top: 9, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  chip: { minHeight: 44, minWidth: 54, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 },
});
