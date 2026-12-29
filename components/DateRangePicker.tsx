import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { dkTone } from '../lib/appearance';

const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseIso(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function label(s: string) {
  return parseIso(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** Calendar for picking any check-in and check-out (tap the first night, then the morning you leave). */
export function DateRangePicker({
  visible,
  checkin,
  checkout,
  onDone,
  onClose,
  single = false,
  past = false,
  title,
}: {
  /** days already gone can be picked too, two years back: a flight or a trip that has started (Oliver, 29 Dec 2026: just
   *  after midnight the flight that left on the 28th could only be put on the 29th). Never for searching hotel prices. */
  past?: boolean;
  /** pick one day (e.g. a trip's start date); onDone gets it twice */
  single?: boolean;
  title?: string;
  visible: boolean;
  checkin?: string;
  checkout?: string;
  onDone: (checkin: string, checkout: string) => void;
  onClose: () => void;
}) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const todayIso = iso(new Date());
  const [start, setStart] = useState<string | null>(checkin || null);
  const [end, setEnd] = useState<string | null>(checkout || null);
  const [month, setMonth] = useState(() => {
    const d = checkin ? parseIso(checkin) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    if (!visible) return;
    setStart(checkin || null);
    setEnd(checkout || null);
    const d = checkin ? parseIso(checkin) : new Date();
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
  }, [visible, checkin, checkout]);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let i = 1; i <= days; i++) out.push(iso(new Date(month.getFullYear(), month.getMonth(), i)));
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const tap = (d: string) => {
    lightImpact();
    if (single) {
      setStart(d);
      setEnd(d);
      return;
    }
    if (!start || (start && end) || d <= start) {
      setStart(d);
      setEnd(null);
    } else {
      setEnd(d);
    }
  };

  const nights = start && end ? Math.round((parseIso(end).getTime() - parseIso(start).getTime()) / 86400000) : 0;
  const now = new Date();
  const firstIso = past ? iso(new Date(now.getFullYear() - 2, now.getMonth(), now.getDate())) : todayIso;
  const minMonth = new Date(now.getFullYear() - (past ? 2 : 0), now.getMonth(), 1);
  const canBack = month > minMonth;
  const bg = isDark ? dkTone('#1C1916') : '#FFFFFF';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* the dimming fills the whole screen behind the sheet: as a strip above it, the bright gap beside the narrower
          iPad sheet showed as a dark band across the screen (Oliver, iPad, 15 Dec 2026) */}
      <View style={styles.backdrop}>
      <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
      <View style={[styles.sheet, { backgroundColor: bg, paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>{title || t('Your dates')}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <Text style={[styles.hint, { color: colors.inkSecondary }]}>
          {single
            ? start
              ? label(start)
              : t('Tap a date')
            : !start
            ? t('Tap your check-in date')
            : !end
              ? `${label(start)} · ${t('now tap your check-out date')}`
              : `${label(start)} → ${label(end)} · ${nights} ${nights === 1 ? t('night') : t('nights')}`}
        </Text>
        <View style={styles.monthRow}>
          <Pressable accessibilityRole="button"
            disabled={!canBack}
            onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            hitSlop={10}
            accessibilityLabel={t('Previous month')}
            style={{ opacity: canBack ? 1 : 0.3 }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.inkPrimary} />
          </Pressable>
          <Text style={[styles.month, { color: colors.inkPrimary }]}>
            {month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </Text>
          <Pressable accessibilityRole="button"
            onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            hitSlop={10}
            accessibilityLabel={t('Next month')}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.inkPrimary} />
          </Pressable>
        </View>
        {/* one row per week, seven equal columns: a wrapped grid of 1/7 widths could round past the full width and
            push Sunday onto its own line, so every date sat a day early (Oliver 17 Dec: 18 Dec showed as a Tuesday) */}
        <View style={styles.row}>
          {DOW.map((d) => (
            <Text key={d} style={[styles.dow, { color: colors.inkSecondary }]} numberOfLines={1}>
              {d}
            </Text>
          ))}
        </View>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => (
        <View key={`w${w}`} style={styles.row}>
          {Array.from({ length: 7 }, (_, k) => cells[w * 7 + k] ?? null).map((d, k) => {
            const i = w * 7 + k;
            if (!d) return <View key={`e${i}`} style={styles.cell} />;
            const gone = d < firstIso;
            const isEdge = d === start || d === end;
            const inRange = Boolean(!single && start && end && d > start && d < end);
            return (
              <Pressable
                key={d}
                disabled={gone}
                onPress={() => tap(d)}
                style={[
                  styles.cell,
                  inRange && { backgroundColor: isDark ? dkTone('#3A2A20') : '#FFE3D3' },
                  isEdge && styles.edge,
                ]}
                accessibilityRole="button"
                accessibilityLabel={label(d)}
                accessibilityState={{ selected: isEdge, disabled: gone }}
              >
                <Text
                  style={[
                    styles.day,
                    { color: gone ? (isDark ? dkTone('#5A4F47') : '#C9BDB2') : colors.inkPrimary },
                    isEdge && { color: '#FFFFFF', fontWeight: '900' },
                  ]}
                >
                  {Number(d.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>
        ))}
        <Pressable
          disabled={!start || !end}
          onPress={() => {
            if (start && end) onDone(start, end);
          }}
          style={[styles.done, { opacity: start && end ? 1 : 0.4 }]}
          accessibilityRole="button"
        >
          <Text style={styles.doneText}>{start && end ? (single ? t('Use this date') : t('Use these dates')) : single ? t('Pick a date') : t('Pick check-in and check-out')}</Text>
        </Pressable>
      </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, maxWidth: 560, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '900' },
  hint: { fontSize: 13.5, marginTop: 4, marginBottom: 10 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  month: { fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row' },
  dow: { flex: 1, flexBasis: 0, textAlign: 'center', fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  cell: { flex: 1, flexBasis: 0, aspectRatio: 1.15, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  edge: { backgroundColor: '#E8501A' },
  day: { fontSize: 15, fontWeight: '600' },
  done: { backgroundColor: '#E8501A', borderRadius: 16, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  doneText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});
