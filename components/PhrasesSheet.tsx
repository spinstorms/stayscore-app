import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { getLanguage, t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { isTranslateAvailable, languageName, phraseLangFor, translateMany } from '../lib/translate';
import type { Hotel } from '../lib/types';
import { useScreenBrightness } from '../lib/screenBrightness';
import { BrandPlate } from './BrandPlate';
import { SpeakButton } from './SpeakButton';
import { useAndroidBack } from '../lib/useAndroidBack';

const CORAL = '#FF8A5C';

const PHRASES: { en: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { en: 'Hello', icon: 'hand-left' },
  { en: 'Thank you', icon: 'heart' },
  { en: 'How much is this?', icon: 'pricetag' },
  { en: 'The bill, please', icon: 'receipt' },
  { en: 'Where is the toilet?', icon: 'location' },
  { en: "I'm allergic to nuts", icon: 'alert-circle' },
  { en: 'Please take me to my hotel', icon: 'car' },
  { en: 'Help!', icon: 'medkit' },
];

/**
 * The language for "Local phrases" on the Around you board, or null to hide the pill: no known local language, the
 * app is already in that language, or the phone can't translate (older build or iPhone before iOS 18).
 */
export function phrasesLang(country?: string | null): string | null {
  const lang = phraseLangFor(country);
  if (!lang || !isTranslateAvailable()) return null;
  const mine = (getLanguage() || 'en').split('-')[0].toLowerCase();
  return lang === mine ? null : lang;
}

/** The small glass pill in the Around you header. */
export function PhrasesPill({ lang, onPress }: { lang: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        lightImpact();
        onPress();
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('Local phrases in {lang}', { lang: languageName(lang) })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: 'rgba(255,138,92,0.16)', borderWidth: 1, borderColor: 'rgba(255,138,92,0.55)' }}
    >
      <Ionicons name="chatbubbles" size={15} color={CORAL} />
      <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }}>{t('Local phrases')}</Text>
    </Pressable>
  );
}

/**
 * Eight useful phrases in the local language, translated on the phone (Apple Translation / ML Kit, free), with the
 * English under each. Tap one to show it big, to turn the phone round to whoever you're talking to.
 */
export function PhrasesSheet({ lang, hotel, onClose }: { lang: string; hotel?: Hotel; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [local, setLocal] = useState<string[] | null | undefined>(undefined);
  const [big, setBig] = useState<number | null>(null);
  useAndroidBack(() => (big != null ? setBig(null) : onClose()));
  useEffect(() => {
    let on = true;
    translateMany(PHRASES.map((p) => p.en), lang)
      .then((out) => on && setLocal(out))
      .catch(() => on && setLocal(null));
    return () => {
      on = false;
    };
  }, [lang]);
  const name = languageName(lang);
  const wide = win.width > win.height;
  // 1.3.6: a phrase shown big gets the screen at full brightness (put back when you go back)
  useScreenBrightness(big != null && Boolean(local?.[big]), 1);

  if (big != null && local?.[big]) {
    const p = PHRASES[big];
    const isHotel = p.en === 'Please take me to my hotel';
    return (
      <Pressable
        onPress={() => setBig(null)}
        accessibilityRole="button"
        accessibilityLabel={t('Back to the phrases')}
        style={[StyleSheet.absoluteFill, { backgroundColor: '#F7F2EA', zIndex: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Math.max(28, insets.left + 20), paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, gap: 16 }]}
      >
        <Ionicons name={p.icon} size={34} color="#E5532E" />
        <Text style={{ color: '#1B1A17', fontSize: wide ? 56 : 48, fontWeight: '800', textAlign: 'center', lineHeight: (wide ? 56 : 48) * 1.22 }} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.5}>
          {local[big]}
        </Text>
        {isHotel && hotel ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
            {hotel.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={24} maxWidth={130} bare onLight /> : <Ionicons name="bed" size={22} color="#1B1A17" />}
            <Text style={{ color: '#1B1A17', fontSize: 19, fontWeight: '800' }} numberOfLines={2}>{hotel.name}</Text>
          </View>
        ) : null}
        <SpeakButton text={local[big]} lang={lang} country={hotel?.country} size={50} label={t('Play aloud')} />
        <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: 'rgba(27,26,23,0.15)' }} />
        <Text style={{ color: '#6B635A', fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{t(p.en)}</Text>
        <Text style={{ color: '#8A8178', fontSize: 14, fontWeight: '600' }}>{t('Tap to go back')}</Text>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 40, justifyContent: 'flex-end', alignItems: 'center' }]} accessibilityLabel={t('Close')}>
      <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 640, maxHeight: '88%', backgroundColor: '#141210', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 18, paddingHorizontal: 18, paddingBottom: insets.bottom + 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,138,92,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chatbubbles" size={19} color={CORAL} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }}>{t('Local phrases')}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13.5, fontWeight: '600' }}>{t('In {name}, translated on your phone. Tap one to show it big.', { name })}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
        </View>
        {local === null ? (
          <View style={{ paddingVertical: 22, gap: 6 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>{t("Your phone can't translate into {name} just now", { name })}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: '600' }}>{t('The language may need a one-off download first. Try again when you have wifi.')}</Text>
          </View>
        ) : (
          <ScrollView style={{ marginTop: 10 }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
            {PHRASES.map((p, i) => (
              <Pressable
                key={p.en}
                disabled={!local}
                onPress={() => {
                  lightImpact();
                  setBig(i);
                }}
                accessibilityRole="button"
                accessibilityLabel={local ? t('{phrase}. Show it big', { phrase: t(p.en) }) : t(p.en)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 }}
              >
                <Ionicons name={p.icon} size={20} color={CORAL} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  {local ? (
                    <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }} numberOfLines={2}>{local[i]}</Text>
                  ) : (
                    <View style={{ height: 22, width: '55%', borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.12)', marginBottom: 2 }} />
                  )}
                  <Text style={{ color: 'rgba(255,255,255,0.62)', fontSize: 14, fontWeight: '600' }} numberOfLines={1}>{t(p.en)}</Text>
                </View>
                {local?.[i] ? <SpeakButton text={local[i]} lang={lang} country={hotel?.country} size={36} color={CORAL} background="rgba(255,138,92,0.16)" /> : null}
                {local ? <Ionicons name="expand" size={17} color="rgba(255,255,255,0.45)" /> : null}
              </Pressable>
            ))}
          </ScrollView>
        )}
      </Pressable>
    </Pressable>
  );
}
