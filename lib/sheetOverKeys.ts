import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from './safeArea';

/** A sheet that stands on the foot of the screen, lifted over the keyboard: tall while somebody types, so what they look for
 * shows above the keys and the sheet does not shrink with every letter (Hotel loyalty's results were behind them, 30 Dec 2026). */
export function useSheetOverKeys(visible: boolean): ViewStyle | null {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const set = (k: number, ms?: number) => {
      // an iPhone or iPad says it before the keyboard moves: the sheet goes up with it
      if (ios) LayoutAnimation.configureNext(LayoutAnimation.create(Math.max(10, ms || 250), 'keyboard', 'opacity'));
      setKeys(k);
    };
    // Android's keyboard height leaves out the bar under it. A real keyboard shows only a low strip of buttons
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => set(e.endCoordinates.height > 160 ? e.endCoordinates.height + (ios ? 0 : insets.bottom) : 0, e.duration));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => set(0, e?.duration));
    return () => { a.remove(); b.remove(); setKeys(0); };
  }, [visible, insets.bottom]);
  if (keys) return { height: height - Math.max(insets.top, 12) - 8, maxHeight: '100%', paddingBottom: keys + 12 };
  return Platform.OS === 'android' ? { paddingBottom: insets.bottom + 16 } : null;
}
