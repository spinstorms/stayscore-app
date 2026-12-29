import { Ionicons } from '../lib/SystemIcon';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { AIRLINE_PROGRAMMES, allianceTierFor, saveAirlineStatus, useAirlineStatuses, type AirlineProgramme, type AirlineStatus } from '../lib/airlineStatus';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { addStatusCardToWallet, googleWallet } from '../lib/walletPass';
import { AddToWalletButton } from './WalletPassButton';

/**
 * Airline status: the traveller's tier and number per frequent flyer programme, kept on this phone only. A saved
 * status can become their own Wallet status card (made by them in StayOdds, not issued by the airline), and it shows
 * on Wallet flight passes for that airline.
 */
export function AirlineStatusSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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
  const saveAll = async () => {
    lightImpact();
    for (const p of AIRLINE_PROGRAMMES) await persist(p);
    onClose();
  };
  // saved first, then the rest
  const list = [...AIRLINE_PROGRAMMES].sort((a, b) => Number(Boolean(saved[b.id])) - Number(Boolean(saved[a.id])));

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { color: c.ink }]}>{t('Airline loyalty')}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>
          <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={[s.help, { color: c.sub }]}>
              {googleWallet ? t('Kept on this phone only. Make your own status card for Google Wallet, and see your status on your flight passes. It is your card, made in StayOdds, not one issued by the airline.') : t('Kept on this phone only. Make your own status card for Apple Wallet, and see your status on your flight passes. It is your card, made in StayOdds, not one issued by the airline.')}
            </Text>
            {list.map((p) => {
              const d = draft[p.id] || { programme: p.id };
              const isOpen = open === p.id;
              const logo = AIRLINE_LOGO_ASSETS[p.airline];
              const alliance = allianceTierFor(p, d.tier);
              const sv = saved[p.id];
              return (
                <View key={p.id} style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen(isOpen ? null : p.id)} style={s.cardHead}>
                    {logo ? (
                      <View style={[s.logoBox, { backgroundColor: '#FFFFFF' }]}>
                        <Image source={logo.src} style={{ width: 64, height: 64 / Math.max(1, logo.ratio) }} contentFit="contain" />
                      </View>
                    ) : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.cardTitle, { color: c.ink }]} numberOfLines={1}>
                        {p.programme}
                      </Text>
                      <Text style={[s.cardSub, { color: sv?.tier ? c.chipOn : c.muted }]} numberOfLines={1}>
                        {sv?.tier ? [sv.tier, alliance && p.alliance ? `${p.alliance} ${alliance}` : null].filter(Boolean).join(' · ') : p.airlineName}
                      </Text>
                    </View>
                    <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
                  </Pressable>
                  {isOpen ? (
                    <View style={{ gap: 10, marginTop: 10 }}>
                      <View style={s.chips}>
                        {p.tiers.map((tier) => {
                          const on = d.tier === tier.name;
                          return (
                            <Pressable
                              key={tier.name}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: on }}
                              onPress={() => {
                                lightImpact();
                                set(p.id, { tier: on ? undefined : tier.name });
                              }}
                              style={[s.chip, { borderColor: on ? c.chipOn : c.border, backgroundColor: on ? c.chipOn : 'transparent' }]}
                            >
                              <Text style={{ color: on ? '#FFFFFF' : c.ink, fontSize: 13, fontWeight: '700' }}>{tier.name}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <TextInput
                        value={d.number || ''}
                        onChangeText={(v) => set(p.id, { number: v })}
                        placeholder={t('Membership number')}
                        placeholderTextColor={c.muted}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        style={[s.input, { backgroundColor: c.bg, borderColor: c.border, color: c.ink }]}
                        maxLength={30}
                      />
                      <TextInput
                        value={d.name || ''}
                        onChangeText={(v) => set(p.id, { name: v })}
                        placeholder={t('Name on the card (optional)')}
                        placeholderTextColor={c.muted}
                        autoCapitalize="words"
                        style={[s.input, { backgroundColor: c.bg, borderColor: c.border, color: c.ink }]}
                        maxLength={50}
                      />
                      {d.tier ? (
                        <AddToWalletButton
                          label={`${p.programme} ${d.tier}`}
                          make={async () => {
                            await persist(p);
                            return addStatusCardToWallet(p, { programme: p.id, tier: d.tier, number: d.number, name: d.name });
                          }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => void saveAll()} style={({ pressed }) => [s.save, { backgroundColor: c.orange, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{t('Save')}</Text>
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
  help: { fontSize: 13, lineHeight: 18 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoBox: { width: 76, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { fontSize: 13, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  save: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
});
