import React, { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../../lib/i18n';
import { clearCorner, type MapSpots, type Place } from '../../lib/mapCorner';
import type { PlaneNow, PlaneSeen } from '../../lib/planeMath';
import { planeFar, planeFast, planeHighLive } from '../../lib/planeWords';
import { isLive, LiveDot } from './LivePanel';
import Rolls from './Rolls';
import { useReduceMotion } from '../../lib/reduceMotion';
import { Text } from '../../lib/TText';

type Pal = { INK: string; SUB: string; LINE: string; CARD: string; dark?: boolean };

/** the way left, counted down between one look and the next at the speed the plane itself gave, so it is seen moving */
export function WayLeft({ pos, now }: { pos: PlaneNow; now: number }) {
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setAt(Date.now()), 1000); return () => clearInterval(id); }, []);
  const gone = Math.min(90_000, Math.max(0, at - Math.max(now, pos.at)));
  return <>{planeFar(Math.max(0, pos.left - ((pos.kmh ?? 0) * gone) / 3_600_000))}</>;
}

/**
 * The flight's facts on the full screen map (Oliver, 29 Dec 2026: "it shows the information of where the flight is and the speed
 * and everything ... in the opposite corner to where it's flying"): where it is, when it lands, how high, how fast, how far.
 * It keeps to the corner the plane and its line are not in, and moves when they come near. With no internet it says where the
 * plane was last heard, and when; a figure nobody sent is left out.
 */
export default function MapPlanePanel({ w, h, listen, pos, last, now, place, lastAt, leftText, lands, landsHome, color, p, due }: {
  /** no news that it has left: the card's own words */ due?: boolean;
  w: number; h: number; listen: (tell: (s: MapSpots) => void) => () => void; pos: PlaneNow | null; last: PlaneSeen | null; /** when the page last worked out where it is */ now: number; /** with its flag: the place it is, or was last heard */ place: { flag: string; name: string } | null; lastAt: string; leftText: string; lands: string; landsHome: string | null; color: string; p: Pal;
}) {
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const [tall, setTall] = useState(0);
  const [spots, setSpots] = useState<MapSpots | null>(null);
  useEffect(() => listen(setSpots), [listen]);
  const left = 14 + insets.left, right = 14 + insets.right;
  const slim = w - left - right < 560;
  const width = slim ? Math.min(w - left - right, 460) : 340;
  // under the close button and the route's name; above the home bar and the maps' own names
  const top = Math.max(insets.top, 12) + 66, low = h - Math.max(insets.bottom, 12) - 26 - tall;
  const far = w - right - width;
  const places: Place[] = slim
    ? [{ id: 'low', x: left, y: low }, { id: 'top', x: left, y: top }]
    : [{ id: 'low-left', x: left, y: low }, { id: 'low-right', x: far, y: low }, { id: 'top-right', x: far, y: top }, { id: 'top-left', x: left, y: top }];
  const [corner, setCorner] = useState<string | undefined>(undefined);
  const id = tall ? clearCorner(spots, places, width, tall, corner) : places[0].id;
  if (tall && spots && id !== corner) setCorner(id);
  const to = places.find((x) => x.id === id) ?? places[0];
  const [at] = useState(() => new Animated.ValueXY({ x: to.x, y: to.y }));
  const seen = useRef(false);
  useEffect(() => {
    if (!tall) return;
    if (still || !seen.current) at.setValue({ x: to.x, y: to.y });
    else Animated.spring(at, { toValue: { x: to.x, y: to.y }, damping: 20, stiffness: 150, mass: 1, useNativeDriver: true }).start();
    seen.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to.x, to.y, tall, !!spots]);
  const heard = pos ?? last;
  const facts = [
    heard?.altM ? { k: t('Height'), v: <Rolls v={heard.altM} at={heard.at} show={planeHighLive} /> } : null,
    heard?.kmh ? { k: t('Speed'), v: <Rolls v={heard.kmh} at={heard.at} show={planeFast} /> } : null,
  ].filter((x) => !!x);
  return (
    <Animated.View
      pointerEvents="none"
      accessible
      onLayout={(e) => setTall(Math.round(e.nativeEvent.layout.height))}
      style={{ position: 'absolute', left: 0, top: 0, width, opacity: tall ? 1 : 0, transform: at.getTranslateTransform(), backgroundColor: p.CARD, borderRadius: 24, padding: 16, gap: 12, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 8 }}
    >
      {place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontSize: pos ? 21 : 17, fontWeight: '900', letterSpacing: -0.3, color: p.INK }} numberOfLines={pos ? 1 : 2} adjustsFontSizeToFit={!!pos} minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>
          {place.flag} {pos ? t('Over {place} now', { place: place.name }) : t('Last heard over {place} at {time}', { place: place.name, time: lastAt })}
        </Text>
        {pos && isLive(pos.at, now) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <LiveDot color={p.dark ? '#4FB3B8' : '#0B6E73'} />
            <Text style={{ fontSize: 15, fontWeight: '900', color: p.dark ? '#4FB3B8' : '#0B6E73' }} maxFontSizeMultiplier={1.3}>{t('Live')}</Text>
          </View>
        ) : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Fact big k={due ? t('Due to land in') : t('Lands in')} v={leftText} color={color} p={p} />
        <Fact big k={t('Lands')} v={lands} sub={landsHome} color={color} p={p} />
      </View>
      {facts.length || pos ? (
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: p.LINE, paddingTop: 11 }}>
          {facts.map((x) => <Fact key={x.k} k={x.k} v={x.v} p={p} />)}
          {pos ? <Fact k={t('Distance left')} v={<WayLeft pos={pos} now={now} />} p={p} /> : null}
        </View>
      ) : null}
      {heard ? null : <Text style={{ fontSize: 14.5, lineHeight: 19, color: p.SUB }} maxFontSizeMultiplier={1.3}>{t('No receiver can hear the plane just now, so the map shows where its times put it.')}</Text>}
    </Animated.View>
  );
}

function Fact({ k, v, sub, big, color, p }: { k: string; v: React.ReactNode; sub?: string | null; big?: boolean; color?: string; p: Pal }) {
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: p.SUB }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{k}</Text>
      <Text style={{ fontSize: big ? 28 : 18.5, fontWeight: '900', letterSpacing: -0.4, color: color ?? p.INK }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} maxFontSizeMultiplier={1.3}>{v}</Text>
      {sub ? <Text style={{ fontSize: 14, color: p.SUB }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
    </View>
  );
}
