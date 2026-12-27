import { Keyboard, type GestureResponderEvent } from 'react-native';

let from = 0;
/**
 * A finger moving down puts the keyboard away, for pop-ups that don't scroll (Oliver, 26 Dec 2026: "a way to swipe it
 * away easier"). Pages that scroll use keyboardDismissMode="on-drag" instead. Spread it on the view: {...swipeKeyboardAway}
 */
export const swipeKeyboardAway = {
  onTouchStart: (e: GestureResponderEvent) => {
    from = e.nativeEvent.pageY;
  },
  onTouchMove: (e: GestureResponderEvent) => {
    if (e.nativeEvent.pageY - from > 24) Keyboard.dismiss();
  },
};
