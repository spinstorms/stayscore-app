import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { airportHasPlaces, airportPlaces, matchTerminal, type AirportKind, type AirportPlace, type AirportPlaces } from '../../lib/airportPlaces';
import { airportByCode } from '../../lib/airports';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useFS } from '../FlightsScreen';
import { Modal } from '../SheetModal';

const KINDS: { k: AirportKind[]; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { k: ['lounge'], label: 'Lounges', icon: 'wine-outline', color: '#7C3AED' },
  { k: ['coffee'], label: 'Coffee', icon: 'cafe-outline', color: '#0F766E' },
  { k: ['food'], label: 'Food', icon: 'restaurant-outline', color: '#EA580C' },
  { k: ['bar'], label: 'Bars', icon: 'beer-outline', color: '#B45309' },
  { k: ['shop'], label: 'Shops', icon: 'bag-handle-outline', color: '#DB2777' },
  { k: ['pharmacy', 'shower', 'prayer', 'water', 'money', 'bags'], label: 'Useful', icon: 'information-circle-outline', color: '#2563EB' },
  { k: ['hotel'], label: 'Hotels at the airport', icon: 'bed-outline', color: '#475569' },
];
const FIRST = 6;

/** the line under an airport on a flight's card; nothing where we have no list */
export function AirportInside({ code, terminal, link }: { /** plain coloured words, for the flight card's two sides */ link?: boolean; code?: string | null; terminal?: string | null }) {
  const { p } = useFS();
  const [has, setHas] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let on = true;
    void airportHasPlaces(code).then((v) => { if (on) setHas(v); });
    return () => { on = false; };
  }, [code]);
  if (!has || !code) return null;
  return (
    <>
      <Pressable
        onPress={() => { lightImpact(); setOpen(true); }}
        accessibilityRole="button"
        accessibilityLabel={`${t('Lounges, coffee and shops')}, ${code}`}
        hitSlop={link ? 6 : undefined}
        style={({ pressed }) => link ? { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 34, opacity: pressed ? 0.6 : 1 } : ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 14, marginTop: 2, marginBottom: 10, borderRadius: 20, backgroundColor: p.TILE, opacity: pressed ? 0.7 : 1 })}
      >
        {link ? null : <Ionicons name="cafe-outline" size={17} color={p.CORAL} />}
        <Text style={link ? { color: p.CORAL, fontSize: 15, fontWeight: '800', flexShrink: 1 } : { color: p.INK, fontSize: 14.5, fontWeight: '700' }}>{link ? t('Lounges and shops') : t('Lounges, coffee and shops')}</Text>
        <Ionicons name="chevron-forward" size={14} color={link ? p.CORAL : p.SUB} />
      </Pressable>
      {open ? <AirportSheet code={code} terminal={terminal} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AirportSheet({ code, terminal, onClose }: { code: string; terminal?: string | null; onClose: () => void }) {
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<AirportPlaces | null | undefined>(undefined);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [more, setMore] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let on = true;
    void airportPlaces(code).then((d) => { if (on) setData(d); });
    return () => { on = false; };
  }, [code]);
  const ap = airportByCode(code);
  const term = picked === undefined ? matchTerminal(data?.terminals ?? [], terminal) : picked;
  // a place whose terminal the map doesn't say is listed whichever terminal is picked
  const rows = (data?.places ?? []).filter((x) => !term || !x.terminal || x.terminal === term);
  const termName = (x: string) => (/^[0-9A-H]{1,2}$/.test(x) ? t('Terminal {n}', { n: x }) : t(`${x} Terminal`));
  const where = (x: AirportPlace) =>
    [!term && x.terminal ? termName(x.terminal) : null, x.gates.length ? (x.gates.length === 1 ? t('Near gate {n}', { n: x.gates[0] }) : t('Near gates {n}', { n: x.gates.slice(0, 4).join(', ') })) : null, x.hours === '24/7' ? t('Open 24 hours') : null].filter(Boolean).join(' · ');
  const openMap = (x: AirportPlace) => {
    lightImpact();
    const q = encodeURIComponent(x.name);
    void Linking.openURL(Platform.OS === 'ios' ? (x.lat == null ? `https://maps.apple.com/?q=${encodeURIComponent(`${x.name} ${code} airport${x.terminal ? ` terminal ${x.terminal}` : ''}`)}` : `https://maps.apple.com/?ll=${x.lat},${x.lng}&q=${q}&z=19`) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.name} ${code} airport`)}`).catch(() => undefined);
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 20 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + insets.bottom, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.title, { fontSize: 26 }]} numberOfLines={2}>{ap?.name ? `${ap.name} ${code}` : code}</Text>
              <Text style={[s.small, { fontSize: 14.5, marginTop: 2 }]}>{t("What's in the airport")}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.back}>
              <Ionicons name="close" size={22} color={p.INK} />
            </Pressable>
          </View>
          {data && data.terminals.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -20 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 20 }}>
              {[null, ...data.terminals].map((x) => (
                <Pressable key={x ?? 'all'} onPress={() => { lightImpact(); setPicked(x); }} accessibilityRole="button" accessibilityState={{ selected: x === term }} style={[s.chip, x === term && s.chipOn]}>
                  <Text style={[s.chipText, x === term && { color: p.INK }]}>{x ? termName(x) : t('All terminals')}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {data === undefined ? <ActivityIndicator style={{ marginTop: 60 }} color={p.CORAL} /> : null}
          {data === null ? <Text style={[s.small, { fontSize: 15, marginTop: 30, textAlign: 'center' }]}>{t("This list needs a connection the first time. Try again when you're online.")}</Text> : null}
          {KINDS.map(({ k, label, icon, color }) => {
            const list = rows.filter((x) => k.includes(x.kind));
            if (!list.length) return null;
            const all = more[label] || list.length <= FIRST + 2;
            return (
              <View key={label} style={{ marginTop: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={18} color="#FFFFFF" /></View>
                  <Text style={[s.section, { marginBottom: 0, flex: 1 }]}>{t(label)}</Text>
                  <Text style={[s.small, { fontWeight: '700' }]}>{list.length}</Text>
                </View>
                {(all ? list : list.slice(0, FIRST)).map((x) => {
                  const w = where(x);
                  return (
                    <Pressable key={`${x.name}${x.terminal}`} onPress={() => openMap(x)} accessibilityRole="button" accessibilityHint={t('Opens in Maps')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: p.LINE, opacity: pressed ? 0.6 : 1 })}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '700' }} numberOfLines={2}>{['shower', 'prayer', 'water', 'bags'].includes(x.kind) ? t(x.name) : x.name}</Text>
                        {w ? <Text style={[s.small, { fontSize: 13.5, marginTop: 1 }]} numberOfLines={2}>{w}</Text> : null}
                      </View>
                      <Ionicons name="map-outline" size={18} color={p.SUB} />
                    </Pressable>
                  );
                })}
                {all ? null : (
                  <Pressable onPress={() => { lightImpact(); setMore((m) => ({ ...m, [label]: true })); }} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                    <Text style={{ color: p.CORAL, fontSize: 15, fontWeight: '800' }}>{t('Show all {n}', { n: list.length })}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          {data ? <Text style={[s.small, { marginTop: 26, fontSize: 12.5 }]}>{t('Shops and lounges change, so check on the day.')} © OpenStreetMap contributors</Text> : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
