import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { openExternalUrl } from '../lib/api';
import { selectionTick } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { useReduceMotion } from '../lib/reduceMotion';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import type { AffiliateDeal } from '../lib/types';
import { Pic, Soft, type Photo } from './HotelPhotoWall';
import { PressableBounce } from './Motion';
import { region } from './SimplePagesMore';

/**
 * Deals as a wall of pictures (Oliver, 28 Dec 2026: "make it more image ... rather than text", then "why are those colours?"). No
 * colour is picked by us: a thing you do is a photo, a thing you pack stands in a soft photo of a place you would use it, and what
 * has neither is plain white. The partner's own words are behind the small i, so nothing is lost.
 */
/** a short name, a few words, then its photo (a country's, or a hotel's) or its icon and colour */
type Face = { n: string; s: string; region?: string; hotel?: string; /** the maker's own product picture, cut out (stayodds.com/assets/deals, sources in SOURCES.json there), over a soft photo of a place you would use it */ at?: string; icon: string };
const FACES: Record<string, Face> = {
  'sheet-1': { n: 'Holafly', s: 'Unlimited phone data', region: 'hong-kong', icon: 'phone-portrait' },
  'trending-5': { n: 'Airalo', s: 'Phone data in 200+ places', region: 'japan', icon: 'phone-portrait' },
  'trending-22': { n: 'Saily', s: 'Phone data by Nord Security', region: 'singapore', icon: 'phone-portrait' },
  'trending-8': { n: 'Klook', s: 'Transfers and day trips', region: 'vietnam', icon: 'ticket' },
  'trending-7': { n: 'GetYourGuide', s: 'Tours and tickets', region: 'peru', icon: 'ticket' },
  'trending-9': { n: 'Viator', s: 'Tours by Tripadvisor', region: 'egypt', icon: 'ticket' },
  'trending-10': { n: 'Wise', s: 'Spend at the real rate', region: 'thailand', icon: 'card' },
  'sheet-2': { n: 'Amex Gold', s: 'Bonus points', hotel: 'hotel-d-angleterre-geneva', icon: 'card' },
  'sheet-3': { n: 'Bonvoy debit card', s: 'Up to 2,000 bonus points', hotel: 'st-regis-maldives', icon: 'card' },
  'trending-1': { n: 'Booking.com', s: 'Hotels', hotel: 'belmond-caruso-amalfi', icon: 'bed' },
  'trending-2': { n: 'Agoda', s: 'Hotels, strong in Asia', hotel: 'six-senses-yao-noi', icon: 'bed' },
  'trending-3': { n: 'Trip.com', s: 'Hotels and flights', hotel: 'joali-maldives', icon: 'bed' },
  'trending-4': { n: 'Expedia', s: 'Hotels and flights', hotel: 'argos-in-cappadocia', icon: 'bed' },
  'trending-34': { n: 'Hotels.com', s: 'Hotels and resorts', hotel: 'sofitel-legend-old-cataract-aswan', icon: 'bed' },
  'trending-35': { n: 'Kiwi.com', s: 'Flights', region: 'norway', icon: 'airplane' },
  'sheet-8': { n: 'Luna Ultra', s: 'Insta360, standard kit', at: 'japan', icon: 'videocam' },
  'sheet-9': { n: 'Luna Ultra', s: 'Creator kit, black', at: 'italy', icon: 'videocam' },
  'sheet-10': { n: 'Luna Ultra', s: 'Creator kit, white', at: 'morocco', icon: 'videocam' },
  'sheet-11': { n: 'Wide lens', s: 'For the Luna Ultra', at: 'new-zealand', icon: 'aperture' },
  'sheet-12': { n: 'Battery handle', s: 'For the Luna Ultra', at: 'turkey', icon: 'battery-charging' },
  'sheet-13': { n: 'Osmo Pocket 4P', s: 'DJI vlog combo', at: 'france', icon: 'videocam' },
  'sheet-14': { n: 'Osmo Pocket 4P', s: 'DJI, pearl white', at: 'greece', icon: 'videocam' },
  'trending-11': { n: 'Osmo Pocket 3', s: 'DJI creator combo', at: 'portugal', icon: 'videocam' },
  'trending-32': { n: 'Drone and card', s: 'DJI Mini 4 Pro, SanDisk', at: 'norway', icon: 'camera' },
  'trending-33': { n: 'Mic Mini 2', s: 'DJI wireless mic', at: 'jamaica', icon: 'mic' },
  'trending-12': { n: 'AirTags', s: 'Find your bags, pack of 4', at: 'united-kingdom', icon: 'location' },
  'trending-13': { n: 'AirFly Pro', s: 'Your earbuds on the plane', at: 'iceland', icon: 'bluetooth' },
  'trending-14': { n: '3-in-1 charger', s: 'Anker, folds flat', at: 'singapore', icon: 'flash' },
  'trending-15': { n: 'Power bank', s: 'Anker, fine on planes', at: 'south-korea', icon: 'battery-charging' },
  'trending-16': { n: 'Travel adapter', s: 'One plug for everywhere', at: 'thailand', icon: 'globe' },
  'trending-17': { n: 'Headphones', s: 'Sony or Bose', at: 'switzerland', icon: 'headset' },
  'trending-18': { n: 'Earplugs', s: 'Loop, for sleeping', at: 'sri-lanka', icon: 'ear' },
  'trending-19': { n: 'Neck pillow', s: 'Trtl, for the flight', at: 'canada', icon: 'moon' },
  'trending-24': { n: 'Packing cubes', s: 'Peak Design', at: 'austria', icon: 'cube' },
  'trending-25': { n: 'Carry-on case', s: 'Antler, Level8, Samsonite', at: 'spain', icon: 'briefcase' },
  'trending-26': { n: 'Sunscreen', s: 'Stream2Sea or Sun Bum', at: 'maldives', icon: 'sunny' },
  'trending-27': { n: 'Bug spray', s: 'No DEET', at: 'vietnam', icon: 'bug' },
  'trending-28': { n: 'Dry bag', s: '10 litres, floating pouch', at: 'french-polynesia', icon: 'water' },
  'trending-29': { n: 'Steamer', s: 'Small, works anywhere', at: 'indonesia', icon: 'shirt' },
  'trending-30': { n: 'Luggage scale', s: 'Hangs from your hand', at: 'united-states', icon: 'speedometer' },
  'trending-31': { n: 'Kindle and wallet', s: 'Waterproof Paperwhite', at: 'seychelles', icon: 'book' },
  'sheet-4': { n: 'Fuse Energy', s: '£100 credit, UK', icon: 'flash' },
  'sheet-5': { n: 'Epidemic Sound', s: 'Music for films, free trial', icon: 'musical-notes' },
  'sheet-6': { n: 'TubeBuddy', s: 'Grow on YouTube', icon: 'trending-up' },
  'sheet-7': { n: 'Freetrade', s: 'Free share, £3 to £200', icon: 'stats-chart' },
};
/** a deal added to the sheet since this version: its own name, on plain white */
const faceOf = (d: AffiliateDeal, name: string): Face => FACES[d.id] ?? { n: name, s: d.badge || d.category, icon: 'gift' };
const photoOf = (f: Face): Photo | null => {
  if (f.hotel && HOME_HOTEL_PHOTOS[f.hotel]) return { source: HOME_HOTEL_PHOTOS[f.hotel] as Photo['source'], placeholder: HOME_TINY[f.hotel] as Photo['placeholder'] };
  if (!f.region) return null;
  const r = region(f.region);
  return { source: (r.photo ?? r.backup) as Photo['source'], placeholder: r.tiny as Photo['placeholder'], backup: r.backup as Photo['backup'] };
};
/** light at the foot, for dark words */
const FOOT = 'linear-gradient(to bottom, rgba(255,255,255,0) 40%, rgba(255,255,255,0.82) 78%, rgba(255,255,255,0.9) 100%)';
const onPhoto = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;


function DealTile({ d, name, about, w, h, i, copied, onCopy }: { d: AffiliateDeal; name: string; about: string; w: number; h: number; i: number; copied: boolean; onCopy: () => void }) {
  const calm = useReduceMotion();
  const [more, setMore] = useState(false);
  const [noPic, setNoPic] = useState(false);
  const f = faceOf(d, name);
  const photo = photoOf(f);
  const scene = f.at ? region(f.at) : null;
  const over = Boolean(photo || scene);
  const ink = photo ? '#FFFFFF' : '#14110E';
  const shadow = photo ? onPhoto : null;
  const flip = () => { selectionTick(); setMore((m) => !m); };
  return (
    <Animated.View entering={calm ? undefined : FadeInDown.delay(Math.min(i, 10) * 40).springify().damping(16)} style={{ width: w, height: h, borderRadius: 24, overflow: 'hidden', backgroundColor: over ? '#8FA3AB' : '#FFFFFF' }}>
      <PressableBounce scaleTo={0.97} wrapStyle={StyleSheet.absoluteFill} style={{ flex: 1 }} onPress={() => openExternalUrl(d.url)} accessibilityRole="link" accessibilityLabel={`${name}. ${t(f.s)}`}>
        {scene ? (
          <>
            <Soft photo={{ source: (scene.photo ?? scene.backup) as Photo['source'], placeholder: scene.tiny as Photo['placeholder'], backup: scene.backup as Photo['backup'] }} isDark={false} veil="rgba(255,255,255,0.42)" />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: FOOT, experimental_backgroundImage: FOOT } as object]} />
          </>
        ) : null}
        {scene && !noPic ? (
          <Image source={{ uri: `https://stayodds.com/assets/deals/${d.id}.webp` }} onError={() => setNoPic(true)} style={{ position: 'absolute', top: 12, end: 12, start: 40, bottom: d.promoCode ? 122 : 64 }} contentFit="contain" contentPosition="right" cachePolicy="memory-disk" transition={200} />
        ) : photo ? <Pic photo={photo} /> : <Ionicons name={f.icon as never} size={h * 0.5} color={ink} style={{ position: 'absolute', right: 14, top: 14, opacity: 0.9 }} />}
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: d.promoCode ? 70 : 13 }}>
          <Text style={[{ color: ink, fontSize: 23, lineHeight: 27, fontWeight: HEAVY, letterSpacing: -0.6 }, shadow]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} maxFontSizeMultiplier={1.15}>{f.n}</Text>
          <Text style={[{ color: ink, fontSize: 15, lineHeight: 19, fontWeight: '600' }, shadow]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t(f.s)}</Text>
        </View>
      </PressableBounce>
      {d.promoCode ? (
        <PressableBounce scaleTo={0.97} wrapStyle={{ position: 'absolute', left: 12, right: 12, bottom: 12 }} onPress={onCopy} accessibilityRole="button" accessibilityLabel={`${t('Copy code')} ${d.promoCode}`} style={{ height: 48, borderRadius: 16, paddingLeft: 15, paddingRight: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: copied ? '#0F7A5C' : '#FFFFFF' }}>
          <Text style={{ flexShrink: 1, color: copied ? '#FFFFFF' : '#14110E', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontWeight: STRONG, fontSize: 17, letterSpacing: 0.6 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.15}>{d.promoCode}</Text>
          <Text style={{ color: copied ? '#FFFFFF' : '#C2410C', fontSize: 16, fontWeight: STRONG }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{copied ? t('Copied ✓') : t('Copy code')}</Text>
        </PressableBounce>
      ) : null}
      {more ? (
        <Animated.View entering={calm ? undefined : FadeIn.duration(160)} style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFBF4' }]}>
          <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1, padding: 14, paddingRight: 40, justifyContent: 'center' }} onPress={flip} accessibilityRole="button" accessibilityLabel={`${name}. ${about}`} accessibilityHint={t('Close')}>
            <Text style={{ color: '#14110E', fontSize: 15, lineHeight: 19, fontWeight: STRONG }} numberOfLines={2} maxFontSizeMultiplier={1.1}>{name}</Text>
            <Text style={{ color: '#3E3A34', fontSize: 14, lineHeight: 18, marginTop: 3 }} numberOfLines={7} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>{about}</Text>
          </PressableBounce>
        </Animated.View>
      ) : null}
      {about ? (
        <PressableBounce scaleTo={0.9} wrapStyle={{ position: 'absolute', ...(photo || more ? { right: 2 } : { left: 4 }), top: 2 }} onPress={flip} accessibilityRole="button" accessibilityLabel={more ? t('Close') : `${t('About')} ${name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ borderRadius: 13, backgroundColor: photo && !more ? 'rgba(15,20,24,0.6)' : 'transparent' }}><Ionicons name={more ? 'close-circle' : 'information-circle'} size={24} color={more ? '#14110E' : ink} style={{ opacity: photo ? 0.95 : 0.8 }} /></View>
        </PressableBounce>
      ) : null}
    </Animated.View>
  );
}

/** four across on an open screen, two on a phone; a code takes two places, and the last line always fills the width */
export function DealWall({ items, w, nameOf, aboutOf, copiedId, onCopy }: { items: AffiliateDeal[]; w: number; nameOf: (d: AffiliateDeal) => string; aboutOf: (d: AffiliateDeal) => string; copiedId: string | null; onCopy: (d: AffiliateDeal) => void }) {
  const cols = w >= 620 ? 4 : 2;
  const gap = 12;
  const rows: { d: AffiliateDeal; span: number }[][] = [];
  const queue = [...items].sort((a, b) => Number(!!b.promoCode) - Number(!!a.promoCode)).map((d) => ({ d, span: d.promoCode ? 2 : 1 }));
  while (queue.length) {
    const row: typeof queue = [];
    let left = cols;
    for (let k = 0; k < queue.length && left > 0;) {
      if (queue[k].span <= left) { left -= queue[k].span; row.push(queue.splice(k, 1)[0]); } else k += 1;
    }
    rows.push(row);
  }
  let n = 0;
  return (
    <View style={{ gap }}>
      {rows.map((row) => {
        const total = row.reduce((a, x) => a + x.span, 0);
        const one = (w - gap * (total - 1)) / total;
        return (
          <View key={row[0].d.id} style={{ flexDirection: 'row', gap }}>
            {row.map(({ d, span }) => <DealTile key={d.id} d={d} name={nameOf(d)} about={aboutOf(d)} i={n++} w={one * span + gap * (span - 1)} h={cols === 4 ? 176 : row.some((x) => x.span > 1) ? 190 : 150} copied={copiedId === d.id} onCopy={() => onCopy(d)} />)}
          </View>
        );
      })}
    </View>
  );
}
