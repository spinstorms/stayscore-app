import * as Clipboard from 'expo-clipboard';
import { Image as ExpoImage } from 'expo-image';
import React, { useState } from 'react';
import { I18nManager, Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { cityPhoto, cityPhotoCredit, countryPhoto, countryPhotoCredit, countryPhotoOnline } from '../../lib/countryPhotos';
import { FLIGHT_COLORS } from '../../lib/flightColors';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { planePhotos } from '../../lib/planePhotos';
import { Ionicons, RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { AirlineBadge } from '../AirlineBadge';
import { useFS } from '../FlightsScreen';

/** the pieces of the flight card (Oliver chose design A and asked for the whole box to match, 27 Dec 2026): your plane on
 *  top, both airports side by side like a boarding pass, the small facts in one slim row */

/** a flight colour as writing: the bright ones are too pale to read on a white card */
export function flightInk(color: string, dark: boolean): string {
  if (dark) return color;
  return color === FLIGHT_COLORS.onTime ? '#14804A' : color === FLIGHT_COLORS.late ? '#B45309' : color === FLIGHT_COLORS.veryLate ? '#C81E1E' : color;
}

const fade = (g: string) => ({ backgroundImage: g, experimental_backgroundImage: g }) as never;

/** the photo to show: the plane, a plain white one, or the place; the next is tried when one can't be fetched */
export function useFlightPhoto(carrier: string | undefined, aircraft: string | null | undefined, toIso: string | null | undefined, toCode?: string | null) {
  const planes = planePhotos(carrier, aircraft);
  const place = toIso ? countryPhotoCredit(toIso) : null;
  const city = cityPhoto(toCode);
  const all = [
    ...planes.map((x) => ({ key: x.uri, source: { uri: x.uri } as number | { uri: string }, credit: t('Plane photo: {by}', { by: x.credit }), page: x.page as string | undefined, plane: true })),
    ...(city ? [{ key: city.uri, source: city as number | { uri: string }, credit: t('Photo: {by}', { by: cityPhotoCredit(toCode)?.text ?? '' }), page: cityPhotoCredit(toCode)?.page, plane: false }] : []),
    ...(toIso && place ? [
      { key: `in-${toIso}`, source: countryPhoto(toIso), credit: t('Photo: {by}', { by: place.text }), page: place.page, plane: false },
      { key: `on-${toIso}`, source: countryPhotoOnline(toIso) as number | { uri: string }, credit: t('Photo: {by}', { by: place.text }), page: place.page, plane: false },
    ] : []),
  ];
  const [failed, setFailed] = useState<string[]>([]);
  const shown = all.find((x) => !failed.includes(x.key)) ?? null;
  return { shown, onError: () => { if (shown) setFailed((m) => [...m, shown.key]); } };
}

export function FlightHeader({ photo, width, wide, title, sub, carrier, onShare, onClose, onEdit, onAddPlane, gapEnd = 0 }: {
  photo: ReturnType<typeof useFlightPhoto>; /** the photo's own width: under the Duo's buttons it is wider than the text */ width: number; wide?: boolean;
  title: string; sub: string; carrier?: string; onShare?: React.ReactNode; onClose?: () => void; onEdit?: () => void; onAddPlane?: () => void; gapEnd?: number;
}) {
  // a quarter of the screen at most, so the times still show under it where the card rests low (open Duo)
  const winH = useWindowDimensions().height;
  const [room, setRoom] = useState<number | undefined>();
  // half an open Duo or a small iPhone: Edit is its pencil alone, so the close button is never pushed off the card
  const tight = width - gapEnd < 372;
  const h = Math.round(Math.max(166, Math.min(wide ? 290 : 250, width * 0.56, winH * 0.245)));
  const round = { height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 } as const;
  return (
    <View style={[{ width, height: h, overflow: 'hidden', backgroundColor: '#1D3557' }, fade('linear-gradient(to bottom, #6FA0D2 0%, #1D3557 100%)')]}>
      {photo.shown ? (
        <ExpoImage key={photo.shown.key} source={photo.shown.source} onError={photo.onError} cachePolicy="disk" transition={220} contentFit="cover" contentPosition={photo.shown.plane ? { top: '28%', left: '50%' } : 'center'} accessible={false} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      ) : null}
      <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0 }, fade('linear-gradient(to bottom, rgba(8,12,24,0.16) 0%, rgba(8,12,24,0) 30%, rgba(8,12,24,0.1) 48%, rgba(8,12,24,0.86) 100%)')]} />
      <View style={{ position: 'absolute', top: 20, left: tight ? 12 : 14, right: (tight ? 12 : 14) + gapEnd, flexDirection: 'row', alignItems: 'center', gap: tight ? 6 : 8 }}>
        {/* the logo gives way, never the buttons: Aer Lingus pushed the close cross off the card (29 Dec 2026) */}
        <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
          <AirlineBadge carrier={carrier} height={tight ? 24 : 32} maxWidth={room} />
        </View>
        {onEdit ? (
          <Pressable onPress={() => { lightImpact(); onEdit(); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Change this flight')} style={({ pressed }) => [round, tight ? { width: 40 } : { paddingHorizontal: 13 }, { opacity: pressed ? 0.75 : 1 }]}>
            <Ionicons name="pencil" size={tight ? 17 : 14} color="#1B1A17" />
            {tight ? null : <Text style={{ fontSize: 15, fontWeight: '800', color: '#1B1A17' }} maxFontSizeMultiplier={1.2}>{t('Edit')}</Text>}
          </Pressable>
        ) : null}
        {onShare}
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close the flight')} hitSlop={8} onPress={() => { lightImpact(); onClose(); }} style={({ pressed }) => [round, { width: 40, opacity: pressed ? 0.75 : 1 }]}>
            <Ionicons name="close" size={21} color="#1B1A17" />
          </Pressable>
        ) : null}
      </View>
      <View style={{ position: 'absolute', left: 18, right: 18 + gapEnd, bottom: 13 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.3}>{title}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginTop: 1 }} numberOfLines={2} maxFontSizeMultiplier={1.4}>{sub}</Text>
        {onAddPlane ? (
          <Pressable onPress={() => { lightImpact(); onAddPlane(); }} hitSlop={10} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="add-circle" size={17} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t('Add the plane')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export interface FlightEnd {
  code: string; place: string; time: string; was: string | null; color: string;
  /** late, early, how long ago: only what the line above doesn't say already */ note: string | null;
  /** what the clock says where you live when you land: always on show (Oliver, 30 Dec 2026: "non-negotiable") */ home?: string | null;
  /** home time, terminal, desks */ more: string[];
  /** GATE C54, BELT 14 */ badge: { k: 'Gate' | 'Belt' | 'Terminal'; v: string } | null; wait: boolean;
}

function EndSide({ e, end, onPlace }: { e: FlightEnd; end?: boolean; onPlace?: () => void }) {
  const { p } = useFS();
  // "15:00 +1d": the day beside the time, small
  const m = e.time.match(/^(.*?)\s*\+(\d)d?$/);
  const home = e.home?.match(/^(.*?)(?:\s*([+-]\d)d)?$/);
  // React Native turns left and right round itself in Arabic and Farsi
  const align = { alignItems: end ? 'flex-end' : 'flex-start' } as const;
  const text = { textAlign: end ? 'right' : 'left' } as const;
  const soft = { color: p.SUB, fontSize: 14, lineHeight: 19, fontWeight: '500' } as const;
  return (
    <View style={[{ flex: 1, minWidth: 0 }, align]}>
      <Pressable onPress={onPlace ? () => { lightImpact(); onPlace(); } : undefined} disabled={!onPlace} accessibilityRole={onPlace ? 'button' : undefined} accessibilityHint={onPlace ? t('Opens this trip in the trip planner') : undefined} hitSlop={8} style={({ pressed }) => [{ maxWidth: '100%', opacity: pressed ? 0.6 : 1 }, align]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '900' }}>{e.code}</Text>
          {onPlace ? <Ionicons name="chevron-forward" size={13} color={p.SUB} /> : null}
        </View>
        {e.time ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', direction: 'ltr', maxWidth: '100%' }}>
            <Text style={{ color: e.color, fontSize: 33, lineHeight: 39, fontWeight: '900', letterSpacing: -1, fontVariant: ['tabular-nums'], flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.25}>{m ? m[1] : e.time}</Text>
            {m ? <Text style={{ color: e.color, fontSize: 14, fontWeight: '900', marginStart: 2, marginTop: 4 }} maxFontSizeMultiplier={1.2}>{`+${m[2]}`}</Text> : null}
          </View>
        ) : null}
        {home ? (
          <View accessible accessibilityLabel={t('{time} at home', { time: home[1] })} style={[{ maxWidth: '100%', marginTop: 1, marginBottom: 5 }, align]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', direction: 'ltr', maxWidth: '100%' }}>
              <Text style={{ color: p.INK, fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.5, fontVariant: ['tabular-nums'], flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.25}>{home[1]}</Text>
              {home[2] ? <Text style={{ color: p.INK, fontSize: 12, fontWeight: '900', marginStart: 2, marginTop: 2 }} maxFontSizeMultiplier={1.2}>{home[2]}</Text> : null}
            </View>
            <Text style={{ color: p.INK, fontSize: 14, lineHeight: 18, fontWeight: '700' }}>{t('{time} at home', { time: '' }).trim()}</Text>
          </View>
        ) : null}
        <Text style={[soft, text]} numberOfLines={2}>{e.place}</Text>
      </Pressable>
      {e.was ? <Text style={[soft, text, { textDecorationLine: 'line-through' }]}>{e.was}</Text> : null}
      {e.note ? <Text style={[soft, text, { color: e.color, fontWeight: '800' }]}>{e.note}</Text> : null}
      {e.badge ? (
        <View style={{ backgroundColor: '#0B6E73', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, marginVertical: 4, maxWidth: '100%' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{`${t(e.badge.k)} ${e.badge.v}`}</Text>
        </View>
      ) : e.wait ? <Text style={[soft, text, { color: p.INK, fontWeight: '700' }]}>{t('Gate not out yet')}</Text> : null}
      {e.more.map((x) => <Text key={x} style={[soft, text]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{x}</Text>)}
    </View>
  );
}

/** both airports side by side, the way printed on a boarding pass */
export function RouteSides({ from, to, onPlace, length, miles, progress, noLine }: { /** the line is drawn large above */ noLine?: boolean; from: FlightEnd; to: FlightEnd; onPlace?: () => void; length?: string | null; miles?: string | null; progress: number | null }) {
  const { p } = useFS();
  const at = `${Math.round(Math.min(1, Math.max(0, progress ?? 0.5)) * 100)}%` as const;
  const left = Math.min(1, Math.max(0, progress ?? 0.5));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 16 }}>
      <EndSide e={from} onPlace={onPlace} />
      <View style={{ width: 78, alignItems: 'center', paddingTop: 22 }} accessible accessibilityLabel={[length, miles].filter(Boolean).join(', ')}>
        {noLine ? null : <View style={{ alignSelf: 'stretch', height: 20, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flexGrow: left, flexBasis: 0, height: 2.5, borderRadius: 2, backgroundColor: progress != null ? from.color : p.LINE }} />
          <View style={{ marginHorizontal: 3, transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><RoutePlane size={18} color="#E8501A" turn={0} /></View>
          <View key={at} style={{ flexGrow: 1 - left, flexBasis: 0, height: 2.5, borderRadius: 2, backgroundColor: p.LINE }} />
        </View>}
        {length ? <Text style={{ color: p.INK, fontSize: 13.5, fontWeight: '800', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{length}</Text> : null}
        {miles ? <Text style={{ color: p.SUB, fontSize: 13, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit>{miles}</Text> : null}
      </View>
      <EndSide e={to} end onPlace={onPlace} />
    </View>
  );
}

export interface SmallFact { k: string; label: string; value?: string | null; copy?: boolean; onAdd?: () => void }

/** seat, booking code and time change in one slim row, not a box each */
export function FactRow({ facts: all }: { facts: SmallFact[] }) {
  // a flight outside a trip has nowhere to keep a seat: no empty space that can't be filled
  const facts = all.filter((x) => x.value || x.onAdd);
  const { p } = useFS();
  const [done, setDone] = useState(false);
  if (!facts.length) return null;
  // one alone reads as a line: its name on one side, the answer on the other
  if (facts.length === 1 && facts[0].value && !facts[0].copy) {
    return (
      <View accessible style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, paddingVertical: 11, borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.LINE }}>
        <Text style={{ color: p.SUB, fontSize: 15, fontWeight: '700' }}>{facts[0].label}</Text>
        <Text style={{ color: p.INK, fontSize: 18, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit>{facts[0].value}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', marginTop: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.LINE }}>
      {facts.map((x, i) => {
        const tap = x.value ? (x.copy ? () => { void Clipboard.setStringAsync(x.value!).catch(() => undefined); setDone(true); setTimeout(() => setDone(false), 1800); } : undefined) : x.onAdd;
        return (
          <Pressable
            key={x.k}
            disabled={!tap}
            onPress={() => { lightImpact(); tap?.(); }}
            accessible
            accessibilityRole={tap ? 'button' : undefined}
            accessibilityLabel={`${x.label}: ${x.value || t('Add')}`}
            accessibilityHint={x.value && x.copy ? t('Copy') : undefined}
            style={({ pressed }) => [{ flexGrow: 1, flexShrink: 1, paddingVertical: 11, minWidth: 0, opacity: pressed ? 0.6 : 1 }, i ? { paddingStart: 12, borderStartWidth: 1, borderStartColor: p.LINE } : null, i < facts.length - 1 ? { paddingEnd: 8 } : null]}
          >
            <Text style={{ color: p.SUB, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{x.label}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 }}>
              <Text style={{ color: x.value ? p.INK : p.CORAL, fontSize: 18, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {x.copy && done ? t('Copied') : x.value || t('Add')}
              </Text>
              {x.value && x.copy && !done ? <Ionicons name="copy-outline" size={15} color={p.CORAL} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

