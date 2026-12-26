import { AIRLINE_NAME_CODES } from './airlineLogoAssets';

/**
 * Aircraft types: "B789", "787-9", "a350", "Airbus A380" → a readable name and the maker, so flight cards can show
 * "Boeing 787-9" with the Boeing logo (logos from Wikimedia Commons, bundled in the app).
 */
export type AircraftMaker = 'boeing' | 'airbus' | 'embraer' | null;

const CODES: Record<string, string> = {
  B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', B77W: 'Boeing 777-300ER', B772: 'Boeing 777-200',
  B77L: 'Boeing 777-200LR', B773: 'Boeing 777-300', B779: 'Boeing 777-9', B744: 'Boeing 747-400', B748: 'Boeing 747-8',
  B738: 'Boeing 737-800', B739: 'Boeing 737-900', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B763: 'Boeing 767-300',
  B752: 'Boeing 757-200', A388: 'Airbus A380', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A339: 'Airbus A330-900neo',
  A333: 'Airbus A330-300', A332: 'Airbus A330-200', A321: 'Airbus A321', A21N: 'Airbus A321neo', A320: 'Airbus A320',
  A20N: 'Airbus A320neo', A319: 'Airbus A319', A318: 'Airbus A318', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300',
  A343: 'Airbus A340-300', A346: 'Airbus A340-600', E190: 'Embraer E190', E195: 'Embraer E195', E75L: 'Embraer E175',
  A338: 'Airbus A330-800neo', A19N: 'Airbus A319neo', B737: 'Boeing 737-700', B753: 'Boeing 757-300', B764: 'Boeing 767-400', E170: 'Embraer E170', E75S: 'Embraer E175',
  AT72: 'ATR 72', AT75: 'ATR 72', AT76: 'ATR 72', DH8D: 'Dash 8-400', CRJ7: 'Bombardier CRJ700', CRJ9: 'Bombardier CRJ900', CRJX: 'Bombardier CRJ1000',
  E290: 'Embraer E190-E2', E295: 'Embraer E195-E2',
  // IATA type codes Aviationstack sometimes returns
  '788': 'Boeing 787-8', '789': 'Boeing 787-9', '781': 'Boeing 787-10', '77W': 'Boeing 777-300ER', '388': 'Airbus A380',
  '359': 'Airbus A350-900', '351': 'Airbus A350-1000', '333': 'Airbus A330-300', '332': 'Airbus A330-200', '339': 'Airbus A330-900neo',
  '320': 'Airbus A320', '32N': 'Airbus A320neo', '321': 'Airbus A321', '32Q': 'Airbus A321neo', '738': 'Boeing 737-800', '7M8': 'Boeing 737 MAX 8',
};

/** A tidy name for whatever was typed or looked up; '' if nothing. */
export function aircraftName(raw?: string | null): string {
  const s = (raw || '').trim();
  if (!s) return '';
  const code = CODES[s.toUpperCase().replace(/\s+/g, '')];
  if (code) return code;
  const m = s.match(/^(?:boeing\s*)?(7[0-9]7)\s*-?\s*(\w+)?$/i);
  if (m) return `Boeing ${m[1]}${m[2] ? `-${m[2].toUpperCase()}` : ''}`;
  const a = s.match(/^(?:airbus\s*)?a?\s*(3[0-9]{2}|220)\s*-?\s*(\w+)?$/i);
  if (a && /^(3[0-9]{2}|220)$/.test(a[1])) return `Airbus A${a[1]}${a[2] ? `-${a[2]}` : ''}`;
  return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function aircraftMaker(raw?: string | null): AircraftMaker {
  const n = aircraftName(raw).toLowerCase();
  if (n.startsWith('boeing')) return 'boeing';
  if (n.startsWith('airbus')) return 'airbus';
  if (n.startsWith('embraer')) return 'embraer';
  return null;
}

/** Short form for tight spaces (Live Activity, boarding pass): "787-9", "A350-900". */
export function aircraftShort(raw?: string | null): string {
  return aircraftName(raw).replace(/^Boeing\s+/, '').replace(/^Airbus\s+/, '').replace(/^Embraer\s+/, '');
}

/** "TG917", "TG 917", "Thai TG917" → "TG"; '' when no airline code can be found. */
export function airlineCode(carrier?: string | null): string {
  const s = (carrier || '').toUpperCase();
  // any length of number: a typo or a code-share number with 5 digits still names the airline (Oliver 19 Dec: one LOT
  // flight showed the logo, the next didn't)
  const m = s.match(/\b([A-Z][A-Z0-9]|[0-9][A-Z])\s?-?\d{1,6}[A-Z]?\b/);
  if (m) return m[1];
  const only = s.trim().match(/^([A-Z][A-Z0-9]|[0-9][A-Z])$/);
  if (only) return only[1];
  // "Emirates", "Thai Airways International": match the airline's name
  const lower = (carrier || '').trim().toLowerCase();
  if (lower.length > 3) {
    if (AIRLINE_NAME_CODES[lower]) return AIRLINE_NAME_CODES[lower];
    for (const [name, code] of Object.entries(AIRLINE_NAME_CODES)) if (lower.startsWith(`${name} `)) return code;
  }
  return '';
}

/** Bundled native logo names shared by widgets, Live Activity, Watch and Android: airline_tg, aircraft_boeing. */
export function flightLogoKeys(carrier?: string | null, aircraft?: string | null, hasAirline?: (code: string) => boolean) {
  const code = airlineCode(carrier);
  const maker = aircraftMaker(aircraft);
  return {
    airlineLogoKey: code && (!hasAirline || hasAirline(code)) ? `airline_${code.toLowerCase()}` : undefined,
    aircraftLogoKey: maker ? `aircraft_${maker}` : undefined,
    aircraft: aircraft ? aircraftShort(aircraft) || undefined : undefined,
  };
}
