import { useIsFocused } from 'expo-router';
import React, { useContext, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { walkRef } from '../lib/homeWalk';
import { photoBox } from '../lib/floatBox';
import { useSafeAreaInsets } from '../lib/safeArea';
import type { SimplePageKey } from '../lib/simpleHome';
import { Text } from '../lib/TText';
import { BOARD } from './BoardTimes';
import { QuickLink } from './FullPage';
import { FullWalk } from './HomeWalk';
import { BoxIn } from './Motion';
import { Image } from './SafeImage';
import { PageCovered } from './SimplePageBar';
import { SmoothShade } from './SmoothShade';
import { StayOddsWordmark } from './TabStack';

const IOS = Platform.OS === 'ios';
const PAD = Boolean((Platform as unknown as { isPad?: boolean }).isPad);

/** the box under the logo: the same round corners and soft shadow as every card */
export const topBox = { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', ...photoBox } as const;
/** the photo's height: short on a folded phone or a phone on its side, so what you came for has the room */
export const topPhotoHeight = (w: number, h: number) => (h < 520 ? 96 : w < 520 && h < 760 ? 150 : Math.round(Math.min(w >= 600 ? 250 : 210, h * 0.25)));
/** how far down the box starts: under the phone's own round buttons, and under the logo where it has a line to itself */
export const topRoom = (top: number) => top + (PAD ? 50 : 4);

/**
 * The line over the photo on Home, Trips and Flights: our logo on the page's own colour, and the phone's buttons beside it (Oliver,
 * 2 Jan 2027: "inside the box like the rest of them do ... allow the logos and everything to sit in their own space, because it just
 * looks a bit hard to read"). iPhone: between the phone's round buttons. iPad: under them. Duo and Android: at the start of the line.
 */
export function LogoLine({ top, left, right, lead, actions }: { /** where the buttons end */ top: number; left: number; right: number; /** Android: the way back stands first */ lead?: React.ReactNode; /** Android's round buttons */ actions?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const column = IOS && Math.max(insets.left, insets.right) > 40, between = IOS && !PAD && !column;
  const at = PAD ? top + 2 : column ? 14 : Math.max(6, top - 51);
  return (
    <>
      <View
        pointerEvents="none"
        accessible
        accessibilityRole="header"
        accessibilityLabel="StayOdds"
        style={[{ position: 'absolute', height: 44, flexDirection: 'row', alignItems: 'center' }, between ? { top: Math.max(6, top - 54), left: 124, right: 68, justifyContent: 'center' } : { top: at, left: left + (lead ? 50 : 0) }]}
      >
        <StayOddsWordmark />
      </View>
      {lead ? <View style={{ position: 'absolute', top: at, left, height: 44, justifyContent: 'center' }}>{lead}</View> : null}
      {actions ? <View style={{ position: 'absolute', top: at, right, height: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>{actions}</View> : null}
    </>
  );
}

/** The top of a main page: the logo's line, and a photo in a box with a title, Quick view, and one thing at its end. */
export function PhotoTop({ photo, placeholder, onError, title, sub, note, lead, big, end, foot, quick, actions, top, left, right, minHeight, onPress, label, position = 'center' }: {
  photo?: React.ComponentProps<typeof Image>['source'];
  placeholder?: React.ComponentProps<typeof Image>['source'];
  onError?: () => void;
  title: string;
  sub?: string;
  /** one quieter line under that */
  note?: string;
  /** Android: the way back, before the logo */
  lead?: React.ReactNode;
  /** a number that leads the page: "12 days" */
  big?: boolean;
  /** under the photo, in the same box: the flap board */
  foot?: React.ReactNode;
  /** the score, an airline's logo */
  end?: React.ReactNode;
  /** Quick view on the photo, for this page */
  quick?: SimplePageKey;
  /** Android: the round buttons iPhone keeps in the phone's own bar */
  actions?: React.ReactNode;
  top: number;
  left: number;
  right: number;
  minHeight: number;
  onPress?: () => void;
  label?: string;
  position?: React.ComponentProps<typeof Image>['contentPosition'];
}) {
  const white = { color: '#FFFFFF' } as const;
  // no photo yet, or none to be had: the same top in our own orange, never a blurry picture and never another layout (Oliver, 2 Jan 2027)
  const key = JSON.stringify(photo ?? null), [lost, setLost] = useState<string | null>(null), shown = photo && lost !== key;
  // the tour lights up this page's way back
  const focused = useIsFocused(), covered = useContext(PageCovered), walk = Boolean(quick) && focused && !covered;
  return (
    <View style={{ paddingTop: topRoom(top), paddingLeft: left, paddingRight: right }}>
      <LogoLine top={top} left={left} right={right} lead={lead} actions={actions} />
      <BoxIn style={[topBox, { backgroundColor: foot ? BOARD : '#C2410C' }]}>
      <View style={{ minHeight, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 13, justifyContent: 'flex-end', backgroundColor: '#C2410C', overflow: 'hidden' }}>
      {shown ? <Image source={photo} placeholder={placeholder} placeholderContentFit="cover" onError={() => { setLost(key); onError?.(); }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={position} cachePolicy="memory-disk" transition={150} /> : null}
      {shown ? <SmoothShade stops={[[0, 0.12], [0.3, 0], [0.5, 0.12], [1, 0.95]]} /> : null}
      {onPress ? <Pressable style={StyleSheet.absoluteFill} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={label ?? [title, sub].filter(Boolean).join(', ')} /> : null}
      {big && end ? <View pointerEvents="none" style={{ position: 'absolute', top: 13, right: 14 }}>{end}</View> : null}
      {quick ? <View ref={walk ? walkRef('quick') : undefined} collapsable={false} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', backgroundColor: 'rgba(20,17,15,0.6)', borderRadius: 999, paddingLeft: 6, paddingRight: 12, marginBottom: 'auto' }}><QuickLink page={quick} onPhoto /></View> : null}
      <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={big ? 1 : 2} adjustsFontSizeToFit={big} minimumFontScale={0.5} style={[white, big ? { fontSize: 62, lineHeight: 68, fontWeight: '900', letterSpacing: -2.4 } : { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 }]} maxFontSizeMultiplier={big ? 1.1 : 1.3}>{title}</Text>
          {sub && !big ? <Text style={[white, { fontSize: big ? 18 : 15.5, lineHeight: big ? 24 : 20, fontWeight: '700' }]} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
          {note && !big ? <Text style={[white, { fontSize: 15.5, lineHeight: 20, fontWeight: '700' }]} maxFontSizeMultiplier={1.3}>{note}</Text> : null}
        </View>
        {big ? null : end}
      </View>
      {/* under a huge number they take the whole width */}
      {big && sub ? <Text style={[white, { fontSize: 18, lineHeight: 24, fontWeight: '700' }]} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      {big && note ? <Text style={[white, { fontSize: 15.5, lineHeight: 20, fontWeight: '700' }]} maxFontSizeMultiplier={1.3}>{note}</Text> : null}
      {quick ? <FullWalk ready={walk} /> : null}
      </View>
      {foot}
      </BoxIn>
    </View>
  );
}
