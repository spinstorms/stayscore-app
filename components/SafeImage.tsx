import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Image as RawImage, type ImageProps } from 'expo-image';
import { hotelOfAsset } from '../lib/bundledMedia';
import { sharpPhotoUri } from '../lib/collections';
import { isSaving, onSaving, PHOTO_LIMIT, useSaving } from '../lib/dataSaving';
import { widePhotoUri } from '../lib/widePhotos';
import { coverOwner, isStandIn, regionalPhotoForHotel, regionalPhotoForUri } from '../lib/regionalPhotos';

// iPhone and iPad: expo-image keeps every photo it has shown in memory, with no limit of its own, and one full-size hotel
// photo is about 24 MB there. Oliver's Duo ran out of memory while photos were loading (28 Dec 2026). 192 MB is about eight
// full-size photos; the rest stay on disk and come back at once.
if (Platform.OS === 'ios') {
  try {
    RawImage.configureCache({ maxMemoryCost: 192 * 1024 * 1024 });
    // Settings, Use less storage: the phone trims to it whenever the app is left. 0 is no limit
    const limit = () => RawImage.configureCache({ maxDiskSize: isSaving('storage') ? PHOTO_LIMIT : 0 });
    if (isSaving('storage')) limit();
    onSaving(limit);
  } catch {
    // an older build without it
  }
}

/**
 * A hotel's cover drawn bigger than its small copy (800 x 450) can fill: the full-size original instead, wherever in the app
 * it is (Oliver, 28 Dec 2026: "these blurry photos have to be fixed"). The small copy shows until it arrives. As facePhoto
 * (lib/photoSharp.ts) does, a hotel whose cover has no bigger copy gets its own sharpest photo, but only right across a screen.
 */
function sharperCover(source: ImageProps['source'], box: { w: number; h: number }): string | null {
  const px = PixelRatio.get();
  const stretch = Math.max((box.w * px) / 800, (box.h * px) / 450);
  if (stretch < 1.2) return null;
  const uri = (source as { uri?: string } | undefined)?.uri;
  const id = typeof source === 'number' ? hotelOfAsset(source) : uri ? coverOwner(uri) : undefined;
  const big = id ? sharpPhotoUri(id, true) ?? (stretch >= 1.4 ? widePhotoUri(id) : null) : null;
  return big && big !== uri ? big : null;
}

/** Settings, Use less data: the hotel's own small photo, built in or 800 px, in place of the full-size one drawn over it */
function smallCopy(props: ImageProps): ImageProps['source'] | null {
  if (typeof props.source === 'number' || !props.placeholder) return null;
  const p = props.placeholder as number | { uri?: string };
  if (typeof p === 'number') return hotelOfAsset(p) ? p : null;
  return p.uri && /\/assets\/(thumbs|card-photos)\//.test(p.uri) ? (p as ImageProps['source']) : null;
}

const nameOf = (x: ImageProps['source']) => (typeof x === 'string' || typeof x === 'number' ? String(x) : ((x as { uri?: string } | null | undefined)?.uri ?? JSON.stringify(x ?? null)));

/**
 * Android: a photo fades in once, when it first appears. expo-image loads it again, with the same fade, every time its box
 * changes size; two size changes close together (a phone unfolding) and the second wiped the new picture instead of the old
 * one, so the card stayed plain dark blue for good (30 Dec 2026, about one card in three on a test fold). Once a photo is up
 * it swaps with no fade until it becomes another photo. If it does load twice within one fade, it is put up afresh, or it could
 * stay invisible for good.
 */
function FadeOnce(props: ImageProps) {
  const name = nameOf(props.source);
  const [up, setUp] = useState<string | null>(null);
  const [fresh, setFresh] = useState(0);
  const fading = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const fade = typeof props.transition === 'number' ? props.transition : props.transition?.duration ?? 0;
  if (!fade) return <RawImage {...props} />;
  return (
    <RawImage
      key={fresh}
      {...props}
      transition={up === name ? 0 : props.transition}
      onLoad={(e) => {
        props.onLoad?.(e);
        if (up === name) return;
        const twice = fading.current === name;
        fading.current = name;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          fading.current = null;
          setUp(name);
          if (twice) setFresh((n) => n + 1);
        }, fade + 80);
      }}
    />
  );
}
const Photo = Platform.OS === 'android' ? FadeOnce : RawImage;

/**
 * expo-image, but the native image view is only created once it has a real size.
 * TestFlight crash 1.2.0 (29): expo-image aborts in ImageView.applyContentPosition when a photo finishes
 * loading into a view that is 0 wide or 0 tall (hidden or collapsed while the layout changes),
 * because the position it works out is not a number. A plain placeholder holds the space until then.
 */
function SafeImageImpl(given: ImageProps) {
  const less = useSaving('data');
  const small = less ? smallCopy(given) : null;
  const props = small ? { ...given, source: small, placeholder: undefined } : given;
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const sized = box !== null;
  const { onLayout } = props;
  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const ok = Number.isFinite(width) && Number.isFinite(height) && width >= 1 && height >= 1;
    // a new size counts only when it could change which copy is wanted, so a moving picture isn't drawn again each frame
    if (ok !== sized || (ok && box && Math.max(width / box.w, height / box.h) > 1.25)) setBox(ok ? { w: width, h: height } : null);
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
  const sharper = box && !less && !props.blurRadius && props.contentFit !== 'contain' ? sharperCover(props.source, box) : null;
  if (sharper && sharper !== missing) {
    return (
      <Photo
        {...props}
        source={{ uri: sharper }}
        placeholder={props.source as ImageProps['placeholder']}
        placeholderContentFit="cover"
        transition={props.transition ?? 220}
        onError={() => setMissing(sharper)}
        onLayout={handleLayout}
      />
    );
  }
  const src = props.source as { uri?: string } | undefined;
  // a hotel with no photo yet: its country, never the website's drawn card
  const stand = src && typeof src === 'object' && isStandIn(src.uri) ? regionalPhotoForHotel(coverOwner(src.uri!)) : undefined;
  if (stand) return <Photo {...props} source={stand} onLayout={handleLayout} />;
  const placeholder =
    props.placeholder ?? (src && typeof src === 'object' && !Array.isArray(src) && src.uri && !src.uri.startsWith('data:') ? regionalPhotoForUri(src.uri) : undefined);
  return (
    <Photo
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
  // nothing ahead of time while saving data
  prefetch: ((...a: Parameters<typeof RawImage.prefetch>) => (isSaving('data') ? Promise.resolve(false) : RawImage.prefetch(...a))) as typeof RawImage.prefetch,
  clearMemoryCache: RawImage.clearMemoryCache.bind(RawImage),
  clearDiskCache: RawImage.clearDiskCache.bind(RawImage),
});
export type { ImageProps };
