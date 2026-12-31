import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from './safeArea';

/** A sheet as wide as the screen, on an iPhone Duo: its clock column lies over the sheet's top corner and hid the Close
 * button (31 Dec 2026). The sheet's own side padding, plus the column where there is one. For see-through sheets; a page
 * sheet uses a native SafeAreaView instead, which measures what really lies over it. */
export function useClearOfColumn(pad: number): ViewStyle | null {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const left = width < 700 && insets.left > 40 ? insets.left : 0;
  const right = width < 700 && insets.right > 40 ? insets.right : 0;
  return left || right ? { paddingLeft: pad + left, paddingRight: pad + right } : null;
}
