import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { getHotelVideoUrl, openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { openInMaps } from '../lib/openInMaps';
import { useSafeAreaInsets } from '../lib/safeArea';
import { computeStayOdds } from '../lib/scoring';
import type { Hotel } from '../lib/types';
import { Modal } from './FadeModal';
import { ScorePlate } from './GapChip';
import { Image } from './SafeImage';
import { BigAnswer, QuietLink, StepBody, StepHead, useStepColors } from './Steps';

interface HotelQuickActionsModalProps {
  hotel: Hotel | null;
  saved: boolean;
  onClose: () => void;
  onOpenFull: (h: Hotel) => void;
  onCompare: (h: Hotel) => void;
  onSaveToTrip: (h: Hotel) => void;
}

/** Press and hold a hotel in Explore: its photo and score, the three things people do most, and the rest behind "More". */
export function HotelQuickActionsModal(props: HotelQuickActionsModalProps) {
  // a hotel of its own each time, so it always starts on the first step
  return props.hotel ? <Actions key={props.hotel.id} {...props} hotel={props.hotel} /> : null;
}

function Actions({ hotel, saved, onClose, onOpenFull, onCompare, onSaveToTrip }: HotelQuickActionsModalProps & { hotel: Hotel }) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const c = useStepColors();
  const [more, setMore] = useState(false);
  const odds = computeStayOdds(hotel);
  const videoUrl = getHotelVideoUrl(hotel);
  const act = (run: (h: Hotel) => void) => () => {
    onClose();
    run(hotel);
  };

  const handleShare = async () => {
    lightImpact();
    const url = `https://stayodds.com/hotel/${encodeURIComponent(hotel.id)}/`;
    await Clipboard.setStringAsync(url).catch(() => {});
    onClose();
    if (Platform.OS !== 'web') {
      try {
        await Share.share({
          title: `${hotel.name} — StayOdds`,
          message: `${hotel.name} (${odds.greatStayOdds != null ? `${odds.greatStayOdds}% StayOdds` : hotel.location}): ${url}`,
          url,
        });
      } catch {
        // cancelled
      }
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (more ? setMore(false) : onClose())}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 14) + 8, paddingLeft: 14 + (insets.left > 40 ? insets.left : 0), paddingRight: 14 + (insets.right > 40 ? insets.right : 0) }]}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Dismiss')} />
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <StepHead title={hotel.name} sub={[hotel.location, hotel.country].filter(Boolean).join(', ')} onBack={more ? () => setMore(false) : null} onClose={onClose} />
          {/* a phone on its side has no room for it */}
          {winH >= 560 ? (
            <View style={styles.photo}>
              <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" accessible={false} />
              {odds.greatStayOdds != null ? <ScorePlate value={odds.greatStayOdds} size={26} hotel={hotel} /> : null}
            </View>
          ) : null}
          <StepBody key={more ? 'more' : 'first'} step={more ? 'more' : 'first'}>
            {more ? (
              <>
                <BigAnswer icon="navigate-outline" label={t('Directions')} sub={process.env.EXPO_OS === 'ios' ? t('Open in Apple Maps') : t('Open in Google Maps')} onPress={act((h) => void openInMaps(h))} />
                {videoUrl ? <BigAnswer icon="play-circle-outline" label={odds.firstHand ? t('Watch our film') : t('Watch Video Review')} onPress={act(() => void openExternalUrl(videoUrl))} /> : null}
                <BigAnswer icon="share-outline" label={t('Share')} onPress={() => void handleShare()} />
              </>
            ) : (
              <>
                <BigAnswer icon="document-text-outline" label={t('Open hotel')} sub={odds.scoreTrackLabel} onPress={act(onOpenFull)} />
                <BigAnswer icon={saved ? 'heart' : 'heart-outline'} label={saved ? t('Manage saved trips') : t('Save to a trip')} onPress={act(onSaveToTrip)} />
                <BigAnswer icon="git-compare-outline" label={t('Compare')} onPress={act(onCompare)} />
              </>
            )}
          </StepBody>
          {more ? null : <QuietLink label={t('More')} onPress={() => setMore(true)} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 12, 16, 0.62)', justifyContent: 'flex-end', alignItems: 'center' },
  card: { width: '100%', maxWidth: 440, flexShrink: 1, borderRadius: 24, borderWidth: 1, padding: 16, paddingBottom: 20 },
  photo: { height: 150, marginTop: 14, borderRadius: 18, overflow: 'hidden', padding: 10, alignItems: 'flex-start', justifyContent: 'flex-end' },
});
