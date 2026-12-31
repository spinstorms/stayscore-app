import React, { forwardRef } from 'react';
import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { getLanguage, tr } from './i18n';
import { withAppFont } from './fonts';
import { wholeFacts } from './format';

/**
 * The app's Text: the same as React Native's, but any English text inside it is shown in the chosen
 * language (see tr() in lib/i18n.ts). Every screen imports Text from here, so nothing is left in English.
 * Text pieces with numbers between them ("{n} reviews") are joined first so the whole phrase is translated.
 */
/** no long dashes in the middle of a sentence, whoever wrote it (hotel texts are full of them) */
const say = (x: string) => wholeFacts(clean(x));
const clean = (x: string) => {
  const s = tr(x);
  if (s.includes('\u2014')) return s.replace(/(\S)\s+\u2014\s+(?=\S)/g, '$1, ');
  // "Jan\u2013Aug", "2\u20134 nights": "Jan to Aug", "2 to 4 nights"
  return s === x && s.includes('\u2013') && getLanguage() === 'en' ? s.replace(/([A-Za-z\d])\s?\u2013\s?(?=[A-Z\d])/g, '$1 to ') : s;
};
function translateChildren(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') return say(children);
  if (Array.isArray(children)) {
    if (children.length > 1 && children.every((c) => typeof c === 'string' || typeof c === 'number')) {
      const joined = children.join('');
      const t = say(joined);
      if (t !== joined) return t;
    }
    return children.map((c) => (typeof c === 'string' ? say(c) : c));
  }
  return children;
}

/**
 * Text grows with the phone's text size up to 1.6x (about the first accessibility size). Bigger split words and broke
 * cards on the iPhone simulator (17 Dec 2026). A Text that sets its own maxFontSizeMultiplier keeps it.
 */
export const MAX_FONT_SCALE = 1.6;

export const Text = forwardRef<React.ComponentRef<typeof RNText>, TextProps>(function Text(props, ref) {
  const { children, accessibilityLabel, ...rest } = props;
  return (
    <RNText
      ref={ref}
      {...rest}
      style={withAppFont(rest.style)}
      maxFontSizeMultiplier={rest.maxFontSizeMultiplier ?? MAX_FONT_SCALE}
      accessibilityLabel={typeof accessibilityLabel === 'string' ? tr(accessibilityLabel) : accessibilityLabel}
    >
      {translateChildren(children)}
    </RNText>
  );
}) as unknown as typeof RNText;

export const TextInput = forwardRef<React.ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput(props, ref) {
  const { placeholder, ...rest } = props;
  return <RNTextInput ref={ref} {...rest} style={withAppFont(rest.style)} maxFontSizeMultiplier={rest.maxFontSizeMultiplier ?? MAX_FONT_SCALE} placeholder={typeof placeholder === 'string' ? tr(placeholder) : placeholder} />;
}) as unknown as typeof RNTextInput;
