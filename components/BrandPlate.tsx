import React from 'react';
import { Image as RNImage, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { boxedLogoColour, brandLogoSource, faintLogoTint, hotelLogoPlaceholder } from '../lib/widgetSync';
import { Image } from './SafeImage';

/**
 * The hotel brand's own logo on a small white plate (Four Seasons, Aman, EDITION…), for photo cards, map cards and
 * lists. Independents show their own logo when we have it (pass hotelId). Draws nothing when there is no logo.
 * Logos are bundled, so no data is used; a hotel's own logo also has a sharp copy on stayodds.com, fetched once and
 * kept in the disk cache, drawn over the bundled one.
 */
/** One-colour logos drawn so pale they vanish on the white plate (QA 12 Dec, iPad): shown in a deeper shade of their own colour. */
export const FAINT_LOGO_TINT: Record<string, string> = {
  'jabulani-safari': '#5E5244',
  'kokkini-porta-rossa': '#7A1422',
};

/**
 * Logos drawn in white or cream (measured: their ink is lighter than the white plate can show), which vanished on it,
 * e.g. The Ungasan in Ask's results (QA 12 Dec 2026): these sit on a dark plate with a fine light edge instead.
 */
export const LIGHT_LOGOS = new Set([
  'art-legacy-hotel-baixa-chiado',
  'hotel-santa-maria-briones',
  'lime-wood-hotel',
  'ozen-reserve-bolifushi',
  'pensione-america',
  'posada-ayana',
  'the-blackpine',
  'the-frances-modern-inn',
  'the-ungasan-bali',
]);

export function BrandPlate({ brand, hotelId, height: baseHeight = 14, maxWidth = 80, style, bare = false, onLight = false }: { brand?: string | null; hotelId?: string | null; height?: number; maxWidth?: number; style?: StyleProp<ViewStyle>; bare?: boolean; /** bare, on a white or pale box of the page's own: a faint logo still gets its deeper shade */ onLight?: boolean }) {
  const handTint = hotelId ? FAINT_LOGO_TINT[hotelId] : undefined;
  // (and every other logo measured as faint on white: Capella's hairline grey, Maison Mystique's beige, 12 Dec)
  // (only on the white plate: a bare logo sits on a photo, where a darker shade would read worse)
  const tint = handTint ?? ((bare && !onLight) || LIGHT_LOGOS.has(hotelId || '') ? undefined : faintLogoTint(brand, hotelId));
  // a tinted logo uses the bundled copy: the untinted placeholder showed while the sharp copy loaded, so it stayed faint
  const src = brandLogoSource(brand, hotelId, !tint);
  if (!src) return null;
  // fine-line logos (Kókkini's engraved door) still read faint at 10-12 pt even in a deeper shade: drawn a size up
  const height = handTint ? Math.round(baseHeight * 1.35) : baseHeight;
  // size the plate to the logo itself, so a wide plate never dwarfs a small logo
  let w = maxWidth;
  try {
    const a = RNImage.resolveAssetSource(src);
    if (a?.width && a?.height) w = Math.max(height, Math.min(maxWidth, Math.round((height * a.width) / a.height)));
  } catch {
    // keep maxWidth
  }
  // these logos are drawn in see-through hairlines, so a deeper colour alone still read faint (QA 12 Dec 2026): three
  // stacked copies build the strokes up to solid. React Native's own Image, as expo-image ignored tintColor here.
  const img = tint ? (
    <View style={{ width: w, height }}>
      {[0, 1, 2].map((i) => (
        <RNImage key={i} source={src as never} style={{ position: 'absolute', width: w, height, tintColor: tint }} resizeMode="contain" />
      ))}
    </View>
  ) : <Image source={src} placeholder={hotelLogoPlaceholder(hotelId)} placeholderContentFit="contain" style={{ width: w, height }} contentFit="contain" contentPosition={bare ? 'left' : 'center'} cachePolicy="memory-disk" transition={0} />;
  if (bare) return <View style={style}>{img}</View>;
  const lightLogo = !!hotelId && LIGHT_LOGOS.has(hotelId);
  // a logo that comes on its own coloured box: the plate takes the box's colour, or it was a dark block in a white frame
  const box = boxedLogoColour(brand, hotelId);
  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: box ? box : lightLogo ? 'rgba(27,23,20,0.94)' : 'rgba(255,255,255,0.96)',
          borderRadius: Math.round(height * 0.45),
          paddingHorizontal: Math.round(height * 0.45),
          paddingVertical: Math.round(height * 0.22),
        },
        style,
        lightLogo ? { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)' } : null,
      ]}
      pointerEvents="none"
    >
      {img}
    </View>
  );
}
