import React from 'react';
import { Platform, Switch as RNSwitch, type SwitchProps } from 'react-native';

/** The phone's own switch. Android draws the knob in its old teal unless told otherwise: ours is white on every page.
 *  iPhone's switch asks to sit at the top of its row, a little above the words beside it: ours sits in the middle. */
export function Switch(props: SwitchProps) {
  return <RNSwitch {...(Platform.OS === 'android' ? { thumbColor: '#FFFFFF' } : null)} {...props} style={[{ alignSelf: 'center' }, props.style]} />;
}
