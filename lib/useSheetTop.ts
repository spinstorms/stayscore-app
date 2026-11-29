import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Android shows pageSheet modals full screen, under the status bar: pad the top of the sheet by the bar's height. */
export function useSheetTop(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'android' ? insets.top : 0;
}
