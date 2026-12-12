import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Pad modal/sheet headers below the status bar / Dynamic Island on both iOS and Android. */
export function useSheetTop(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.top, Platform.OS === 'ios' ? 16 : 12);
}
