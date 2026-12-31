import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useSaving } from '../../lib/dataSaving';
import { fmtNum } from '../../lib/format';
import { t } from '../../lib/i18n';
import { SUBJECT } from '../../lib/palette';
import { askLive } from '../../lib/planeLive';
import { kmBetween, type PlaneSeen } from '../../lib/planeMath';
import { planeHigh } from '../../lib/planeWords';
import { planeTooFar } from '../../lib/latePlane';
import { usesMiles } from '../../lib/weatherDetail';
import { MayBeLate } from './MayBeLate';
import { LiveDot, type LivePal } from './LivePanel';

/** this near its airport and on the ground, the plane is there */
const HERE_KM = 12;

/**
 * Before you leave: where the very plane you are about to fly on is now (Oliver, 30 Dec 2026). Which plane it will be comes with
 * the flight's own answer; where it is, free from adsb.lol, asked by the phone. Not heard, or not yet known: nothing is shown.
 */
export default function PlaneBefore({ reg, from, code, over, p, dep, type, span, onHeard }: { onHeard?: (reg: string) => void; /** the time you are being told now */ dep: number; type?: string | null; span: (ms: number) => string; reg: string; from: { lat: number; lng: number }; /** the airport you leave from */ code: string; /** "Spain", "the Black Sea" */ over: (at: { lat: number; lng: number }) => string; p: LivePal }) {
  const inFront = useIsFocused(), saving = useSaving('data');
  const [seen, setSeen] = useState<{ reg: string; p: PlaneSeen } | null>(null);
  useEffect(() => {
    if (!inFront) return undefined;
    let on = true;
    const ask = async () => {
      if (AppState.currentState !== 'active') return;
      const now = await askLive(reg, 'reg');
      if (on && now) { setSeen({ reg, p: now }); onHeard?.(reg); }
    };
    void ask();
    const id = setInterval(() => void ask(), saving ? 300_000 : 60_000);
    return () => { on = false; clearInterval(id); };
  }, [reg, inFront, saving, onHeard]);
  const at = seen?.reg === reg ? seen.p : null;
  if (!at) return null;
  const km = kmBetween(at, from), mi = usesMiles();
  const here = at.ground && km < HERE_KM;
  // eslint-disable-next-line react-hooks/purity
  const late = planeTooFar(at, from, dep, Date.now(), type);
  const color = p.dark ? '#4FB3B8' : SUBJECT.travel.bg;
  const far = `${fmtNum(Math.round(mi ? km / 1.609344 : km))} ${mi ? 'mi' : 'km'}`;
  const big = here ? t('Your plane is here at {code}', { code }) : at.ground ? t('On the ground in {place}', { place: over(at) }) : t('Over {place}', { place: over(at) });
  const small = [reg, here ? null : t('{n} from {place}', { n: far, place: code }), at.ground || !at.altM ? null : planeHigh(at.altM)].filter(Boolean).join(' \u00b7 ');
  return (
    <View accessible style={{ marginTop: 14, gap: 10, borderWidth: 1.5, borderColor: p.LINE, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <RoutePlane size={34} color={color} turn={at.ground || at.track == null ? 0 : at.track - 90} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Text style={{ flexShrink: 1, color: p.SUB, fontSize: 14, fontWeight: '700' }}>{t('Your plane now')}</Text>
          <LiveDot color={color} size={8} />
        </View>
        <Text style={{ color: p.INK, fontSize: 19, lineHeight: 24, fontWeight: '900', letterSpacing: -0.3 }} numberOfLines={2}>{big}</Text>
        <Text style={{ color: p.SUB, fontSize: 14, lineHeight: 18 }}>{small}</Text>
      </View>
      </View>
      {late ? <MayBeLate late={late} span={span} /> : null}
    </View>
  );
}
