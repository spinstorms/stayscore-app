import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as RNImage, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useSheetOverKeys } from '../lib/sheetOverKeys';
import { useClearOfColumn } from '../lib/clearOfColumn';
import { PROGRAMMES, saveStatus, useLoyaltyStatuses, type LoyaltyStatus, type Programme, type ProgrammeId } from '../lib/loyalty';
import { setStayPaid, stayBookingFor } from '../lib/stayBookings';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { BRAND_LOGO_ASSETS } from '../lib/bundledMedia';
import { addHotelStatusCardToWallet } from '../lib/walletPass';
import { LoyaltyProgramme } from './LoyaltyProgramme';
import { closeUnlessTyping } from '../lib/tapAway';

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
  const saved = useLoyaltyStatuses();
  // saved first, then the rest
  const list = useMemo(() => (only ? PROGRAMMES.filter((p) => p.id === only) : [...PROGRAMMES].sort((a, b) => Number(Boolean(saved[b.id])) - Number(Boolean(saved[a.id])))), [only, saved]);
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase();
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);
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

  const changed = list.some((p) => (['tier', 'number', 'name'] as const).some((k) => (draft[p.id]?.[k] || '') !== (saved[p.id]?.[k] || '')));
  // on the loyalty page Save keeps it open with the new card at the top and its Wallet button; Done closes it
  const save = async () => {
    lightImpact();
    for (const p of list) {
      const d = draft[p.id];
      const s = saved[p.id];
      if ((d?.tier || '') !== (s?.tier || '') || (d?.number || '') !== (s?.number || '') || (d?.name || '') !== (s?.name || '')) {
        await saveStatus({ programme: p.id, tier: d?.tier, number: d?.number, name: d?.name });
      }
    }
    if (stay) {
      const amount = Number(paid.replace(/[^\d.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
      await setStayPaid(stay.hotelId, stay.checkIn, stay.checkOut, Number.isFinite(amount) ? amount : 0, cur);
    }
    if (!only && !stay && changed) {
      setOpen(null);
      setFind('');
      page.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    onClose();
  };

  const card = (p: Programme) => {
    const d = draft[p.id] || { programme: p.id };
    const asset = p.logo ? BRAND_LOGO_ASSETS[p.logo] : undefined;
    const size = asset ? RNImage.resolveAssetSource(asset) : null;
    return (
      <LoyaltyProgramme
        key={p.id}
        kind="hotel"
        id={p.id}
        title={p.name}
        logo={asset ? { src: asset, ratio: size?.width && size?.height ? size.width / size.height : 3 } : null}
        tiers={p.tiers}
        short={p.tierShort}
        draft={d}
        open={open === p.id || list.length === 1}
        fixed={list.length === 1}
        onOpen={() => { lightImpact(); setOpen(open === p.id ? null : p.id); }}
        onChange={(patch) => set(p.id, patch)}
        makePass={async () => {
          await saveStatus({ programme: p.id, tier: d.tier, number: d.number, name: d.name });
          return addHotelStatusCardToWallet(p, { programme: p.id, tier: d.tier?.trim(), number: d.number, name: d.name });
        }}
        c={c}
      />
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }, overKeys, beside]}>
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
          <ScrollView ref={page} style={{ flexShrink: 1, flexGrow: 0 }} keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={[s.help, { color: c.sub }]}>
              {t('Add your card to Wallet. Your hotel passes show your status too, on your Lock Screen on the day.')}
            </Text>
            {!only && !stay ? (
              <TextInput value={find} onChangeText={setFind} placeholder={t('Find your hotel programme')} placeholderTextColor={c.muted} autoCorrect={false} clearButtonMode="while-editing" style={[s.find, { backgroundColor: c.card, borderColor: c.border, color: c.ink }]} />
            ) : null}
            {list.filter((p) => !words || `${p.name} ${p.short} ${p.site ?? ''}`.toLowerCase().includes(words)).map(card)}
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
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{only || stay || changed ? t('Save') : t('Done')}</Text>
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
  help: { fontSize: 15, lineHeight: 21 },
  find: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { fontSize: 13, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  save: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
});
