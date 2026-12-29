import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { PROGRAMMES, saveStatus, useLoyaltyStatuses, type LoyaltyStatus, type Programme, type ProgrammeId } from '../lib/loyalty';
import { setStayPaid, stayBookingFor } from '../lib/stayBookings';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';

const PAY_CURRENCIES = ['GBP', 'EUR', 'USD', 'AUD', 'CAD', 'CHF', 'JPY', 'SGD', 'AED'];

export interface StatusSheetStay {
  hotelId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  /** shown as the default currency for "What did you pay?" */
  currency?: string;
}

/**
 * Hotel loyalty status: the traveller's status and membership number for each programme, kept on this phone only.
 * With `only`, just that programme (from the Wallet button); with `stay`, also "What did you pay?" for that stay
 * (used for the points estimate when the imported confirmation had no total).
 */
export function HotelStatusSheet({
  visible,
  onClose,
  only,
  stay,
}: {
  visible: boolean;
  onClose: () => void;
  only?: ProgrammeId | null;
  stay?: StatusSheetStay | null;
}) {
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
  const saved = useLoyaltyStatuses();
  const list = useMemo(() => (only ? PROGRAMMES.filter((p) => p.id === only) : PROGRAMMES), [only]);
  const [draft, setDraft] = useState<Record<string, LoyaltyStatus>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [paid, setPaid] = useState('');
  const [cur, setCur] = useState('GBP');
  const [hasImportedTotal, setHasImportedTotal] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDraft({ ...saved });
    setOpen(only || null);
    if (stay) {
      setCur(stay.currency && PAY_CURRENCIES.includes(stay.currency) ? stay.currency : 'GBP');
      void stayBookingFor(stay.hotelId, stay.checkIn).then((b) => {
        setHasImportedTotal(Boolean(b?.price));
        if (b?.paidAmount) {
          setPaid(String(b.paidAmount));
          if (b.paidCurrency) setCur(b.paidCurrency);
        } else setPaid('');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const set = (id: ProgrammeId, patch: Partial<LoyaltyStatus>) =>
    setDraft((d) => ({ ...d, [id]: { ...(d[id] || { programme: id }), ...patch, programme: id } }));

  const save = async () => {
    lightImpact();
    for (const p of list) {
      const d = draft[p.id];
      const s = saved[p.id];
      if ((d?.tier || '') !== (s?.tier || '') || (d?.number || '') !== (s?.number || '')) {
        await saveStatus({ programme: p.id, tier: d?.tier, number: d?.number });
      }
    }
    if (stay) {
      const amount = Number(paid.replace(/[^\d.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
      await setStayPaid(stay.hotelId, stay.checkIn, stay.checkOut, Number.isFinite(amount) ? amount : 0, cur);
    }
    onClose();
  };

  // drawn as part of this sheet, not as a component of its own: made anew each time, it lost the keyboard at every letter
  const card = (p: Programme) => {
    const d = draft[p.id] || { programme: p.id };
    const isOpen = open === p.id || list.length === 1;
    const summary = [d.tier, d.number ? `${t('No.')} ${d.number}` : null].filter(Boolean).join(' · ');
    return (
      <View key={p.id} style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => setOpen(isOpen && list.length > 1 ? null : p.id)}
          style={s.cardHead}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.cardTitle, { color: c.ink }]}>{p.name}</Text>
            <Text style={[s.cardSub, { color: summary ? c.chipOn : c.muted }]} numberOfLines={1}>
              {summary || t('Not added')}
            </Text>
          </View>
          {list.length > 1 ? <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} /> : null}
        </Pressable>
        {isOpen ? (
          <View style={{ gap: 10, marginTop: 10 }}>
            {p.tiers ? (
              <View style={s.chips}>
                {p.tiers.map((tier) => {
                  const on = d.tier === tier;
                  return (
                    <Pressable
                      key={tier}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        lightImpact();
                        set(p.id, { tier: on ? undefined : tier });
                      }}
                      style={[s.chip, { borderColor: on ? c.orange : c.border, backgroundColor: on ? c.orange : 'transparent' }]}
                    >
                      <Text style={{ color: on ? '#FFFFFF' : c.ink, fontSize: 13, fontWeight: '700' }}>{tier}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <TextInput
                value={d.tier || ''}
                onChangeText={(v) => set(p.id, { tier: v })}
                placeholder={t('Your status, as your card shows it')}
                placeholderTextColor={c.muted}
                style={[s.input, { backgroundColor: c.bg, borderColor: c.border, color: c.ink }]}
                maxLength={40}
              />
            )}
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
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              {stay ? <Text style={[s.eyebrow, { color: c.orange }]}>{t('HOTEL LOYALTY STATUS')}</Text> : null}
              <Text style={[s.title, { color: c.ink }]} numberOfLines={2}>
                {stay ? stay.hotelName : t('Hotel loyalty')}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>
          <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={[s.help, { color: c.sub }]}>
              {t('Kept on this phone only. It goes on your Wallet pass for hotels in that programme, and nowhere else.')}
            </Text>
            {list.map(card)}
            {stay && !hasImportedTotal ? (
              <View style={[s.card, { backgroundColor: c.card, borderColor: c.border, gap: 10 }]}>
                <View>
                  <Text style={[s.cardTitle, { color: c.ink }]}>{t('What did you pay?')}</Text>
                  <Text style={[s.cardSub, { color: c.muted }]}>{t('The total for this stay, for the points estimate on your pass.')}</Text>
                </View>
                <TextInput
                  value={paid}
                  onChangeText={setPaid}
                  placeholder="0"
                  placeholderTextColor={c.muted}
                  keyboardType="decimal-pad"
                  style={[s.input, { backgroundColor: c.bg, borderColor: c.border, color: c.ink, fontSize: 18, fontWeight: '700' }]}
                />
                {/* three rows of three, so every edge lines up */}
                <View style={{ gap: 8 }}>
                  {[0, 3, 6].map((from) => (
                    <View key={from} style={{ flexDirection: 'row', gap: 8 }}>
                      {PAY_CURRENCIES.slice(from, from + 3).map((k) => {
                        const on = cur === k;
                        return (
                          <Pressable
                            key={k}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            onPress={() => setCur(k)}
                            style={[s.chip, { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderColor: on ? c.orange : c.border, backgroundColor: on ? c.orange : 'transparent' }]}
                          >
                            <Text style={{ color: on ? '#FFFFFF' : c.ink, fontSize: 15, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{k}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => void save()} style={({ pressed }) => [s.save, { backgroundColor: c.orange, opacity: pressed ? 0.85 : 1 }]}>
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
  eyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  title: { fontSize: 20, fontWeight: '800', marginTop: 2 },
  help: { fontSize: 13, lineHeight: 18 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { fontSize: 13, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  save: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
});
