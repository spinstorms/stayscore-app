import React, { useEffect, useRef } from 'react';
import { Animated, Modal as RNModal, Platform, type ModalProps } from 'react-native';
import { useFootInPopUp } from '../lib/navButtons';
import { Modal as SheetModal } from './SheetModal';

/**
 * React Native's Modal, except that a "fade" one fades in by itself and closes at once.
 *
 * With animationType="fade" the closing fade kept the menu's see-through backdrop over the screen for about a third
 * of a second, and the first tap after closing a menu landed on it and was lost (QA 12 Dec 2026: close ⋯ on the trip
 * card, tap Share straight away, nothing happened). Here the native modal has no animation; the content fades in
 * over 160 ms when it opens and is gone the moment it closes, so the next tap reaches the screen. Every other
 * animationType goes to the sheet Modal unchanged.
 */
export function Modal(props: ModalProps & { reachesClock?: boolean }) {
  if (props.animationType !== 'fade') return <SheetModal {...props} />;
  return <FadeInModal {...props} />;
}

function FadeInModal({ visible, children, animationType: _a, reachesClock, ...rest }: ModalProps & { reachesClock?: boolean }) {
  const opacity = useRef(new Animated.Value(0)).current;
  // the sheet modal looks after the clock on a folded iPhone Duo; every other fading window stays React Native's own
  const Host = reachesClock ? SheetModal : RNModal;
  useFootInPopUp(Boolean(visible) && !reachesClock);
  useEffect(() => {
    if (visible) {
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: Platform.OS === 'android' ? 220 : 160, useNativeDriver: true }).start();
    }
  }, [visible, opacity]);
  return (
    <Host {...rest} {...(reachesClock ? { reachesClock } : null)} visible={visible} animationType="none">
      <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>
    </Host>
  );
}

export default Modal;
