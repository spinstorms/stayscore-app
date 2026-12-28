import { Ionicons } from '../lib/SystemIcon';
import { GAP_COLORS, gapBand } from '../lib/agreement';
import { Image as ExpoImage } from './SafeImage';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { dkTone } from '../lib/appearance';

/**
 * Hotel page building blocks (Dec 2026 redesign): Apple-style grouped lists.
 * One heading per group, white rounded card, hairline-separated rows.
 */

export type SectionColors = { card: string; ink: string; sub: string; muted: string; border: string; orange: string; isDark: boolean };

const GREEN = '#0F7A5C';

export function Group({ title, sub, c, children, tight }: { title?: string; sub?: string; c: SectionColors; children: React.ReactNode; tight?: boolean }) {
  return (
    <View style={{ marginTop: tight ? 10 : 22 }}>
      {title ? (
        <View style={st.head}>
          <Text style={[st.headTxt, { color: c.ink }]} accessibilityRole="header">
            {title}
          </Text>
          {/* its own line under the title: inline, "Apple Intelligence" broke off onto a line by itself (QA 12 Dec 2026) */}
          {sub ? <Text style={[st.headSub, { color: c.muted, marginTop: 1 }]} numberOfLines={1}>{sub}</Text> : null}
        </View>
      ) : null}
      <View style={[st.card, { backgroundColor: c.card, borderColor: c.border }]}>{children}</View>
    </View>
  );
}

function RowShell({ c, last, onPress, label, children, top }: { c: SectionColors; last?: boolean; onPress?: () => void; label?: string; children: React.ReactNode; top?: boolean }) {
  const style = [st.row, top && { alignItems: 'flex-start' as const }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }];
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Pressable>
  ) : (
    <View style={style}>{children}</View>
  );
}

/** Label, a bar, and the value (e.g. "4.6/5" with "1,924 reviews" under it). Faded rows are shown but not counted. */
export function BarRow({ c, label, pct, value, note, faded, last, labelW = 112, onPress }: {
  c: SectionColors; label: string; pct: number; value: string; note?: string; faded?: boolean; last?: boolean; labelW?: number; onPress?: () => void;
}) {
  return (
    <RowShell c={c} last={last} onPress={onPress} label={`${label} ${value}${note ? `, ${note}` : ''}`}>
      <Text style={[st.rowTxt, { color: faded ? c.muted : c.ink, width: labelW }]} numberOfLines={2}>
        {label}
      </Text>
      <View style={[st.track, { backgroundColor: c.isDark ? dkTone('#3A322B') : '#F1ECE4' }]}>
        <View style={[st.fill, { width: `${Math.max(2, Math.min(100, pct))}%`, backgroundColor: faded ? (c.isDark ? dkTone('#5C534A') : '#CFC5B8') : GREEN }]} />
      </View>
      <View style={{ minWidth: 64, alignItems: 'flex-end' }}>
        <Text style={[st.val, { color: faded ? c.muted : c.ink }]}>{value}</Text>
        {note ? <Text style={[st.note, { color: c.muted }]} numberOfLines={2}>{note}</Text> : null}
      </View>
    </RowShell>
  );
}

/** Icon, label, optional right text, chevron (or external-link arrow). */
export function LinkRow({ c, icon, iconColor, label, right, onPress, external, last, body }: {
  c: SectionColors; icon: keyof typeof Ionicons.glyphMap; iconColor?: string; label: string; right?: string; onPress?: () => void; external?: boolean; last?: boolean; body?: string;
}) {
  // a long score ("81/100 (Breakfast 3/10)") beside the name squeezed the review into a three-word column on an
  // iPhone (QA 12 Dec 2026): a short one stays on the right, a long one goes on its own line under the name
  const rightBelow = Boolean(right && right.length > 9);
  return (
    <RowShell c={c} last={last} onPress={onPress} label={label} top={Boolean(body) || rightBelow}>
      <Ionicons name={icon} size={20} color={iconColor || c.ink} style={{ width: 24, marginTop: body || rightBelow ? 1 : 0 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.rowTxt, { color: c.ink }]}>{label}</Text>
        {rightBelow ? <Text style={[st.right, { color: c.muted, textAlign: 'left', marginTop: 2, maxWidth: undefined }]}>{right}</Text> : null}
        {body ? <Text style={[st.body, { color: c.sub }]}>{body}</Text> : null}
      </View>
      {right && !rightBelow ? <Text style={[st.right, { color: c.muted }]} numberOfLines={2}>{right}</Text> : null}
      {onPress ? <Ionicons name={external ? 'open-outline' : 'chevron-forward'} size={17} color={c.muted} /> : null}
    </RowShell>
  );
}

/** "Why go" / "Know before you book": bold title with a line of text under it. */
export function TakeawayRow({ c, icon, color, title, text, last }: { c: SectionColors; icon: keyof typeof Ionicons.glyphMap; color: string; title: string; text: string; last?: boolean }) {
  return (
    <RowShell c={c} last={last} top>
      <Ionicons name={icon} size={22} color={color} style={{ width: 24, marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={[st.rowTxt, { color: c.ink, fontWeight: '700' }]}>{title}</Text>
        <Text style={[st.body, { color: c.sub }]}>{text}</Text>
      </View>
    </RowShell>
  );
}

/** Free text block inside a group (a verdict, a note). */
export function TextRow({ c, text, last, muted }: { c: SectionColors; text: string; last?: boolean; muted?: boolean }) {
  return (
    <View style={[{ paddingVertical: 13 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
      <Text style={{ fontSize: muted ? 14 : 16, lineHeight: muted ? 20 : 23, color: muted ? c.sub : c.ink }}>{text}</Text>
    </View>
  );
}

/** Guest ratings (Dec 2026, Oliver's pick "E"): the guest % with an agreement strip, then one tile per site
 *  with its mark, score and review count. No bars across the screen, no rings. */
export type GuestSite = { name: string; rating: number; scale: number; reviewCount?: number | null; url?: string | null; faded?: boolean; live?: boolean };

// Real site logos (each site's own icon, served by Google's favicon service, so none of our bandwidth); the coloured
// letter underneath shows until it loads or if it can't. "Verified booking guests" is checked before Booking.com.
const SITE_MARKS: { re: RegExp; mark: string; bg: string; fg: string; domain?: string }[] = [
  { re: /verified|nuit|licen/i, mark: '✓', bg: '#1F7A4D', fg: '#FFFFFF' },
  { re: /tripadvisor/i, mark: 'T', bg: '#34E0A1', fg: '#0B3B2A', domain: 'tripadvisor.com' },
  { re: /google/i, mark: 'G', bg: '#FFFFFF', fg: '#4285F4', domain: 'google.com' },
  { re: /booking\.com|^booking$/i, mark: 'B.', bg: '#003580', fg: '#FFFFFF', domain: 'booking.com' },
  { re: /hotels\.com/i, mark: 'H', bg: '#D32F2F', fg: '#FFFFFF', domain: 'hotels.com' },
  { re: /expedia/i, mark: 'E', bg: '#FFC94D', fg: '#1B1B3A', domain: 'expedia.com' },
  { re: /agoda/i, mark: 'A', bg: '#5C2D91', fg: '#FFFFFF', domain: 'agoda.com' },
  { re: /trip\.com/i, mark: 'T', bg: '#287DFA', fg: '#FFFFFF', domain: 'trip.com' },
  { re: /tongcheng|ly\.com/i, mark: '同', bg: '#00A862', fg: '#FFFFFF', domain: 'ly.com' },
  { re: /priceline/i, mark: 'P', bg: '#0068EF', fg: '#FFFFFF', domain: 'priceline.com' },
  { re: /kayak/i, mark: 'K', bg: '#FF690F', fg: '#FFFFFF', domain: 'kayak.com' },
  { re: /yelp/i, mark: 'Y', bg: '#D32323', fg: '#FFFFFF', domain: 'yelp.com' },
];
function siteMark(name: string) {
  return SITE_MARKS.find((m) => m.re.test(name)) || { mark: name.replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase() || '•', bg: '#6B6157', fg: '#FFFFFF' };
}
export function Mark({ name, size }: { name: string; size: number }) {
  const m = siteMark(name) as { mark: string; bg: string; fg: string; domain?: string };
  const [failed, setFailed] = React.useState(false);
  const logo = m.domain && !failed;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: logo ? '#FFFFFF' : m.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {logo ? (
        <ExpoImage
          source={{ uri: `https://www.google.com/s2/favicons?domain=${m.domain}&sz=128` }}
          style={{ width: size * 0.78, height: size * 0.78 }}
          contentFit="contain"
          cachePolicy="disk"
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={{ color: m.fg, fontWeight: '800', fontSize: size * (m.mark.length > 1 ? 0.34 : 0.42) }} allowFontScaling={false}>{m.mark}</Text>
      )}
    </View>
  );
}

export function GuestRatings({ c, sites, guest100, total, t, fmt, onOpen }: {
  c: SectionColors; sites: GuestSite[]; guest100: number | null; total: number;
  t: (s: string, v?: Record<string, string | number>) => string; fmt: (n: number) => string; onOpen: (url: string) => void;
}) {
  const [w, setW] = React.useState(0);
  // bigger marks and type on iPad / open Duo widths so the logos are easy to read (Oliver, 5 Dec)
  const [cw, setCw] = React.useState(0);
  const k = cw >= 900 ? 1.35 : cw >= 640 ? 1.15 : 1;
  // wide: the score and the line share one row, and every site fits in the next (Oliver 26 Dec 2026: "so much wasted space")
  const roomy = cw >= 560;
  const ms = Math.round(16 * k * (k > 1 ? 1.3 : 1));
  const pctOf = (s: GuestSite) => (Number(s.rating) / (s.scale === 5 ? 5 : 10)) * 100;
  const counted = sites.filter((s) => !s.faded);
  const pcts = counted.map(pctOf).filter((p) => Number.isFinite(p)).sort((a, b) => a - b);
  const lo = pcts.length ? Math.min(...pcts) : 0;
  const hi = pcts.length ? Math.max(...pcts) : 0;
  const from = Math.max(0, Math.min(80, Math.floor((lo - 6) / 10) * 10));
  const x = (p: number) => ((Math.max(from, Math.min(100, p)) - from) / (100 - from)) * w;
  const tile = c.isDark ? dkTone('#262220') : '#F7F3EE';
  const showStrip = counted.length >= 2;
  // the gap between the highest and lowest site, said plainly (lib/agreement.ts explains the bands)
  const spread = Math.round(hi - lo);
  const band = gapBand(spread);
  const agreeTxt =
    counted.length < 2
      ? ''
      : band === 'agree'
      ? t('All {n} sites agree', { n: counted.length })
      : band === 'close'
      ? t('Close: {d} points apart', { d: spread })
      : band === 'differ'
      ? t('Sites differ by {d} points', { d: spread })
      : t('Big gap: {d} points apart', { d: spread });
  return (
    <View style={{ paddingTop: 14, paddingBottom: 14, gap: 12 * k }} onLayout={(e) => setCw(e.nativeEvent.layout.width)}>
      <View style={roomy && showStrip ? { flexDirection: 'row', alignItems: 'center', gap: 28 } : { gap: 12 * k }}>
      {guest100 != null ? (
        <View style={roomy && showStrip ? { minWidth: 150 } : { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ fontSize: 34 * k, fontWeight: '800', color: '#E8501A', fontVariant: ['tabular-nums'] }}>{`${guest100}%`}</Text>
            <Text style={{ fontSize: 14 * k, color: c.sub }}>{t('guests')}</Text>
          </View>
          {agreeTxt ? <Text style={{ fontSize: 14 * k, fontWeight: '700', color: band === 'agree' ? GREEN : GAP_COLORS[band] }}>{agreeTxt}</Text> : null}
        </View>
      ) : null}
      {showStrip ? (
        <View style={roomy ? { flex: 1, minWidth: 0 } : undefined}>
          <View style={{ height: 2 * (ms + 4) + 10 + 6 * k }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            <View style={{ position: 'absolute', left: 0, right: 0, top: ms + 9, height: 6 * k, borderRadius: 3 * k, backgroundColor: c.isDark ? dkTone('#3A322B') : '#ECE5DB' }} />
            {w > 0 ? (
              <>
                <View style={{ position: 'absolute', left: x(lo), width: Math.max(6, x(hi) - x(lo)), top: ms + 9, height: 6 * k, borderRadius: 3 * k, backgroundColor: c.isDark ? dkTone('#1F6B4C') : '#BFE3D2' }} />
                {counted
                  .map((s) => ({ s, p: pctOf(s) }))
                  .filter(({ p }) => Number.isFinite(p))
                  .sort((a, b) => a.p - b.p)
                  .map(({ s, p }, i) => (
                    // logos sit clear of the line (above / below, alternating) with a small tick to their spot on it
                    <React.Fragment key={s.name}>
                      <View style={{ position: 'absolute', left: Math.max(0, Math.min(w - 2, x(p) - 1)), top: i % 2 ? ms + 9 + 6 * k : ms + 4, width: 2, height: 5, borderRadius: 1, backgroundColor: c.isDark ? dkTone('#6B6157') : '#B9AFA3' }} />
                      <View style={{ position: 'absolute', left: Math.max(0, Math.min(w - ms - 4, x(p) - ms / 2 - 2)), top: i % 2 ? ms + 14 + 6 * k : 0, borderRadius: ms * 0.35, borderWidth: 2, borderColor: c.card }}>
                        <Mark name={s.name} size={ms} />
                      </View>
                    </React.Fragment>
                  ))}
              </>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Text style={{ fontSize: 12 * k, color: c.muted }}>{`${from}%`}</Text>
            <Text style={{ fontSize: 12 * k, color: c.muted }}>{t('{0} to {1}', { 0: `${Math.round(lo)}%`, 1: `${Math.round(hi)}%` })}</Text>
            <Text style={{ fontSize: 12 * k, color: c.muted }}>100%</Text>
          </View>
        </View>
      ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {sites.map((s) => {
          const out = s.scale === 5 ? 5 : 10;
          const note = `${s.reviewCount ? `${fmt(Number(s.reviewCount))} ${t('reviews')}` : ''}${s.faded ? `${s.reviewCount ? ', ' : ''}${t('not counted')}` : s.live ? `${s.reviewCount ? ', ' : ''}${t('live')}` : ''}`;
          const body = (
            <>
              <Mark name={s.name} size={Math.round(42 * k)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 21 * k, fontWeight: '800', color: s.faded ? c.muted : c.ink, fontVariant: ['tabular-nums'] }}>
                  {Number(s.rating).toFixed(1)}
                  <Text style={{ fontSize: 13 * k, fontWeight: '600', color: c.muted }}>{`/${out}`}</Text>
                </Text>
                {/* up to three lines: "Verified booking guests" was cut to "Verified bookin…" in a half-width iPhone tile (QA 12 Dec 2026) */}
                <Text style={{ fontSize: 13 * k, fontWeight: '600', color: s.faded ? c.muted : c.ink }} numberOfLines={3}>{s.name}</Text>
                {note ? <Text style={{ fontSize: 12 * k, color: c.muted }} numberOfLines={1}>{note}</Text> : null}
              </View>
            </>
          );
          // wide screens: up to three tiles a row (and no half-empty row for three sites)
          const basis = !roomy || sites.length === 2 ? ('47%' as const) : sites.length === 4 && cw >= 900 ? ('23%' as const) : sites.length === 4 ? ('47%' as const) : ('30%' as const);
          const style = { flexBasis: basis, flexGrow: 1, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 * k, padding: 11 * k, borderRadius: 16 * k, backgroundColor: tile, opacity: s.faded ? 0.75 : 1 };
          return s.url ? (
            <Pressable key={s.name} onPress={() => onOpen(s.url!)} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]} accessibilityRole="link" accessibilityLabel={`${s.name} ${Number(s.rating).toFixed(1)}/${out}${note ? `, ${note}` : ''}`}>
              {body}
            </Pressable>
          ) : (
            <View key={s.name} style={style}>{body}</View>
          );
        })}
      </View>
    </View>
  );
}

/** Score tiles (Dec 2026): an icon, the score and what it's for, two to a row. Replaces the bars across the screen. */
export function ScoreTiles({ c, items, compact }: {
  c: SectionColors; compact?: boolean;
  items: { key: string; icon: keyof typeof Ionicons.glyphMap; value: string; out?: string; label: string; color?: string; logos?: string[] }[];
}) {
  const tile = c.isDark ? dkTone('#2D2722') : '#F7F3EE';
  // a narrow card (iPad 11 portrait verdict): three logos beside "97%" squeezed it to "9 7 %" down the tile
  // (QA 12 Dec 2026), so narrow tiles put the logos above the number
  const [rowW, setRowW] = React.useState(0);
  const stacked = compact && rowW > 0 && (rowW - 10 * (items.length - 1)) / items.length < 150;
  return (
    <View onLayout={(e) => setRowW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: compact ? 0 : 14 }}>
      {items.map((it) => (
        <View key={it.key} style={{ flexBasis: compact ? '30%' : '47%', flexGrow: 1, flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'flex-start' : 'center', gap: stacked ? 6 : 10, padding: compact ? 10 : 11, borderRadius: 16, backgroundColor: tile }}>
          {it.logos && it.logos.length ? (
            // the review sites' own logos, overlapping, instead of a generic icon
            <View style={{ flexDirection: 'row', height: compact ? 34 : 42, alignItems: 'center' }}>
              {it.logos.slice(0, 3).map((n, i) => (
                <View key={n} style={{ marginLeft: i ? -12 : 0, borderRadius: 10, borderWidth: 2, borderColor: tile }}>
                  <Mark name={n} size={compact ? 26 : 30} />
                </View>
              ))}
            </View>
          ) : (
            <View style={{ width: compact ? 34 : 42, height: compact ? 34 : 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.isDark ? dkTone('#3A2A20') : '#FFE8DB' }}>
              <Ionicons name={it.icon} size={compact ? 18 : 21} color={it.color || c.orange} />
            </View>
          )}
          <View style={stacked ? { minWidth: 0, alignSelf: 'stretch' } : { flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: compact ? 19 : 21, fontWeight: '800', color: c.ink, fontVariant: ['tabular-nums'] }}>
              {it.value}
              {it.out ? <Text style={{ fontSize: 13, fontWeight: '600', color: c.muted }}>{it.out}</Text> : null}
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: c.sub }} numberOfLines={2}>{it.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  head: { paddingHorizontal: 4, marginBottom: 8 },
  headTxt: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  headSub: { fontSize: 14, fontWeight: '500', letterSpacing: 0 },
  card: { borderRadius: 18, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, minHeight: 48 },
  rowTxt: { fontSize: 16 },
  body: { fontSize: 14.5, lineHeight: 20, marginTop: 3 },
  right: { fontSize: 14.5, maxWidth: 170, textAlign: 'right' },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  val: { fontSize: 15.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { fontSize: 11.5, marginTop: 1, textAlign: 'right', maxWidth: 120 },
});
