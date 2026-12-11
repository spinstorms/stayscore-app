import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { addStayToWallet, canAddWalletPasses, stayHasDates, walletPassesSupported, type WalletStay } from '../lib/walletPass';

/**
 * "Add to Apple Wallet" for a booked stay (build 1.3.5+), in the style of Apple's badge: black, the Wallet glyph,
 * "Add to / Apple Wallet". Draws nothing on Android (no Google Wallet issuer account yet), on builds without the
 * StayOddsWallet module, on phones that can't add passes, and for stays without both dates.
 */
export function WalletPassButton({
  stay,
  style,
  height = 40,
}: {
  stay: WalletStay;
  style?: StyleProp<ViewStyle>;
  height?: number;
}) {
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const dated = stayHasDates(stay.checkIn, stay.checkOut);

  useEffect(() => {
    let live = true;
    if (Platform.OS === 'ios' && dated && walletPassesSupported()) {
      void canAddWalletPasses().then((ok) => {
        if (live) setCan(ok);
      });
    }
    return () => {
      live = false;
    };
  }, [dated]);

  if (!can || !dated) return null;

  const onPress = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setNote(null);
    const r = await addStayToWallet(stay);
    setBusy(false);
    const msg =
      r === 'added'
        ? t('Added to Apple Wallet')
        : r === 'exists'
        ? null
        : r === 'offline'
        ? t("Couldn't reach StayOdds. Check your connection and try again.")
        : r === 'error' || r === 'invalid'
        ? t("Couldn't make the pass just now. Try again in a minute.")
        : null;
    setNote(msg);
    if (msg) AccessibilityInfo.announceForAccessibility?.(msg);
  };

  const s = height / 40;
  return (
    <View style={[{ alignSelf: 'flex-start', gap: 4 }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Add to Apple Wallet')}
        accessibilityHint={t('Adds this stay to Wallet with its dates, so it shows on your Lock Screen on check-in day.')}
        accessibilityState={{ busy }}
        onPress={onPress}
        style={({ pressed }) => ({
          height,
          minWidth: 132 * s,
          paddingLeft: 9 * s,
          paddingRight: 12 * s,
          borderRadius: 8 * s,
          backgroundColor: '#000',
          borderWidth: 1,
          borderColor: '#A6A6A6',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8 * s,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        {busy ? (
          <View style={{ width: 26 * s, alignItems: 'center' }}>
            <ActivityIndicator size="small" color="#fff" />
          </View>
        ) : (
          <WalletGlyph size={26 * s} />
        )}
        <View>
          <Text style={{ color: '#fff', fontSize: 10 * s, lineHeight: 12 * s, fontWeight: '500' }} maxFontSizeMultiplier={1.2}>
            {t('Add to')}
          </Text>
          <Text style={{ color: '#fff', fontSize: 16 * s, lineHeight: 19 * s, fontWeight: '600', letterSpacing: -0.2 }} maxFontSizeMultiplier={1.2}>
            Apple Wallet
          </Text>
        </View>
      </Pressable>
      {note ? (
        <Text style={{ fontSize: 12, color: '#8E8E93' }} numberOfLines={2}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** The Wallet glyph: a dark wallet with four coloured cards tucked in the top. */
function WalletGlyph({ size }: { size: number }) {
  const w = size;
  const h = size * 0.78;
  const r = size * 0.16;
  const card = h * 0.2;
  const colours = ['#3AA3E3', '#58C25B', '#F6B42C', '#F0563B'];
  return (
    <View style={{ width: w, height: h, borderRadius: r, backgroundColor: '#D9D9DE', overflow: 'hidden', padding: size * 0.07 }}>
      <View style={{ flex: 1, borderRadius: r * 0.7, overflow: 'hidden', backgroundColor: '#1C1C1E' }}>
        {colours.map((c, i) => (
          <View key={c} style={{ position: 'absolute', left: 0, right: 0, top: i * card * 0.62, height: card, borderRadius: card * 0.3, backgroundColor: c }} />
        ))}
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: h * 0.46,
            backgroundColor: '#D9D9DE',
            borderTopLeftRadius: r * 0.5,
            borderTopRightRadius: r * 0.5,
          }}
        />
      </View>
    </View>
  );
}
