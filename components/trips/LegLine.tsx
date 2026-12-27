import React from 'react';
import { Pressable, View } from 'react-native';
import { flightStatusColor } from '../../lib/flightColors';
import { applyLiveTimes, useLiveFlight } from '../../lib/flightStatus';
import { lightImpact } from '../../lib/haptics';
import { legTimes } from '../../lib/homeTime';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { TransportLeg } from '../../lib/tripExport';
import { PressableBounce } from '../Motion';
import type { TripCardColors } from './tripCardColors';

/**
 * One journey on the Plan, a slim line between two stays (Oliver, 27 Dec 2026: the trip as one line from top to bottom):
 * the icon sits on the line itself, then the number and the words. The arrow opens everything else about it.
 */
export function LegLine({ icon, code, text, dot, empty, c, expanded, onPress, onToggle, children }: {
  icon: string;
  /** the flight number or carrier, in bold ("TG 431") */
  code?: string;
  text: string;
  /** late or cancelled: its colour */
  dot?: string;
  /** nothing entered yet: an "add" line in the accent colour */
  empty?: boolean;
  c: TripCardColors;
  expanded?: boolean;
  onPress: () => void;
  onToggle?: () => void;
  children?: React.ReactNode;
}) {
  const rail = <View style={{ flex: 1, width: 2, borderRadius: 1, backgroundColor: c.btnBorder }} />;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        <PressableBounce
          scaleTo={0.98}
          wrapStyle={{ flex: 1 }}
          onPress={() => { lightImpact(); onPress(); }}
          accessibilityRole="button"
          accessibilityLabel={[code, text].filter(Boolean).join(' ')}
          style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 54, gap: 10 }}
        >
          <View style={{ width: 44, alignItems: 'center', gap: 3 }}>
            {rail}
            <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={empty ? c.deep : c.sub} />
            {rail}
          </View>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
            <Text style={{ flexShrink: 1, color: empty ? c.deep : c.sub, fontSize: 16, lineHeight: 21, fontWeight: empty ? '700' : '500' }} maxFontSizeMultiplier={1.5}>
              {code ? <Text style={{ color: c.ink, fontWeight: '800' }}>{`${code} `}</Text> : null}
              {/* the plus beside it says it already */ empty ? text.replace(/^\+\s*/, '') : text}
            </Text>
            {dot ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} /> : null}
          </View>
        </PressableBounce>
        {onToggle ? (
          <Pressable
            onPress={() => { lightImpact(); onToggle(); }}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={expanded ? t('Hide details') : t('Flight times')}
            style={({ pressed }) => ({ width: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
          </Pressable>
        ) : null}
      </View>
      {expanded && children ? <View style={{ paddingBottom: 8 }}>{children}</View> : null}
    </View>
  );
}

/** A flight with its number: "TG917 London 21:35 to Bangkok 15:00", with the live times on the day. */
export function FlightLine({ leg, homeZone, ...rest }: { leg: TransportLeg; homeZone: string } & Omit<React.ComponentProps<typeof LegLine>, 'icon' | 'code' | 'text' | 'dot'>) {
  const planned = legTimes(leg, homeZone);
  const live = useLiveFlight(leg.carrier, leg.date, planned.depart, planned.arrive);
  const lt = applyLiveTimes(planned, live);
  const cancelled = live?.flightStatus === 'cancelled' || Boolean(lt.cancelled);
  const delay = Math.round(Math.max(live?.depart.delay ?? 0, lt.delayMin ?? 0));
  const end = (place?: string | null, code?: string, time?: string | null) => [place || code, (time || '').split(' ')[0]].filter(Boolean).join(' ');
  const from = end(lt.departPlace, leg.fromCode, lt.departLocal || leg.departTime);
  const to = end(lt.arrivePlace, leg.toCode, lt.arriveLocal || leg.arriveTime);
  const route = from && to ? t('{0} to {1}', { 0: from, 1: to }) : from || to;
  const news = cancelled ? t('Cancelled') : delay >= 5 ? t('Late {n} min', { n: delay }) : null;
  return <LegLine {...rest} icon="airplane" code={leg.carrier?.trim()} text={[route, news].filter(Boolean).join(' · ') || t('Tap to add the time')} dot={news ? flightStatusColor(delay, cancelled) : undefined} />;
}
