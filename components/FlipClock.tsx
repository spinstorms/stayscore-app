import { lateForColour } from '../lib/lateColour';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { flightStatusColor } from '../lib/flightColors';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import type { LegTimes } from '../lib/homeTime';
import { lightImpact } from '../lib/haptics';
import { setFlightBoardOpen } from '../lib/flightBoard';
import { t } from '../lib/i18n';

const MODE_KEY = 'stayodds_flipclock_mode_v1';
const POS_KEY = 'stayodds_flipclock_offset_v1';
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/** One flip tile: the digit folds in from the hinge whenever it changes. */
function FlipDigit({ ch, big, mid = false, color }: { ch: string; big: boolean; mid?: boolean; color?: string }) {
  const flip = useRef(new Animated.Value(1)).current;
  const prev = useRef(ch);
  useEffect(() => {
    if (prev.current === ch) return;
    prev.current = ch;
    flip.setValue(0);
    Animated.timing(flip, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [ch, flip]);
  const w = mid ? 23 : big ? 28 : 19;
  const h = mid ? 32 : big ? 40 : 27;
  return (
    <View style={[styles.tile, { width: w, height: h, borderRadius: big ? 6 : 5 }]}>
      <View style={[styles.tileTop, { height: h / 2 }]} />
      {/* fixed-size tile, so the digit stays its size too: with big text it was cut in half (Oliver's dad's iPad, 22 Dec) */}
      <Animated.Text
        allowFontScaling={false}
        style={[
          styles.digit,
          color ? { color } : null,
          { fontSize: mid ? 21 : big ? 27 : 17, lineHeight: h, fontFamily: MONO, transform: [{ perspective: 300 }, { scaleY: flip }] },
        ]}
      >
        {ch}
      </Animated.Text>
      <View style={[styles.hinge, { top: h / 2 }]} />
    </View>
  );
}

export function Tiles({ text, big, mid = false, color }: { text: string; big: boolean; mid?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: big || mid ? 3 : 2 }}>
      {text.split('').map((c, i) =>
        c === ':' ? (
          <Text key={`c${i}`} allowFontScaling={false} style={[styles.colon, color ? { color } : null, { fontSize: mid ? 18 : big ? 22 : 15, fontFamily: MONO }]}>
            :
          </Text>
        ) : (
          <FlipDigit key={`d${i}`} ch={c} big={big} mid={mid} color={color} />
        ),
      )}
    </View>
  );
}

/** "16:00 +1d" -> ["16:00", "+1d"] */
function splitTime(s?: string): [string, string] {
  if (!s) return ['', ''];
  const m = s.replace('≈', '').trim().match(/^(\d{1,2}:\d{2})\s*([+-]\d+d)?/);
  return m ? [m[1].padStart(5, '0'), m[2] || ''] : ['', ''];
}

/**
 * Corner flip clock on the trip map: when the next flight lands, in local time and at home.
 * In the air it becomes a countdown to landing. Two sizes (open / mini), remembered; tap the time for the full card.
 */
export function FlipClock({
  lt,
  carrier,
  toCode,
  inAir,
  countdown,
  top,
  right,
  onOpenCard,
  onHeight,
  strip = false,
  startMini = false,
}: {
  lt: LegTimes;
  carrier?: string;
  toCode?: string;
  inAir: boolean;
  countdown: string;
  top: number;
  right: number;
  onOpenCard: () => void;
  /** the strip's real height on screen, so the map keeps hotel cards out from under it (folded Duo, 9 Dec) */
  onHeight?: (h: number) => void;
  /** phones and the folded Duo: one slim row across the map, under the trip pills */
  strip?: boolean;
  /** a phone on its side (folded Duo in landscape): open as the small pill, the big clock left no map beside the trip
   * panel (Oliver's Duo 12 Dec 14:36: the LANDS card over the trip pills and the hotel plates) */
  startMini?: boolean;
}) {
  const [mini, setMini] = useState(startMini);
  const [now, setNow] = useState(Date.now());
  // drag it anywhere on the map: the offset from its corner is remembered
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const offset = useRef({ x: 0, y: 0 });
  useEffect(() => {
    AsyncStorage.getItem(POS_KEY)
      .then((v) => {
        const o = v ? JSON.parse(v) : null;
        if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) {
          offset.current = o;
          pan.setValue(o);
        }
      })
      .catch(() => undefined);
  }, [pan]);
  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderMove: (_e, g) => pan.setValue({ x: offset.current.x + g.dx, y: offset.current.y + g.dy }),
      onPanResponderRelease: (_e, g) => {
        const { width, height } = Dimensions.get('window');
        // keep it on screen: it starts top-right, so x can only go left (negative) and y down
        const x = Math.min(0, Math.max(-(width - 200), offset.current.x + g.dx));
        const y = Math.min(height - 360, Math.max(-120, offset.current.y + g.dy));
        offset.current = { x, y };
        Animated.spring(pan, { toValue: { x, y }, useNativeDriver: false, friction: 7 }).start();
        void AsyncStorage.setItem(POS_KEY, JSON.stringify(offset.current)).catch(() => undefined);
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;
  const dragStyle = { transform: pan.getTranslateTransform() };
  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then((v) => {
        if (!startMini) setMini(v === 'mini');
      })
      .catch(() => undefined);
  }, [startMini]);
  useEffect(() => {
    if (startMini) setMini(true);
  }, [startMini]);
  useEffect(() => {
    if (!inAir) return;
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [inAir]);
  const toggle = () => {
    lightImpact();
    setMini((m) => {
      void AsyncStorage.setItem(MODE_KEY, m ? 'open' : 'mini').catch(() => undefined);
      return !m;
    });
  };

  const [local, localDay] = splitTime(lt.arriveLocal);
  // landing in the same time zone as home (Reykjavik in winter): one clock, not the same time twice (Oliver 11 Dec)
  const [home] = lt.diffLabel === 'same time' ? [''] : splitTime(lt.arriveHome);
  const place = lt.arrivePlace || toCode || '';
  const est = Boolean(lt.estimated);
  let left = '';
  let pct = 0;
  if (inAir && lt.arrive && lt.depart) {
    const ms = Math.max(0, lt.arrive.getTime() - now);
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    left = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const total = lt.arrive.getTime() - lt.depart.getTime();
    pct = total > 0 ? Math.min(1, Math.max(0, (now - lt.depart.getTime()) / total)) : 0;
  }
  if (!local && !left) return null;

  if (mini) {
    const label = inAir && left ? `Lands in ${left.replace(/^0/, '')}` : `${local}${localDay ? ` ${localDay}` : ''} ${toCode || ''}${home ? ` · ${home} ${lt.homeName}` : ''}`;
    return (
      // Trip planner on phones (strip): the small pill keeps its place right under the trip pills. It used to keep a
      // dragged offset from the big clock and slide up behind the search bar (Oliver, 4 Dec).
      <Animated.View
        style={[styles.miniWrap, strip ? { top, left: 12, right: 12, alignItems: 'center' } : [{ top, right }, dragStyle]]}
        {...(strip ? {} : responder.panHandlers)}
      >
      <Pressable
        onPress={toggle}
        style={styles.mini}
        accessibilityRole="button"
        accessibilityLabel={`${label}. Show the flight clock`}
      >
        <Ionicons name="airplane" size={12} color="#FF8B5E" />
        <Text style={styles.miniText} numberOfLines={1}>
          {label}
        </Text>
        <Ionicons name="chevron-down" size={13} color="#E5DED6" />
      </Pressable>
      </Animated.View>
    );
  }

  if (strip) {
    const a11yS = inAir
      ? `${carrier || 'Flight'} lands in ${left}, at ${local} ${place} time${home ? `, ${home} ${lt.homeName}` : ''}`
      : `${carrier || 'Flight'} lands at ${local} ${place} time${home ? `, ${home} ${lt.homeName}` : ''}, ${countdown}`;
    return (
      <View style={[styles.strip, { top, right, left: 12 }]} accessibilityLabel={a11yS} onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
        <Pressable
          onPress={() => {
            lightImpact();
            onOpenCard();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Show the full flight card')}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}
        >
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            {/* "LANDS BKK" was cut to "LANDS B…" on the Duo (Oliver 4 Dec); the city is already under the time */}
            <Text style={styles.eyebrow} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {inAir ? 'LANDS IN' : 'LANDS'}
            </Text>
            <Text style={[styles.sub, { marginTop: 2 }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
              {inAir ? `${local} ${place}`.trim() : countdown || carrier || ''}
            </Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Tiles text={inAir && left ? left : local} big={false} mid />
            <Text style={styles.stripCap} numberOfLines={1}>
              {inAir ? 'to landing' : `${est ? '≈ ' : ''}${place || 'Local'}${localDay ? ` · ${localDay === '+1d' ? 'next day' : localDay}` : ''}`}
            </Text>
          </View>
          {home ? (
            <View style={{ alignItems: 'center' }}>
              <Tiles text={home} big={false} />
              <Text style={[styles.stripCap, { color: '#FF8B5E' }]} numberOfLines={1}>
                {lt.homeName}
              </Text>
            </View>
          ) : null}
        </Pressable>
        {/* the full-screen flight board (tent-mode view) on any phone */}
        <Pressable onPress={() => { lightImpact(); setFlightBoardOpen(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Open the full-screen flight board')} style={{ marginRight: 10 }}>
          <Ionicons name="expand" size={16} color="#FFFFFF" />
        </Pressable>
        <Pressable onPress={toggle} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Make the flight clock smaller')}>
          <Ionicons name="chevron-up" size={15} color="#C9BFB3" />
        </Pressable>
      </View>
    );
  }

  const a11y = inAir
    ? `${carrier || 'Flight'} lands in ${left}, at ${local} ${place} time, ${home} ${lt.homeName}`
    : `${carrier || 'Flight'} lands at ${local} ${place} time, ${home ? `${home} ${lt.homeName}, ` : ''}${countdown}`;
  return (
    <Animated.View style={[styles.box, { top, right }, dragStyle]} accessibilityLabel={a11y} accessibilityHint={t('Drag to move it')} {...responder.panHandlers}>
      <View style={styles.headRow}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          {inAir ? 'LANDS IN' : `LANDS ${toCode || ''}`}
        </Text>
        {/* the flight number sits under the clock now: beside "LANDS IN" it was cut to "BA…" (Oliver 11 Dec) */}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => { lightImpact(); setFlightBoardOpen(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Open the full-screen flight board')} style={{ marginRight: 8 }}>
          <Ionicons name="expand" size={15} color="#FFFFFF" />
        </Pressable>
        <Pressable onPress={toggle} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Make the flight clock smaller')}>
          <Ionicons name="chevron-up" size={15} color="#C9BFB3" />
        </Pressable>
      </View>
      <Pressable
        onPress={() => {
          lightImpact();
          onOpenCard();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('Show the full flight card')}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 3, marginTop: 7 }}>
          <Tiles text={inAir && left ? left : local} big />
        </View>
        {inAir ? (
          <View style={styles.track}>
            <View style={[styles.trackFill, { width: `${Math.round(pct * 100)}%` as `${number}%`, backgroundColor: flightStatusColor(lateForColour(lt, true), Boolean((lt as { cancelled?: boolean }).cancelled)) }]} />
          </View>
        ) : (
          <Text style={styles.sub}>
            {`${est ? '≈ ' : ''}Local time${place ? ` · ${place}` : ''}`}
            {localDay ? <Text style={styles.dayTag}>{`  ${localDay === '+1d' ? 'next\u00A0day' : localDay === '-1d' ? 'day\u00A0before' : localDay}`}</Text> : null}
          </Text>
        )}
        {inAir ? <Text style={styles.sub}>{`Lands ${local}${place ? ` ${place}` : ''}`}</Text> : null}
        {carrier ? <Text style={[styles.sub, { color: '#B9AFA4', fontWeight: '800' }]} numberOfLines={1}>{carrier}</Text> : null}
        {home ? (
          <>
            <View style={styles.divider} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Tiles text={home} big={false} />
              <Text style={styles.homeTag}>{lt.homeName}</Text>
            </View>
            <Text style={styles.sub}>{inAir ? 'Home time at landing' : `Home time · ${countdown}`}</Text>
          </>
        ) : !inAir ? (
          <Text style={styles.sub}>{countdown}</Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    width: 176,
    backgroundColor: 'rgba(14,16,20,0.92)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 11,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { color: '#FF8B5E', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  carrier: { flex: 1, textAlign: 'right', color: '#B9AFA4', fontSize: 11, fontWeight: '800' },
  tile: { backgroundColor: '#1E2126', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  tileTop: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: '#2A2D33' },
  hinge: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(0,0,0,0.65)' },
  digit: { color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
  colon: { color: '#FFFFFF', fontWeight: '700', paddingHorizontal: 1 },
  dayTag: { color: '#7CC4FF', fontSize: 11, fontWeight: '900', marginLeft: 2 },
  homeTag: { color: '#E5DED6', fontSize: 11, fontWeight: '800' },
  sub: { color: '#C9BFB3', fontSize: 11.5, fontWeight: '600', marginTop: 5 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.12)', marginVertical: 8 },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 7, overflow: 'hidden' },
  trackFill: { height: 4, backgroundColor: '#FF8B5E' },
  miniWrap: { position: 'absolute' },
  strip: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // solid: at 92% the map's ASIA label and the route showed through between the digits (final QA 12 Dec)
    backgroundColor: '#0E1014',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  stripCap: { color: '#C9BFB3', fontSize: 11, fontWeight: '800', marginTop: 3, maxWidth: 110 },
  mini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 260,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(14,16,20,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  miniText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', fontFamily: MONO },
});
