import { fmtNum } from '../lib/format';
// The full list behind every "3rd of 28": every hotel in that list ranked by guests, this hotel highlighted.
// Same lists as stayodds.com (/insights/ranks/), rebuilt with the website.
import { Ionicons } from '../lib/SystemIcon';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './SheetModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../lib/TText';

import { Colors, useThemeColors } from '../lib/theme';
import { t } from '../lib/i18n';
import { useSheetTop } from '../lib/useSheetTop';

const BASE = 'https://stayodds.com/insights/ranks/';
type Row = { id: string; name: string; where: string; g: number; rc: number; gbp: number | null };
let hotelMap: Record<string, { area?: string; price?: string }> | null = null;

export function rankSlug(...parts: string[]): string {
  return parts
    .filter(Boolean)
    .join('-')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/£/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Which list a hotel is in: kind "area" (its town, country or region) or "price" (similar price level). */
export async function rankListFor(hotelId: string, kind: 'area' | 'price'): Promise<string | null> {
  if (!hotelMap) hotelMap = await fetch(`${BASE}hotels.json`).then((r) => r.json()).catch(() => null);
  return hotelMap?.[hotelId]?.[kind] ?? null;
}

export function RankListModal({
  listKey,
  me,
  onClose,
  onOpenHotel,
}: {
  listKey: string | null;
  me?: string;
  onClose: () => void;
  onOpenHotel: (id: string) => void;
}) {
  const [d, setD] = useState<{ title: string; rows: Row[] } | null>(null);
  // follows Light/Dark like the rest of the app
  const { isDark, colors: c } = useThemeColors();
  const dk = isDark
    ? {
        sheet: { backgroundColor: c.bgCanvas },
        head: { borderColor: c.border },
        ink: { color: c.inkPrimary },
        muted: { color: c.inkMuted },
        x: { backgroundColor: c.charcoalCard },
        me: { backgroundColor: c.unchartedTint },
        bar: { backgroundColor: c.border },
      }
    : null;
  const [failed, setFailed] = useState(false);
  const sheetTop = useSheetTop();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    setD(null);
    setFailed(false);
    if (!listKey) return;
    fetch(`${BASE}${listKey}.json`)
      .then((r) => r.json())
      .then(setD)
      .catch(() => setFailed(true));
  }, [listKey]);
  const meIdx = d ? d.rows.findIndex((r) => r.id === me) : -1;
  useEffect(() => {
    if (meIdx > 4) setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, (meIdx - 3) * 64), animated: false }), 60);
  }, [meIdx]);
  const lo = d ? Math.min(...d.rows.map((r) => r.g)) - 2 : 0;
  return (
    <Modal visible={!!listKey} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, dk?.sheet, sheetTop ? { paddingTop: sheetTop } : null]}>
        {/* the iPhone Duo's status rail runs down the right edge over full-width sheets: a native safe-area box keeps this bar's right-hand button clear of it (Oliver 18 Dec, Save hidden under the rail) */}
        <SafeAreaView edges={['right']} mode="padding" style={[styles.head, dk?.head]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, dk?.ink]}>{d ? t(d.title) : failed ? t('Couldn’t load this list') : ''}</Text>
            {d ? <Text style={[styles.sub, dk?.muted]}>{d.rows.length} {t('hotels ranked by guest score (20+ reviews)')}</Text> : null}
          </View>
          <Pressable onPress={onClose} style={[styles.x, dk?.x]} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={22} color={isDark ? c.inkPrimary : Colors.inkPrimary} />
          </Pressable>
        </SafeAreaView>
        {!d && !failed ? <ActivityIndicator style={{ marginTop: 30 }} color={Colors.accent} /> : null}
        <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: 40 }}>
          {d?.rows.map((r, i) => {
            const mine = r.id === me;
            const w = Math.max(3, Math.round(((r.g - lo) / Math.max(1, 100 - lo)) * 100));
            return (
              <Pressable accessibilityRole="button"
                key={r.id}
                onPress={() => {
                  if (mine) return;
                  onClose();
                  onOpenHotel(r.id);
                }}
                style={[styles.row, mine && styles.rowMe, mine && dk?.me]}
              >
                <Text style={[styles.rank, dk?.muted]}>{i + 1}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.name, dk?.ink, !mine && { color: isDark ? c.accentDark : Colors.accentDark }]} numberOfLines={2}>
                    {r.name}
                  </Text>
                  <Text style={[styles.meta, dk?.muted]}>
                    {r.where} · {fmtNum(r.rc)} {t('reviews')}
                    {r.gbp ? ` · ${t('from')} £${fmtNum(r.gbp)}` : ''}
                    {mine ? ` · ${t('this hotel')}` : ''}
                  </Text>
                </View>
                <View style={[styles.bar, dk?.bar]}>
                  <View style={[styles.barFill, { width: `${w}%` }]} />
                </View>
                <Text style={[styles.score, dk?.ink]}>{r.g}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#FFFFFF', paddingTop: 14 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: 1, borderColor: '#F1EBE2' },
  title: { fontSize: 19, fontWeight: '800', color: Colors.inkPrimary },
  sub: { fontSize: 13, color: Colors.inkMuted, marginTop: 3 },
  x: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F6EFE6', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, minHeight: 64 },
  rowMe: { backgroundColor: '#FFF1E8' },
  rank: { width: 28, textAlign: 'right', fontWeight: '800', color: Colors.inkMuted },
  name: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  meta: { fontSize: 12, color: Colors.inkMuted, marginTop: 2 },
  bar: { width: 64, height: 8, borderRadius: 5, backgroundColor: '#EEE7DC' },
  barFill: { height: 8, borderRadius: 5, backgroundColor: '#E8501A' },
  score: { width: 34, textAlign: 'right', fontWeight: '800', fontSize: 16, color: Colors.inkPrimary },
});
