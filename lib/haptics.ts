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
