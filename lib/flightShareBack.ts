import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { BRAND } from './brand';
import { optionalPackage } from './nativeOptional';

/**
 * The landing time you read off the plane's own screen, passed on to the page of the flight you shared (Oliver, 26 Dec
 * 2026: "it'd be great if we could send that information back so the links on our website are live", "it could be saved
 * until there's an internet connection"). Each shared flight gets a random code, carried by its link. A new landing time
 * is kept on the phone and sent to flight-share under that code as soon as there is internet; only a time goes, with
 * nothing about you or the flight. Messaging Wi-Fi lets no app send anything, so a link shared again from the plane
 * carries the new time itself (l and m in lib/flightLink.ts).
 */
const KEY = 'stayodds_flight_share_back_v1';
const URL = `${BRAND.supabaseUrl}/functions/v1/flight-share`;
const DAY = 86_400_000;
type Row = {
  /** the codes given out for this flight (nearly always one) */
  k: string[];
  /** timetable landing, ms */
  arr: number;
  /** minutes after it you will land, or null once taken back, and when you read it */
  land?: number | null;
  at?: number;
  /** the codes that already have it */
  sent?: string[];
};
let rows: Record<string, Row> = {};
let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const saved = (JSON.parse(raw || '{}') || {}) as Record<string, Row>;
      for (const [id, r] of Object.entries(saved)) {
        if (r.arr < Date.now() - 2 * DAY) continue;
        const now = rows[id];
        // shared in the moment before this was read: both codes stay good
        rows[id] = now ? { ...r, ...now, k: [...new Set([...now.k, ...r.k])] } : r;
      }
    })
    .catch(() => undefined);
  return loading;
}
const save = () => load().then(() => AsyncStorage.setItem(KEY, JSON.stringify(rows))).catch(() => undefined);

/** the code for this flight's link, made the first time it is shared; `land` is a landing time you had already set */
export function shareCode(id: string, arr: number, land: number | null): string {
  const had = rows[id];
  const code = had?.k[0] ?? Array.from({ length: 12 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  if (!had) rows[id] = { k: [code], arr, ...(land != null ? { land, at: Date.now() } : null) };
  if (!had) void save().then(sendLandings);
  return code;
}

/** you set, scanned or took back the landing time of a flight (minutes after the timetable) */
export async function noteLanding(id: string, land: number | null): Promise<void> {
  await load();
  const r = rows[id];
  if (!r) return; // never shared: nothing to tell anyone
  rows[id] = { ...r, land, at: Date.now(), sent: [] };
  await save();
  void sendLandings();
}

let busy = false;
/** sends what is waiting; anything that fails stays for the next time there is internet */
export async function sendLandings(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    await load();
    let changed = false;
    for (const id of Object.keys(rows)) {
      const { k, at, land, arr, sent = [] } = rows[id];
      if (!at || at < Date.now() - DAY) continue;
      for (const code of k.filter((c) => !sent.includes(c))) {
        const ctl = new AbortController();
        const stop = setTimeout(() => ctl.abort(), 15_000);
        const ok = await fetch(URL, {
          method: 'POST',
          signal: ctl.signal,
          headers: { apikey: BRAND.supabasePublishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ k: code, at, land: land == null ? 0 : arr + land * 60_000 }),
        }).then((r) => r.ok).catch(() => false).finally(() => clearTimeout(stop));
        if (!ok) return;
        // a newer time set while this one was going out still has to go
        if (rows[id]?.at === at) rows[id] = { ...rows[id], sent: [...(rows[id].sent ?? []), code] };
        changed = true;
      }
    }
    if (changed) await save();
  } finally {
    busy = false;
  }
}

/** from the app's start: tries again each time the app opens and each time the internet comes back */
export function startSendingLandings(): () => void {
  void sendLandings();
  const app = AppState.addEventListener('change', (s) => { if (s === 'active') void sendLandings(); });
  let net: { remove: () => void } | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    net = optionalPackage<typeof import('expo-network')>('ExpoNetwork', () => require('expo-network'))?.addNetworkStateListener((s) => { if (s.isInternetReachable) void sendLandings(); }) ?? null;
  } catch {}
  return () => { app.remove(); net?.remove(); };
}
