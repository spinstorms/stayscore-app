import React from 'react';
import { Image as RNImage, View, type StyleProp, type ViewStyle } from 'react-native';
import { brandLogoSource, hotelLogoPlaceholder } from '../lib/widgetSync';
import { Image } from './SafeImage';

/**
 * The hotel brand's own logo on a small white plate (Four Seasons, Aman, EDITION…), for photo cards, map cards and
 * lists. Independents show their own logo when we have it (pass hotelId). Draws nothing when there is no logo.
 * Logos are bundled, so no data is used; a hotel's own logo also has a sharp copy on stayodds.com, fetched once and
 * kept in the disk cache, drawn over the bundled one.
 */
/** One-colour logos drawn so pale they vanish on the white plate (QA 12 Dec, iPad): shown in a deeper shade of their own colour. */
const FAINT_LOGO_TINT: Record<string, string> = {
  'jabulani-safari': '#5E5244',
  'kokkini-porta-rossa': '#A3242F',
};

export function BrandPlate({ brand, hotelId, height = 14, maxWidth = 80, style, bare = false }: { brand?: string | null; hotelId?: string | null; height?: number; maxWidth?: number; style?: StyleProp<ViewStyle>; bare?: boolean }) {
  const src = brandLogoSource(brand, hotelId);
  if (!src) return null;
  // size the plate to the logo itself, so a wide plate never dwarfs a small logo
  let w = maxWidth;
  try {
    const a = RNImage.resolveAssetSource(src);
    if (a?.width && a?.height) w = Math.max(height, Math.min(maxWidth, Math.round((height * a.width) / a.height)));
  } catch {
    // keep maxWidth
  }
  const tint = hotelId ? FAINT_LOGO_TINT[hotelId] : undefined;
  const img = <Image source={src} tintColor={tint} placeholder={hotelLogoPlaceholder(hotelId)} placeholderContentFit="contain" style={{ width: w, height }} contentFit="contain" contentPosition={bare ? 'left' : 'center'} cachePolicy="memory-disk" transition={0} />;
  if (bare) return <View style={style}>{img}</View>;
  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: 'rgba(255,255,255,0.96)',
          borderRadius: Math.round(height * 0.45),
          paddingHorizontal: Math.round(height * 0.45),
          paddingVertical: Math.round(height * 0.22),
        },
        style,
      ]}
      pointerEvents="none"
    >
      {img}
    </View>
  );
}
