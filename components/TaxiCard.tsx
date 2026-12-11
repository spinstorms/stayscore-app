import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isLatinScript, localLangFor, takeMeTo } from '../lib/localLanguage';
import { localHotelName, type LocalName } from '../lib/travelExtras';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { isTranslateAvailable, translateMany, translateStatus } from '../lib/translate';
import type { Hotel } from '../lib/types';
import { useScreenBrightness } from '../lib/screenBrightness';
import { BrandPlate } from './BrandPlate';
import { SpeakButton } from './SpeakButton';

/**
 * Taxi card (Oliver 11 Dec): turn the phone to the driver and they see where you're going, big, in their own language
 * in every country (Capella Bangkok in Thai, a Reykjavik hotel in Icelandic), with the street and district under it.
 * You see the English underneath. The local name and street come from the website's per-hotel table, else
 * OpenStreetMap once per hotel, then it works offline. "Please take me to" is hand-written for every language.
 */
export function TaxiCard({ hotel, onClose }: { hotel: Hotel; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [local, setLocal] = useState<LocalName | null | undefined>(undefined);
  // 1.3.6: full brightness and no auto-lock while the driver reads it (put back on close)
  useScreenBrightness(true, 1);
  useEffect(() => {
    let on = true;
    localHotelName(hotel).then((x) => on && setLocal(x)).catch(() => on && setLocal(null));
    return () => {
      on = false;
    };
  }, [hotel]);
  // The heading comes from the hand-written table (lib/localLanguage.ts). The phone's translator (Apple Translation /
  // ML Kit) is only asked for a heading the table lacks, and for the hotel's name when the map has none AND the local
  // script isn't Latin letters (a Thai driver can't read "Capella", an Icelandic one can, and brand names like
  // "The Retreat" must never be translated). Languages the phone can't translate (Icelandic on iPhone) just keep the
  // street from the map.
  const lang = localLangFor(hotel.country, hotel.location);
  const builtInHead = takeMeTo(lang, hotel.country);
  const [tx, setTx] = useState<{ name: string | null; head: string | null } | null>(null);
  useEffect(() => {
    if (local === undefined || !lang || !isTranslateAvailable()) return;
    const needHead = !builtInHead;
    const needName = !local?.name && !isLatinScript(lang);
    if (!needHead && !needName) return;
    let on = true;
    const texts = [needHead ? 'Please take me to' : null, needName ? hotel.name : null].filter((x): x is string => Boolean(x));
    translateStatus(lang)
      .then((st) => (st === 'unsupported' ? null : translateMany(texts, lang)))
      .then((out) => {
        if (!on || !out) return;
        const head = needHead && out[0] && out[0] !== 'Please take me to' ? out[0] : null;
        const ni = needHead ? 1 : 0;
        const nm = needName && out[ni] && out[ni] !== hotel.name ? out[ni] : null;
        setTx({ head, name: nm });
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [local, lang, builtInHead, hotel.name]);
  // Built for the driver, not for looks (Oliver 11 Dec): no photo, the logo small in the corner, and the words the
  // driver reads as big as the screen allows, shrinking only to fit
  const base = Math.min(win.width, win.height);
  const wide = win.width > win.height * 1.2;
  const name = hotel.name;
  const localName = local?.name && local.name !== name ? local.name : tx?.name ?? null;
  const hasLocal = Boolean(localName || local?.address);
  const headSize = Math.round(Math.min(base * 0.13, 120));
  const addrSize = Math.round(headSize * (localName ? 0.62 : 0.8));
  const heading = builtInHead ?? tx?.head ?? 'Please take me to';
  // what the speaker button reads to the driver, in their language when we have it
  const spoken = `${heading} ${localName ?? name}${local?.address ? `, ${local.address}` : ''}`;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', zIndex: 50 }]}>
      <View style={{ flex: 1, paddingTop: insets.top + 70, paddingBottom: insets.bottom + 16, paddingLeft: insets.left + 22, paddingRight: insets.right + 22, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="car" size={Math.round(headSize * 0.42)} color="#E5532E" />
          <Text style={{ color: '#E5532E', fontSize: Math.round(headSize * 0.42), fontWeight: '900', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {heading}
          </Text>
        </View>
        {local === undefined ? <Text style={{ color: '#8A8178', fontSize: 20 }}>{t('Finding the local name…')}</Text> : null}
        <View style={{ flex: 1, justifyContent: 'center', gap: 14, flexDirection: wide && local?.address ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch' }}>
          <Text style={{ flex: wide && local?.address ? 1 : undefined, color: '#000000', fontSize: headSize, fontWeight: '900', lineHeight: Math.round(headSize * 1.25) }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.4}>
            {localName ?? name}
          </Text>
          {local?.address ? (
            <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrSize, fontWeight: '700', lineHeight: Math.round(addrSize * 1.3) }} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.45}>
              {local.address}
            </Text>
          ) : null}
        </View>
        <View style={{ height: 1, backgroundColor: 'rgba(27,26,23,0.15)' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            {hasLocal ? <Text style={{ color: '#4A443E', fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{name}</Text> : null}
            <Text style={{ color: '#6B635A', fontSize: 15 }} numberOfLines={1}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
          </View>
          {tx?.name && !local?.name ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="language" size={15} color="#8A8178" />
              <Text style={{ color: '#8A8178', fontSize: 13, fontWeight: '600' }}>{t('Translated on this phone')}</Text>
            </View>
          ) : null}
          {local !== undefined ? <SpeakButton text={spoken} lang={lang ?? 'en'} country={hotel.country} size={52} /> : null}
        </View>
      </View>
      <View style={{ position: 'absolute', top: insets.top + 12, right: insets.right + 16, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(27,26,23,0.12)', paddingHorizontal: 10, paddingVertical: 6 }}>
        {hotel.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={26} maxWidth={140} bare /> : <Ionicons name="bed" size={24} color="#1B1A17" />}
      </View>
      <Pressable
        onPress={onClose}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('Close the taxi card')}
        style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 10, width: 48, height: 48, borderRadius: 24, backgroundColor: '#F1ECE4', alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={24} color="#1B1A17" />
      </Pressable>
    </View>
  );
}
