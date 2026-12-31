import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo-modules-core';
import { fromBase64, openMail, publicKeyOf, secretFrom, sha256Hex, toBase64 } from './tripMailCrypto';

/**
 * Trips by email (asked for on the website, 31 Dec 2026): forward a booking to your own StayOdds address and it is
 * waiting in Trips. The postbox (server/trip-mail) locks each mail so only this phone can read it, and forgets it
 * once collected, or after 7 days. What is read stays on the phone, like a pasted email.
 *
 * Empty = switched off: nothing shows anywhere in the app. On since 31 Dec 2026.
 */
const POSTBOX_URL = 'https://trip-mail.stayodds.com';
const TRIP_MAIL_URL: string = __DEV__ ? process.env.EXPO_PUBLIC_TRIP_MAIL_URL || POSTBOX_URL : POSTBOX_URL;
const DOMAIN = 'stayodds.com';

const BOX_KEY = 'stayodds:trip-mail-box:v1';
const WAITING_KEY = 'stayodds:trip-mail-waiting:v1';

interface Box { id: string; secret: string; token: string; at: number }
export interface WaitingMail { k: string; at: number; subject: string; text: string; /** the sheet has opened by itself for it */ shown?: boolean }

export const tripMailOn = (): boolean => Boolean(TRIP_MAIL_URL);

async function call(path: string, init?: RequestInit): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12000);
  try {
    return await fetch(`${TRIP_MAIL_URL}${path}`, { ...init, signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readBox(): Promise<Box | null> {
  try {
    const raw = await AsyncStorage.getItem(BOX_KEY);
    return raw ? (JSON.parse(raw) as Box) : null;
  } catch {
    return null;
  }
}

async function register(secret: string, token: string): Promise<string> {
  const res = await call('/box', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pub: toBase64(publicKeyOf(fromBase64(secret))), tokenHash: sha256Hex(token) }),
  });
  if (!res.ok) throw new Error(`postbox ${res.status}`);
  const { id } = (await res.json()) as { id?: string };
  if (!id || !/^[a-z2-9]{10}$/.test(id)) throw new Error('postbox answer');
  return id;
}

const addressOf = (b: Box) => `trip-${b.id}@${DOMAIN}`;

/** this phone's address, or null when the person hasn't asked for one */
export async function tripMailAddress(): Promise<string | null> {
  if (!tripMailOn()) return null;
  const b = await readBox();
  return b ? addressOf(b) : null;
}

/** makes the address the first time it is asked for */
export async function makeTripMailAddress(): Promise<string> {
  const had = await readBox();
  if (had) return addressOf(had);
  const secret = toBase64(secretFrom(Array.from({ length: 6 }, () => uuid.v4()).join('')));
  const token = Array.from({ length: 2 }, () => uuid.v4().replace(/-/g, '')).join('');
  const box: Box = { id: await register(secret, token), secret, token, at: Date.now() };
  await AsyncStorage.setItem(BOX_KEY, JSON.stringify(box));
  return addressOf(box);
}

export async function waitingMail(): Promise<WaitingMail[]> {
  try {
    const raw = await AsyncStorage.getItem(WAITING_KEY);
    return raw ? (JSON.parse(raw) as WaitingMail[]) : [];
  } catch {
    return [];
  }
}

const save = (list: WaitingMail[]) => AsyncStorage.setItem(WAITING_KEY, JSON.stringify(list.slice(-20)));

export async function dropWaitingMail(k: string): Promise<WaitingMail[]> {
  const list = (await waitingMail()).filter((m) => m.k !== k);
  await save(list);
  return list;
}

/** the next mail the Import sheet hasn't opened for yet; it is marked as shown */
export async function nextNewMail(): Promise<WaitingMail | null> {
  const list = await waitingMail();
  const m = list.find((x) => !x.shown);
  if (!m) return null;
  await save(list.map((x) => (x.k === m.k ? { ...x, shown: true } : x)));
  return m;
}

/** collects anything new and says whether there is mail the Import sheet hasn't opened for */
export async function hasNewMail(): Promise<boolean> {
  return (await collectTripMail().catch(() => waitingMail())).some((m) => !m.shown);
}

let running: Promise<WaitingMail[]> | null = null;

/** collects anything new. It is kept on the phone first, and only then deleted from the postbox. Throws when offline. */
export function collectTripMail(): Promise<WaitingMail[]> {
  running ??= collect().finally(() => { running = null; });
  return running;
}

async function collect(): Promise<WaitingMail[]> {
  const b = tripMailOn() ? await readBox() : null;
  if (!b) return waitingMail();
  const auth = { Authorization: `Bearer ${b.token}` };
  // once a month, so an address in use never runs out
  if (Date.now() - b.at > 30 * 864e5) {
    await register(b.secret, b.token);
    await AsyncStorage.setItem(BOX_KEY, JSON.stringify({ ...b, at: Date.now() }));
  }
  let res = await call(`/mail/${b.id}`, { headers: auth });
  if (res.status === 404) {
    await register(b.secret, b.token); // the postbox forgot us: same key, so the same address again
    res = await call(`/mail/${b.id}`, { headers: auth });
  }
  if (!res.ok) throw new Error(`postbox ${res.status}`);
  const { mails = [] } = (await res.json()) as { mails?: { k: string; at: number; box: string }[] };
  const list = await waitingMail();
  const secret = fromBase64(b.secret);
  for (const m of mails) {
    const open = openMail(m.box, secret);
    if (open && !list.some((x) => x.k === m.k)) {
      // the subject often names the hotel or the flight, so it is read too
      list.push({ k: m.k, at: m.at, subject: open.subject.replace(/^\s*((fwd?|re|wg|tr|rv|i)\s*:\s*)+/i, '').trim(), text: `${open.subject}\n${open.text}` });
    }
  }
  if (mails.length) await save(list);
  await Promise.all(mails.map((m) => call(`/mail/${b.id}/${encodeURIComponent(m.k)}`, { method: 'DELETE', headers: auth }).catch(() => null)));
  return waitingMail();
}

/** stops the address for good and forgets everything about it */
export async function deleteTripMailAddress(): Promise<void> {
  const b = await readBox();
  if (b) {
    const res = await call(`/box/${b.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${b.token}` } });
    if (!res.ok && res.status !== 404) throw new Error(`postbox ${res.status}`);
  }
  await AsyncStorage.multiRemove([BOX_KEY, WAITING_KEY]);
}
