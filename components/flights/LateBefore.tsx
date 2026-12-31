import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { askBoard, boardKept, flightNo } from '../../lib/airportBoard';
import { FLIGHT_COLORS } from '../../lib/flightColors';
import { t } from '../../lib/i18n';
import { lateBefore, startsAt, type EarlierLeg } from '../../lib/latePlane';
import { airportTown } from '../../lib/legSlots';
import { kmBetween } from '../../lib/planeMath';
import { RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { LivePal } from './LivePanel';
import { MayBeLate } from './MayBeLate';

type P = { lat: number; lng: number };
/**
 * A flight that stops on the way (BR 67: Taipei, Bangkok, London). You get on in Bangkok, and it left Taipei two hours late: Taipei's
 * own free list knows hours before anybody tells you (Oliver's idea, 31 Dec 2026). Nothing is shown when it left on time.
 */
export default function LateBefore({ flight, from, to, at, place, due, dep, type, span, p }: { flight: string; from: string; to?: string | null; /** where you get on */ at: P; place: (code: string) => P | null; due: number; dep: number; type?: string | null; span: (ms: number) => string; p: LivePal }) {
  const inFront = useIsFocused(), [had, setHad] = useState<{ id: string; x: EarlierLeg | null } | null>(null);
  const id = `${flight} ${from} ${due} ${dep}`;
  useEffect(() => {
    const first = startsAt(flight, from);
    if (!inFront || !first.length) return undefined;
    let on = true;
    const ask = async () => {
      if (AppState.currentState !== 'active') return;
      for (const code of first) {
        const was = boardKept(code), start = place(code);
        const b = was && Date.now() - was.at < 8 * 60_000 ? was : await askBoard(code);
        const x = b && start ? lateBefore(b, { flight, from, to, due, dep, type, km: kmBetween(start, at) }) : null;
        if (!on) return;
        if (x || code === first[first.length - 1]) { setHad({ id, x }); if (x) return; }
      }
    };
    void ask();
    const timer = setInterval(() => void ask(), 10 * 60_000);
    return () => { on = false; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, inFront]);
  const x = had?.id === id ? had.x : null;
  if (!x) return null;
  return (
    <View accessible style={{ marginTop: 14, gap: 10, borderWidth: 1.5, borderColor: p.LINE, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <RoutePlane size={34} color={FLIGHT_COLORS.late} turn={0} />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text style={{ color: p.INK, fontSize: 19, lineHeight: 24, fontWeight: '900', letterSpacing: -0.3 }}>{t('Left {place} {n} late', { place: airportTown(x.code), n: span(x.by * 60_000) })}</Text>
          <Text style={{ color: p.SUB, fontSize: 14, lineHeight: 18 }}>{t('{flight} stops in {place} to pick you up', { flight: flightNo(flight), place: airportTown(from) })}</Text>
        </View>
      </View>
      <MayBeLate late={x.late} span={span} />
    </View>
  );
}
