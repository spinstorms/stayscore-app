import React from 'react';
import { Platform, Switch as RNSwitch, type SwitchProps } from 'react-native';

/** The phone's own switch. Android draws the knob in its old teal unless told otherwise: ours is white on every page. */
export function Switch(props: SwitchProps) {
  return <RNSwitch {...(Platform.OS === 'android' ? { thumbColor: '#FFFFFF' } : null)} {...props} />;
}
