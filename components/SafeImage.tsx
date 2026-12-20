import React, { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Image as RawImage, type ImageProps } from 'expo-image';
import { regionalPhotoForUri } from '../lib/regionalPhotos';

/**
 * expo-image, but the native image view is only created once it has a real size.
 * TestFlight crash 1.2.0 (29): expo-image aborts in ImageView.applyContentPosition when a photo finishes
 * loading into a view that is 0 wide or 0 tall (hidden or collapsed while the layout changes),
 * because the position it works out is not a number. A plain placeholder holds the space until then.
 */
function SafeImageImpl(props: ImageProps) {
  const [sized, setSized] = useState(false);
  const { onLayout } = props;
  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const ok = Number.isFinite(width) && Number.isFinite(height) && width >= 1 && height >= 1;
    if (ok !== sized) setSized(ok);
    onLayout?.(e);
  };
  // a width or height that is not a real number (NaN from a sum on missing data) aborts the native view the same way
  const flat = (StyleSheet.flatten(props.style as StyleProp<ViewStyle>) || {}) as { width?: unknown; height?: unknown };
  const badDim = (v: unknown) => typeof v === 'number' && (!Number.isFinite(v) || v < 0);
  if (badDim(flat.width) || badDim(flat.height)) {
    return <View pointerEvents="none" />;
  }
  if (!sized) {
    return <View style={props.style as StyleProp<ViewStyle>} onLayout={handleLayout} pointerEvents="none" />;
  }
  // a hotel photo from the web: show its country's bundled photo instantly, and keep it if the download fails
  // (not for inline images such as hotel logos, which are already on the phone)
  const src = props.source as { uri?: string } | undefined;
  const placeholder =
    props.placeholder ?? (src && typeof src === 'object' && !Array.isArray(src) && src.uri && !src.uri.startsWith('data:') ? regionalPhotoForUri(src.uri) : undefined);
  return (
    <RawImage
      {...props}
      placeholder={placeholder}
      // photos ease in when they finish downloading instead of snapping in (Oliver 20 Dec: nothing should just flash up)
      transition={props.transition ?? 220}
      placeholderContentFit={props.placeholderContentFit ?? (placeholder ? 'cover' : undefined)}
      onLayout={handleLayout}
    />
  );
}

export const Image = Object.assign(SafeImageImpl, {
  prefetch: RawImage.prefetch.bind(RawImage),
  clearMemoryCache: RawImage.clearMemoryCache.bind(RawImage),
  clearDiskCache: RawImage.clearDiskCache.bind(RawImage),
});
export type { ImageProps };
