import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { gateSeen, type Seen } from './gateSeenList';

/** The gate a flight had before this one, on this phone only: a changed gate is shown in the care colours with the old one named
 *  (Oliver chose it on 30 Dec 2026). */
const KEY = 'stayodds_gate_seen_v1';

export function useGateWas(flight: string, gate?: string | null): string | null {
  const [was, setWas] = useState<string | null>(null);
  useEffect(() => {
    if (!gate) return;
    let on = true;
    void (async () => {
      try {
        const all = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Seen;
        const next = gateSeen(all, flight, gate, Date.now());
        if (all[flight]?.gate !== gate) await AsyncStorage.setItem(KEY, JSON.stringify(next));
        if (on) setWas(next[flight].was ?? null);
      } catch {
        // no memory of an old gate: the new one is simply the gate
      }
    })();
    return () => { on = false; };
  }, [flight, gate]);
  return gate ? was : null;
}
