import { requireOptionalNativeModule } from 'expo';
import { Platform, type ImageSourcePropType } from 'react-native';

/** The icons people can swap between in Settings (1.7.0+): scripts/make-app-icons.py, plugins/withAppIcons.js.
 *  The first four are free; the destinations (plus) come with the paid version, and stay hidden until that is on sale. */
export type AppIconId = 'classic' | 'black' | 'night' | 'runway' | 'fuji' | 'maldives' | 'bali' | 'bangkok' | 'borabora' | 'iceland' | 'london' | 'newyork';
export const APP_ICONS: { id: AppIconId; name: string; plus?: boolean; picture: ImageSourcePropType }[] = [
  { id: 'classic', name: 'Classic', picture: require('../assets/app-icons/small/classic.png') },
  { id: 'black', name: 'Black', picture: require('../assets/app-icons/small/black.png') },
  { id: 'night', name: 'Night', picture: require('../assets/app-icons/small/night.png') },
  { id: 'runway', name: 'Flight', picture: require('../assets/app-icons/small/runway.png') },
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
