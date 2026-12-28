import React, { useState } from 'react';
import { View } from 'react-native';
import { awardLook } from './AwardFace';
import { Text } from '../lib/TText';
import { HEAVY } from '../lib/theme';
import type { OfficialAward } from '../lib/types';
import { Image } from './SafeImage';

const AT = 'https://stayodds.com/assets/awards/';

/** An award's own logo in its own colour, small enough for a line on a card (Oliver, 28 Dec 2026: "put the Michelin logos and symbols everywhere. And the colors"). MICHELIN shows its Keys. */
export function AwardMark({ award, height = 26, words = null }: { award: OfficialAward; height?: number; /** shown when there is no logo, or it can't load */ words?: React.ReactNode }) {
  const [bad, setBad] = useState(false);
  const x = awardLook(award);
  if (!x.logo || bad) return words;
  const pad = Math.round(height * 0.2);
  const art = height - pad * 2;
  const box = { height, borderRadius: Math.round(height * 0.3), paddingHorizontal: pad + 3, backgroundColor: x.bg, backgroundImage: x.bg2, experimental_backgroundImage: x.bg2, borderWidth: x.bg === '#FFFFFF' ? 1 : 0, borderColor: '#E3D8C6', flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3 };
  if (x.keys) {
    return (
      <View style={box as object} accessible={false}>
        {Array.from({ length: x.keys }, (_, i) => <Image key={i} source={{ uri: `${AT}${x.art ?? 'michelin-key'}.webp` }} onError={() => setBad(true)} style={{ width: art * 1.12, height: art * 1.2 }} contentFit="contain" cachePolicy="memory-disk" />)}
      </View>
    );
  }
  // a long thin name (MICHELIN GUIDE) or a small square one (50 Best) both have to stay readable
  const h = x.logo.ratio > 8 ? art * 0.6 : x.logo.ratio < 2 ? height - 6 : art;
  return (
    <View style={box as object} accessible={false}>
      <Image source={{ uri: `${AT}${x.logo.file}.webp` }} onError={() => setBad(true)} style={{ height: h, width: h * x.logo.ratio }} contentFit="contain" cachePolicy="memory-disk" />
    </View>
  );
}

/** The top of an award's list: its logo large on its own colour. */
export function AwardBanner({ award, title, sub }: { award: OfficialAward; title: string; sub: string }) {
  const [bad, setBad] = useState(false);
  const x = awardLook(award);
  const h = !x.logo ? 0 : x.logo.ratio > 8 ? 20 : x.logo.ratio > 5 ? 34 : x.logo.ratio < 2 ? 84 : 52;
  return (
    <View style={{ borderRadius: 24, padding: 22, gap: 16, backgroundColor: x.bg, backgroundImage: x.bg2, experimental_backgroundImage: x.bg2 } as object}>
      {x.logo && !bad ? <Image source={{ uri: `${AT}${x.logo.file}.webp` }} onError={() => setBad(true)} style={{ height: h, width: h * x.logo.ratio, maxWidth: '100%' }} contentFit="contain" contentPosition="left" cachePolicy="memory-disk" /> : null}
      {x.keys && !bad ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {Array.from({ length: x.keys }, (_, i) => <Image key={i} source={{ uri: `${AT}${x.art ?? 'michelin-key'}.webp` }} style={{ width: 46, height: 50 }} contentFit="contain" cachePolicy="memory-disk" />)}
        </View>
      ) : null}
      <View style={{ gap: 4 }}>
        <Text style={{ color: x.ink, fontSize: 24, lineHeight: 29, fontWeight: HEAVY, letterSpacing: -0.5 }} maxFontSizeMultiplier={1.3}>{title}</Text>
        <Text style={{ color: x.ink, fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{sub}</Text>
      </View>
    </View>
  );
}
