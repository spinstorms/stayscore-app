/**
 * Online or not (build 1.3.6, expo-network). Travellers are often offline: roaming off, plane mode, a weak signal in
 * a taxi. Lets later over-the-air features skip a lookup that can't work and say so, instead of spinning. On builds
 * without the module every answer is "online" (unknown), so nothing changes there.
 */
import { useEffect, useState } from 'react';
import { optionalPackage } from './nativeOptional';

type NetPkg = typeof import('expo-network');

function net(): NetPkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<NetPkg>('ExpoNetwork', () => require('expo-network'));
}

/** false only when the phone is sure it has no internet */
export async function isOnline(): Promise<boolean> {
  const N = net();
  if (!N) return true;
  try {
    const s = await N.getNetworkStateAsync();
    return !(s.isConnected === false || s.isInternetReachable === false);
  } catch {
    return true;
  }
}

/** Live version of isOnline() for a screen. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const N = net();
    if (!N) return;
    let on = true;
    void isOnline().then((x) => on && setOnline(x));
    let sub: { remove: () => void } | null = null;
    try {
      sub = N.addNetworkStateListener((s) => setOnline(!(s.isConnected === false || s.isInternetReachable === false)));
    } catch {}
    return () => {
      on = false;
      sub?.remove();
    };
  }, []);
  return online;
}
