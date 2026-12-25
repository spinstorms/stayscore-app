import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { APP_ICONS, changeIcon, currentIcon, type AppIconId } from '../lib/appIcon';
import { useFlightPlus } from '../lib/flightPlus';
import { plusIcon } from '../lib/flightPlusRules';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { PlusOffer } from './flights/FlightPlusCard';
import { ORANGE, useSettingsPalette } from './SettingsList';

/** The app's icon: tap one and it changes on the Home Screen (Oliver 25 Dec, as in PostRelay) */
export function AppIconPicker() {
  const c = useSettingsPalette();
  const [chosen, setChosen] = useState<AppIconId | null>(null);
  const plus = useFlightPlus();
  const paid = plusIcon(plus);
  const [offer, setOffer] = useState(false);
  // someone who already uses one of the paid icons always sees it
  const shown = APP_ICONS.filter((x) => !x.plus || paid !== 'hidden' || x.id === chosen);
  useEffect(() => { void currentIcon().then(setChosen); }, []);
  const pick = async (id: AppIconId) => {
    if (id === chosen) return;
    lightImpact();
    if (paid === 'locked' && APP_ICONS.find((x) => x.id === id)?.plus) {
      setOffer(true);
      return;
    }
    const before = chosen;
    setChosen(id);
    if (!(await changeIcon(id))) {
      setChosen(before);
      Alert.alert(t('The icon didn\'t change. Please try again.'));
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, paddingVertical: 8 }}>
        {shown.map((x) => {
          const on = x.id === chosen;
          const locked = !!x.plus && paid === 'locked' && !on;
          return (
            <Pressable key={x.id} onPress={() => void pick(x.id)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: false }} accessibilityHint={locked ? t('Comes with live flight tracking') : undefined} accessibilityLabel={t(x.name)} style={({ pressed }) => ({ width: '33.33%', alignItems: 'center', gap: 7, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ padding: 4, borderRadius: Platform.OS === 'ios' ? 24 : 48, borderWidth: 3, borderColor: on ? ORANGE : 'transparent' }}>
                <Image source={x.picture as number} style={{ width: 76, height: 76, borderRadius: Platform.OS === 'ios' ? 17 : 38 }} contentFit="cover" accessible={false} />
                {locked ? (
                  <View style={{ position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#141A2E', borderWidth: 2, borderColor: '#FFFFFF' }}>
                    <Ionicons name="lock-closed" size={13} color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
              <Text style={{ color: on ? c.label : c.secondary, fontSize: 15, fontWeight: on ? '800' : '600', textAlign: 'center', paddingHorizontal: 2 }}>{t(x.name)}</Text>
            </Pressable>
          );
        })}
      </View>
      {offer && paid === 'locked' ? (
        <PlusOffer
          p={{ INK: c.label, SUB: c.secondary, TILE: c.cell, LINE: c.tertiary }}
          products={plus.products}
          title={t('Destination icons')}
          body={t('They come with live flight tracking: delays, gate changes and the bag belt by themselves, on your phone, widgets and watch.')}
        />
      ) : null}
      {Platform.OS === 'android' ? <Text style={{ color: c.secondary, fontSize: 14.5, lineHeight: 20, paddingHorizontal: 6, paddingBottom: 6 }}>{t('The new icon shows when you leave the app. You may need to put it back on your Home Screen.')}</Text> : null}
    </View>
  );
}
