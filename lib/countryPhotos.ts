import { REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';

/**
 * A landmark for each country (Oliver 25 Dec: a country's picture must be a place everyone knows, never a random house):
 * the ones bundled in the app, else the website's (uncharted-itinerary-live/scripts/country_photos.py). Every one is a
 * free-licence photo, credited on the page it shows on.
 */
// prettier-ignore
const BUNDLED: Record<string, string> = {"US": "united-states", "IT": "italy", "FR": "france", "ES": "spain", "GB": "united-kingdom", "JP": "japan", "DE": "germany", "MX": "mexico", "TH": "thailand", "CN": "china", "CH": "switzerland", "ID": "indonesia", "GR": "greece", "AT": "austria", "PT": "portugal", "IN": "india", "AU": "australia", "ZA": "south-africa", "AE": "united-arab-emirates", "CA": "canada", "MV": "maldives", "MA": "morocco", "VN": "vietnam", "NZ": "new-zealand", "TR": "turkey", "CR": "costa-rica", "NL": "netherlands", "BR": "brazil", "MO": "macau", "IE": "ireland", "SA": "saudi-arabia", "MY": "malaysia", "CL": "chile", "EG": "egypt", "KR": "south-korea", "PE": "peru", "DO": "dominican-republic", "SG": "singapore", "BE": "belgium", "HR": "croatia", "AR": "argentina", "QA": "qatar", "CZ": "czech-republic", "LK": "sri-lanka", "PL": "poland", "TZ": "tanzania", "NO": "norway", "HK": "hong-kong", "KE": "kenya", "MU": "mauritius", "KH": "cambodia", "HU": "hungary", "PH": "philippines", "JM": "jamaica", "CO": "colombia", "SC": "seychelles", "RU": "russia", "SE": "sweden", "TW": "taiwan", "DK": "denmark", "PF": "french-polynesia", "IS": "iceland", "BT": "bhutan", "RW": "rwanda", "ME": "montenegro"};

export function countryPhoto(iso: string): number | { uri: string } {
  const k = BUNDLED[iso];
  return k && REGIONAL_PHOTO_ASSETS[k] ? REGIONAL_PHOTO_ASSETS[k] : { uri: `https://stayodds.com/assets/country-photos/${iso}.jpg` };
}

let web: Record<string, { author?: string; licence?: string; page?: string }> | null = null;
/** who took it and the licence, with the page it came from */
export async function countryPhotoCredit(iso: string): Promise<{ text: string; page?: string } | null> {
  const k = BUNDLED[iso];
  let c: { author?: string; licence?: string; page?: string } | undefined;
  if (k) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    c = (require('./regionalPhotoCredits.json') as Record<string, { author?: string; licence?: string; page?: string }>)[k];
  } else {
    try {
      web ??= await (await fetch('https://stayodds.com/data/country-photos.json')).json();
    } catch { /* shown next time */ }
    c = web?.[iso];
  }
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}
