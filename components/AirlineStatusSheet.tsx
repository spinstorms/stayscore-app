import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { AIRLINE_PROGRAMMES, allianceTierFor, saveAirlineStatus, tiersOn, useAirlineStatuses, type AirlineProgramme, type AirlineStatus } from '../lib/airlineStatus';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useSheetOverKeys } from '../lib/sheetOverKeys';
import { useClearOfColumn } from '../lib/clearOfColumn';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { addStatusCardToWallet } from '../lib/walletPass';
import { LoyaltyProgramme } from './LoyaltyProgramme';
import { closeUnlessTyping } from '../lib/tapAway';

/**
 * Airline status: the traveller's tier and number per frequent flyer programme, kept on this phone only. A saved
 * status can become their own Wallet status card (made by them in StayOdds, not issued by the airline), and it shows
 * on Wallet flight passes for that airline.
 */
export function AirlineStatusSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  // Android's three buttons lay over the last button on the sheet (Oliver, 29 Dec 2026)
  const overKeys = useSheetOverKeys(visible);
  const beside = useClearOfColumn(18);
  const { isDark } = useThemeColors();
  const c = {
    bg: isDark ? dkTone('#1B1815') : '#F7F0E3',
    card: isDark ? dkTone('#26211D') : '#FFFFFF',
    border: isDark ? dkTone('#3A322B') : '#ECE0D3',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: '#E8501A',
    chipOn: isDark ? '#FF7A47' : '#C2410C',
  };
  const saved = useAirlineStatuses();
  const [draft, setDraft] = useState<Record<string, AirlineStatus>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (visible) setDraft({ ...saved });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const set = (id: string, patch: Partial<AirlineStatus>) => setDraft((d) => ({ ...d, [id]: { ...(d[id] || { programme: id }), ...patch, programme: id } }));
  const persist = async (p: AirlineProgramme) => {
    const d = draft[p.id];
    const s = saved[p.id];
    if ((d?.tier || '') !== (s?.tier || '') || (d?.number || '') !== (s?.number || '') || (d?.name || '') !== (s?.name || '')) {
      await saveAirlineStatus({ programme: p.id, tier: d?.tier, number: d?.number, name: d?.name });
    }
  };
  const changed = AIRLINE_PROGRAMMES.some((p) => (['tier', 'number', 'name'] as const).some((k) => (draft[p.id]?.[k] || '') !== (saved[p.id]?.[k] || '')));
  // Save keeps the page open with the new card at the top and its Wallet button; Done closes it
  const saveAll = async () => {
    lightImpact();
    if (!changed) return onClose();
    for (const p of AIRLINE_PROGRAMMES) await persist(p);
    setOpen(null);
    setFind('');
    page.current?.scrollTo({ y: 0, animated: true });
  };
  // saved first, then the rest
  const words = find.trim().toLowerCase();
  const list = AIRLINE_PROGRAMMES.filter((p) => !words || `${p.airlineName} ${p.programme} ${p.airline} ${p.alliance ?? ''}`.toLowerCase().includes(words)).sort((a, b) => Number(Boolean(saved[b.id])) - Number(Boolean(saved[a.id])) || a.airlineName.localeCompare(b.airlineName));

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }, overKeys, beside]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { color: c.ink }]}>{t('Airline loyalty')}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>
          <ScrollView ref={page} style={{ flexShrink: 1, flexGrow: 0 }} keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={[s.help, { color: c.sub }]}>
              {t('Add your card to Wallet. Your flight passes show your status too, on your Lock Screen on the day.')}
            </Text>
            {AIRLINE_PROGRAMMES.length > 20 ? (
              <TextInput value={find} onChangeText={setFind} placeholder={t('Find your airline')} placeholderTextColor={c.muted} autoCorrect={false} clearButtonMode="while-editing" style={[s.find, { backgroundColor: c.card, borderColor: c.border, color: c.ink }]} />
            ) : null}
            {list.map((p) => {
              const d = draft[p.id] || { programme: p.id };
              const level = allianceTierFor(p, d.tier);
              return (
                <LoyaltyProgramme
                  key={p.id}
                  kind="air"
                  id={p.id}
                  title={p.programme}
                  sub={p.airlineName}
                  logo={AIRLINE_LOGO_ASSETS[p.airline]}
                  tiers={tiersOn(p).map((x) => x.name)}
                  draft={d}
                  alliance={p.alliance ? `${p.alliance} ${level ?? ''}`.trim() : undefined}
                  open={open === p.id}
                  onOpen={() => { lightImpact(); setOpen(open === p.id ? null : p.id); }}
                  onChange={(patch) => set(p.id, patch)}
                  makePass={async () => {
                    await persist(p);
                    return addStatusCardToWallet(p, { programme: p.id, tier: d.tier, number: d.number, name: d.name });
                  }}
                  c={c}
                />
              );
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => void saveAll()} style={({ pressed }) => [s.save, { backgroundColor: c.orange, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{changed ? t('Save') : t('Done')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, padding: 18, paddingBottom: 30, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 20, fontWeight: '800' },
  help: { fontSize: 15, lineHeight: 21 },
  find: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  save: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
});
