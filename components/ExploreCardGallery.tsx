import { galleryWithoutHero } from '../lib/heroPhotos';
import { isSharp } from '../lib/photoSharp';
import { Image } from './SafeImage';
import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';

interface ExploreCardGalleryProps {
  thumbnail: string;
  gallery?: string[];
  height?: number;
  dotsBottom?: number;
  onPress?: () => void;
  onLongPress?: () => void;
}

/**
 * Horizontal swipeable photo gallery with pagination dots for Explore hotel cards.
 * Bypasses FlatList overhead when a property has only one photo.
 */
export function ExploreCardGallery({
  thumbnail,
  gallery,
  height = 256,
  dotsBottom = 104,
  onPress,
  onLongPress,
}: ExploreCardGalleryProps) {
  const photos = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    // The list's small cover (assets/thumbs/…) is a compressed copy of one of the gallery photos, so showing both
    // put the same picture first and second (Oliver, 6 Dec 2026). With a gallery, start on the full-size originals;
    // the small copy stays as the placeholder while the first one loads. Our own film stills (card-photos) stay first.
    const smallCopy = !!thumbnail && /\/assets\/thumbs\//.test(thumbnail) && (gallery || []).some(Boolean);
    // the gallery photo our card photo was cut from is the same picture as the cover (QA 12 Dec 2026)
    const rest = smallCopy ? gallery || [] : galleryWithoutHero(null, thumbnail, gallery);
    // the hotel's small photos would be stretched across the card: left out while it has sharp ones (the hotel page has them all)
    const sharp = rest.filter((u) => u && isSharp(u));
    for (const u of smallCopy ? (sharp.length ? sharp : rest) : [thumbnail, ...sharp]) {
      if (u && typeof u === 'string' && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
      if (out.length >= 6) break;
    }
    return out;
  }, [thumbnail, gallery]);

  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const lastIndexRef = useRef(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  };

  if (photos.length <= 1) {
    return (
      <View style={[styles.wrap, { height }]}>
        {photos[0] ? (
          <Image
            source={{ uri: photos[0] }}
            placeholder={thumbnail && thumbnail !== photos[0] ? { uri: thumbnail } : undefined}
            placeholderContentFit="cover"
            style={styles.img}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={140}
            recyclingKey={photos[0]}
          />
        ) : null}
      </View>
    );
  }

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const idx = Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (idx !== lastIndexRef.current) {
      lastIndexRef.current = idx;
      setActiveIndex(idx);
      lightImpact();
    }
  };

  return (
    <View style={[styles.wrap, { height }]} onLayout={onLayout}>
      {width > 0 ? (
        <FlatList
          data={photos}
          keyExtractor={(uri, i) => `${i}-${uri}`}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          // only the photo you see (and the next) is loaded; the rest load as you swipe. Loading all six as each
          // card scrolled in made the Listings scroll jerky (Dec 2026)
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={onPress}
              onLongPress={onLongPress}
              delayLongPress={320}
              style={{ width, height }}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('Open hotel breakdown')}
            >
              <Image
                source={{ uri: item }}
                placeholder={index === 0 && thumbnail && thumbnail !== item ? { uri: thumbnail } : undefined}
                placeholderContentFit="cover"
                style={styles.img}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={140}
                recyclingKey={item}
              />
            </Pressable>
          )}
        />
      ) : (
        <Image
          source={{ uri: photos[0] }}
          placeholder={thumbnail && thumbnail !== photos[0] ? { uri: thumbnail } : undefined}
          placeholderContentFit="cover"
          style={styles.img}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={140}
          recyclingKey={photos[0]}
        />
      )}

      {/* Pagination dots positioned clear of top pills and bottom frosted card */}
      <View pointerEvents="none" style={[styles.dotsWrap, { bottom: dotsBottom }]}>
        <View style={styles.dotsPill}>
          {photos.map((_, idx) => (
            <View
              key={idx}
              style={[styles.dot, idx === activeIndex ? styles.dotActive : styles.dotIdle]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  dotsWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 4,
  },
  dotsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  dotActive: {
    width: 16,
    backgroundColor: '#FFFFFF',
  },
  dotIdle: {
    width: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
});
