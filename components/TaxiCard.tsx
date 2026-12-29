import { Ionicons } from '../lib/SystemIcon';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { isLatinScript, localLangFor, takeMeTo } from '../lib/localLanguage';
import { localHotelName, type LocalName } from '../lib/travelExtras';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { BoardsJournalSwitch } from './BoardsJournalSwitch';
import { isTranslateAvailable, translateMany, translateStatus } from '../lib/translate';
import type { Hotel } from '../lib/types';
import { useScreenBrightness } from '../lib/screenBrightness';
import { BrandPlate } from './BrandPlate';
import { brandLogoSource } from '../lib/widgetSync';
import { SpeakButton } from './SpeakButton';
import { useAndroidBack } from '../lib/useAndroidBack';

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
  // the lines are broken here, at the spaces: left to itself the iPhone evens out the lines and splits a name in the middle
  // (โรงแรมคาเพล / ลา on the open Duo, 29 Dec 2026)
  const wrap = (sz: number) => parts.flatMap((part, i) => {
    const lines: string[] = [];
    for (const w of `${part}${i < parts.length - 1 ? ',' : ''}`.split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last != null && emWidth(`${last} ${w}`) * sz <= width) lines[lines.length - 1] = `${last} ${w}`;
      else lines.push(w);
    }
    return lines;
  });
  for (let i = 0; i < 30; i++) {
    if (wrap(size).length * size * lineH <= height || size < 18) break;
    size *= 0.92;
  }
  return { text: wrap(size).join('\n'), size: Math.floor(size) };
}

/** Words with spaces (Latin, Cyrillic, Greek...): the biggest size whose greedy word wrap fits the box. The text then
 *  gets its real line height; adjustsFontSizeToFit kept the big size's line height after shrinking the letters, so an
 *  Icelandic street broke into two lines with a gap the height of a line between them (Oliver's Duo 12 Dec). */
function fitSpaced(text: string, width: number, height: number, maxSize: number, lineH: number, em = 0.58): number {
  const words = text.split(/\s+/).filter(Boolean);
  let size = maxSize;
  for (let i = 0; i < 40; i++) {
    const cw = em * size;
    let lines = 1;
    let used = 0;
    let tooWide = false;
    for (const w of words) {
      const ww = w.length * cw;
      if (ww > width) tooWide = true;
      const add = used ? cw + ww : ww;
      if (used + add > width) {
        lines += 1;
        used = ww;
      } else used += add;
    }
    if (!tooWide && lines * size * lineH <= height) return Math.floor(size);
    if (size < 16) return 16;
    size *= 0.93;
  }
  return Math.floor(size);
}

/**
 * Taxi card (Oliver 11 Dec): turn the phone to the driver and they see where you're going, big, in their own language
 * in every country (Capella Bangkok in Thai, a Reykjavik hotel in Icelandic), with the street and district under it.
 * You see the English underneath. The local name and street come from the website's per-hotel table, else
 * OpenStreetMap once per hotel, then it works offline. "Please take me to" is hand-written for every language.
 */
export function TaxiCard({ hotel, onClose, modeSwitch }: { hotel: Hotel; onClose: () => void; /** folded: the Boards | Journal switch */ modeSwitch?: boolean }) {
  useAndroidBack(onClose);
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
  // spaced scripts: sizes worked out here, so the lines sit together and the words fill the room
  const nameMax = addrLeads ? Math.round(headSize * 0.72) : headSize;
  const nameSize = fitSpaced(localName ?? name, colW, sideBySide ? colH : colH * (local?.address ? nameShare : 1), nameMax, 1.2, 0.6);
  const addrSpaced = local?.address ? fitSpaced(local.address, colW, sideBySide ? colH : colH * (1 - nameShare), Math.max(addrSize, sideBySide ? nameSize * 0.8 : addrSize), 1.25, 0.56) : addrSize;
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
            <Text style={{ flex: sideBySide ? 1 : undefined, color: '#000000', fontSize: nameSize, fontWeight: '900', lineHeight: Math.round(nameSize * 1.2) }} lineBreakStrategyIOS="standard">
              {localName ?? name}
            </Text>
          )}
          {local?.address ? (
            addrFit ? (
              <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrFit.size, fontWeight: '700', lineHeight: Math.round(addrFit.size * 1.3) }} lineBreakStrategyIOS="standard">
                {addrFit.text}
              </Text>
            ) : (
              <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrSpaced, fontWeight: '700', lineHeight: Math.round(addrSpaced * 1.25) }} lineBreakStrategyIOS="standard">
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
        {hotel.brand || brandLogoSource(null, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={Math.round(Math.min(64, Math.max(44, base * 0.11)))} maxWidth={Math.round(Math.min(260, base * 0.5))} bare onLight /> : <Ionicons name="bed" size={30} color="#1B1A17" />}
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
      {modeSwitch ? (
        <View style={{ position: 'absolute', top: insets.top + 14, left: insets.left + 70 }}>
          <BoardsJournalSwitch value="boards" tone="light" />
        </View>
      ) : null}
    </View>
  );
}
