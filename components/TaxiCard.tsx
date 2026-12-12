import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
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
import { brandLogoSource } from '../lib/widgetSync';
import { SpeakButton } from './SpeakButton';

// Scripts written without spaces between words: Thai, Lao, Khmer, Burmese, Chinese, Japanese (Korean uses spaces)
const NO_SPACE = /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
// marks that sit over or under the letter before them and take no width of their own (Thai, Lao, Khmer, Burmese)
const MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EBC\u0EC8-\u0ECD\u17B4-\u17D3\u102B-\u103E\u0300-\u036F]/;

/** about how wide `s` is, in ems, in a heavy font */
function emWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (MARK.test(ch)) continue;
    const c = ch.codePointAt(0) ?? 0;
    w += c >= 0x3000 ? 1 : c >= 0x0e00 && c <= 0x109f ? 0.66 : c >= 0x1780 && c <= 0x17ff ? 0.7 : /[A-Z0-9]/.test(ch) ? 0.68 : ch === ' ' ? 0.28 : 0.56;
  }
  return w;
}

/**
 * Words in Thai, Chinese and the like have no spaces round them, and when one is wider than the line iOS cuts it
 * anywhere (Oliver 11 Dec: กรุงเทพมหานคร split as กรุงเทพมหาน / คร). So for those scripts the size is worked out here:
 * small enough that the longest piece between commas or spaces fits on one line, each comma piece on its own line,
 * and the whole lot fits the height. Latin text is left to the system's own shrink-to-fit.
 */
function fitWords(text: string, width: number, height: number, maxSize: number, lineH: number): { text: string; size: number } | null {
  if (!NO_SPACE.test(text) || !(width > 40)) return null;
  const parts = text.split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  const pieces = parts.flatMap((x) => x.split(/\s+/));
  const longest = Math.max(...pieces.map(emWidth), 1);
  let size = Math.min(maxSize, (width * 0.96) / longest);
  for (let i = 0; i < 30; i++) {
    const lines = parts.reduce((n, x) => n + Math.max(1, Math.ceil((emWidth(x) * size) / width)), 0);
    if (lines * size * lineH <= height || size < 18) break;
    size *= 0.92;
  }
  return { text: parts.map((x, i) => (i < parts.length - 1 ? `${x},` : x)).join('\n'), size: Math.floor(size) };
}

/**
 * Taxi card (Oliver 11 Dec): turn the phone to the driver and they see where you're going, big, in their own language
 * in every country (Capella Bangkok in Thai, a Reykjavik hotel in Icelandic), with the street and district under it.
 * You see the English underneath. The local name and street come from the website's per-hotel table, else
 * OpenStreetMap once per hotel, then it works offline. "Please take me to" is hand-written for every language.
 */
export function TaxiCard({ hotel, onClose, onJournal }: { hotel: Hotel; onClose: () => void; /** tent boards: go to the Trip journal */ onJournal?: () => void }) {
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
  // no local name (Capella Bangkok has none in Thai yet): the street in the driver's script is what they read, so it
  // gets the room and the size the name would have had (Oliver 11 Dec: a big empty gap under it)
  const addrLeads = !localName && Boolean(local?.address);
  const addrSize = Math.round(headSize * (localName ? 0.62 : addrLeads ? 1 : 0.8));
  const heading = builtInHead ?? tx?.head ?? 'Please take me to';
  // the words' column: half the width side by side, the whole width stacked; the height between heading and footer
  const sideBySide = wide && Boolean(local?.address);
  const colW = (win.width - insets.left - insets.right - 44 - (sideBySide ? 14 : 0)) / (sideBySide ? 2 : 1);
  const colH = win.height - insets.top - insets.bottom - 96 - 16 - headSize * 0.6 - 110;
  const nameShare = addrLeads ? 0.34 : 0.45;
  const nameFit = fitWords(localName ?? name, colW, sideBySide ? colH : colH * (local?.address ? nameShare : 1), headSize, 1.25);
  const addrFit = local?.address ? fitWords(local.address, colW, sideBySide ? colH : colH * (1 - nameShare), addrSize, 1.3) : null;
  // what the speaker button reads to the driver, in their language when we have it
  const spoken = `${heading} ${localName ?? name}${local?.address ? `, ${local.address}` : ''}`;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', zIndex: 50 }]}>
      {/* white card: dark status bar, or the clock and signal vanish white-on-white (QA 12 Dec 2026, iPad from the Trips map) */}
      <StatusBar style="dark" />
      <View style={{ flex: 1, paddingTop: insets.top + 96, paddingBottom: insets.bottom + 16, paddingLeft: insets.left + 22, paddingRight: insets.right + 22, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="car" size={Math.round(headSize * 0.42)} color="#E5532E" />
          <Text style={{ color: '#E5532E', fontSize: Math.round(headSize * 0.42), fontWeight: '900', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {heading}
          </Text>
        </View>
        {local === undefined ? <Text style={{ color: '#8A8178', fontSize: 20 }}>{t('Finding the local name…')}</Text> : null}
        <View style={{ flex: 1, justifyContent: 'center', gap: 14, flexDirection: wide && local?.address ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch' }}>
          {nameFit ? (
            <Text style={{ flex: sideBySide ? 1 : undefined, color: '#000000', fontSize: nameFit.size, fontWeight: '900', lineHeight: Math.round(nameFit.size * 1.25) }} lineBreakStrategyIOS="standard">
              {nameFit.text}
            </Text>
          ) : (
            <Text style={{ flex: sideBySide ? 1 : undefined, color: '#000000', fontSize: addrLeads ? Math.round(headSize * 0.72) : headSize, fontWeight: '900', lineHeight: Math.round((addrLeads ? headSize * 0.72 : headSize) * 1.25) }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.4} lineBreakStrategyIOS="standard">
              {localName ?? name}
            </Text>
          )}
          {local?.address ? (
            addrFit ? (
              <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrFit.size, fontWeight: '700', lineHeight: Math.round(addrFit.size * 1.3) }} lineBreakStrategyIOS="standard">
                {addrFit.text}
              </Text>
            ) : (
              <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrSize, fontWeight: '700', lineHeight: Math.round(addrSize * 1.3) }} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.45} lineBreakStrategyIOS="standard">
                {local.address}
              </Text>
            )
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
      {/* the hotel's own logo, big enough to read across a taxi (the sharp 720 px copy, not the small bundled one) */}
      <View style={{ position: 'absolute', top: insets.top + 8, right: insets.right + 16, backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 }}>
        {hotel.brand || brandLogoSource(null, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={Math.round(Math.min(64, Math.max(44, base * 0.11)))} maxWidth={Math.round(Math.min(260, base * 0.5))} bare /> : <Ionicons name="bed" size={30} color="#1B1A17" />}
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
      {onJournal ? (
        <Pressable
          onPress={onJournal}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Trip journal')}
          style={{ position: 'absolute', top: insets.top + 66, left: insets.left + 10, flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#F1ECE4' }}
        >
          <Ionicons name="book" size={18} color="#1B1A17" />
          <Text style={{ color: '#1B1A17', fontSize: 14, fontWeight: '800' }}>{t('Trip journal')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
