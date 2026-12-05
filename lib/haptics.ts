import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Subtle light haptic tap for map pin taps, card snaps, and shortlist toggles. */
export function lightImpact() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Crisp selection tick for switches, pills, and carousel snaps. */
export function selectionTick() {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}

/** Tactile medium impact for map flyover landings and primary actions. */
export function mediumImpact() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Two-beat signature haptic when a head-to-head Compare verdict or Surprise Trip lands. */
export function verdictFanfare() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  setTimeout(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, 110);
}

/** Soft rhythmic arrival pulse when gliding onto a resort stop during Fly My Trip. */
export function arrivalPulse() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
  setTimeout(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, 85);
}

/** Celebratory notification pulse for pinning to Dynamic Island or saving a shortlist winner. */
export function celebrationBurst() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

