import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';

/**
 * Hotel page building blocks (Dec 2026 redesign): Apple-style grouped lists.
 * One heading per group, white rounded card, hairline-separated rows.
 */

export type SectionColors = { card: string; ink: string; sub: string; muted: string; border: string; orange: string; isDark: boolean };

const GREEN = '#0F7A5C';

export function Group({ title, sub, c, children }: { title?: string; sub?: string; c: SectionColors; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      {title ? (
        <View style={st.head}>
          <Text style={[st.headTxt, { color: c.ink }]} accessibilityRole="header">
            {title}
            {sub ? <Text style={[st.headSub, { color: c.muted }]}>{`  ·  ${sub}`}</Text> : null}
          </Text>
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
      <View style={[st.track, { backgroundColor: c.isDark ? '#3A322B' : '#F1ECE4' }]}>
        <View style={[st.fill, { width: `${Math.max(2, Math.min(100, pct))}%`, backgroundColor: faded ? (c.isDark ? '#5C534A' : '#CFC5B8') : GREEN }]} />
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
  return (
    <RowShell c={c} last={last} onPress={onPress} label={label} top={Boolean(body)}>
      <Ionicons name={icon} size={20} color={iconColor || c.ink} style={{ width: 24, marginTop: body ? 1 : 0 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.rowTxt, { color: c.ink }]}>{label}</Text>
        {body ? <Text style={[st.body, { color: c.sub }]}>{body}</Text> : null}
      </View>
      {right ? <Text style={[st.right, { color: c.muted }]} numberOfLines={2}>{right}</Text> : null}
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
