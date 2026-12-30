import { Image as ExpoImage, type ImageRef } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { captureRef } from 'react-native-view-shot';
import { brandLogoSource, faintLogoTint } from '../lib/widgetSync';
import { FAINT_LOGO_TINT, LIGHT_LOGOS } from './BrandPlate';
import { FLAG_IMAGES } from '../lib/flagImages';
import { Ionicons } from '@expo/vector-icons';

/**
 * Map pins as white plates (hotel brand logo, name, StayOdds %) that the MAP itself places, so they stay glued to
 * the hotel while the map pans, zooms, tilts or flies (overlay views drawn from the camera drift on Apple's 3D
 * globe). Each plate is drawn once off screen, captured to a picture, and handed to the map as the pin's icon.
 * Until a plate is ready the caller shows its normal % pill, so nothing is ever missing.
 */
export type LogoPinItem = {
  id: string;
  brand?: string | null;
  name: string;
  pct?: number | null;
  /** the price a night for the chosen dates ("£480"), in a dark chip after the % (Map's prices for your dates) */
  price?: string | null;
  /** stop number(s) on trip maps, e.g. "1" or "2–3" */
  num?: string | null;
  /** show the hotel name next to the logo (Explore map); trip maps show the name only when there is no logo */
  showName?: boolean;
  selected?: boolean;
  /** a plain coloured pill instead of a hotel plate (Android airports, planes, flight labels: Google Maps has no
   * text markers, so without a picture they showed its default red pin; iPhone draws these as text annotations) */
  pill?: { text: string; bg: string; ink?: string };
  /** a round country flag with its name under it (Passport and trip maps, like Tripsy's visited countries; Oliver 15 Dec) */
  flag?: { iso: string; emoji: string; label: string; /** the name over the flag, where another flag stands on its place underneath */ above?: boolean };
  /** a plane in flight: a white plane with a dark edge and no box (Oliver, 27 Dec 2026: "why is it in a box?"), its nose turned to
   * `turn` (0 north, 90 east), and what it is over written under it */
  jet?: { turn: number; label?: string };
  /** a place's round picture (airport, town, shops) in a white ring, no words */
  dot?: { icon: string; bg: string; ink?: string };
  /** a small round country flag inside the hotel's plate, next to its number (trip maps across countries; Oliver 15 Dec:
   * "put the flags next to the hotel logos... combine it into one logo") */
  badge?: string | null;
  /** a smaller plate for small maps (folded Duo, a phone on its side): number, a smaller logo and a smaller % */
  compact?: boolean;
  /** stands this many points higher on a thin stem, so its plate clears another one right beside it (comparison map) */
  lift?: number;
};

/** w / h: the picture's size in points (with its shadow room), so the map can keep other labels off it */
export type LogoPinIcon = { ref: ImageRef; anchor: { x: number; y: number }; w?: number; h?: number; fallback?: boolean };

const PAD = 7; // transparent room around the plate for its shadow

/**
 * expo-maps draws every iPhone map icon in a fixed 50 x 50 pt box, which squashes the wide plates. Build 32 patched
 * the source but shipped expo-maps' prebuilt framework, so the patch never ran (its bridge still said mapIconsFullSize):
 * only a build whose bridge has mapIconsFullSizeV2 (expo-maps really built from source) gets the wide plates. Otherwise the plate is a 50 pt square badge (logo above the %), drawn exactly that size so nothing stretches.
 * Android and patched iPhone builds draw icons at their own size: big wide plates.
 */
const FULL_SIZE: boolean = (() => {
  if (Platform.OS !== 'ios') return true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    const b = requireOptionalNativeModule('StayOddsWidgetBridge') as { mapIconsFullSizeV2?: () => boolean } | null;
    return typeof b?.mapIconsFullSizeV2 === 'function' ? !!b.mapIconsFullSizeV2() : false;
  } catch {
    return false;
  }
})();
/** the native view instance (newer React Native types View as a function component) */
type ViewRef = React.ComponentRef<typeof View>;
const SQ = 50;
const FLAG = 44;
const TIP = 6;
const cache = new Map<string, LogoPinIcon>();
const fails = new Map<string, number>();
/** plates captured with the hotel's name because the logo hadn't drawn: drawn again (with the logo) up to 3 times */
const nameRetries = new Map<string, number>();
const retryDue = new Set<string>();
/**
 * How many screens currently show each picture. Pictures are native images whose size counts against the app's
 * JavaScript memory, so the cache is capped (Dec 2026 iPad crash after ~75 min on the map): once it holds more
 * than MAX_CACHED, the oldest pictures that no open map is showing are dropped (and drawn again if needed).
 */
const inUse = new Map<string, number>();
const MAX_CACHED = 240;
/** a plane in flight on every map: white with a dark edge and no box, its nose turned to `turn` (0 north, 90 east) */
export function JetMark({ turn, size = 38, box = SQ }: { turn: number; size?: number; box?: number }) {
  const glyph = (color: string, x: number, y: number) => (
    <Ionicons key={`${x}|${y}`} name="airplane" size={size} color={color} style={{ position: 'absolute', left: (box - size) / 2 + x, top: (box - size) / 2 + y }} />
  );
  return (
    <View style={{ width: box, height: box, transform: [{ rotate: `${turn - 90}deg` }] }}>
      {[[-2, 0], [2, 0], [0, -2], [0, 2], [-1.4, -1.4], [1.4, 1.4], [-1.4, 1.4], [1.4, -1.4]].map(([x, y]) => glyph('#0A1024', x, y))}
      {glyph('#FFFFFF', 0, 0)}
    </View>
  );
}

function trimCache() {
  if (cache.size <= MAX_CACHED) return;
  for (const k of cache.keys()) {
    if (cache.size <= MAX_CACHED) break;
    if (inUse.get(k)) continue;
    cache.delete(k);
    fails.delete(k);
    nameRetries.delete(k);
    retryDue.delete(k);
  }
}
const keyOf = (i: LogoPinItem) =>
  [FULL_SIZE ? 'w2' : 's3', i.id, i.brand || '', i.pct ?? '', i.price ?? '', i.num ?? '', i.showName ? 1 : 0, i.selected ? 1 : 0, i.pill ? `${i.pill.text}~${i.pill.bg}${i.pill.ink ?? ''}` : '', i.dot ? `d1:${i.dot.icon}~${i.dot.bg}${i.dot.ink ?? ''}` : '', i.jet ? `j1:${i.jet.turn}~${i.jet.label ?? ''}` : '', i.flag ? `f4:${i.flag.iso}~${i.flag.label}${i.flag.above ? '^' : ''}` : '', i.badge ? `b:${i.badge}` : '', i.compact ? 'c' : '', i.lift ? `l${i.lift}` : ''].join('|');

function shortName(name: string): string {
  // never cut with "…": the plate shows the full first part of the name on up to two lines
  return name.split(/[,(—–]/)[0].trim();
}

function Plate({ item, onReady }: { item: LogoPinItem; onReady: (view: ViewRef, w: number, h: number, withLogo: boolean) => void }) {
  const ref = useRef<ViewRef>(null);
  const logo = brandLogoSource(item.brand, item.id, false);
  const dims = logo ? Image.resolveAssetSource(logo) : null;
  const ratio = dims && dims.height && dims.width ? dims.width / dims.height : 3;
  // the box always has the logo's own shape. Before (Oliver 10 Dec, Seoul): very wide logos (Grand Hyatt is 7:1,
  // Banyan Tree 9:1) got a 120 x 26 box; the decoded picture filled its height and was cut at both sides
  // ("AND | HYA", "YAN T", "OUR POINT"). Now a wide logo gets up to 160 pt and a shorter box instead.
  const cp = !!item.compact && FULL_SIZE;
  const maxH = FULL_SIZE ? (cp ? 18 : 26) : 17;
  const maxW = FULL_SIZE ? (cp ? (ratio > 4.5 ? 96 : 72) : ratio > 4.5 ? 160 : 120) : 42;
  const logoW = logo ? Math.min(maxW, ratio * maxH) : 0;
  const logoH = logo ? logoW / ratio : 0;
  const [laidOut, setLaidOut] = useState<{ w: number; h: number } | null>(null);
  const flagIso = item.flag ? item.flag.iso : item.badge && FULL_SIZE && !item.pill ? item.badge : null;
  const flagImg = flagIso ? FLAG_IMAGES[flagIso.toUpperCase()] : undefined;
  // a flag picture is captured only once it has drawn. fadeDuration 0: Android fades a picture in over 0.3 s, and the copy was
  // taken part way through (washed-out flags and thin logos on the map, 30 Dec 2026)
  const [flagDrawn, setFlagDrawn] = useState(!flagImg);
  const [logoDone, setLogoDone] = useState(!logo);
  // Oliver 7 Dec: the first trip's pin again came out without its logo. The hotel logos are now inline pictures
  // (decoded on first use), and the 800 ms safety net captured the plate before the cold logo was painted. So the
  // logo is decoded first (loadAsync), the plate draws the decoded picture, and only then is it captured.
  const [decoded, setDecoded] = useState<ImageRef | null>(null);
  useEffect(() => {
    if (!logo) return;
    let live = true;
    ExpoImage.loadAsync(logo as never)
      .then((r) => { if (live) setDecoded(r); })
      .catch(() => { if (live) setLogoDone(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.brand]);
  const fired = useRef(false);
  // safety net: if a logo never reports it is shown, capture anyway after 1.5 s, with the hotel's name in its place
  // (never an empty white plate: a logo that failed or came late used to leave a blank gap, Oliver 12 Dec); the
  // plate is drawn again with the logo a few seconds later
  useEffect(() => {
    if (logoDone) return;
    const t = setTimeout(() => setLogoDone(true), 1500);
    return () => clearTimeout(t);
  }, [logoDone]);
  // onReady is a new function on every parent render; keep the latest in a ref so a re-render doesn't restart or
  // cancel the capture. Before (9 Dec, Android Trips map): the ticking flip clock / live flight re-rendered the map
  // inside the 220 ms wait, the cleanup cancelled the timer after `fired` was already set, so the plate was never
  // captured and every stop fell back to Google's plain red pin.
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  useEffect(() => {
    if (fired.current || !laidOut || !logoDone || !flagDrawn) return;
    // the logo has been displayed (expo-image onDisplay); wait a few frames so it is painted before the capture
    // (60 ms sometimes caught the plate before its logo, Dec 2026)
    const t = setTimeout(() => {
      if (fired.current || !ref.current) return;
      fired.current = true;
      onReadyRef.current(ref.current, laidOut.w, laidOut.h, !!logo && !!decoded);
    }, logo ? 220 : 60);
    return () => clearTimeout(t);
  }, [laidOut, logoDone, logo, decoded, flagDrawn]);
  // the logo drawn only once it has been decoded; until then (or if it failed) the plate carries the name instead
  const logoShown = !!logo && !!decoded;
  const showName = item.showName || !logo || (logoDone && !decoded);
  // pale one-colour logos in a deeper shade of their own colour, white or cream ones on a small dark chip (as BrandPlate)
  const lightLogo = LIGHT_LOGOS.has(item.id);
  const tint = FAINT_LOGO_TINT[item.id] ?? (lightLogo ? undefined : faintLogoTint(item.brand, item.id));
  const logoImg = (w: number, h: number) =>
    !decoded ? (
      <View style={{ width: w, height: h }} />
    ) : tint ? (
      <View style={{ width: w, height: h }}>
        {[0, 1, 2].map((i) => (
          <Image key={i} fadeDuration={0} source={logo as never} style={{ position: 'absolute', width: w, height: h, tintColor: tint }} resizeMode="contain" onLoad={i === 0 ? () => setLogoDone(true) : undefined} onError={i === 0 ? () => setLogoDone(true) : undefined} />
        ))}
      </View>
    ) : (
      <ExpoImage source={decoded} style={{ width: w, height: h }} contentFit="contain" transition={0} onDisplay={() => setLogoDone(true)} onError={() => setLogoDone(true)} />
    );
  const bg = '#FFFFFF';
  if (item.flag) {
    // a round flag in a white ring, the country's name under it with a dark outline so it reads on any map
    return (
      <View
        ref={ref}
        collapsable={false}
        style={styles.flagWrap}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setLaidOut((o) => (o && Math.abs(o.w - w) < 0.5 && Math.abs(o.h - h) < 0.5 ? o : { w, h }));
        }}
      >
        {item.flag.label && item.flag.above ? <Text style={styles.flagLabel} numberOfLines={2} allowFontScaling={false}>{item.flag.label}</Text> : null}
        <View style={[styles.flagRing, item.flag.label ? null : { width: 26, height: 26, borderRadius: 13, padding: 2 }]}>
          <View style={styles.flagDisc}>
            {flagImg ? (
              <Image fadeDuration={0} source={{ uri: flagImg }} style={StyleSheet.absoluteFill} onLoad={() => setFlagDrawn(true)} onError={() => setFlagDrawn(true)} />
            ) : (
              <Text style={styles.flagEmoji} allowFontScaling={false}>{item.flag.emoji}</Text>
            )}
          </View>
        </View>
        {item.flag.label && !item.flag.above ? <Text style={styles.flagLabel} numberOfLines={2} allowFontScaling={false}>{item.flag.label}</Text> : null}
      </View>
    );
  }
  if (item.jet) {
    // expo-maps draws an iPhone picture in a 50 point square on the oldest builds, so the plane alone is exactly that
    return (
      <View ref={ref} collapsable={false} style={{ alignItems: 'center', alignSelf: 'flex-start' }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setLaidOut((o) => o || { w, h }); }}>
        <JetMark turn={item.jet.turn} />
        {item.jet.label && FULL_SIZE ? <Text style={[styles.flagLabel, { marginTop: -4, maxWidth: 260 }]} numberOfLines={1} allowFontScaling={false}>{item.jet.label}</Text> : null}
      </View>
    );
  }
  if (item.dot) {
    return (
      <View ref={ref} collapsable={false} style={{ width: SQ, height: SQ, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' }} onLayout={() => setLaidOut((o) => o || { w: SQ, h: SQ })}>
        <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2.5, borderColor: '#FFFFFF', backgroundColor: item.dot.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={item.dot.icon as never} size={17} color={item.dot.ink ?? '#FFFFFF'} />
        </View>
      </View>
    );
  }
  if (item.pill) {
    return (
      <View
        ref={ref}
        collapsable={false}
        style={styles.pillWrap}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setLaidOut((o) => (o && Math.abs(o.w - w) < 0.5 && Math.abs(o.h - h) < 0.5 ? o : { w, h }));
        }}
      >
        <View style={[styles.pill, { backgroundColor: item.pill.bg }]}>
          <Text style={[styles.pillText, item.pill.ink ? { color: item.pill.ink } : null]} numberOfLines={1}>{item.pill.text}</Text>
        </View>
      </View>
    );
  }
  if (!FULL_SIZE) {
    // exactly 50 x 50 pt: the box (logo above the %), then the tip
    return (
      <View ref={ref} collapsable={false} style={styles.sqWrap} onLayout={() => setLaidOut((o) => o || { w: SQ, h: SQ })}>
        <View style={[styles.sqBox, item.selected && { borderWidth: 2, borderColor: '#E8501A' }]}>
          {logo && !showName ? (
            logoImg(logoW, logoH)
          ) : (
            // no brand logo: the name on up to two lines ("Old / Rectory"), shrinking to fit, never cut to "The Ol"
            <Text style={styles.sqName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
              {shortName(item.name).replace(/^(the|hotel)\s+/i, '')}
            </Text>
          )}
          {item.pct != null ? <Text style={styles.sqPct}>{item.pct}%</Text> : null}
        </View>
        <View style={[styles.tip, { borderTopColor: bg, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 7 }]} />
      </View>
    );
  }
  return (
    <View
      ref={ref}
      collapsable={false}
      style={styles.wrap}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setLaidOut((o) => (o && Math.abs(o.w - w) < 0.5 && Math.abs(o.h - h) < 0.5 ? o : { w, h }));
      }}
    >
      <View style={[styles.plate, cp && styles.plateCp, { backgroundColor: bg }, item.selected && { borderWidth: 2, borderColor: '#E8501A' }]}>
        {item.num ? (
          <View style={[styles.num, cp && styles.numCp]}>
            <Text style={[styles.numText, cp && { fontSize: 11.5 }]}>{item.num}</Text>
          </View>
        ) : null}
        {item.badge && flagImg ? (
          <View style={[styles.badge, cp && styles.badgeCp]}>
            <Image fadeDuration={0} source={{ uri: flagImg }} style={StyleSheet.absoluteFill} onLoad={() => setFlagDrawn(true)} onError={() => setFlagDrawn(true)} />
          </View>
        ) : null}
        {logo && (logoShown || !logoDone) ? (
          <View style={[styles.logoBox, cp && { height: 22 }, lightLogo && styles.darkChip]}>
            {logoImg(logoW, logoH)}
          </View>
        ) : null}
        {showName ? (
          <Text style={[styles.name, cp && styles.nameCp]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
            {shortName(item.name)}
          </Text>
        ) : null}
        {item.pct != null ? <Text style={[styles.pct, cp && styles.pctCp]}>{item.pct}%</Text> : null}
        {item.price ? (
          <View style={[styles.priceChip, cp && styles.priceChipCp]}>
            <Text style={[styles.priceText, cp && styles.priceTextCp]}>{item.price}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.tip, { borderTopColor: bg }]} />
      {item.lift ? <View style={{ width: 3, height: item.lift, marginTop: -3, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: bg }} /> : null}
    </View>
  );
}

/**
 * The on-screen size of a hotel's plate (without its shadow room), worked out the way Plate lays it out, so the map
 * can tell two plates apart before their pictures exist: `w` wide, centred on the hotel, `up` points above it (the
 * tip is the hotel's point). Used by the Explore map's overlap clustering (lib/mapCluster.ts).
 */
const plateBoxCache = new Map<string, { w: number; up: number; down: number }>();
export function plateBoxFor(item: { id: string; brand?: string | null; name: string; pct?: number | null; price?: string | null; selected?: boolean }): { w: number; up: number; down: number } {
  const k = `${FULL_SIZE ? 1 : 0}|${item.id}|${item.brand || ''}|${item.pct ?? ''}|${item.price ?? ''}|${item.selected ? 1 : 0}`;
  const hit = plateBoxCache.get(k);
  if (hit) return hit;
  let box: { w: number; up: number; down: number };
  if (!FULL_SIZE) {
    box = { w: SQ, up: SQ, down: 0 };
  } else {
    const logo = brandLogoSource(item.brand, item.id, false);
    const dims = logo ? Image.resolveAssetSource(logo) : null;
    const ratio = dims && dims.height && dims.width ? dims.width / dims.height : 3;
    const logoW = logo ? Math.min(ratio > 4.5 ? 160 : 120, ratio * 26) : 0;
    // the name shows only without a logo: 14 pt heavy, up to 150 pt on two lines
    const nameW = logo ? 0 : Math.min(150, shortName(item.name).length * 7.6);
    // the % in 20 pt heavy: about 12.5 pt a digit and 17 for the sign
    const pctW = item.pct != null ? String(item.pct).length * 12.5 + 17 : 0;
    // the price chip: 15 pt heavy, about 9 pt a character plus 14 of padding
    const priceW = item.price ? item.price.length * 9 + 14 : 0;
    const parts = [logoW, nameW, pctW, priceW].filter((x) => x > 0);
    const w = 8 + 11 + parts.reduce((a, b) => a + b, 0) + 6 * Math.max(0, parts.length - 1) + (item.selected ? 4 : 0);
    box = { w: Math.round(w), up: 44 + TIP + (item.selected ? 4 : 0), down: 0 };
  }
  if (plateBoxCache.size > 2000) plateBoxCache.clear();
  plateBoxCache.set(k, box);
  return box;
}

/**
 * Pictures for the given pins. Returns the ready icons by id (from a shared cache) and an off-screen element to
 * render anywhere in the tree (it draws the plates still to be captured, a few at a time).
 */
/** true when map plates are drawn at their own size (wide plates with the stop number badge), false for 50 pt squares */
export const LOGO_PINS_FULL_SIZE = FULL_SIZE;

export function useLogoPinIcons(items: LogoPinItem[], enabled = true): { icons: Record<string, LogoPinIcon>; factory: React.ReactNode } {
  const [, bump] = useState(0);
  const busy = useRef(new Set<string>());
  const wanted = useMemo(() => (enabled ? items : []), [enabled, items]);
  // still to draw: new plates, and plates first drawn with the name whose logo is due another try
  const pending = wanted.filter((i) => !cache.has(keyOf(i)) || retryDue.has(keyOf(i))).slice(0, 6);

  const done = useCallback(async (item: LogoPinItem, view: ViewRef, w: number, h: number, withLogo: boolean) => {
    const k = keyOf(item);
    try {
      const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
      const img = await ExpoImage.loadAsync(uri.startsWith('file://') ? uri : `file://${uri}`);
      // the tip's point is at the bottom of the plate, PAD above the picture's lower edge
      const fallback = !item.pill && !item.jet && !item.dot && !withLogo && !!brandLogoSource(item.brand, item.id, false);
      retryDue.delete(k);
      // a retry that still has no logo keeps the name plate already on the map
      if (!(fallback && cache.get(k))) cache.set(k, { ref: img, anchor: item.jet ? { x: 0.5, y: h > 0 ? SQ / 2 / h : 0.5 } : item.flag && !item.flag.label ? { x: 0.5, y: 0.5 } : item.flag ? { x: 0.5, y: h > 0 ? (item.flag.above ? 1 - (PAD + FLAG / 2) / h : (PAD + FLAG / 2) / h) : 0.3 } : item.pill || item.dot ? { x: 0.5, y: 0.5 } : { x: 0.5, y: FULL_SIZE && h > 0 ? Math.min(1, (h - PAD) / h) : 1 }, w, h, fallback });
      if (fallback) {
        const n = (nameRetries.get(k) || 0) + 1;
        nameRetries.set(k, n);
        if (n <= 3) setTimeout(() => { retryDue.add(k); bump((x) => x + 1); }, 3000 * n);
      }
      trimCache();
    } catch {
      // leave it to the normal % pill, and try again a little later (up to 3 times) rather than giving up for good
      const n = (fails.get(k) || 0) + 1;
      fails.set(k, n);
      cache.set(k, null as unknown as LogoPinIcon);
      if (n < 3) setTimeout(() => { cache.delete(k); bump((x) => x + 1); }, 4000 * n);
    } finally {
      busy.current.delete(k);
      bump((n) => n + 1);
    }
  }, []);

  // mark this screen's pictures as in use, so trimming never drops one that is on a map right now
  useEffect(() => {
    const keys = wanted.map(keyOf);
    keys.forEach((k) => inUse.set(k, (inUse.get(k) || 0) + 1));
    trimCache();
    return () => {
      keys.forEach((k) => {
        const n = (inUse.get(k) || 1) - 1;
        if (n > 0) inUse.set(k, n);
        else inUse.delete(k);
      });
    };
  }, [wanted]);

  const icons: Record<string, LogoPinIcon> = {};
  for (const i of wanted) {
    const c = cache.get(keyOf(i));
    if (c) icons[i.id] = c;
  }

  const factory = pending.length ? (
    <View pointerEvents="none" style={styles.offscreen}>
      {pending.map((item) => {
        const k = keyOf(item);
        return (
          <Plate
            key={k}
            item={item}
            onReady={(v, w, h, withLogo) => {
              if (busy.current.has(k)) return;
              busy.current.add(k);
              void done(item, v, w, h, withLogo);
            }}
          />
        );
      })}
    </View>
  ) : null;

  return { icons, factory };
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: 0, top: 0, width: 600, alignItems: 'flex-start', zIndex: -1 },
  wrap: { padding: PAD, paddingBottom: PAD, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'transparent' },
  plate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingVertical: 4,
    paddingLeft: 8,
    paddingRight: 11,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  badge: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)', backgroundColor: '#EEE' },
  badgeCp: { width: 19, height: 19, borderRadius: 9.5 },
  num: { minWidth: 24, height: 24, paddingHorizontal: 5, borderRadius: 12, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  plateCp: { minHeight: 32, gap: 4, paddingVertical: 3, paddingLeft: 5, paddingRight: 7, borderRadius: 10 },
  numCp: { minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10 },
  nameCp: { fontSize: 11.5, lineHeight: 13, maxWidth: 96 },
  pctCp: { fontSize: 14, letterSpacing: -0.3 },
  darkChip: { backgroundColor: 'rgba(27,23,20,0.94)', borderRadius: 6, paddingHorizontal: 4 },
  logoBox: { height: 30, justifyContent: 'center' },
  name: { color: '#1B1A17', fontSize: 14, lineHeight: 16, fontWeight: '900', letterSpacing: -0.2, maxWidth: 150, flexShrink: 1 },
  pct: { color: '#E8501A', fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  priceChip: { backgroundColor: '#1B1A17', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3 },
  priceChipCp: { borderRadius: 7, paddingHorizontal: 5, paddingVertical: 2 },
  priceText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  priceTextCp: { fontSize: 12 },
  flagWrap: { padding: PAD, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'transparent' },
  flagRing: { width: FLAG, height: FLAG, borderRadius: FLAG / 2, backgroundColor: '#FFFFFF', padding: 3, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  flagDisc: { flex: 1, borderRadius: FLAG / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9E2D8' },
  // an emoji flag is a rectangle: drawn big and centred, the circle crops it to a round flag
  flagEmoji: { fontSize: Platform.OS === 'ios' ? 48 : 44, lineHeight: Platform.OS === 'ios' ? 56 : 52, textAlign: 'center', width: 70, marginTop: Platform.OS === 'ios' ? 2 : 0 },
  flagLabel: {
    marginTop: 3, color: '#FFFFFF', fontSize: 15, lineHeight: 18, fontWeight: '900', textAlign: 'center', paddingHorizontal: 4, maxWidth: 168,
    textShadowColor: 'rgba(0,0,0,0.95)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 },
  },
  pillWrap: { padding: 4, alignSelf: 'flex-start', backgroundColor: 'transparent' },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3 },
  pillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  sqWrap: { width: SQ, height: SQ, alignItems: 'center', backgroundColor: 'transparent' },
  sqBox: { width: SQ, height: SQ - 7, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 3 },
  sqName: { color: '#1B1A17', fontSize: 11, lineHeight: 12, fontWeight: '900', textAlign: 'center', maxWidth: 44 },
  sqPct: { color: '#E8501A', fontSize: 15, fontWeight: '900', letterSpacing: -0.4, lineHeight: 17 },
  tip: {
    width: 0,
    height: 0,
    borderLeftWidth: TIP,
    borderRightWidth: TIP,
    borderTopWidth: TIP + 2,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -0.5,
  },
});
