import { Keyboard, TextInput, type GestureResponderEvent, type HostInstance } from 'react-native';

/**
 * A tap anywhere but the text box puts the keyboard away, on every page and in every pop-up; the words typed stay
 * (Oliver, 31 Dec 2026: "any tap outside the keyboard will close it on every screen but do not clear any text").
 * Spread once on the root of the app (app/_layout.tsx): touches inside a Modal come through here too.
 * It only listens: the button that was tapped still does its job with the same tap.
 */
type Box = HostInstance & { blur: () => void };
let start: { x: number; y: number; box: Box } | null = null;

export const tapAwayFromKeyboard = {
  onTouchStartCapture: (e: GestureResponderEvent) => {
    const box = TextInput.State.currentlyFocusedInput() as Box | null;
    start = box && (e.target as unknown) !== box ? { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, box } : null;
  },
  onTouchEndCapture: (e: GestureResponderEvent) => {
    const s = start;
    start = null;
    // a finger that moved was scrolling, and pages decide about that themselves
    if (!s || Math.abs(e.nativeEvent.pageX - s.x) > 12 || Math.abs(e.nativeEvent.pageY - s.y) > 12) return;
    // a moment later, so going from one box straight to the next keeps the keyboard up
    setTimeout(() => {
      if (TextInput.State.currentlyFocusedInput() === (s.box as unknown)) s.box.blur();
    }, 60);
  },
};

/** The dark area behind a pop-up: while somebody types, a tap there only puts the keyboard away; the next tap closes the pop-up. */
export const closeUnlessTyping = (close: () => void) => () => {
  if (Keyboard.isVisible() && TextInput.State.currentlyFocusedInput()) Keyboard.dismiss();
  else close();
};
