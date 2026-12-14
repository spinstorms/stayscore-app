import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { speak, speechAvailable, stopSpeaking, voiceFor } from '../lib/speech';
import { Text } from '../lib/TText';

/**
 * A round speaker button that reads `text` aloud in `lang` with the phone's own voice. Hidden on builds without
 * expo-speech (before 1.3.6) and when the phone has no voice for the language. Tap again to stop.
 */
export function SpeakButton({
  text,
  lang,
  country,
  size = 44,
  color = '#FFFFFF',
  background = '#E5532E',
  label,
  labelColor,
  style,
}: {
  text: string;
  lang: string | null | undefined;
  country?: string | null;
  size?: number;
  color?: string;
  background?: string;
  /** shown beside the icon (a pill instead of a circle) */
  label?: string;
  labelColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [voice, setVoice] = useState<{ language: string; voice?: string } | null>(null);
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    if (!speechAvailable()) return;
    let on = true;
    voiceFor(lang, country)
      .then((v) => on && setVoice(v))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [lang, country]);
  // stop talking when the screen closes
  useEffect(() => () => stopSpeaking(), []);
  if (!voice || !text.trim()) return null;

  const go = () => {
    lightImpact();
    if (talking) {
      stopSpeaking();
      setTalking(false);
      return;
    }
    setTalking(true);
    speak(text, voice, () => setTalking(false));
  };
  const icon = talking ? 'stop' : 'volume-high';
  return (
    <Pressable
      onPress={go}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={talking ? t('Stop reading aloud') : t('Read it aloud')}
      style={[
        label
          ? { flexDirection: 'row', alignItems: 'center', gap: 8, height: size, paddingHorizontal: Math.round(size * 0.42), borderRadius: size / 2, backgroundColor: background }
          : { width: size, height: size, borderRadius: size / 2, backgroundColor: background, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={color} />
      {label ? (
        <View>
          <Text style={{ color: labelColor ?? color, fontSize: Math.round(size * 0.36), fontWeight: '800' }}>{talking ? t('Stop') : label}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
