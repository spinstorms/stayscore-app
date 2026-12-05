export type StarlinkStatus = 'live' | 'rolling_out' | 'none';

export interface StarlinkInfo {
  status: StarlinkStatus;
  airlineName: string | null;
  badge: string | null;
  detail: string;
}

interface AirlineRule {
  codes: string[];
  names: string[];
  airlineName: string;
  /** 'live' = fitted across the airline's fleet; 'rolling_out' = only some aircraft so far */
  status: StarlinkStatus;
}

/**
 * Airlines that have publicly confirmed Starlink Wi-Fi (hand-checked Dec 2026 from airline and press
 * announcements). Only the airline is known here, never the aircraft on a given flight, so the wording
 * never promises Wi-Fi on a specific flight. Review this list every few months.
 */
const STARLINK_AIRLINES: AirlineRule[] = [
  { codes: ['QR'], names: ['qatar'], airlineName: 'Qatar Airways', status: 'live' },
  { codes: ['HA'], names: ['hawaiian'], airlineName: 'Hawaiian Airlines', status: 'live' },
  { codes: ['BT'], names: ['airbaltic', 'air baltic'], airlineName: 'airBaltic', status: 'live' },
  { codes: ['XE'], names: ['jsx'], airlineName: 'JSX', status: 'live' },
  { codes: ['ZG'], names: ['zipair'], airlineName: 'ZIPAIR', status: 'live' },
  { codes: ['EK'], names: ['emirates'], airlineName: 'Emirates', status: 'rolling_out' },
  { codes: ['UA'], names: ['united airlines'], airlineName: 'United Airlines', status: 'rolling_out' },
  { codes: ['AF'], names: ['air france'], airlineName: 'Air France', status: 'rolling_out' },
  { codes: ['SK'], names: ['sas', 'scandinavian'], airlineName: 'SAS', status: 'rolling_out' },
  { codes: ['WS'], names: ['westjet'], airlineName: 'WestJet', status: 'rolling_out' },
  { codes: ['VS'], names: ['virgin atlantic'], airlineName: 'Virgin Atlantic', status: 'rolling_out' },
  { codes: ['AS'], names: ['alaska airlines'], airlineName: 'Alaska Airlines', status: 'rolling_out' },
  { codes: ['WN'], names: ['southwest'], airlineName: 'Southwest Airlines', status: 'rolling_out' },
  { codes: ['NZ'], names: ['air new zealand'], airlineName: 'Air New Zealand', status: 'rolling_out' },
  { codes: ['CM'], names: ['copa'], airlineName: 'Copa Airlines', status: 'rolling_out' },
  { codes: ['BA'], names: ['british airways'], airlineName: 'British Airways', status: 'rolling_out' },
  { codes: ['IB'], names: ['iberia'], airlineName: 'Iberia', status: 'rolling_out' },
  { codes: ['EI'], names: ['aer lingus'], airlineName: 'Aer Lingus', status: 'rolling_out' },
  { codes: ['VY'], names: ['vueling'], airlineName: 'Vueling', status: 'rolling_out' },
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Checks whether a flight number (e.g. "QR 836", "AF166") or airline name (e.g. "Qatar Airways")
 * belongs to an airline that has Starlink Wi-Fi on all or some of its aircraft.
 */
export function checkStarlinkStatus(carrierOrFlight?: string | null): StarlinkInfo {
  const raw = (carrierOrFlight || '').trim();
  if (!raw) {
    return { status: 'none', airlineName: null, badge: null, detail: '' };
  }
  const upper = raw.toUpperCase();
  const lower = raw.toLowerCase();
  const codeMatch = upper.match(/^([A-Z0-9]{2})\s*\d{1,4}\b/);
  const iata = codeMatch ? codeMatch[1] : null;

  for (const rule of STARLINK_AIRLINES) {
    const codeHit = iata ? rule.codes.includes(iata) : false;
    // whole words only, so "sas" doesn't match "Kansas"
    const nameHit = rule.names.some((n) => new RegExp(`\\b${escapeRe(n)}\\b`).test(lower));
    if (codeHit || nameHit) {
      // Oliver 5 Dec: "on some aircraft" came up on every BA flight, which says nothing about the plane you're on.
      // Until we have live data on which aircraft are fitted, only airlines with Starlink across the whole fleet
      // show it; airlines still rolling it out show nothing.
      if (rule.status !== 'live') return { status: 'none', airlineName: rule.airlineName, badge: null, detail: '' };
      const fleetWide = true;
      return {
        status: rule.status,
        airlineName: rule.airlineName,
        badge: fleetWide ? '🛰 Starlink Wi-Fi across the fleet' : '🛰 Starlink Wi-Fi on some aircraft',
        detail: fleetWide
          ? `${rule.airlineName} has fitted Starlink Wi-Fi across its fleet. Check your aircraft before you fly.`
          : `${rule.airlineName} is adding Starlink Wi-Fi, so far on some aircraft only. Check your aircraft before you fly.`,
      };
    }
  }
  return { status: 'none', airlineName: null, badge: null, detail: '' };
}

/** Build a live Google Flight status search URL for a flight number (e.g. "QR 836"). */
export function buildFlightStatusUrl(flightOrCarrier: string): string {
  const q = flightOrCarrier.trim();
  return `https://www.google.com/search?q=${encodeURIComponent(`${q} flight status`)}`;
}
