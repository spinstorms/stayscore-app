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
  status: StarlinkStatus;
  detail: string;
}

const STARLINK_AIRLINES: AirlineRule[] = [
  {
    codes: ['QR'],
    names: ['qatar'],
    airlineName: 'Qatar Airways',
    status: 'live',
    detail: 'Free gate-to-gate Starlink Wi-Fi live across Boeing 777 & expanding to A350 fleet.',
  },
  {
    codes: ['HA'],
    names: ['hawaiian'],
    airlineName: 'Hawaiian Airlines',
    status: 'live',
    detail: 'Free high-speed Starlink Wi-Fi live on A330 & A321neo transpacific flights.',
  },
  {
    codes: ['BT'],
    names: ['airbaltic', 'air baltic'],
    airlineName: 'airBaltic',
    status: 'live',
    detail: 'Free Starlink Wi-Fi live across the Airbus A220-300 fleet.',
  },
  {
    codes: ['XE'],
    names: ['jsx'],
    airlineName: 'JSX',
    status: 'live',
    detail: 'Free Starlink Wi-Fi live on all JSX semi-private jets.',
  },
  {
    codes: ['ZG'],
    names: ['zipair'],
    airlineName: 'ZIPAIR Tokyo',
    status: 'live',
    detail: 'Starlink Wi-Fi fleet equipped on Tokyo long-haul Boeing 787 routes.',
  },
  {
    codes: ['AF'],
    names: ['air france'],
    airlineName: 'Air France',
    status: 'rolling_out',
    detail: 'Free ultra-high-speed Starlink Wi-Fi rolling out fleet-wide (Flying Blue login).',
  },
  {
    codes: ['UA'],
    names: ['united'],
    airlineName: 'United Airlines',
    status: 'rolling_out',
    detail: 'Free Starlink Wi-Fi rolling out across regional & mainline fleets (MileagePlus).',
  },
  {
    codes: ['SK'],
    names: ['sas', 'scandinavian'],
    airlineName: 'SAS Scandinavian Airlines',
    status: 'rolling_out',
    detail: 'Free Starlink Wi-Fi rolling out across SAS fleet for EuroBonus members.',
  },
  {
    codes: ['WS'],
    names: ['westjet'],
    airlineName: 'WestJet',
    status: 'rolling_out',
    detail: 'Free Starlink Wi-Fi rolling out across WestJet Boeing 737 fleet.',
  },
  {
    codes: ['VS'],
    names: ['virgin atlantic'],
    airlineName: 'Virgin Atlantic',
    status: 'rolling_out',
    detail: 'Starlink Wi-Fi fleet rollout announced for long-haul A350, B787 & A330neo.',
  },
  {
    codes: ['BA', 'IB', 'EI'],
    names: ['british airways', 'iberia', 'aer lingus'],
    airlineName: 'IAG (BA / Iberia / Aer Lingus)',
    status: 'rolling_out',
    detail: 'IAG group Starlink high-speed Wi-Fi fleet rollout underway.',
  },
];

/**
 * Checks whether a flight number (e.g. "QR 836", "AF166") or airline name (e.g. "Qatar Airways")
 * has Starlink in-flight Wi-Fi live or rolling out.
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
    const nameHit = rule.names.some((n) => lower.includes(n));
    if (codeHit || nameHit) {
      return {
        status: rule.status,
        airlineName: rule.airlineName,
        badge: rule.status === 'live' ? '🛰 Starlink Wi-Fi Live' : '🛰 Starlink Rolling Out',
        detail: rule.detail,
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
