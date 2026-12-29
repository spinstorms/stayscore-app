import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import { Image } from './SafeImage';
import React from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { Modal } from './FadeModal';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { getHotelVideoUrl, openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { openInMaps } from '../lib/openInMaps';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { dkTone } from '../lib/appearance';
import { t } from '../lib/i18n';

interface HotelQuickActionsModalProps {
  hotel: Hotel | null;
  saved: boolean;
  onClose: () => void;
  onOpenFull: (h: Hotel) => void;
  onCompare: (h: Hotel) => void;
  onSaveToTrip: (h: Hotel) => void;
}

/**
 * Contextual Long-Press Preview & Quick Action sheet for Explore hotel cards
 * (inspired by Apple Maps & Airbnb long-press previews).
 */
export function HotelQuickActionsModal({
  hotel,
  saved,
  onClose,
  onOpenFull,
  onCompare,
  onSaveToTrip,
}: HotelQuickActionsModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useThemeColors();

  if (!hotel) return null;

  const odds = computeStayOdds(hotel);
  const videoUrl = getHotelVideoUrl(hotel);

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
    <Modal
      visible={Boolean(hotel)}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { paddingLeft: 14 + (insets.left > 40 ? insets.left : 0), paddingRight: 14 + (insets.right > 40 ? insets.right : 0) }]}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Dismiss')} />

        <View
          style={[
            styles.cardWrap,
            {
              paddingBottom: Math.max(insets.bottom, 14) + 8,
            },
          ]}
        >
          {/* Preview Card */}
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: colors.bgWhite,
                borderColor: colors.border,
              },
            ]}
          >
            <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.tier, { color: odds.firstHand ? colors.uncharted : colors.accent }]}>
                {odds.scoreTrackLabel.toUpperCase()}
              </Text>
              <Text style={[styles.name, { color: colors.inkPrimary }]} numberOfLines={2}>
                {hotel.name}
              </Text>
              <Text style={[styles.loc, { color: colors.inkSecondary }]} numberOfLines={1}>
                {[hotel.location, hotel.country].filter(Boolean).join(", ")}
              </Text>
            </View>
            <View
              style={[
                styles.scorePill,
                { backgroundColor: odds.firstHand ? colors.uncharted : colors.accent },
              ]}
            >
              <Text style={styles.scoreNum}>
                {odds.greatStayOdds != null ? `${odds.greatStayOdds}%` : '★'}
              </Text>
            </View>
          </View>

          {/* Action Menu */}
          <View
            style={[
              styles.menuBox,
              {
                backgroundColor: isDark ? dkTone('#1E1C1A') : '#FFFFFF',
                borderColor: colors.border,
              },
            ]}
          >
            <Pressable accessibilityRole="button"
              style={[styles.menuRow, { borderBottomColor: colors.borderSoft }]}
              onPress={() => {
                lightImpact();
                onClose();
                onOpenFull(hotel);
              }}
            >
              <Ionicons name="document-text-outline" size={18} color={colors.accent} />
              <Text style={[styles.menuText, { color: colors.inkPrimary }]}>Open Full Breakdown</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
            </Pressable>

            <Pressable accessibilityRole="button"
              style={[styles.menuRow, { borderBottomColor: colors.borderSoft }]}
              onPress={() => {
                lightImpact();
                onClose();
                onCompare(hotel);
              }}
            >
              <Ionicons name="git-compare-outline" size={18} color={colors.accent} />
              <Text style={[styles.menuText, { color: colors.inkPrimary }]}>Compare Head-to-Head</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
            </Pressable>

            <Pressable accessibilityRole="button"
              style={[styles.menuRow, { borderBottomColor: colors.borderSoft }]}
              onPress={() => {
                lightImpact();
                onClose();
                onSaveToTrip(hotel);
              }}
            >
              <Ionicons
                name={saved ? 'heart' : 'heart-outline'}
                size={18}
                color={saved ? '#E11D48' : colors.accent}
              />
              <Text style={[styles.menuText, { color: colors.inkPrimary }]}>
                {saved ? 'Manage Trip Shortlists…' : 'Save to Trip Shortlist…'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
            </Pressable>

            <Pressable accessibilityRole="button"
              style={[styles.menuRow, { borderBottomColor: colors.borderSoft }]}
              onPress={() => {
                lightImpact();
                onClose();
                openInMaps(hotel);
              }}
            >
              <Ionicons name="navigate-outline" size={18} color={colors.accent} />
              <Text style={[styles.menuText, { color: colors.inkPrimary }]}>
                {process.env.EXPO_OS === 'ios' ? 'Open in Apple Maps' : 'Open in Google Maps'}
              </Text>
              <Ionicons name="open-outline" size={15} color={colors.inkMuted} />
            </Pressable>

            {videoUrl ? (
              <Pressable accessibilityRole="button"
                style={[styles.menuRow, { borderBottomColor: colors.borderSoft }]}
                onPress={() => {
                  lightImpact();
                  onClose();
                  openExternalUrl(videoUrl);
                }}
              >
                <Ionicons name="play-circle-outline" size={18} color="#E62117" />
                <Text style={[styles.menuText, { color: colors.inkPrimary }]}>Watch Video Review</Text>
                <Ionicons name="open-outline" size={15} color={colors.inkMuted} />
              </Pressable>
            ) : null}

            <Pressable accessibilityRole="button" style={[styles.menuRow, { borderBottomWidth: 0 }]} onPress={handleShare}>
              <Ionicons name="share-outline" size={18} color={colors.accent} />
              <Text style={[styles.menuText, { color: colors.inkPrimary }]}>Share StayOdds Link</Text>
              <Ionicons name="copy-outline" size={15} color={colors.inkMuted} />
            </Pressable>
          </View>

          <Pressable accessibilityRole="button"
            onPress={onClose}
            style={[
              styles.cancelBtn,
              { backgroundColor: colors.bgWhite, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.cancelText, { color: colors.inkPrimary }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 16, 0.62)',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 10,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  thumb: {
    width: 62,
    height: 62,
    borderRadius: 12,
  },
  tier: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  name: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 2,
  },
  loc: {
    fontSize: 12,
    marginTop: 1,
  },
  scorePill: {
    minWidth: 48,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  menuBox: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  menuText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  cancelBtn: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
