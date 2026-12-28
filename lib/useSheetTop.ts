import { Platform } from 'react-native';
import { useSafeAreaInsets } from './safeArea';

/** Room at the top of a sheet's title. An iPhone's page sheet already starts below the clock: adding the clock's height again left a
 *  blank band over the title (28 Dec 2026). A small inset (the Duo, an iPhone on its side) means the sheet fills the screen: kept.
 *  Android's sheets always fill the screen. */
export function useSheetTop(): number {
  const { top } = useSafeAreaInsets();
  if (Platform.OS !== 'ios') return Math.max(top, 12);
  return top > 40 ? 16 : Math.max(top, 16);
}
