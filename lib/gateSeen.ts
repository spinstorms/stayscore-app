import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { gateSeen, type Seen } from './gateSeenList';

/** The gate a flight had before this one, on this phone only: a changed gate is shown in the care colours with the old one named
 *  (Oliver chose it on 30 Dec 2026). */
const KEY = 'stayodds_gate_seen_v1';

/** the gate this flight had before `gate`, and remembers `gate` for next time (the widgets and the watch show the change too) */
export async function gateWasBefore(flight: string, gate?: string | null): Promise<string | undefined> {
  if (!gate) return undefined;
  try {
    const all = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Seen;
    const next = gateSeen(all, flight, gate, Date.now());
    if (all[flight]?.gate !== gate) await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next[flight].was || undefined;
  } catch {
    // no memory of an old gate: the new one is simply the gate
    return undefined;
  }
}

export function useGateWas(flight: string, gate?: string | null): string | null {
  const [was, setWas] = useState<string | null>(null);
  useEffect(() => {
    if (!gate) return;
    let on = true;
    void gateWasBefore(flight, gate).then((w) => {
      if (on) setWas(w ?? null);
    });
    return () => { on = false; };
  }, [flight, gate]);
  return gate ? was : null;
}
