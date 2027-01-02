import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from '../lib/TText';
import { t } from '../lib/i18n';
import { Tiles } from './FlipClock';

export type BoardCell = { k: string; label: string; value: string; /** "+1" */ more?: string; /** "09:00": the clock at home at that moment, always under a landing */ home?: string | null; /** under it, small */ note?: string; color?: string };
export const BOARD = '#0B0A09';
const LATE = '#FFB547', VERY = '#FF8A7A';
/** late on the board: amber from 15 minutes, red from 45, like everywhere else (lib/flightColors.ts) */
export const boardInk = (late: number, cancelled?: boolean) => (cancelled || late >= 45 ? VERY : late >= 15 ? LATE : undefined);

const flaps = (c: BoardCell) => c.value.length <= 5 && /^[\x20-\x7e]+$/.test(c.value);
/** how wide a line of cells is with digits this wide */
const lineW = (cells: BoardCell[], digit: number) => cells.reduce((n, c) => n + (flaps(c) ? [...c.value].reduce((m, x) => m + (x === ':' ? digit * 0.62 : digit) + 3, 0) : Math.max(56, c.value.length * digit * 0.5)) + (c.more ? 24 : 0), (cells.length - 1) * 14);

/** One line of an airport's old flap board: a small word over flipping letters (Oliver, 2 Jan 2027: "keep the flight board with the
 *  flippy downy design"). First cell at the start, last at the end; what is too long for flaps stands as plain big words. */
export function BoardTimes({ cells, big }: { cells: BoardCell[]; big?: boolean }) {
  const shown = cells.filter((c) => c.value);
  // the largest flaps that fit: on an open fold's narrow column the two times ran into each other
  const [w, setW] = useState(0), size = big && (!w || lineW(shown, 28) <= w) ? 'big' : big && lineW(shown, 23) <= w ? 'mid' : 'small';
  if (!shown.length) return null;
  return (
    <View onLayout={(e) => { const n = Math.round(e.nativeEvent.layout.width); setW((v) => (Math.abs(v - n) < 2 ? v : n)); }} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      {shown.map((c, i) => {
        const end = i > 0 && i === shown.length - 1;
        return (
          <View key={c.k} accessible accessibilityLabel={`${c.label} ${c.value} ${c.more ?? ''} ${c.home ? t('{time} at home', { time: c.home }) : ''} ${c.note ?? ''}`.trim()} style={{ flexShrink: 1, minWidth: 0, gap: 5, alignItems: end ? 'flex-end' : 'flex-start' }}>
            <Text numberOfLines={2} style={{ color: c.color ?? '#D5CCC0', fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: end ? 'right' : 'left' }} maxFontSizeMultiplier={1.3}>{c.label}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, direction: 'ltr' }}>
              {flaps(c) ? <Tiles text={c.value.toUpperCase()} big={size === 'big'} mid={size === 'mid'} color={c.color} /> : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c.color ?? '#FFFFFF', fontSize: size === 'big' ? 24 : 19, fontWeight: '900' }}>{c.value}</Text>}
              {c.more ? <Text style={{ color: c.color ?? '#D5CCC0', fontSize: 14, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{c.more}</Text> : null}
            </View>
            {c.home ? <Text numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 20, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: end ? 'right' : 'left' }} maxFontSizeMultiplier={1.3}>{t('{time} at home', { time: c.home })}</Text> : null}
            {c.note ? <Text numberOfLines={1} style={{ color: '#D5CCC0', fontSize: 13, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{c.note}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
