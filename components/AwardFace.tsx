import React, { useState } from 'react';
import { View } from 'react-native';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import type { OfficialAward } from '../lib/types';
import { Image } from './SafeImage';

/**
 * Each award in its own colours with its own logo (Oliver, 28 Dec 2026: "I'd love you to use that logos ... you could put it under
 * the blue gradient"). The logos come from laliste.com, forbestravelguide.com, guide.michelin.com, theworlds50best.com and Wikimedia Commons (Travel + Leisure), unchanged (sources in
 * SOURCES.json beside them on stayodds.com). An award without one is plain white with a medal.
 */
const AT = 'https://stayodds.com/assets/awards/';
const INK = '#14110E';

interface Look { bg: string; bg2?: string; ink: string; logo?: { file: string; ratio: number; name: string }; big: string; small?: string; keys?: number; /** what is shown that many times: a Key, or a restaurant's Star */ art?: string; /** no logo of its own here: a plain medal */ medal?: boolean }

export function awardLook(a: OfficialAward): Look {
  const body = a.awardBody || '';
  const year = a.year && !String(a.label).includes(String(a.year)) ? String(a.year) : '';
  if (/la ?liste/i.test(body)) {
    // "LaListe Top 1000 2026: 97.5/100"
    const m = /^la ?liste\s+(.*?):\s*([\d.]+\/100)$/i.exec(a.label);
    return { bg: '#B9C4F0', bg2: 'linear-gradient(to bottom right, #D3DBF9 0%, #A4AFE4 100%)', ink: INK, logo: { file: 'laliste', ratio: 5.55, name: 'La Liste' }, big: m ? m[2] : a.label, small: m ? m[1] : year || undefined };
  }
  if (/forbes/i.test(body)) return { bg: '#49425B', bg2: 'linear-gradient(to bottom right, #6D5E97 0%, #3A3449 100%)', ink: '#FFFFFF', logo: { file: 'forbes', ratio: 834 / 240, name: 'Forbes Travel Guide' }, big: a.label.replace(/^forbes\s+/i, ''), small: year || undefined };
  if (/michelin/i.test(body)) {
    const n = Number(/^([123]) MICHELIN Key/i.exec(a.label)?.[1] || 0);
    const stars = Number(/^([123]) MICHELIN Star/i.exec(a.label)?.[1] || 0);
    return { bg: '#FFFFFF', ink: INK, logo: { file: 'michelin', ratio: 1200 / 99, name: 'MICHELIN Guide' }, big: a.label, small: year || undefined, keys: n || stars || undefined, art: stars ? 'michelin-star' : undefined };
  }
  // "No. 2 in the World (2026)" and "No. 80 Hotel in the World (2026)"
  if (/50 best/i.test(body)) return { bg: '#24242B', bg2: 'linear-gradient(to bottom right, #45454F 0%, #1B1B21 100%)', ink: '#FFFFFF', logo: { file: 'fifty-best', ratio: 640 / 376, name: "The World's 50 Best" }, big: `${a.label}${year ? ` (${year})` : ''}`, small: body };
  if (/travel\s*\+\s*leisure/i.test(body)) return { bg: '#FFFFFF', ink: INK, logo: { file: 'travel-leisure', ratio: 900 / 211, name: 'Travel + Leisure' }, big: `${a.label}${year ? ` (${year})` : ''}`, small: body.replace(/^travel\s*\+\s*leisure\s*/i, '') || undefined };
  return { bg: '#FFFFFF', ink: INK, medal: true, big: `${a.label}${year ? ` (${year})` : ''}`, small: body || undefined };
}

export function AwardFace({ a, lead, wide }: { a: OfficialAward; /** a tile across two places */ lead: boolean; wide: boolean }) {
  const [bad, setBad] = useState(false);
  const x = awardLook(a);
  const h = !x.logo ? 0 : x.logo.ratio > 8 ? 15 : x.logo.ratio > 5 ? 24 : x.logo.ratio < 2 ? 58 : 42;
  const [n, of] = x.big.split('/');
  const size = of ? (wide ? 52 : 44) : lead ? (wide ? 32 : 27) : 21;
  return (
    <>
      {x.logo ? (
        bad ? <Text style={{ color: x.ink, fontSize: 18, fontWeight: STRONG }} maxFontSizeMultiplier={1.2}>{x.logo.name}</Text>
          : <Image source={{ uri: `${AT}${x.logo.file}.webp` }} onError={() => setBad(true)} style={{ height: h, width: h * x.logo.ratio, maxWidth: '100%' }} contentFit="contain" contentPosition="left" cachePolicy="memory-disk" />
      ) : null}
      {x.medal ? <Ionicons name="trophy" size={26} color="#C08A1E" /> : null}
      <View style={{ gap: 6 }}>
        {x.keys && !bad ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {Array.from({ length: x.keys }, (_, i) => <Image key={i} source={{ uri: `${AT}${x.art ?? 'michelin-key'}.webp` }} style={{ width: 31, height: 34 }} contentFit="contain" cachePolicy="memory-disk" />)}
          </View>
        ) : null}
        <Text style={{ color: x.ink, fontSize: size, lineHeight: size * 1.14, fontWeight: HEAVY, letterSpacing: -size / 36 }} numberOfLines={3} maxFontSizeMultiplier={1.15}>
          {n}
          {of ? <Text style={{ color: x.ink, fontSize: size * 0.42, letterSpacing: 0 }}>{`/${of}`}</Text> : null}
        </Text>
        {x.small ? <Text style={{ color: x.ink, fontSize: 15, lineHeight: 20, fontWeight: '500' }} maxFontSizeMultiplier={1.25}>{t(x.small)}</Text> : null}
      </View>
    </>
  );
}
