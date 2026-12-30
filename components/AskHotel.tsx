/**
 * "Is it right for you?" (Oliver, 29 Dec 2026: the plain box under Nearby was "a bit of an afterthought"): the hotel's own photo with
 * who is going and a question on it; the answer opens under it as one big line and blocks in the colour of what they are about.
 * Answered on the phone from this hotel's StayOdds data (lib/onDeviceAI.ts). Not there on phones without on-device AI.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { readAnswer } from '../lib/askPoints';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { askAboutHotel, rightForMe, useOnDeviceAI } from '../lib/onDeviceAI';
import { PAGE, PICKED, shade, SUBJECT } from '../lib/palette';
import { useReduceMotion } from '../lib/reduceMotion';
import { Ionicons } from '../lib/SystemIcon';
import { Text, TextInput } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { Pic, type Photo } from './HotelPhotoWall';
import { PressableBounce, Rise } from './Motion';

const ORANGE = '#C2410C';
type Icon = keyof typeof Ionicons.glyphMap;
const WHO: [string, string, Icon][] = [
  ['couple', 'Couples', 'heart'],
  ['honeymoon', 'Honeymoon', 'sparkles'],
  ['family', 'Families', 'people'],
  ['solo', 'Solo', 'person'],
  ['business', 'Business', 'briefcase'],
];

/** a block breathing softly where the answer will be */
function Waiting({ i, color }: { i: number; color: string }) {
  const still = useReduceMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!still) o.value = withDelay(i * 160, withRepeat(withTiming(1, { duration: 700 }), -1, true));
  }, [i, o, still]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[s.block, { backgroundColor: color, minHeight: 116 }, a]} />;
}

/** the answer: its one line big, then a block for each point */
export function AnswerBlocks({ text, isDark, note, inBox }: { text: string; isDark: boolean; note: string; /** drawn on a white box: a block without a subject takes the page's colour, so it never vanishes into it */ inBox?: boolean }) {
  const p = PAGE[isDark ? 'dark' : 'light'];
  const { line, points } = readAnswer(text);
  return (
    <View accessibilityLiveRegion="polite">
      {line ? <Rise i={0}><Text style={[s.line, { color: p.ink }]}>{line}</Text></Rise> : null}
      <View style={s.blocks}>
        {points.map((x, i) => {
          const own = shade(x.subject, isDark);
          const c = inBox && x.subject === 'plain' ? { ...own, bg: p.page } : own;
          return (
            <Rise key={`${i}${x.body}`} i={i + 1} style={[s.block, { backgroundColor: c.bg }]}>
              <View style={s.head}>
                <Ionicons name={x.icon as Icon} size={22} color={c.ink} />
                {x.head ? <Text style={[s.headTxt, { color: c.ink }]}>{x.head}</Text> : null}
              </View>
              {/* a few words are the answer itself: big, like the page's other blocks */}
              <Text style={[x.head && x.body.length <= 26 ? s.big : s.body, { color: c.ink }]}>{x.head && x.body.length <= 26 ? x.body.replace(/\.$/, '') : x.body}</Text>
            </Rise>
          );
        })}
      </View>
      <Text style={[s.note, { color: p.soft }]}>{note}</Text>
    </View>
  );
}

export function WaitingBlocks({ isDark, inBox }: { isDark: boolean; inBox?: boolean }) {
  return <View style={[s.blocks, { marginTop: 14 }]}>{[0, 1, 2].map((i) => <Waiting key={i} i={i} color={PAGE[isDark ? 'dark' : 'light'][inBox ? 'page' : 'box']} />)}</View>;
}

/** the hotel's own photo with a big question and what to tap on it (also Rate Scout) */
export function PhotoPanel({ photo, title, sub, onWidth, minHeight, children }: { /** as tall as the box beside it, more photo at the top */ minHeight?: number; photo: Photo; title: string; sub?: string; onWidth?: (w: number) => void; children: React.ReactNode }) {
  return (
    <View style={[s.panel, minHeight ? { minHeight, justifyContent: 'flex-end' } : null]} onLayout={(e) => onWidth?.(e.nativeEvent.layout.width)}>
      <Pic photo={photo} />
      <View style={{ gap: 3 }}>
        <Text style={[s.on, s.title]} accessibilityRole="header">{title}</Text>
        {sub ? <Text style={[s.on, { fontSize: 16, lineHeight: 21, fontWeight: '600' }]}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function AskHotel({ hotel, photo, isDark }: { hotel: Hotel; photo: Photo; isDark: boolean }) {
  const ai = useOnDeviceAI();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [q, setQ] = useState('');
  // a phone: the icon stands over its word, so three fit on a line and Honeymoon is never cut
  const [w, setW] = useState(0);
  const phone = w < 600;
  const turn = useRef(0);
  if (!ai.available) return null;

  // tapping another before the first has answered: only the last one shows
  const run = async (key: string, fn: () => Promise<string>) => {
    lightImpact();
    const mine = ++turn.current;
    setPicked(key); setBusy(true); setAnswer(null);
    const out = await fn().catch(() => t('Couldn’t answer that just now. Please try again.'));
    if (mine !== turn.current) return;
    setAnswer(out); setBusy(false);
  };
  const ask = () => { const x = q.trim(); if (x) void run('q', () => askAboutHotel(hotel, x)); };
  const engine = ai.engine === 'gemini-nano' ? 'Gemini Nano' : 'Apple Intelligence';

  return (
    <View style={{ marginTop: 14 }}>
      <PhotoPanel photo={photo} title={t('Is it right for you?')} onWidth={setW}>
        <View style={s.who}>
          {WHO.map(([k, label, icon]) => {
            const on = picked === k;
            return (
              <PressableBounce key={k} wrapStyle={s.whoWrap} onPress={() => run(k, () => rightForMe(hotel, k))} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(label)}
                style={[s.pill, phone && s.pillTall, on && { backgroundColor: PICKED.light.bg, borderColor: PICKED.light.edge }]}>
                <Ionicons name={icon} size={phone ? 20 : 18} color={ORANGE} />
                <Text style={s.pillTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.25}>{t(label)}</Text>
              </PressableBounce>
            );
          })}
        </View>
        <View style={s.ask}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('Ask anything about this hotel')}
            placeholderTextColor="#5E534A"
            style={s.input}
            returnKeyType="send"
            onSubmitEditing={ask}
            maxLength={300}
          />
          <Pressable onPress={ask} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Ask')} style={[s.send, !q.trim() && { opacity: 0.45 }]}>
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </PhotoPanel>
      {busy ? <WaitingBlocks isDark={isDark} /> : answer ? <AnswerBlocks text={answer} isDark={isDark} note={t(Platform.OS === 'ios' && (Platform as { isPad?: boolean }).isPad ? 'On your iPad · {0}' : 'On your phone · {0}', { 0: engine })} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { borderRadius: 26, overflow: 'hidden', padding: 16, paddingTop: 128, gap: 12, backgroundColor: '#2A2521' },
  on: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
  title: { fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -0.4 },
  who: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  whoWrap: { flexGrow: 1, flexShrink: 0, flexBasis: 96 },
  pill: { minHeight: 46, borderWidth: 2.5, borderColor: '#FFFFFF', borderRadius: 16, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 10 },
  pillTall: { flexDirection: 'column', gap: 3, minHeight: 62, paddingHorizontal: 6 },
  pillTxt: { fontSize: 16, fontWeight: '700', color: '#0F2B33', flexShrink: 1 },
  ask: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, paddingLeft: 16, paddingRight: 8, minHeight: 52 },
  input: { flex: 1, fontSize: 17, paddingVertical: 12, color: '#0F2B33' },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: SUBJECT.ours.bg, alignItems: 'center', justifyContent: 'center' },
  line: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.2, marginTop: 16, marginHorizontal: 4 },
  blocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  block: { flexGrow: 1, flexShrink: 1, flexBasis: 230, borderRadius: 22, padding: 16, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headTxt: { flex: 1, fontSize: 19, lineHeight: 23, fontWeight: '800' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  big: { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  note: { fontSize: 13, marginTop: 10, marginHorizontal: 4 },
});
