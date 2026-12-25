import { Platform } from 'react-native';
import { atLeastVersion } from './nativeVersion';
import { REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';

/**
 * A landmark for each country (Oliver 25 Dec: a country's picture must be a place everyone knows, never a random house):
 * the ones bundled in the app, then from 1.7.0 the rest built into the app itself (plugins/withCountryPhotos.js), and on
 * older versions or the web the same photos from the website (uncharted-itinerary-live/scripts/country_photos.py).
 * Every one is a free-licence photo, credited on the page it shows on.
 */
// prettier-ignore
const BUNDLED: Record<string, string> = {"US": "united-states", "IT": "italy", "FR": "france", "ES": "spain", "GB": "united-kingdom", "JP": "japan", "DE": "germany", "MX": "mexico", "TH": "thailand", "CN": "china", "CH": "switzerland", "ID": "indonesia", "GR": "greece", "AT": "austria", "PT": "portugal", "IN": "india", "AU": "australia", "ZA": "south-africa", "AE": "united-arab-emirates", "CA": "canada", "MV": "maldives", "MA": "morocco", "VN": "vietnam", "NZ": "new-zealand", "TR": "turkey", "CR": "costa-rica", "NL": "netherlands", "BR": "brazil", "MO": "macau", "IE": "ireland", "SA": "saudi-arabia", "MY": "malaysia", "CL": "chile", "EG": "egypt", "KR": "south-korea", "PE": "peru", "DO": "dominican-republic", "SG": "singapore", "BE": "belgium", "HR": "croatia", "AR": "argentina", "QA": "qatar", "CZ": "czech-republic", "LK": "sri-lanka", "PL": "poland", "TZ": "tanzania", "NO": "norway", "HK": "hong-kong", "KE": "kenya", "MU": "mauritius", "KH": "cambodia", "HU": "hungary", "PH": "philippines", "JM": "jamaica", "CO": "colombia", "SC": "seychelles", "RU": "russia", "SE": "sweden", "TW": "taiwan", "DK": "denmark", "PF": "french-polynesia", "IS": "iceland", "BT": "bhutan", "RW": "rwanda", "ME": "montenegro"};

type Credit = { author?: string; licence?: string; page?: string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CREDITS = require('./countryPhotoCredits.json') as Record<string, Credit>;

export const countryPhotoOnline = (iso: string) => ({ uri: `https://stayodds.com/assets/country-photos/${iso}.jpg` });

/** the photo inside the store app (1.7.0+), or null */
function builtIn(iso: string): { uri: string } | null {
  if (Platform.OS === 'web' || !CREDITS[iso] || !atLeastVersion(1, 7, 0)) return null;
  const file = `country_${iso.toLowerCase()}.jpg`;
  if (Platform.OS === 'android') return { uri: `file:///android_asset/country-photos/${file}` };
  try {
    const { Paths } = require('expo-file-system') as typeof import('expo-file-system');
    return { uri: `${Paths.bundle.uri.replace(/\/?$/, '/')}${file}` };
  } catch {
    return null;
  }
}

export function countryPhoto(iso: string): number | { uri: string } {
  const k = BUNDLED[iso];
  return k && REGIONAL_PHOTO_ASSETS[k] ? REGIONAL_PHOTO_ASSETS[k] : builtIn(iso) ?? countryPhotoOnline(iso);
}

/** who took it and the licence, with the page it came from */
export function countryPhotoCredit(iso: string): { text: string; page?: string } | null {
  const k = BUNDLED[iso];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const c = k ? (require('./regionalPhotoCredits.json') as Record<string, Credit>)[k] : CREDITS[iso];
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}
