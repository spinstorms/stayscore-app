/**
 * Your Passport on all your Apple devices, through your own iCloud: the flights you brought in and your photo trips. They
 * are kept on the phone; iCloud passes them on. Nothing goes to StayOdds' server. Needs a build with iCloud in it (1.7.2),
 * so on older ones and on Android this does nothing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { cloudDoc, mergeCloud, readCloudDoc, stamp, type Ledger } from './cloudMerge';
import { PAST_FLIGHTS_KEY, loadPastFlights, setPastFlights, type LogFlight } from './pastFlights';
import { PAST_PLACES_KEY, loadPastPlaces, savePastPlaces, type SavedVisit } from './pastPlaces';
import { syncEnabled } from './sync';

type Bridge = {
  cloudStart?: () => boolean;
  cloudGet?: (key: string) => string | null;
  cloudSet?: (key: string, value: string) => boolean;
  addListener?: (name: string, cb: () => void) => { remove: () => void };
};
/** iCloud gives an app 1 MB in all; about 3,000 flights */
const MOST = 900_000;

let bridge: Bridge | null | undefined;
function cloud(): Bridge | null {
  if (bridge !== undefined) return bridge;
  bridge = null;
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const b = require('expo-modules-core').requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
    // false when the build has no iCloud in it
    if (b?.cloudStart && b.cloudGet && b.cloudSet && b.cloudStart()) bridge = b;
  } catch {}
  return bridge;
}
export const passportUsesCloud = (): boolean => cloud() != null;

interface Part { name: string; storage: string; load: () => Promise<{ id: string }[]>; save: (l: any[]) => Promise<void> }
const PARTS: Part[] = [
  { name: 'flights', storage: PAST_FLIGHTS_KEY, load: loadPastFlights, save: (l: LogFlight[]) => setPastFlights(l) },
  { name: 'places', storage: PAST_PLACES_KEY, load: loadPastPlaces, save: (l: SavedVisit[]) => savePastPlaces(l) },
];

async function syncPart(b: Bridge, part: Part) {
  const ledgerKey = `stayodds_cloud_${part.name}_v1`;
  let old: Ledger | null = null;
  const raw = await AsyncStorage.getItem(ledgerKey);
  if (raw) old = JSON.parse(raw) as Ledger;
  // an unreadable list must never look like "everything was deleted"
  const stored = await AsyncStorage.getItem(part.storage);
  if (old && Object.keys(old.t).length && stored == null) old = null;
  if (stored != null && !Array.isArray(JSON.parse(stored))) return;
  const doc = readCloudDoc(b.cloudGet!(`passport.${part.name}`));
  const list = await part.load();
  const now = Date.now();
  const m = mergeCloud(list, stamp(list, old, now), doc, now);
  if (m.changedHere) await part.save(m.list);
  if (m.changedThere) {
    const text = JSON.stringify(cloudDoc(m.list, m.ledger));
    if (text.length < MOST) b.cloudSet!(`passport.${part.name}`, text);
  }
  await AsyncStorage.setItem(ledgerKey, JSON.stringify(m.ledger));
}

let running: Promise<void> | null = null;
let again = false;
export function syncPassport(): Promise<void> {
  const b = cloud();
  if (!b) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      if (!(await syncEnabled())) return;
      for (const p of PARTS) await syncPart(b, p).catch(() => undefined);
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** after a change on this phone; waits a moment so a run of changes goes as one */
export function passportChanged() {
  if (!cloud()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncPassport(), 1500);
}

let started = false;
export function startPassportSync() {
  const b = cloud();
  if (started || !b) return;
  started = true;
  setTimeout(() => void syncPassport(), 2000);
  b.addListener?.('onCloudChange', () => void syncPassport());
  AppState.addEventListener('change', (s) => { if (s === 'active') void syncPassport(); });
}
