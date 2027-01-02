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

const MIDDLE_EAST = new Set(['AE', 'BH', 'IL', 'IQ', 'IR', 'JO', 'KW', 'LB', 'OM', 'PS', 'QA', 'SA', 'SY', 'YE']);
const CARIBBEAN = new Set(['AG', 'AI', 'AN', 'AW', 'BB', 'BL', 'BM', 'BQ', 'BS', 'CU', 'CW', 'DM', 'DO', 'GD', 'GP', 'HT', 'JM', 'KN', 'KY', 'LC', 'MF', 'MQ', 'MS', 'PR', 'SX', 'TC', 'TT', 'VC', 'VG', 'VI']);
const PARTS: [RegExp, string][] = [[/^Europe\//, 'region_europe'], [/^Africa\//, 'region_africa'], [/^America\//, 'region_americas'], [/^(Pacific|Australia)\//, 'region_pacific'], [/^Indian\//, 'region_indian_ocean'], [/^Asia\//, 'region_asia'], [/^Atlantic\//, 'region_europe']];

/**
 * The photo built into the widgets for an airport: its own country's ('united_kingdom'), else the general one for its part of the
 * world ('region_europe'), never a neighbour's (N354: Helsinki could show Stockholm).
 */
export function airportPhotoKey(code?: string | null): string | undefined {
  const { airportCountry, airportTimeZone } = require('./airports') as typeof import('./airports');
  const iso = airportCountry(code), zone = airportTimeZone(code);
  if (iso && BUNDLED[iso]) return BUNDLED[iso].replace(/-/g, '_');
  if (iso && MIDDLE_EAST.has(iso)) return 'region_middle_east';
  if (iso && CARIBBEAN.has(iso)) return 'caribbean';
  return zone ? PARTS.find(([r]) => r.test(zone))?.[1] : undefined;
}

export function countryPhoto(iso: string): number | { uri: string } {
  const k = BUNDLED[iso];
  return k && REGIONAL_PHOTO_ASSETS[k] ? REGIONAL_PHOTO_ASSETS[k] : builtIn(iso) ?? countryPhotoOnline(iso);
}

/** the city itself, where the country's photo shows another one: Big Ben is not in Edinburgh, a Phi Phi beach not in Bangkok */
// prettier-ignore
const CITIES: Record<string, Credit & { file: string }> = {
  BER: { file: 'berlin', author: "Gerbin Ley Pic", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Facade_of_the_Berlin_Cathedral.jpg" },
  FRA: { file: 'frankfurt', author: "Dr. Thomas Liptak", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Frankfurt_am_Main,_Skyline_mit_Fl%C3%B6%C3%9Ferbr%C3%BCcke_3.jpg" },
  KIX: { file: 'osaka', author: "Luka Peternel", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Osaka-Castle-cherry-blossom-2018-Luka-Peternel.jpg" },
  ITM: { file: 'osaka', author: "Luka Peternel", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Osaka-Castle-cherry-blossom-2018-Luka-Peternel.jpg" },
  BHX: { file: 'birmingham', author: "Alex Liivet from Chester, United Kingdom", licence: 'CC0', page: "https://commons.wikimedia.org/wiki/File:Birmingham_(35635950696).jpg" },
  DEL: { file: 'delhi', author: "Himeshrahi", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Humayun%27s_Tomb_Monument.jpg" },
  MXP: { file: 'milan', author: "kuhnmi", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Piazza_del_Duomo_-_kuhnmi.jpg" },
  LIN: { file: 'milan', author: "kuhnmi", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Piazza_del_Duomo_-_kuhnmi.jpg" },
  MRS: { file: 'marseille', author: "Marianne Casamance", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Marseille_vieux_port_et_ND_de_la_Garde.jpg" },
  NAP: { file: 'naples', author: "Bernard Gagnon", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Castel_dell%27Ovo_(Naples)_01.jpg" },
  DUB: { file: 'dublin', author: "Sean MacEntee from Monaghan, Ireland", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Dublin_(14353065274).jpg" },
  PMI: { file: 'palma', author: "Adam Jones from Kelowna, BC, Canada", licence: 'CC BY-SA 2.0', page: "https://commons.wikimedia.org/wiki/File:Cathedral_-_Palma_de_Mallorca_-_Mallorca_-_Spain_-_04_(14305029617).jpg" },
  ATH: { file: 'athens', author: "Wolfgang Moroder", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Acropolis_from_Filopappou_Hill.jpg" },
  AYT: { file: 'antalya', author: "Mike like0708", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Antalya_bay_west.jpg" },
  LIS: { file: 'lisbon', author: "Ingo Mehling", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Lissabon_-_Santa_Luzia_-_Alfama_-_3.jpg" },
  PEK: { file: 'beijing', author: "Windmemories", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:2017-05-07_The_Forbidden_City.jpg" },
  PKX: { file: 'beijing', author: "Windmemories", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:2017-05-07_The_Forbidden_City.jpg" },
  BLR: { file: 'bengaluru', author: "Bikashrd", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Bangalore_Palace_,_Main_Entrance.jpg" },
  AKL: { file: 'auckland', author: "DXR", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Auckland_Skyline_as_seen_from_Devonport_20100128_3.jpg" },
  GRU: { file: 'sao-paulo', author: "Wilfredo Rodríguez (Wilfredor)", licence: 'CC0', page: "https://commons.wikimedia.org/wiki/File:Oct%C3%A1vio_Frias_de_Oliveira_Bridge,_2014.jpg" },
  CGH: { file: 'sao-paulo', author: "Wilfredo Rodríguez (Wilfredor)", licence: 'CC0', page: "https://commons.wikimedia.org/wiki/File:Oct%C3%A1vio_Frias_de_Oliveira_Bridge,_2014.jpg" },
  SFO: { file: 'san-francisco', author: "Christoph Strässler", licence: 'CC BY-SA 2.0', page: "https://commons.wikimedia.org/wiki/File:Golden_Gate_Bridge_seen_from_Battery_Spencer.jpg" },
  IAD: { file: 'washington', author: "Ralf Roletschek", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:12-07-13-washington-by-RalfR-10.jpg" },
  DCA: { file: 'washington', author: "Ralf Roletschek", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:12-07-13-washington-by-RalfR-10.jpg" },
  YVR: { file: 'vancouver', author: "La Citta Vita", licence: 'CC BY-SA 2.0', page: "https://commons.wikimedia.org/wiki/File:Beautiful_view_of_Vancouver_%26_Granville_Island_(7802578282).jpg" },
  SGN: { file: 'ho-chi-minh-city', author: "Steffen Schmitz", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Ho_Chi_Minh_City,_City_Hall,_2020-01_CN-03.jpg" },
  HAN: { file: 'hanoi', author: "xiquinhosilva", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:04489-Hanoi_(32954159775).jpg" },
  RAK: { file: 'marrakesh', author: "Pedro from Maia (Porto), Portugal", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Go_with_the_crowds_(49906687931).jpg" },
  RUH: { file: 'riyadh', author: "Ahmed", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:KAFD_20230411_114853.jpg" },
  CUN: { file: 'cancun', author: "alyssa BLACK. from toronto, canada", licence: 'CC BY-SA 2.0', page: "https://commons.wikimedia.org/wiki/File:Skyline_cancun_mexico._(24209557802).jpg" },
  WAW: { file: 'warsaw', author: "1312anna97", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Marcowe_Stare_Miasto.jpg" },
  MCO: { file: 'orlando', author: "Benoît Prieur", licence: 'CC0', page: "https://commons.wikimedia.org/wiki/File:High-rises_in_Orlando_from_Lake_Eola_Park_(May_2023)_-_2.jpg" },
  VCE: { file: 'venice', author: "Saffron Blaze", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Rialto_Gondoliers.jpg" },
  AGP: { file: 'malaga', author: "Kiban", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Da_Gibralfaro_(cropped)2.jpg" },
  BNE: { file: 'brisbane', author: "Chris Olszewski", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Brisbane_CBD_and_Brisbane_River_views_from_Bowen_Terrace_01.jpg" },
  FAO: { file: 'faro', author: "Bextrel", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Marina-de-Faro.jpg" },
  YUL: { file: 'montreal', author: "Jiaqian AirplaneFan", licence: 'CC BY 3.0', page: "https://commons.wikimedia.org/wiki/File:Montreal_downtown_-_panoramio.jpg" },
  ORD: { file: 'chicago', author: "xiquinhosilva, edited by Georgfotoart", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Chicago_Skyline_in_April_2024_b.jpg" },
  MDW: { file: 'chicago', author: "xiquinhosilva, edited by Georgfotoart", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Chicago_Skyline_in_April_2024_b.jpg" },
  VIE: { file: 'vienna', author: "Thomas Wolf, www.foto-tw.de", licence: 'CC BY-SA 3.0 de', page: "https://commons.wikimedia.org/wiki/File:Schloss_Sch%C3%B6nbrunn_Wien_2014_(Zuschnitt_2).jpg" },
  BRU: { file: 'brussels', author: "Francisco Anzola", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Grote_Markt_(9379072012).jpg" },
  AUH: { file: 'abu-dhabi', author: "Wadiia", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Abu_dhabi_skylines_2014.jpg" },
  LGK: { file: 'langkawi', author: "Marufish from Alor Setar, Malaysia", licence: 'CC BY-SA 2.0', page: "https://commons.wikimedia.org/wiki/File:DSC_4313_(2867827324).jpg" },
  PEN: { file: 'penang', author: "HundenvonPenang", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Panorama_of_George_Town_from_the_air,_Dec_2023.jpg" },
  USM: { file: 'koh-samui', author: "Roma Neus", licence: 'CC BY 3.0', page: "https://commons.wikimedia.org/wiki/File:Chaweng-Noi_Samui_2013_may_-_panoramio_(12).jpg" },
  LAS: { file: 'las-vegas', author: "chensiyuan", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Bellagio_caesar%27s_palace_2010.JPG" },
  BOS: { file: 'boston', author: "Nkon21", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Skyline_of_Downtown_Boston_20240702.jpg" },
  YYZ: { file: 'toronto', author: "Dillan Payne", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:Toronto_Skyline_from_Snake_Island,_September_11_2026_(01).jpg" },
  MEX: { file: 'mexico-city', author: "Xavier Quetzalcoatl Contreras Castillo", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Bellas_Artes_01.jpg" },
  AMS: { file: 'amsterdam', author: "Alf van Beem", licence: 'Public domain', page: "https://commons.wikimedia.org/wiki/File:Brug_127_in_de_Lijnbaansgracht_over_de_Egelantiersgracht_foto_4.jpg" },
  MNL: { file: 'manila', author: "Ernest Malsin", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Rizal_Monument_(Manila,_2024).jpg" },
  JED: { file: 'jeddah', author: "Francisco Anzola", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Old_Jeddah_(Al_Balad)_architecture_3_Feb_2022.jpg" },
  PER: { file: 'perth', author: "Balou46", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:AU-perth-pano.jpg" },
  MEL: { file: 'melbourne', author: "-wuppertaler", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:AUS_Melbourne,_Central_Business_District,_Flinders_Street_Station_005.jpg" },
  NCE: { file: 'nice', author: "1001beach", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Baie_des_Anges_and_Promenade_des_Anglais,_Nice.jpg" },
  MAN: { file: 'manchester', author: "Julius (User:Juliux)", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Manchester_town_hall.jpg" },
  GLA: { file: 'glasgow', author: "W. Bulach", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:00_104_0403_Glasgow_-_Rathaus.jpg" },
  FCO: { file: 'rome', author: "Rabax63", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:PonteSantAngeloRom.jpg" },
  CIA: { file: 'rome', author: "Rabax63", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:PonteSantAngeloRom.jpg" },
  BCN: { file: 'barcelona', author: "Felix König", licence: 'CC BY 3.0', page: "https://commons.wikimedia.org/wiki/File:Palau_Nacional_Barcelona_Pano_2013.jpg" },
  MAD: { file: 'madrid', author: "Carlos Delgado", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Palacio_de_Comunicaciones_-_47.jpg" },
  IST: { file: 'istanbul', author: "SegLig", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Istanbul_skyline_03.jpg" },
  SAW: { file: 'istanbul', author: "SegLig", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Istanbul_skyline_03.jpg" },
  HND: { file: 'tokyo', author: "Morio", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Skyscrapers_of_Shinjuku_2009_January.jpg" },
  NRT: { file: 'tokyo', author: "Morio", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Skyscrapers_of_Shinjuku_2009_January.jpg" },
  LAX: { file: 'los-angeles', author: "Nserrano", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:LA_Skyline_Mountains2.jpg" },
  MIA: { file: 'miami', author: "Mike McBey", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Miami_(49471683943).jpg" },
  MUC: { file: 'munich', author: "Diliff", licence: 'CC BY 2.5', page: "https://commons.wikimedia.org/wiki/File:Frauenkirche_Munich_-_View_from_Peterskirche_Tower2.jpg" },
  LYS: { file: 'lyon', author: "Herbert Frank from Wien (Vienna), AT", licence: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Lyon,_an_der_Sa%C3%B4ne,_Cath%C3%A9drale_Saint-Jean-Baptiste_(12.),_hinten_Notre-Dame_de_Fourvi%C3%A8re_(19.)_(41976210304).jpg' },
  HAM: { file: 'hamburg', author: "Dietmar Rabich", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Hamburg,_Schwedische_Gustaf-Adolfs-Kirche_(und_Elbphilharmonie)_--_2016_--_3171.jpg' },
  GVA: { file: 'geneva', author: "Terragio67", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Arc-en-ciel_sur_le_jet_d%27eau_de_Gen%C3%A8ve_-_GT_2025.jpg' },
  TLV: { file: 'tel-aviv', author: "israeltourism from Israel", licence: 'CC BY-SA 2.0', page: 'https://commons.wikimedia.org/wiki/File:Tel_Aviv_Promenade_panoramics.jpg' },
  BKK: { file: 'bangkok', author: "กสิณธร ราชโอรส", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:(2023)_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%AD%E0%B8%A3%E0%B8%B8%E0%B8%93%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%A7%E0%B8%B4%E0%B8%AB%E0%B8%B2%E0%B8%A3_%E0%B9%80%E0%B8%82%E0%B8%95%E0%B8%9A%E0%B8%B2%E0%B8%87%E0%B8%81%E0%B8%AD%E0%B8%81%E0%B9%83%E0%B8%AB%E0%B8%8D%E0%B9%88_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_(14).jpg' },
  DMK: { file: 'bangkok', author: "กสิณธร ราชโอรส", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:(2023)_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%AD%E0%B8%A3%E0%B8%B8%E0%B8%93%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%A7%E0%B8%B4%E0%B8%AB%E0%B8%B2%E0%B8%A3_%E0%B9%80%E0%B8%82%E0%B8%95%E0%B8%9A%E0%B8%B2%E0%B8%87%E0%B8%81%E0%B8%AD%E0%B8%81%E0%B9%83%E0%B8%AB%E0%B8%8D%E0%B9%88_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_(14).jpg' },
  EDI: { file: 'edinburgh', author: "Saffron Blaze", licence: 'CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:Edinburgh_Castle_Rock.jpg' },
};
export function cityPhoto(code?: string | null): { uri: string } | null {
  const c = CITIES[(code || '').toUpperCase()];
  return c ? { uri: `https://stayodds.com/assets/places/${c.file}.webp` } : null;
}
export function cityPhotoCredit(code?: string | null): { text: string; page?: string } | null {
  const c = CITIES[(code || '').toUpperCase()];
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}

/** who took it and the licence, with the page it came from */
export function countryPhotoCredit(iso: string): { text: string; page?: string } | null {
  const k = BUNDLED[iso];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const c = k ? (require('./regionalPhotoCredits.json') as Record<string, Credit>)[k] : CREDITS[iso];
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}
