import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { Text, TextInput } from '../lib/TText';
import type { WalletResult } from '../lib/walletPass';
import { StatusCard, TierSwatch } from './StatusCard';
import { AddToWalletButton } from './WalletPassButton';

export interface LoyaltyColours { bg: string; card: string; border: string; ink: string; muted: string; chipOn: string }
export interface StatusDraft { tier?: string; number?: string; name?: string }

/**
 * One loyalty programme on the Hotel loyalty and Airline loyalty pages (the same on both): with a status it is the
 * traveller's card in its real colours with the Wallet button under it, and a tap on it opens the details; without
 * one it is a plain row with the logo. (Oliver, 29 Dec 2026: "a button there after you've done that, say add to
 * your wallet on Google and iOS".) A plain function, not a component made anew, so the keyboard stays up.
 */
export function LoyaltyProgramme({ kind, id, title, sub, logo, tiers, short, draft, alliance, open, fixed, onOpen, onChange, makePass, c }: {
  kind: 'hotel' | 'air';
  id: string;
  title: string;
  sub?: string;
  logo?: { src: number | { uri: string }; ratio: number } | null;
  /** null: the traveller types it */
  tiers: string[] | null;
  /** shorter names for the buttons, same order (Ambassador for Ambassador Elite) */
  short?: string[];
  draft: StatusDraft;
  alliance?: string;
  open: boolean;
  /** the only one on the page: always open */
  fixed?: boolean;
  onOpen: () => void;
  onChange: (patch: StatusDraft) => void;
  makePass: () => Promise<WalletResult>;
  c: LoyaltyColours;
}) {
  const tier = (draft.tier || '').trim();
  const input = [s.input, { backgroundColor: c.bg, borderColor: c.border, color: c.ink }];
  return (
    <View style={[s.box, { backgroundColor: c.card }]}>
      {tier ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityHint={t('Change it')} onPress={fixed ? undefined : onOpen} style={({ pressed }) => ({ opacity: pressed && !fixed ? 0.9 : 1 })}>
          <StatusCard kind={kind} id={id} programme={title} tier={tier} number={draft.number} name={draft.name} alliance={alliance} logo={logo} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={[title, sub].filter(Boolean).join(', ')} accessibilityState={{ expanded: open }} onPress={fixed ? undefined : onOpen} style={s.head}>
          <View style={s.plate}>
            {logo ? <Image source={logo.src} style={{ width: Math.min(62, 30 * logo.ratio), height: Math.min(30, 62 / logo.ratio) }} contentFit="contain" /> : <Ionicons name={kind === 'hotel' ? 'bed-outline' : 'airplane-outline'} size={20} color="#4A443C" />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.title, { color: c.ink }]} numberOfLines={1}>{title}</Text>
            {draft.number || sub ? <Text style={[s.sub, { color: c.muted }]} numberOfLines={1}>{draft.number || sub}</Text> : null}
          </View>
          {fixed ? null : <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />}
        </Pressable>
      )}
      {open ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          {tiers ? (
            <View style={s.chips}>
              {tiers.map((name, i) => {
                const on = tier === name;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      lightImpact();
                      onChange({ tier: on ? undefined : name });
                    }}
                    style={[s.chip, { borderColor: on ? c.chipOn : c.border, backgroundColor: on ? c.chipOn : 'transparent' }]}
                  >
                    <TierSwatch kind={kind} id={id} tier={name} />
                    <Text style={{ color: on ? (c.card === '#FFFFFF' ? '#FFFFFF' : '#1B1815') : c.ink, flex: 1, fontSize: 15, lineHeight: 19, fontWeight: '700' }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{short?.[i] ?? name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <TextInput value={draft.tier || ''} onChangeText={(v) => onChange({ tier: v })} placeholder={t('Your status, as your card shows it')} placeholderTextColor={c.muted} style={input} maxLength={40} />
          )}
          <TextInput value={draft.number || ''} onChangeText={(v) => onChange({ number: v })} placeholder={t('Membership number')} placeholderTextColor={c.muted} autoCapitalize="characters" autoCorrect={false} style={input} maxLength={30} />
          <TextInput value={draft.name || ''} onChangeText={(v) => onChange({ name: v })} placeholder={t('Name on the card (optional)')} placeholderTextColor={c.muted} autoCapitalize="words" style={input} maxLength={50} />
        </View>
      ) : null}
      {tier ? (
        <View style={s.wallet}>
          <AddToWalletButton label={`${title} ${tier}`} height={46} make={makePass} />
          {fixed || open ? null : (
            <Pressable accessibilityRole="button" onPress={onOpen} hitSlop={8} style={s.change}>
              <Text style={{ color: c.chipOn, fontSize: 16, fontWeight: '700' }}>{t('Change')}</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 22, padding: 12, boxShadow: '0 1px 5px rgba(60, 35, 15, 0.10)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  plate: { width: 76, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, minHeight: 48, width: '48.5%' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16 },
  wallet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12 },
  change: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, marginLeft: 'auto' },
});
