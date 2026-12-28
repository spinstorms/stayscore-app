import { requireOptionalNativeModule } from 'expo';
import { Platform, type ImageSourcePropType } from 'react-native';
import { atLeastVersion } from './nativeVersion';

/** The icons people can swap between in Settings (1.7.0+): scripts/make-app-icons.py, plugins/withAppIcons.js.
 *  Free: the key ones. The planes and destinations (plus) are free too until live flight tracking is
 *  sold, then they come with it (lib/flightPlusRules.ts plusIcon). `from` = the first store version that has the icon
 *  built in: older ones never offer it. */
export type AppIconId = 'classic' | 'midnight' | 'passport' | 'coralplane' | 'original' | 'black' | 'night' | 'runway' | 'sunset' | 'morning' | 'bluesky' | 'sunsetflight' | 'nightflight' | 'dayflight' | 'fuji' | 'maldives' | 'bali' | 'bangkok' | 'borabora' | 'iceland' | 'london' | 'newyork';
export const APP_ICONS: { id: AppIconId; name: string; plus?: boolean; from?: [number, number, number]; /** not offered from this version on, but still built in for whoever has it */ until?: [number, number, number]; picture: ImageSourcePropType }[] = [
  // the store icon: the key and a small plane from 1.7.4 (Oliver 26 Dec 2026), dark by itself in an iPhone's dark mode
  atLeastVersion(1, 7, 4)
    ? { id: 'classic', name: 'StayOdds', picture: require('../assets/app-icons/small/main.png') }
    : { id: 'classic', name: 'Classic', picture: require('../assets/app-icons/small/classic.png') },
  { id: 'midnight', name: 'Midnight', from: [1, 7, 4], picture: require('../assets/app-icons/small/midnight.png') },
  // navy and gold, from the passport's cover (Oliver, 28 Dec 2026)
  { id: 'passport', name: 'Passport', from: [1, 7, 12], picture: require('../assets/app-icons/small/passport.png') },
  { id: 'coralplane', name: 'Coral plane', from: [1, 7, 4], picture: require('../assets/app-icons/small/coralplane.png') },
  { id: 'original', name: 'Original', from: [1, 7, 4], picture: require('../assets/app-icons/small/original.png') },
  { id: 'sunset', name: 'Sunset', from: [1, 7, 4], picture: require('../assets/app-icons/small/sunset.png') },
  { id: 'morning', name: 'Morning', from: [1, 7, 4], picture: require('../assets/app-icons/small/morning.png') },
  { id: 'bluesky', name: 'Blue sky', from: [1, 7, 4], picture: require('../assets/app-icons/small/bluesky.png') },
  { id: 'black', name: 'Black', until: [1, 7, 4], picture: require('../assets/app-icons/small/black.png') },
  { id: 'night', name: 'Night', until: [1, 7, 4], picture: require('../assets/app-icons/small/night.png') },
  { id: 'runway', name: 'Flight', until: [1, 7, 4], picture: require('../assets/app-icons/small/runway.png') },
  // a plane and no key (Oliver 25 Dec 2026), sunset first
  { id: 'sunsetflight', name: 'Sunset flight', plus: true, from: [1, 7, 3], picture: require('../assets/app-icons/small/sunsetflight.png') },
  { id: 'nightflight', name: 'Night flight', plus: true, from: [1, 7, 3], picture: require('../assets/app-icons/small/nightflight.png') },
  { id: 'dayflight', name: 'Day flight', plus: true, from: [1, 7, 3], picture: require('../assets/app-icons/small/dayflight.png') },
  { id: 'fuji', name: 'Mount Fuji', plus: true, /* pink dawn from 1.7.5; before that the white sky is what is built in */ picture: atLeastVersion(1, 7, 5) ? require('../assets/app-icons/small/fuji.png') : require('../assets/app-icons/small/fuji-white.png') },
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
export const iconsHere = (chosen?: AppIconId | null) => APP_ICONS.filter((x) => (!x.from || atLeastVersion(...x.from)) && (!x.until || x.id === chosen || !atLeastVersion(...x.until)));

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
