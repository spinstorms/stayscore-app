import { requireOptionalNativeModule } from 'expo';
import { Platform, type ImageSourcePropType } from 'react-native';
import { atLeastVersion } from './nativeVersion';

/** The icons people can swap between in Settings (1.7.0+): scripts/make-app-icons.py, plugins/withAppIcons.js.
 *  Free: the first four and the three flight icons. The destinations (plus) are free too until live flight tracking is
 *  sold, then they come with it (lib/flightPlusRules.ts plusIcon). `from` = the first store version that has the icon
 *  built in: older ones never offer it. */
export type AppIconId = 'classic' | 'black' | 'night' | 'runway' | 'sunsetflight' | 'nightflight' | 'dayflight' | 'fuji' | 'maldives' | 'bali' | 'bangkok' | 'borabora' | 'iceland' | 'london' | 'newyork';
export const APP_ICONS: { id: AppIconId; name: string; plus?: boolean; from?: [number, number, number]; picture: ImageSourcePropType }[] = [
  { id: 'classic', name: 'Classic', picture: require('../assets/app-icons/small/classic.png') },
  { id: 'black', name: 'Black', picture: require('../assets/app-icons/small/black.png') },
  { id: 'night', name: 'Night', picture: require('../assets/app-icons/small/night.png') },
  { id: 'runway', name: 'Flight', picture: require('../assets/app-icons/small/runway.png') },
  // a plane and no key (Oliver 25 Dec 2026), sunset first
  { id: 'sunsetflight', name: 'Sunset flight', from: [1, 7, 3], picture: require('../assets/app-icons/small/sunsetflight.png') },
  { id: 'nightflight', name: 'Night flight', from: [1, 7, 3], picture: require('../assets/app-icons/small/nightflight.png') },
  { id: 'dayflight', name: 'Day flight', from: [1, 7, 3], picture: require('../assets/app-icons/small/dayflight.png') },
  { id: 'fuji', name: 'Mount Fuji', plus: true, picture: require('../assets/app-icons/small/fuji.png') },
  { id: 'maldives', name: 'Maldives', plus: true, picture: require('../assets/app-icons/small/maldives.png') },
  { id: 'bali', name: 'Bali', plus: true, picture: require('../assets/app-icons/small/bali.png') },
  { id: 'bangkok', name: 'Bangkok', plus: true, picture: require('../assets/app-icons/small/bangkok.png') },
  { id: 'borabora', name: 'Bora Bora', plus: true, picture: require('../assets/app-icons/small/borabora.png') },
  { id: 'iceland', name: 'Iceland', plus: true, picture: require('../assets/app-icons/small/iceland.png') },
  { id: 'london', name: 'London', plus: true, picture: require('../assets/app-icons/small/london.png') },
  { id: 'newyork', name: 'New York', plus: true, picture: require('../assets/app-icons/small/newyork.png') },
];

const native = Platform.OS === 'web' ? null : requireOptionalNativeModule<{ get(): Promise<string>; set(id: string): Promise<boolean> }>('StayOddsAppIcon');

/** the icons this copy of the app really has */
export const iconsHere = () => APP_ICONS.filter((x) => !x.from || atLeastVersion(...x.from));

export const canChangeIcon = !!native;
export async function currentIcon(): Promise<AppIconId> {
  const id = await native?.get().catch(() => 'classic');
  return APP_ICONS.find((x) => x.id === id)?.id ?? 'classic';
}
export const changeIcon = async (id: AppIconId): Promise<boolean> => {
  if (await native?.set(id).catch(() => false)) return true;
  // iPhone reports a failure when something covers its own pop-up, though the icon did change: look at the icon itself
  return !!native && (await currentIcon()) === id;
};
