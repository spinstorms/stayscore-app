import { fmtNum } from '../lib/format';
import React, { useState } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { facePhoto } from '../lib/photoSharp';
import type { Hotel } from '../lib/types';
import { Text } from '../lib/TText';
import { SmoothShade } from './SmoothShade';
import {
  builtFrom,
  CardFacts,
  colPills,
  Pill,
  Run,
  ShareFormat,
  singlePills,
  Verdict,
} from '../lib/shareCard';

/** The new light share card (same design as stayodds.com). `w` is the on-screen width; sizes follow the
 *  website's 1080px (square/story) or 1920px (wide) layout, scaled, so the exported PNG matches the website. */
const C = {
  ink: '#1B1A17',
  sub: '#4A443C',
  muted: '#6B6257',
  orange: '#E8501A',
  deep: '#C2410C',
  bg: '#FFEFE4',
};

export function cardSize(format: ShareFormat, w: number) {
  if (format === '16:9') return { W: w, H: (w * 9) / 16, u: w / 1920 };
  if (format === '9:16') return { W: w, H: (w * 16) / 9, u: w / 1080 };
  return { W: w, H: w, u: w / 1080 };
}

function Runs({ runs, size, color = C.ink, lines, lh }: { runs: Run[]; size: number; color?: string; lines?: number; lh?: number }) {
  return (
    <Text style={{ fontSize: size, color, lineHeight: lh }} numberOfLines={lines}>
      {runs.map((r, i) => (
        <Text
          key={i}
          style={{
            fontWeight: r.b ? '800' : '600',
            color: r.c === 'accent' || (r.b && r.c !== 'none') ? C.deep : r.muted ? C.muted : undefined,
          }}
        >
          {r.t}
        </Text>
      ))}
    </Text>
  );
}
function Pills({ pills, fs }: { pills: Pill[]; fs: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: fs * 0.5 }}>
      {pills.map((p, i) => (
        <View key={i} style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: fs * 0.85, paddingVertical: fs * 0.45, maxWidth: '100%' }}>
          <Runs runs={p} size={fs} lines={1} />
        </View>
      ))}
    </View>
  );
}
function Header({ u, size, tag }: { u: number; size: number; tag: string }) {
  const s = size * u;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
        <Image source={require('../assets/images/stayodds-key-plane.png')} style={{ width: s, height: s }} />
        <Text style={{ fontSize: s * 1.06, fontWeight: '800', color: C.ink, letterSpacing: -0.5 * u }}>
          StayOdds<Text style={{ color: C.orange }}>.</Text>
        </Text>
      </View>
      <Text style={{ fontSize: s * 0.5, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>{tag}</Text>
    </View>
  );
}
/** The full-size photos already drawn, so sharing can wait for them (components/ShareCardModal.tsx). */
const READY = new Set<string>();
const sharpReady = (u: string) => { READY.add(u); };
export async function sharpPhotosReady(urls: (string | null | undefined)[], ms = 6000): Promise<void> {
  const want = urls.filter((u): u is string => Boolean(u));
  const until = Date.now() + ms;
  while (want.some((u) => !READY.has(u)) && Date.now() < until) await new Promise((r) => setTimeout(r, 120));
}
/** A hotel's photo on a card you share: the copy in the app at once, its full-size one drawn over it. */
export function SharePhoto({ hotel, fallback, style }: { hotel: Pick<Hotel, 'id' | 'thumbnail'>; /** for a hotel with no photo */ fallback?: unknown; style: StyleProp<ImageStyle> }) {
  const face = shareFace(hotel);
  const base = face.base ?? fallback;
  const { sharp } = face;
  return (
    <>
      {base ? <Image source={base as never} style={style} resizeMode="cover" /> : null}
      {sharp ? <Image source={{ uri: sharp }} style={style} resizeMode="cover" fadeDuration={0} onLoadEnd={() => sharpReady(sharp)} /> : null}
    </>
  );
}
function shareFace(hotel: Pick<Hotel, 'id' | 'thumbnail'>) {
  const p = facePhoto(hotel);
  const uri = p.placeholder ? (p.source as { uri?: string } | undefined)?.uri ?? null : null;
  return { base: uri ? p.placeholder : p.source, sharp: uri };
}
/** to wait for with sharpPhotosReady before the card is made into a picture */
export const sharpUrlOf = (hotel?: Pick<Hotel, 'id' | 'thumbnail'> | null) => (hotel ? shareFace(hotel).sharp : null);
function Photo({ uri, sharp, style, u, footer, badge, radius }: { uri: string; sharp?: string | null; style: any; u: number; footer?: boolean; badge?: string; radius: number }) {
  const fs = 19 * u * (footer ? 1 : 0.9);
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: '#F6C9AD' }, style]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      {sharp && sharp !== uri ? (
        <Image source={{ uri: sharp }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} onLoadEnd={() => sharpReady(sharp)} />
      ) : null}
      {badge ? (
        <View style={{ position: 'absolute', top: 14 * u, left: 14 * u, backgroundColor: C.orange, borderRadius: 999, paddingHorizontal: 13 * u, paddingVertical: 6 * u }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 * u }}>{badge}</Text>
        </View>
      ) : null}
      {footer ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22 * u, paddingVertical: 16 * u, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: uri ? 'rgba(0,0,0,0.38)' : 'transparent' }}>
          <Text style={{ color: uri ? '#fff' : C.deep, fontWeight: '700', fontSize: fs }}>stayodds.com</Text>
          <Text style={{ color: uri ? '#fff' : C.deep, fontWeight: '700', fontSize: fs }}>Real ratings only, nothing made up</Text>
        </View>
      ) : null}
    </View>
  );
}
function Footer({ u, fs }: { u: number; fs: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ fontSize: fs * u, fontWeight: '700', color: C.muted }}>stayodds.com</Text>
      <Text style={{ fontSize: fs * u, fontWeight: '700', color: C.muted }}>Real ratings only, nothing made up</Text>
    </View>
  );
}
const score = (F: CardFacts) => (F.score != null ? `${F.score}%` : '—');

export function SingleCard({ F, format, w }: { F: CardFacts; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const sub = [F.where, F.brand].filter(Boolean).join(' · ');
  const pills = singlePills(F);
  const bg = { width: W, height: H, backgroundColor: C.bg, overflow: 'hidden' as const };
  if (format === '16:9') {
    return (
      <View style={[bg, { padding: 64 * u, flexDirection: 'row', gap: 56 * u }]}>
        <View style={{ width: 900 * u, justifyContent: 'space-between' }}>
          <Header u={u} size={40} tag="STAYODDS SCORE" />
          <View style={{ gap: 14 * u }}>
            <Text style={{ fontSize: 262 * u, fontWeight: '900', color: C.orange, letterSpacing: -10 * u, lineHeight: 268 * u }}>{score(F)}</Text>
            <Text style={{ fontSize: 70 * u, fontWeight: '800', color: C.ink, lineHeight: 76 * u }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6}>{F.name}</Text>
            <Text style={{ fontSize: 31 * u, color: C.sub }} numberOfLines={1}>{sub}</Text>
            {F.closed ? <Text style={{ fontSize: 24 * u, fontWeight: '800', color: '#B91C1C' }}>{F.closed}</Text> : null}
            <Pills pills={pills} fs={28 * u} />
            <Text style={{ fontSize: 25 * u, color: C.muted, lineHeight: 34 * u }} numberOfLines={3}>{builtFrom(F)}</Text>
          </View>
          <View />
        </View>
        <Photo uri={F.photo} sharp={F.sharp} style={{ flex: 1 }} u={u} footer radius={32 * u} />
      </View>
    );
  }
  const story = format === '9:16';
  return (
    <View style={[bg, { paddingHorizontal: (story ? 64 : 52) * u, paddingTop: (story ? 80 : 52) * u, paddingBottom: (story ? 64 : 40) * u, gap: (story ? 26 : 16) * u }]}>
      <Header u={u} size={story ? 40 : 34} tag="STAYODDS SCORE" />
      {story ? (
        <View style={{ gap: 8 * u }}>
          <Text style={{ fontSize: 250 * u, fontWeight: '900', color: C.orange, letterSpacing: -9 * u, lineHeight: 260 * u }}>{score(F)}</Text>
          <Text style={{ fontSize: 70 * u, fontWeight: '800', color: C.ink, lineHeight: 76 * u }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6}>{F.name}</Text>
          <Text style={{ fontSize: 28 * u, color: C.sub }} numberOfLines={1}>{sub}</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 22 * u }}>
          <Text style={{ fontSize: 160 * u, fontWeight: '900', color: C.orange, letterSpacing: -6 * u, lineHeight: 160 * u }}>{score(F)}</Text>
          <View style={{ flex: 1, paddingBottom: 14 * u }}>
            <Text style={{ fontSize: 48 * u, fontWeight: '800', color: C.ink, lineHeight: 52 * u }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6}>{F.name}</Text>
            <Text style={{ fontSize: 21 * u, color: C.sub }} numberOfLines={1}>{sub}</Text>
          </View>
        </View>
      )}
      {F.closed ? <Text style={{ fontSize: (story ? 26 : 21) * u, fontWeight: '800', color: '#B91C1C' }}>{F.closed}</Text> : null}
      <Pills pills={pills} fs={(story ? 26 : 21) * u} />
      <Text style={{ fontSize: (story ? 23 : 18) * u, color: C.muted, lineHeight: (story ? 32 : 25) * u }} numberOfLines={3}>{builtFrom(F)}</Text>
      <Photo uri={F.photo} sharp={F.sharp} style={{ flex: 1, minHeight: 120 * u }} u={u} footer radius={(story ? 34 : 28) * u} />
    </View>
  );
}

function Column({ F, v, u, s, row, photoH, maxPills, infoH, onInfoH }: { F: CardFacts; v: Verdict; u: number; s: number; row: boolean; photoH: number; maxPills: number; infoH?: number; onInfoH?: (h: number) => void }) {
  const isWin = v.winner === F.id;
  const badge = v.badge && v.badge.id === F.id ? v.badge.t : undefined;
  const k = u * s;
  const info = (
    <View style={{ gap: 6 * k, flex: row ? 1 : undefined }}>
      <Text style={{ fontSize: (isWin ? 96 : 84) * k, fontWeight: '900', color: C.orange, letterSpacing: -3 * k, lineHeight: 98 * k /* the same for both, so the names line up */ }}>{score(F)}</Text>
      <Text style={{ fontSize: 28 * k, fontWeight: '800', color: C.ink, lineHeight: 32 * k }}>{F.name}</Text>
      <Text style={{ fontSize: 17 * k, color: C.sub, lineHeight: 22 * k }}>
        {F.where}
        {F.gbp ? ` · from £${fmtNum(F.gbp)} a night` : ''}
      </Text>
      {F.closed ? <Text style={{ fontSize: 17 * k, fontWeight: '800', color: '#B91C1C' }}>{F.closed}</Text> : null}
      <Pills pills={colPills(F, maxPills)} fs={17 * k} />
    </View>
  );
  if (row) {
    return (
      <View style={{ flexDirection: 'row', gap: 26 * k, alignItems: 'center', flex: 1, maxHeight: photoH }}>
        <Photo uri={F.photo} sharp={F.sharp} style={{ width: '46%', height: '100%' }} u={k} badge={badge} radius={22 * k} />
        {info}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, gap: 18 * k }}>
      <Photo uri={F.photo} sharp={F.sharp} style={{ flex: 1, minHeight: 90 * u, maxHeight: photoH }} u={k} badge={badge} radius={22 * k} />
      {/* every column keeps the room the longest one needs, so the photos are all exactly the same size (Oliver 24 Dec
          2026: the winner's bigger % and two-line name made its photo shorter than the others) */}
      <View style={{ minHeight: infoH }}>
        <View onLayout={(e) => onInfoH?.(e.nativeEvent.layout.height)}>{info}</View>
      </View>
    </View>
  );
}

/** Two hotels on the tall card: the score and the name sit on a big photo, the facts under it (small photos beside
 *  tiny words left half the card empty, 26 Dec 2026). */
function PhotoBlock({ F, v, u }: { F: CardFacts; v: Verdict; u: number }) {
  const badge = v.badge && v.badge.id === F.id ? v.badge.t : undefined;
  return (
    <View style={{ flex: 1, gap: 16 * u }}>
      <View style={{ flex: 1 }}>
        <Photo uri={F.photo} sharp={F.sharp} style={{ flex: 1 }} u={u * 1.6} badge={badge} radius={34 * u} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: 34 * u, overflow: 'hidden' }]}>
          <SmoothShade stops={[[0.3, 0], [1, 1]]} />
          <View style={{ position: 'absolute', left: 30 * u, right: 30 * u, bottom: 24 * u, flexDirection: 'row', alignItems: 'flex-end', gap: 20 * u }}>
            <View style={{ flex: 1, gap: 4 * u }}>
              <Text style={{ fontSize: 50 * u, fontWeight: '900', color: '#FFFFFF', lineHeight: 54 * u }} numberOfLines={2}>{F.name}</Text>
              <Text style={{ fontSize: 27 * u, fontWeight: '600', color: '#FFFFFF', lineHeight: 34 * u }} numberOfLines={2}>
                {F.where}
                {F.gbp ? ` · from £${fmtNum(F.gbp)} a night` : ''}
              </Text>
            </View>
            <Text style={{ fontSize: 138 * u, fontWeight: '900', color: v.winner === F.id ? '#FF8B5E' : '#FFFFFF', letterSpacing: -5 * u, lineHeight: 142 * u }}>{score(F)}</Text>
          </View>
        </View>
      </View>
      {F.closed ? <Text style={{ fontSize: 25 * u, fontWeight: '800', color: '#B91C1C' }}>{F.closed}</Text> : null}
      <Pills pills={colPills(F, 3)} fs={25 * u} />
    </View>
  );
}

export function CompareCard({ list, v, format, w }: { list: CardFacts[]; v: Verdict; format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const n = list.length;
  // the text block's height in each column, for this card size: the tallest sets the room in all of them
  const infoKey = `${format}|${w}`;
  const [heights, setHeights] = useState<Record<string, number>>({});
  const infoH = Math.max(0, ...list.map((F) => heights[`${infoKey}|${F.id}`] ?? 0)) || undefined;
  const story = format === '9:16';
  const wide = format === '16:9';
  const tag = n === 2 ? 'HEAD TO HEAD' : 'TOP 3 COMPARED';
  const pad = (wide ? 64 : story ? 56 : 48) * u;
  const tfs = (wide ? 44 : story ? (n === 2 ? 64 : 56) : 34) * u;
  const vfs = (wide ? 22 : story ? 31 : 19) * u;
  const s = story ? 1.4 : wide ? (n === 2 ? 1.25 : 1.0) : n === 2 ? 1.0 : 0.82;
  const photoH = (story ? 480 : wide ? 470 : 400) * u;
  const column = (F: CardFacts, maxPills: number) => (
    <Column key={F.id} F={F} v={v} u={u} s={s} row={false} photoH={photoH} maxPills={maxPills} infoH={infoH} onInfoH={(h) => setHeights((p) => (Math.abs((p[`${infoKey}|${F.id}`] ?? 0) - h) < 0.5 ? p : { ...p, [`${infoKey}|${F.id}`]: h }))} />
  );
  return (
    <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden', paddingHorizontal: pad, paddingTop: (wide ? 56 : story ? 72 : 48) * u, paddingBottom: (story ? 52 : wide ? 44 : 36) * u, gap: (story ? 26 : 18) * u }}>
      <Header u={u} size={wide ? 38 : story ? 40 : 32} tag={tag} />
      <Text style={{ fontSize: tfs, fontWeight: '800', color: C.ink, lineHeight: tfs * 1.12 }}>{v.title}</Text>
      <View style={{ flex: 1, justifyContent: 'center', gap: (story ? (n === 2 ? 34 : 26) : 0) * u }}>
        {story && n === 2 ? (
          list.map((F) => <PhotoBlock key={F.id} F={F} v={v} u={u} />)
        ) : story ? (
          list.map((F) => <Column key={F.id} F={F} v={v} u={u} s={s} row photoH={photoH} maxPills={3} />)
        ) : (
          <View style={{ flex: 1, flexDirection: 'row', gap: (wide ? 40 : n === 2 ? 28 : 20) * u }}>
            {list.map((F) => column(F, 4))}
          </View>
        )}
      </View>
      <View style={{ backgroundColor: '#fff', borderRadius: 18 * u, paddingHorizontal: vfs * 1.2, paddingVertical: vfs * 0.9 }}>
        <Text style={{ fontSize: vfs, color: C.ink, lineHeight: vfs * 1.38 }}>
          {v.runs.map((r, i) => (
            <Text key={i} style={{ fontWeight: r.b ? '800' : '400', color: r.c === 'accent' ? C.deep : r.muted ? C.muted : C.ink }}>
              {r.t}
            </Text>
          ))}
        </Text>
      </View>
      <Footer u={u} fs={wide ? 19 : story ? 21 : 17} />
    </View>
  );
}
