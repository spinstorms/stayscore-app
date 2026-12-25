import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Modal as RNModal, Platform, type ModalProps } from 'react-native';
import { hingeIsShut, useFoldablePosture } from '../lib/layout';
import { useThemeColors } from '../lib/theme';
import { useOverlayStatusBar } from '../lib/useScreenStatusBar';

/**
 * React Native's Modal, for page sheets. On a folded iPhone Duo a page sheet reaches under the clock and Wi-Fi at the
 * side, but iOS still colours them for the page underneath: white on a cream sheet over the map or a flight (Oliver 23
 * Dec). So the sheet sets them while it is open: StayOdds' own look, or `bar` for a sheet that is always dark.
 */
export function Modal({ bar, ...props }: ModalProps & { bar?: 'light' | 'dark' }) {
  const { isDark } = useThemeColors();
  const { hinge } = useFoldablePosture();
  const covers = props.presentationStyle === 'pageSheet' && hinge != null && hingeIsShut(hinge);
  useOverlayStatusBar(Boolean(props.visible) && covers, bar ?? (isDark ? 'light' : 'dark'));
  // Android: a sheet fills the screen, but over the dark map its clock and Wi-Fi stayed white on the white sheet
  const droid = Platform.OS === 'android' && Boolean(props.visible) && !props.transparent;
  return (
    <>
      {droid ? <StatusBar style={bar ?? (isDark ? 'light' : 'dark')} /> : null}
      <RNModal {...props} />
    </>
  );
}
