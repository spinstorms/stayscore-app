import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { PARTNER_TITLES, type PartnerOption, type PartnerTopic } from '../lib/tripPartners';
import { useAndroidBack } from '../lib/useAndroidBack';

/** A small dark panel over the board with Oliver's partner links for one need (eSIM, money, plugs, transfer, tours). */
export function PartnerSheet({ topic, options, onClose }: { topic: PartnerTopic; options: PartnerOption[]; onClose: () => void }) {
  useAndroidBack(onClose);
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState<string | null>(null);
  if (!options.length) return null;
  return (
    <Pressable onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 40, justifyContent: 'flex-end', alignItems: 'center' }]} accessibilityLabel={t('Close')}>
      <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 640, backgroundColor: '#141210', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 18, paddingHorizontal: 18, paddingBottom: insets.bottom + 16, gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }}>{t(PARTNER_TITLES[topic])}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
        </View>
        {options.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => {
              lightImpact();
              Linking.openURL(o.url).catch(() => undefined);
            }}
            accessibilityRole="link"
            accessibilityLabel={`${o.name}. ${t(o.line)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 16, padding: 14 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>{o.name}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' }} numberOfLines={2}>{t(o.line)}</Text>
            </View>
            {o.code ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  Clipboard.setStringAsync(o.code!).catch(() => undefined);
                  setCopied(o.code!);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Copy code {code}', { code: o.code })}
                style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FF8A5C', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}
              >
                <Text style={{ color: '#FF8A5C', fontSize: 13, fontWeight: '900', letterSpacing: 0.8 }}>{copied === o.code ? t('Copied') : o.code}</Text>
              </Pressable>
            ) : null}
            <Ionicons name="open-outline" size={20} color="#FF8A5C" />
          </Pressable>
        ))}
        <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, marginTop: 2 }}>{t('Partner links: buying through them helps fund StayOdds at no extra cost to you.')}</Text>
      </Pressable>
    </Pressable>
  );
}
