/**
 * Major airports by IATA code, for drawing flights on the trip map (e.g. LHR → KEF).
 * Coordinates are approximate airport centres. A code not listed simply isn't drawn.
 */
import { MORE_AIRPORTS as M } from './airportsMore';
import { WORLD_AIRPORTS, WORLD_TZ } from './airportsWorld';
import { ZONE_COUNTRY } from './zoneCountry';

/** Every airport in the world with an IATA code (Oliver 19 Dec 2026: "any airport code or any city in the world"),
 *  read from the bundled list the first time it's needed. A and M keep their own hand-written names. */
type WorldAp = { lat: number; lng: number; name: string; country: string; tz?: string };
let WORLD: Record<string, WorldAp> | null = null;
function world(): Record<string, WorldAp> {
  if (WORLD) return WORLD;
  const w: Record<string, WorldAp> = {};
  for (const line of WORLD_AIRPORTS.split('\n')) {
    const [c, la, ln, name, country, tz] = line.split('|');
    if (c) w[c] = { lat: Number(la), lng: Number(ln), name, country, tz: tz ? WORLD_TZ[Number(tz)] : undefined };
  }
  WORLD = w;
  return w;
}

const A: Record<string, [number, number, string]> = {
  // United Kingdom & Ireland
  LHR: [51.47, -0.4543, 'London Heathrow'],
  LGW: [51.1537, -0.1821, 'London Gatwick'],
  STN: [51.885, 0.235, 'London Stansted'],
  LTN: [51.8747, -0.3683, 'London Luton'],
  LCY: [51.5053, 0.0553, 'London City'],
  MAN: [53.3537, -2.275, 'Manchester'],
  BHX: [52.4539, -1.748, 'Birmingham'],
  EDI: [55.95, -3.3725, 'Edinburgh'],
  GLA: [55.8719, -4.4331, 'Glasgow'],
  BRS: [51.3827, -2.7191, 'Bristol'],
  NCL: [55.0375, -1.6917, 'Newcastle'],
  DUB: [53.4213, -6.2701, 'Dublin'],
  // Europe
  KEF: [63.985, -22.6056, 'Reykjavik Keflavik'],
  CDG: [49.0097, 2.5479, 'Paris Charles de Gaulle'],
  ORY: [48.7262, 2.3652, 'Paris Orly'],
  AMS: [52.3105, 4.7683, 'Amsterdam'],
  FRA: [50.0379, 8.5622, 'Frankfurt'],
  MUC: [48.3538, 11.7861, 'Munich'],
  ZRH: [47.4582, 8.5555, 'Zurich'],
  GVA: [46.2381, 6.109, 'Geneva'],
  VIE: [48.1103, 16.5697, 'Vienna'],
  CPH: [55.618, 12.656, 'Copenhagen'],
  OSL: [60.1976, 11.1004, 'Oslo'],
  ARN: [59.6498, 17.9238, 'Stockholm Arlanda'],
  HEL: [60.3172, 24.9633, 'Helsinki'],
  TOS: [69.6833, 18.9189, 'Tromsø'],
  BCN: [41.2974, 2.0833, 'Barcelona'],
  MAD: [40.4983, -3.5676, 'Madrid'],
  PMI: [39.5517, 2.7388, 'Palma de Mallorca'],
  IBZ: [38.8729, 1.3731, 'Ibiza'],
  AGP: [36.6749, -4.4991, 'Málaga'],
  LIS: [38.7742, -9.1342, 'Lisbon'],
  FAO: [37.0144, -7.9659, 'Faro'],
  FNC: [32.6979, -16.7745, 'Madeira'],
  FCO: [41.8003, 12.2389, 'Rome Fiumicino'],
  MXP: [45.6306, 8.7281, 'Milan Malpensa'],
  LIN: [45.4451, 9.2767, 'Milan Linate'],
  VCE: [45.5053, 12.3519, 'Venice'],
  NAP: [40.886, 14.2908, 'Naples'],
  FLR: [43.81, 11.2051, 'Florence'],
  PSA: [43.6839, 10.3927, 'Pisa'],
  CTA: [37.4668, 15.0664, 'Catania'],
  OLB: [40.8987, 9.5176, 'Olbia'],
  NCE: [43.6584, 7.2159, 'Nice'],
  ATH: [37.9364, 23.9445, 'Athens'],
  JTR: [36.3992, 25.4793, 'Santorini'],
  JMK: [37.4351, 25.3481, 'Mykonos'],
  HER: [35.3397, 25.1803, 'Heraklion'],
  IST: [41.2753, 28.7519, 'Istanbul'],
  DBV: [42.5614, 18.2682, 'Dubrovnik'],
  SPU: [43.5389, 16.298, 'Split'],
  MLA: [35.8575, 14.4775, 'Malta'],
  PRG: [50.1008, 14.26, 'Prague'],
  BUD: [47.4369, 19.2556, 'Budapest'],
  // Middle East & Africa
  DXB: [25.2532, 55.3657, 'Dubai'],
  AUH: [24.433, 54.6511, 'Abu Dhabi'],
  DOH: [25.2731, 51.6081, 'Doha'],
  MCT: [23.5933, 58.2844, 'Muscat'],
  BAH: [26.2708, 50.6336, 'Bahrain'],
  RUH: [24.9576, 46.6988, 'Riyadh'],
  JED: [21.6796, 39.1565, 'Jeddah'],
  AMM: [31.7226, 35.9932, 'Amman'],
  TLV: [32.0055, 34.8854, 'Tel Aviv'],
  CAI: [30.1219, 31.4056, 'Cairo'],
  RAK: [31.6069, -8.0363, 'Marrakech'],
  CMN: [33.3675, -7.5898, 'Casablanca'],
  CPT: [-33.9715, 18.6021, 'Cape Town'],
  JNB: [-26.1392, 28.246, 'Johannesburg'],
  NBO: [-1.3192, 36.9278, 'Nairobi'],
  ZNZ: [-6.222, 39.2249, 'Zanzibar'],
  SEZ: [-4.6743, 55.5218, 'Seychelles'],
  MRU: [-20.43, 57.6836, 'Mauritius'],
  MLE: [4.1918, 73.5291, 'Malé'],
  // Asia
  BKK: [13.69, 100.7501, 'Bangkok Suvarnabhumi'],
  DMK: [13.9126, 100.6067, 'Bangkok Don Mueang'],
  USM: [9.5478, 100.0623, 'Koh Samui'],
  HKT: [8.1132, 98.3169, 'Phuket'],
  // more of Thailand and next door (Oliver 14 Dec: a Koh Chang flight read "Bangkok to TDX" and landed at 05:30)
  TDX: [12.2746, 102.319, 'Trat'],
  CEI: [19.9523, 99.8829, 'Chiang Rai'],
  UTP: [12.6799, 101.005, 'Pattaya U-Tapao'],
  URT: [9.1326, 99.1356, 'Surat Thani'],
  NST: [8.5396, 99.9447, 'Nakhon Si Thammarat'],
  TST: [7.5087, 99.6166, 'Trang'],
  KKC: [16.4666, 102.7837, 'Khon Kaen'],
  UTH: [17.3864, 102.7883, 'Udon Thani'],
  UBP: [15.2513, 104.8702, 'Ubon Ratchathani'],
  LPQ: [19.8973, 102.1608, 'Luang Prabang'],
  PNH: [11.5466, 104.844, 'Phnom Penh'],
  KBV: [8.0991, 98.9862, 'Krabi'],
  CNX: [18.7668, 98.9626, 'Chiang Mai'],
  SIN: [1.3644, 103.9915, 'Singapore'],
  KUL: [2.7456, 101.7099, 'Kuala Lumpur'],
  LGK: [6.3297, 99.7287, 'Langkawi'],
  PEN: [5.2971, 100.2769, 'Penang'],
  DPS: [-8.7482, 115.1675, 'Bali Denpasar'],
  CGK: [-6.1256, 106.6559, 'Jakarta'],
  LOP: [-8.7573, 116.2767, 'Lombok'],
  LBJ: [-8.4866, 119.889, 'Labuan Bajo'],
  MNL: [14.5086, 121.0198, 'Manila'],
  CEB: [10.3075, 123.9794, 'Cebu'],
  SGN: [10.8188, 106.6519, 'Ho Chi Minh City'],
  HAN: [21.2212, 105.8072, 'Hanoi'],
  DAD: [16.0439, 108.1994, 'Da Nang'],
  PQC: [10.1698, 103.9931, 'Phu Quoc'],
  REP: [13.4107, 103.8128, 'Siem Reap'],
  HKG: [22.308, 113.9185, 'Hong Kong'],
  MFM: [22.1496, 113.5915, 'Macau'],
  TPE: [25.0797, 121.2342, 'Taipei'],
  PVG: [31.1443, 121.8083, 'Shanghai Pudong'],
  PEK: [40.0799, 116.6031, 'Beijing'],
  ICN: [37.4602, 126.4407, 'Seoul Incheon'],
  NRT: [35.772, 140.3929, 'Tokyo Narita'],
  HND: [35.5494, 139.7798, 'Tokyo Haneda'],
  KIX: [34.4347, 135.244, 'Osaka Kansai'],
  CTS: [42.7752, 141.6923, 'Sapporo'],
  OKA: [26.1958, 127.6459, 'Okinawa'],
  DEL: [28.5562, 77.1, 'Delhi'],
  BOM: [19.0896, 72.8656, 'Mumbai'],
  GOI: [15.3808, 73.8314, 'Goa'],
  JAI: [26.8242, 75.8122, 'Jaipur'],
  UDR: [24.6177, 73.8961, 'Udaipur'],
  CMB: [7.1808, 79.8841, 'Colombo'],
  KTM: [27.6966, 85.3591, 'Kathmandu'],
  PBH: [27.4032, 89.4246, 'Paro'],
  // Oceania
  SYD: [-33.9399, 151.1753, 'Sydney'],
  MEL: [-37.669, 144.841, 'Melbourne'],
  BNE: [-27.3842, 153.1175, 'Brisbane'],
  PER: [-31.9403, 115.9669, 'Perth'],
  AKL: [-37.0082, 174.785, 'Auckland'],
  ZQN: [-45.0211, 168.7392, 'Queenstown'],
  NAN: [-17.7554, 177.4431, 'Fiji Nadi'],
  PPT: [-17.5537, -149.6066, 'Tahiti'],
  BOB: [-16.4444, -151.7511, 'Bora Bora'],
  // Americas
  JFK: [40.6413, -73.7781, 'New York JFK'],
  EWR: [40.6895, -74.1745, 'Newark'],
  BOS: [42.3656, -71.0096, 'Boston'],
  IAD: [38.9531, -77.4565, 'Washington Dulles'],
  MIA: [25.7959, -80.287, 'Miami'],
  MCO: [28.4312, -81.3081, 'Orlando'],
  ATL: [33.6407, -84.4277, 'Atlanta'],
  ORD: [41.9742, -87.9073, 'Chicago'],
  DFW: [32.8998, -97.0403, 'Dallas'],
  DEN: [39.8561, -104.6737, 'Denver'],
  LAS: [36.084, -115.1537, 'Las Vegas'],
  LAX: [33.9416, -118.4085, 'Los Angeles'],
  SFO: [37.6213, -122.379, 'San Francisco'],
  SEA: [47.4502, -122.3088, 'Seattle'],
  HNL: [21.3245, -157.9251, 'Honolulu'],
  OGG: [20.8986, -156.4305, 'Maui'],
  YYZ: [43.6777, -79.6248, 'Toronto'],
  YVR: [49.1967, -123.1815, 'Vancouver'],
  YUL: [45.4706, -73.7408, 'Montreal'],
  MEX: [19.4361, -99.0719, 'Mexico City'],
  CUN: [21.0365, -86.877, 'Cancún'],
  SJD: [23.1518, -109.721, 'Los Cabos'],
  PVR: [20.68, -105.2544, 'Puerto Vallarta'],
  NAS: [25.039, -77.4662, 'Nassau'],
  MBJ: [18.5037, -77.9134, 'Montego Bay'],
  BGI: [13.0746, -59.4925, 'Barbados'],
  ANU: [17.1367, -61.7927, 'Antigua'],
  UVF: [13.7332, -60.9526, 'St Lucia'],
  SXM: [18.041, -63.1089, 'St Maarten'],
  PUJ: [18.5674, -68.3634, 'Punta Cana'],
  GRU: [-23.4356, -46.4731, 'São Paulo'],
  GIG: [-22.81, -43.2506, 'Rio de Janeiro'],
  EZE: [-34.8222, -58.5358, 'Buenos Aires'],
  SCL: [-33.393, -70.7858, 'Santiago'],
  LIM: [-12.0219, -77.1143, 'Lima'],
  CUZ: [-13.5357, -71.9388, 'Cusco'],
  BOG: [4.7016, -74.1469, 'Bogotá'],
  CTG: [10.4424, -75.513, 'Cartagena'],
  SJO: [9.9939, -84.2088, 'San José, Costa Rica'],
  LIR: [10.5933, -85.5444, 'Liberia, Costa Rica'],
};

export interface Airport {
  code: string;
  lat: number;
  lng: number;
  name: string;
}

/** every airport we know */
export const airportCodes = (): string[] => Object.keys(A);

/** the airports with a name written by hand, the busiest first: the ones to look for by name */
export const namedAirports = (): Airport[] =>
  [A, M].flatMap((list) => Object.entries(list).map(([code, [lat, lng, name]]) => ({ code, lat, lng, name })));

export function airportByCode(code?: string | null): Airport | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  const a = A[c];
  if (a) return { code: c, lat: a[0], lng: a[1], name: a[2] };
  const m = M[c];
  if (m) return { code: c, lat: m[0], lng: m[1], name: m[2] };
  const w = world()[c];
  if (w) return { code: c, lat: w.lat, lng: w.lng, name: w.name };
  const x = EXTRA[c];
  return x ? { code: c, lat: x.lat, lng: x.lng, name: x.name } : null;
}

/** Airports learned at run time (from the public flight-route lookup), beyond the bundled list. */
const EXTRA: Record<string, { lat: number; lng: number; name: string; tz?: string }> = {};
const COUNTRY_TZ: Record<string, string> = {
  GB: 'Europe/London', IE: 'Europe/Dublin', IS: 'Atlantic/Reykjavik', FR: 'Europe/Paris', DE: 'Europe/Berlin',
  IT: 'Europe/Rome', ES: 'Europe/Madrid', PT: 'Europe/Lisbon', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels',
  CH: 'Europe/Zurich', AT: 'Europe/Vienna', SE: 'Europe/Stockholm', NO: 'Europe/Oslo', DK: 'Europe/Copenhagen',
  FI: 'Europe/Helsinki', PL: 'Europe/Warsaw', CZ: 'Europe/Prague', HU: 'Europe/Budapest', GR: 'Europe/Athens',
  HR: 'Europe/Zagreb', TR: 'Europe/Istanbul', CY: 'Asia/Nicosia', MT: 'Europe/Malta', MA: 'Africa/Casablanca',
  EG: 'Africa/Cairo', ZA: 'Africa/Johannesburg', KE: 'Africa/Nairobi', TZ: 'Africa/Dar_es_Salaam', RW: 'Africa/Kigali',
  AE: 'Asia/Dubai', QA: 'Asia/Qatar', SA: 'Asia/Riyadh', OM: 'Asia/Muscat', BH: 'Asia/Bahrain', IL: 'Asia/Jerusalem',
  JO: 'Asia/Amman', IN: 'Asia/Kolkata', LK: 'Asia/Colombo', MV: 'Indian/Maldives', MU: 'Indian/Mauritius',
  SC: 'Indian/Mahe', TH: 'Asia/Bangkok', VN: 'Asia/Ho_Chi_Minh', KH: 'Asia/Phnom_Penh', SG: 'Asia/Singapore',
  MY: 'Asia/Kuala_Lumpur', PH: 'Asia/Manila', HK: 'Asia/Hong_Kong', MO: 'Asia/Macau', TW: 'Asia/Taipei',
  CN: 'Asia/Shanghai', JP: 'Asia/Tokyo', KR: 'Asia/Seoul', NZ: 'Pacific/Auckland', FJ: 'Pacific/Fiji',
  PF: 'Pacific/Tahiti', JM: 'America/Jamaica', BS: 'America/Nassau', BB: 'America/Barbados', CR: 'America/Costa_Rica',
  CO: 'America/Bogota', PE: 'America/Lima', AR: 'America/Argentina/Buenos_Aires', CL: 'America/Santiago',
};

/** Remember an airport we didn't bundle, with its time zone when the country has just one. */
export function registerAirport(code: string, lat: number, lng: number, name: string, countryIso?: string): void {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c) || A[c] || M[c] || world()[c]) return;
  EXTRA[c] = { lat, lng, name, tz: countryIso ? COUNTRY_TZ[countryIso.toUpperCase()] : undefined };
}

function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Smaller second airports of a city: they count as this much further away, so the main international airport comes
 * first when both are near (retest 12 Dec: Add flight offered Don Mueang, DMK, for Bangkok instead of Suvarnabhumi).
 */
const SECONDARY_KM: Record<string, number> = {
  DMK: 60, LGW: 40, STN: 50, LTN: 50, LCY: 30, ORY: 35, LIN: 40, SEN: 60, BGY: 50, CIA: 40, TSF: 40, WMI: 50, CRL: 50,
  TRF: 80, BMA: 50, RKV: 50, SAW: 50, SHA: 50, PKX: 40, GMP: 60, ITM: 40, LGA: 30, DCA: 40, BWI: 40, OAK: 30, SJC: 30,
  AEP: 30, DWC: 40, SHJ: 40, RTM: 40, TFN: 10, BHD: 10,
};

/** The closest listed airport to a point (e.g. a hotel), if one is within maxKm; a city's main airport goes first. */
export function nearestAirport(lat: number, lng: number, maxKm = 220): Airport | null {
  let best: Airport | null = null;
  let bestD = Infinity;
  for (const [code, [la, ln, name]] of [...Object.entries(A), ...Object.entries(M)] as [string, [number, number, string]][]) {
    const d = km(lat, lng, la, ln);
    if (d >= maxKm) continue;
    const rank = d + (SECONDARY_KM[code] ?? 0);
    if (rank < bestD) {
      bestD = rank;
      best = { code, lat: la, lng: ln, name };
    }
  }
  return best;
}

/** Finds airports written in free text: IATA codes we know ("LHR → KEF") or names ("Heathrow", "Keflavik"), in order. */
export function airportsInText(text?: string | null): Airport[] {
  if (!text) return [];
  const found: { at: number; a: Airport }[] = [];
  const re = /\b([A-Z]{3})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const a = M[m[1]] ? null : airportByCode(m[1]);
    if (a && !found.some((f) => f.a.code === a.code)) found.push({ at: m.index, a });
  }
  const low = text.toLowerCase();
  const words = (name: string) => name.toLowerCase().split(/[ ,]+/).filter((p) => p.length >= 6 && !['london', 'airport', 'international'].includes(p));
  const byName: { code: string; at: number; hit: string[] }[] = [];
  for (const [code, [, , name]] of Object.entries(A)) {
    const hit = words(name).filter((p) => low.includes(p));
    if (hit.length) byName.push({ code, at: Math.min(...hit.map((p) => low.indexOf(p))), hit });
  }
  // A city with two airports: "Bangkok Suvarnabhumi (BKK)" was read as Don Mueang, because the word Bangkok fits both
  // (31 Dec 2026). A word goes to the airport whose code is written, then to the one with more of its name there, then the first.
  const coded = new Set(found.map((f) => f.a.code));
  const codedWords = new Set(found.flatMap((f) => words(f.a.name)));
  for (const c of byName) {
    if (coded.has(c.code)) continue;
    const own = c.hit.filter((p) => !codedWords.has(p));
    if (!own.length) continue;
    if (byName.some((o, k) => o.code !== c.code && !coded.has(o.code) && c.hit.every((p) => o.hit.includes(p)) && (o.hit.length > c.hit.length || k < byName.indexOf(c)))) continue;
    const [la, ln, name] = A[c.code];
    found.push({ at: Math.min(...own.map((p) => low.indexOf(p))), a: { code: c.code, lat: la, lng: ln, name } });
  }
  return found.sort((x, y) => x.at - y.at).map((f) => f.a);
}

/** A sensible home airport from the phone's time zone (e.g. Europe/London → LHR), used only when a trip's flights don't say where home is.
 * (Not the language setting: many UK phones are set to US English.) */
export function homeAirportGuess(): Airport | null {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    zone = '';
  }
  const byZone: Record<string, string> = {
    'Europe/London': 'LHR', 'Europe/Dublin': 'DUB', 'Europe/Paris': 'CDG', 'Europe/Berlin': 'FRA', 'Europe/Amsterdam': 'AMS',
    'Europe/Madrid': 'MAD', 'Europe/Rome': 'FCO', 'Europe/Zurich': 'ZRH', 'Europe/Vienna': 'VIE', 'Europe/Lisbon': 'LIS',
    'Asia/Dubai': 'DXB', 'Asia/Singapore': 'SIN', 'Asia/Jakarta': 'CGK', 'Asia/Makassar': 'DPS', 'Asia/Bangkok': 'BKK',
    'Asia/Hong_Kong': 'HKG', 'Asia/Tokyo': 'HND', 'Australia/Sydney': 'SYD', 'Australia/Melbourne': 'MEL',
    'America/New_York': 'JFK', 'America/Chicago': 'ORD', 'America/Denver': 'DEN', 'America/Los_Angeles': 'LAX', 'America/Toronto': 'YYZ',
  };
  if (byZone[zone]) return airportByCode(byZone[zone]);
  // otherwise any listed airport in the same zone
  for (const code of Object.keys(TZ_LOOKUP())) if (TZ_LOOKUP()[code] === zone) return airportByCode(code);
  return null;
}

/** IANA time zone of each listed airport (for "lands 19:05 Singapore · 11:05 at home"). */
const TZ_LOOKUP = () => TZ;
const TZ: Record<string, string> = {
  LHR: 'Europe/London', LGW: 'Europe/London', STN: 'Europe/London', LTN: 'Europe/London', LCY: 'Europe/London', MAN: 'Europe/London',
  BHX: 'Europe/London', EDI: 'Europe/London', GLA: 'Europe/London', BRS: 'Europe/London', NCL: 'Europe/London', DUB: 'Europe/Dublin',
  KEF: 'Atlantic/Reykjavik', CDG: 'Europe/Paris', ORY: 'Europe/Paris', AMS: 'Europe/Amsterdam', FRA: 'Europe/Berlin', MUC: 'Europe/Berlin',
  ZRH: 'Europe/Zurich', GVA: 'Europe/Zurich', VIE: 'Europe/Vienna', CPH: 'Europe/Copenhagen', OSL: 'Europe/Oslo', ARN: 'Europe/Stockholm',
  HEL: 'Europe/Helsinki', TOS: 'Europe/Oslo', BCN: 'Europe/Madrid', MAD: 'Europe/Madrid', PMI: 'Europe/Madrid', IBZ: 'Europe/Madrid',
  AGP: 'Europe/Madrid', LIS: 'Europe/Lisbon', FAO: 'Europe/Lisbon', FNC: 'Atlantic/Madeira', FCO: 'Europe/Rome', MXP: 'Europe/Rome',
  LIN: 'Europe/Rome', VCE: 'Europe/Rome', NAP: 'Europe/Rome', FLR: 'Europe/Rome', PSA: 'Europe/Rome', CTA: 'Europe/Rome', OLB: 'Europe/Rome',
  NCE: 'Europe/Paris', ATH: 'Europe/Athens', JTR: 'Europe/Athens', JMK: 'Europe/Athens', HER: 'Europe/Athens', IST: 'Europe/Istanbul',
  DBV: 'Europe/Zagreb', SPU: 'Europe/Zagreb', MLA: 'Europe/Malta', PRG: 'Europe/Prague', BUD: 'Europe/Budapest', DXB: 'Asia/Dubai',
  AUH: 'Asia/Dubai', DOH: 'Asia/Qatar', MCT: 'Asia/Muscat', BAH: 'Asia/Bahrain', RUH: 'Asia/Riyadh', JED: 'Asia/Riyadh', AMM: 'Asia/Amman',
  TLV: 'Asia/Jerusalem', CAI: 'Africa/Cairo', RAK: 'Africa/Casablanca', CMN: 'Africa/Casablanca', CPT: 'Africa/Johannesburg',
  JNB: 'Africa/Johannesburg', NBO: 'Africa/Nairobi', ZNZ: 'Africa/Dar_es_Salaam', SEZ: 'Indian/Mahe', MRU: 'Indian/Mauritius',
  MLE: 'Indian/Maldives', BKK: 'Asia/Bangkok', DMK: 'Asia/Bangkok', USM: 'Asia/Bangkok', HKT: 'Asia/Bangkok', KBV: 'Asia/Bangkok',
  CNX: 'Asia/Bangkok', TDX: 'Asia/Bangkok', CEI: 'Asia/Bangkok', UTP: 'Asia/Bangkok', URT: 'Asia/Bangkok', NST: 'Asia/Bangkok', TST: 'Asia/Bangkok', KKC: 'Asia/Bangkok', UTH: 'Asia/Bangkok', UBP: 'Asia/Bangkok', LPQ: 'Asia/Vientiane', PNH: 'Asia/Phnom_Penh',
  SIN: 'Asia/Singapore', KUL: 'Asia/Kuala_Lumpur', LGK: 'Asia/Kuala_Lumpur', PEN: 'Asia/Kuala_Lumpur',
  DPS: 'Asia/Makassar', CGK: 'Asia/Jakarta', LOP: 'Asia/Makassar', LBJ: 'Asia/Makassar', MNL: 'Asia/Manila', CEB: 'Asia/Manila', SGN: 'Asia/Ho_Chi_Minh',
  HAN: 'Asia/Ho_Chi_Minh', DAD: 'Asia/Ho_Chi_Minh', PQC: 'Asia/Ho_Chi_Minh', REP: 'Asia/Phnom_Penh', HKG: 'Asia/Hong_Kong',
  MFM: 'Asia/Macau', TPE: 'Asia/Taipei', PVG: 'Asia/Shanghai', PEK: 'Asia/Shanghai', ICN: 'Asia/Seoul', NRT: 'Asia/Tokyo', HND: 'Asia/Tokyo',
  KIX: 'Asia/Tokyo', CTS: 'Asia/Tokyo', OKA: 'Asia/Tokyo', DEL: 'Asia/Kolkata', BOM: 'Asia/Kolkata', GOI: 'Asia/Kolkata', JAI: 'Asia/Kolkata',
  UDR: 'Asia/Kolkata', CMB: 'Asia/Colombo', KTM: 'Asia/Kathmandu', PBH: 'Asia/Thimphu', SYD: 'Australia/Sydney', MEL: 'Australia/Melbourne',
  BNE: 'Australia/Brisbane', PER: 'Australia/Perth', AKL: 'Pacific/Auckland', ZQN: 'Pacific/Auckland', NAN: 'Pacific/Fiji',
  PPT: 'Pacific/Tahiti', BOB: 'Pacific/Tahiti', JFK: 'America/New_York', EWR: 'America/New_York', BOS: 'America/New_York',
  IAD: 'America/New_York', MIA: 'America/New_York', MCO: 'America/New_York', ATL: 'America/New_York', ORD: 'America/Chicago',
  DFW: 'America/Chicago', DEN: 'America/Denver', LAS: 'America/Los_Angeles', LAX: 'America/Los_Angeles', SFO: 'America/Los_Angeles',
  SEA: 'America/Los_Angeles', HNL: 'Pacific/Honolulu', OGG: 'Pacific/Honolulu', YYZ: 'America/Toronto', YVR: 'America/Vancouver',
  YUL: 'America/Toronto', MEX: 'America/Mexico_City', CUN: 'America/Cancun', SJD: 'America/Mazatlan', PVR: 'America/Mexico_City',
  NAS: 'America/Nassau', MBJ: 'America/Jamaica', BGI: 'America/Barbados', ANU: 'America/Antigua', UVF: 'America/St_Lucia',
  SXM: 'America/Lower_Princes', PUJ: 'America/Santo_Domingo', GRU: 'America/Sao_Paulo', GIG: 'America/Sao_Paulo',
  EZE: 'America/Argentina/Buenos_Aires', SCL: 'America/Santiago', LIM: 'America/Lima', CUZ: 'America/Lima', BOG: 'America/Bogota',
  CTG: 'America/Bogota', SJO: 'America/Costa_Rica', LIR: 'America/Costa_Rica',
};

export function airportTimeZone(code?: string | null): string | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  return TZ[c] ?? M[c]?.[3] ?? EXTRA[c]?.tz ?? world()[c]?.tz ?? null;
}

/** The airport's country (two-letter code) from its time zone, for the Passport's round flags (Oliver 15 Dec). */
const TZ_COUNTRY: Record<string, string> = {
  ...ZONE_COUNTRY,
  ...Object.fromEntries(Object.entries(COUNTRY_TZ).map(([iso, tz]) => [tz, iso])),
  'Atlantic/Madeira': 'PT', 'Asia/Vientiane': 'LA', 'Asia/Makassar': 'ID', 'Asia/Jakarta': 'ID', 'Asia/Kathmandu': 'NP',
  'Asia/Thimphu': 'BT', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Mexico_City': 'MX', 'America/Cancun': 'MX', 'America/Mazatlan': 'MX',
  'America/Antigua': 'AG', 'America/St_Lucia': 'LC', 'America/Lower_Princes': 'SX', 'America/Santo_Domingo': 'DO', 'America/Sao_Paulo': 'BR',
};
export function airportCountry(code?: string | null): string | null {
  const tz = airportTimeZone(code);
  return tz ? TZ_COUNTRY[tz] ?? null : null;
}

/** The phone's own time zone (e.g. Europe/London); used as "home" unless the user picks another. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Minutes a zone is ahead of UTC at a given moment (handles summer time). */
// Building an Intl formatter is slow (very slow on Android), so keep one per time zone
const OFFSET_FMT = new Map<string, Intl.DateTimeFormat>();
const CLOCK_FMT = new Map<string, Intl.DateTimeFormat>();
function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = OFFSET_FMT.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    OFFSET_FMT.set(timeZone, f);
  }
  return f;
}
function clockFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = CLOCK_FMT.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit' });
    CLOCK_FMT.set(timeZone, f);
  }
  return f;
}

export function zoneOffsetMinutes(timeZone: string, at: Date): number {
  try {
    if (!Number.isFinite(at.getTime())) return 0;
    const parts = offsetFormatter(timeZone).formatToParts(at);
    const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second'));
    return Math.round((asUtc - at.getTime()) / 60000);
  } catch {
    return 0;
  }
}

/** A local wall-clock time at an airport (date YYYY-MM-DD + HH:MM) as a real moment. */
export function localTimeToDate(dateIso: string, hhmm: string, timeZone: string): Date | null {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  if ([y, m, d, h, mi].some((n) => !Number.isFinite(n))) return null;
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let off = zoneOffsetMinutes(timeZone, new Date(guess));
  off = zoneOffsetMinutes(timeZone, new Date(guess - off * 60000));
  return new Date(guess - off * 60000);
}

/** "16:05" (and "+1" if the day differs) for a moment shown in a zone. */
export function formatInZone(at: Date, timeZone: string, refDateIso?: string): string {
  try {
    if (!Number.isFinite(at.getTime())) return '';
    const parts = clockFormatter(timeZone).formatToParts(at);
    const v = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const time = `${v('hour')}:${v('minute')}`;
    if (!refDateIso) return time;
    const day = `${v('year')}-${v('month')}-${v('day')}`;
    const diff = Math.round((Date.parse(day) - Date.parse(refDateIso)) / 86400000);
    return diff ? `${time} ${diff > 0 ? '+' : ''}${diff}d` : time;
  } catch {
    return '';
  }
}

const GMT_ZONES = new Set(['Europe/London', 'Europe/Dublin', 'Europe/Lisbon', 'Atlantic/Reykjavik', 'Atlantic/Canary', 'Africa/Accra', 'Africa/Abidjan', 'Africa/Dakar', 'Etc/GMT', 'GMT']);

/** A zone's city as a place name ("Bangkok", "New York", "UK"), for "to Bangkok" and "lands 15:00 Bangkok" (the
 *  short zone codes above are for clocks only). */
export function zonePlaceName(timeZone: string): string {
  const special: Record<string, string> = { 'Europe/London': 'UK', 'America/New_York': 'New York', 'America/Los_Angeles': 'LA', 'Asia/Makassar': 'Bali' };
  if (special[timeZone]) return special[timeZone];
  return (timeZone.split('/').pop() || timeZone).replace(/_/g, ' ');
}

/** Short place name for a zone: "UK", "Singapore", "New York". */
export function zoneShortName(timeZone: string, at = new Date()): string {
  // short enough for a watch face and a widget (Oliver 20 Dec: "if they're in New York, it says EST and not New York
  // time, as that would knock the writing off the widget"): the zone's own abbreviation (EST/EDT, PST, CET, AEDT, IST),
  // else a short code; never a long city name
  if (timeZone === 'Europe/London') return 'UK';
  for (const loc of ['en-US', 'en-GB', 'en-AU', 'en-IN', 'en-NZ', 'en-ZA']) {
    try {
      const part = new Intl.DateTimeFormat(loc, { timeZone, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value;
      // Hermes on the phone can answer a plain "GMT" for any zone it has no name for (the in-flight board read "to
      // GMT" for Bangkok, 20 Dec), so GMT only counts for the zones that really are on it
      if (part && /^[A-Z]{2,5}$/.test(part) && part !== 'UTC' && (part !== 'GMT' || GMT_ZONES.has(timeZone))) return part;
    } catch {
      // an engine without that locale: try the next
    }
  }
  const special: Record<string, string> = {
    'Asia/Makassar': 'Bali', 'Asia/Dubai': 'UAE', 'Asia/Singapore': 'SG', 'Asia/Hong_Kong': 'HK', 'Asia/Tokyo': 'JST', 'Asia/Bangkok': 'BKK', 'Asia/Kuala_Lumpur': 'MY',
    'America/New_York': 'EST', 'America/Toronto': 'EST', 'America/Chicago': 'CST', 'America/Denver': 'MST', 'America/Phoenix': 'MST', 'America/Los_Angeles': 'PST', 'America/Vancouver': 'PST',
    'Europe/Paris': 'CET', 'Europe/Berlin': 'CET', 'Europe/Madrid': 'CET', 'Europe/Rome': 'CET', 'Europe/Amsterdam': 'CET', 'Europe/Warsaw': 'CET', 'Europe/Zurich': 'CET', 'Europe/Athens': 'EET',
    'Australia/Sydney': 'AEST', 'Australia/Melbourne': 'AEST', 'Australia/Brisbane': 'AEST', 'Australia/Perth': 'AWST', 'Pacific/Auckland': 'NZST', 'Asia/Kolkata': 'IST', 'Africa/Johannesburg': 'SAST',
  };
  if (special[timeZone]) return special[timeZone];
  const last = (timeZone.split('/').pop() || timeZone).replace(/_/g, ' ');
  return last.length <= 6 ? last : last.slice(0, 3).toUpperCase();
}

/** Hours between two zones right now, e.g. "+8h" (Singapore vs UK in winter). */
export function zoneDifferenceLabel(fromZone: string, toZone: string, at = new Date()): string {
  const diff = (zoneOffsetMinutes(toZone, at) - zoneOffsetMinutes(fromZone, at)) / 60;
  if (!diff) return 'same time';
  const h = Math.abs(diff);
  const txt = Number.isInteger(h) ? `${h}h` : `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  return `${diff > 0 ? '+' : '−'}${txt}`;
}

/** How far the clock moves on a flight, airport to airport on the day ("+1h" Bangkok to Bali), or null when it does not. */
export function flightTimeChange(fromCode?: string | null, toCode?: string | null, date?: string | null): string | null {
  const a = airportTimeZone(fromCode), b = airportTimeZone(toCode);
  if (!a || !b) return null;
  const d = new Date(`${date}T12:00:00Z`);
  const v = zoneDifferenceLabel(a, b, Number.isFinite(d.getTime()) ? d : new Date());
  return v === 'same time' ? null : v;
}

/** Typical gate-to-gate time between two airports (great-circle distance at ~820 km/h plus 30 minutes), or null. */
export function estimateFlightMinutes(fromCode?: string | null, toCode?: string | null): number | null {
  const a = airportByCode(fromCode);
  const b = airportByCode(toCode);
  if (!a || !b || a.code === b.code) return null;
  const k = km(a.lat, a.lng, b.lat, b.lng);
  if (k < 50) return null;
  return Math.round((k / 820) * 60 / 5) * 5 + 30;
}

const fold = (s: string) => s.toLowerCase().replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Airports for what someone types in a From / To box: the code ("LGW"), the name ("Gatwick", "Tromso"), or the city
 * ("London" gives Heathrow first, then Gatwick, Stansted...). Best matches first.
 */
export function searchAirports(query: string, limit = 5): Airport[] {
  const q = fold(query.trim());
  if (!q) return [];
  const out: { a: Airport; score: number }[] = [];
  const all: [string, number, number, string][] = [
    ...Object.entries(A).map(([c, [la, ln, n]]) => [c, la, ln, n] as [string, number, number, string]),
    ...Object.entries(M).map(([c, [la, ln, n]]) => [c, la, ln, n] as [string, number, number, string]),
  ];
  const seen = new Set(all.map((x) => x[0]));
  // the rest of the world after the main airports, so "London" still puts Heathrow first
  for (const [c, w] of Object.entries(world())) if (!seen.has(c)) { seen.add(c); all.push([c, w.lat, w.lng, w.name]); }
  for (const [c, x] of Object.entries(EXTRA)) if (!seen.has(c)) all.push([c, x.lat, x.lng, x.name]);
  const main = new Set([...Object.keys(A), ...Object.keys(M)]);
  for (const [code, lat, lng, name] of all) {
    const n = fold(name);
    let score = -1;
    if (code.toLowerCase() === q) score = 100;
    else if (n === q) score = 90;
    else if (n.startsWith(q)) score = 70;
    else if (n.split(/[ ,/()-]+/).some((w) => w.startsWith(q))) score = 60;
    else if (q.length >= 3 && n.includes(q)) score = 40;
    if (score < 0) continue;
    // a city's main airport before its smaller ones
    score -= (SECONDARY_KM[code] ?? 0) / 10;
    if (score > 0 && score < 100 && main.has(code)) score = Math.min(99, score + 25);
    out.push({ a: { code, lat, lng, name }, score });
  }
  return out.sort((x, y) => y.score - x.score || x.a.name.length - y.a.name.length).slice(0, limit).map((x) => x.a);
}
