import { useEffect, useState } from 'react';
import { homeAirportGuess } from './airports';
import { airportNear } from './flightInsights';
import { getCurrentLocation, getLastLocation, getLocationStatus } from './nearby';

/**
 * The main airport where this phone is, for the routes shown first (Oliver, 2 Jan 2027: "if I'm in london show flights from Heathrow
 * initially"). It never asks: the place is read only where location is allowed already, and never leaves the phone. Else the phone's time zone says.
 */
let known: string | null = null, asked = 0;
const guess = () => homeAirportGuess()?.code ?? 'LHR';

export function useHereAirport(): string | null {
  const [code, setCode] = useState(known);
  useEffect(() => {
    let on = true;
    const tell = (c: string | null) => { if (c) known = c; if (on && known) setCode(known); };
    // whatever the phone answers, something is there at once
    const k = setTimeout(() => tell(known ?? guess()), 700);
    void (async () => {
      const s = await getLocationStatus();
      if (s !== 'always' && s !== 'whenInUse') { tell(guess()); return; }
      if (!known) { const l = await getLastLocation(); tell(l ? airportNear(l) : null); }
      if (Date.now() - asked < 10 * 60000) return;
      const now = await getCurrentLocation();
      if (now) { asked = Date.now(); tell(airportNear(now)); } else tell(known ?? guess());
    })().catch(() => tell(known ?? guess()));
    return () => { on = false; clearTimeout(k); };
  }, []);
  return code;
}
