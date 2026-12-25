import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { BRAND } from './brand';
import type { TripCollection } from './store';

/**
 * Sync between devices and shared trips (1.2.0).
 *
 * A "space" is a small JSON document on StayOdds' server, reached with a random code and a secret key; there are no
 * accounts. Your personal space holds your trips, shortlist and trip plans. On Apple devices the key is kept in iCloud
 * Keychain, so your iPad and other iPhones join it automatically; any other phone links by scanning a QR code.
 * A shared trip has a space of its own: whoever opens its link can edit the trip, and both phones stay in step.
 */

const TRIP_META_KEY = 'stayodds_trip_plan_meta_v2';
const LOCAL_SPACE_KEY = 'stayodds_sync_space_v1';
const STATE_KEY = 'stayodds_sync_state_v1';
const SHARED_KEY = 'stayodds_shared_trips_v1';
const PASSPORT_KEY = 'stayodds_sync_passport_v1';
const SHOWCASE_ID = 'trip_showcase_asia_maldives';

export interface SyncSpace {
  code: string;
  key: string;
}

interface SyncState {
  version: number | null;
  dirty: boolean;
  lastSyncedAt?: number;
  enabled: boolean;
}

interface SharedEntry extends SyncSpace {
  version: number | null;
  lastHash: string;
}

type SharedMap = Record<string, SharedEntry>;

interface PersonalDoc {
  v: 1;
  shortlist: string[];
  trips: TripCollection[];
  meta: Record<string, unknown>;
  updatedAt: number;
  /** shared trips this person is in (trip id → its space), so a linked device joins them too (Oliver 20 Dec: the
   * shared "Thailand New Year" trip was the only one missing on his linked phone). Older apps ignore it. */
  shared?: Record<string, SyncSpace>;
}

/** the shared trips' spaces, without this phone's version bookkeeping */
function sharedSpaces(shared: SharedMap): Record<string, SyncSpace> {
  const out: Record<string, SyncSpace> = {};
  for (const [id, e] of Object.entries(shared)) out[id] = { code: e.code, key: e.key };
  return out;
}

/** joins the shared trips the other device is in and this one isn't yet; syncShared then fetches them */
async function adoptShared(remoteDoc: PersonalDoc | null, shared: SharedMap): Promise<void> {
  const theirs = remoteDoc?.shared;
  if (!theirs || typeof theirs !== 'object') return;
  let added = false;
  for (const [id, sp] of Object.entries(theirs)) {
    if (shared[id] || !sp || typeof sp.code !== 'string' || typeof sp.key !== 'string') continue;
    if (Object.values(shared).some((e) => e.code === sp.code)) continue;
    shared[id] = { code: sp.code, key: sp.key, version: null, lastHash: '' };
    added = true;
  }
  if (added) await writeShared(shared);
}

interface TripDoc {
  v: 1;
  trip: TripCollection;
  meta: unknown;
  updatedAt: number;
}

type Handlers = {
  getLocal: () => { shortlist: string[]; trips: TripCollection[] };
  applyRemote: (data: { shortlist?: string[]; trips: TripCollection[] }) => void;
};

let handlers: Handlers | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let started = false;
const metaListeners = new Set<() => void>();
const statusListeners = new Set<(s: SyncStatus) => void>();

export interface SyncStatus {
  enabled: boolean;
  lastSyncedAt?: number;
  busy: boolean;
  error?: string;
  sharedCount: number;
}

let status: SyncStatus = { enabled: true, busy: false, sharedCount: 0 };

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l(status));
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function onSyncStatus(cb: (s: SyncStatus) => void): () => void {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

/** The Trip Planner listens so it reloads plans that arrived from another device. */
export function onSyncedMeta(cb: () => void): () => void {
  metaListeners.add(cb);
  return () => {
    metaListeners.delete(cb);
  };
}

// ---- helpers ----

function randomString(len: number): string {
  const alphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const out: string[] = [];
  const g = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (g?.getRandomValues) {
    const bytes = g.getRandomValues(new Uint8Array(len));
    for (let i = 0; i < len; i++) out.push(alphabet[bytes[i] % alphabet.length]);
  } else {
    for (let i = 0; i < len; i++) out.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  return out.join('');
}

function newSpace(): SyncSpace {
  return { code: randomString(12), key: randomString(32) };
}

function hash(value: unknown): string {
  const s = JSON.stringify(value) ?? '';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}

async function rpc<T>(fn: 'space_get' | 'space_put', body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${BRAND.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: BRAND.supabasePublishableKey,
      Authorization: `Bearer ${BRAND.supabasePublishableKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 || res.status === 403) throw new Error('not allowed');
  if (!res.ok) throw new Error(`sync ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

type GetResult = { data: unknown; version: number } | null;
type PutResult = { version: number; conflict?: boolean; data?: unknown };

const getSpace = (s: SyncSpace) => rpc<GetResult>('space_get', { p_code: s.code, p_key: s.key });
const putSpace = (s: SyncSpace, kind: 'personal' | 'trip', data: unknown, base: number | null) =>
  rpc<PutResult>('space_put', { p_code: s.code, p_key: s.key, p_kind: kind, p_data: data, p_base_version: base });

type KeyBridge = { getSyncKey?: () => Promise<string | null>; setSyncKey?: (v: string) => Promise<boolean> };

function keyBridge(): KeyBridge | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as KeyBridge | null;
  } catch {
    return null;
  }
}

function parseSpace(raw: string | null | undefined): SyncSpace | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SyncSpace>;
    return typeof v.code === 'string' && typeof v.key === 'string' && v.code.length >= 8 && v.key.length >= 20
      ? { code: v.code, key: v.key }
      : null;
  } catch {
    return null;
  }
}

async function readState(): Promise<SyncState> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SyncState>) : {};
    return { version: v.version ?? null, dirty: v.dirty ?? true, lastSyncedAt: v.lastSyncedAt, enabled: v.enabled !== false };
  } catch {
    return { version: null, dirty: true, enabled: true };
  }
}

async function writeState(s: SyncState) {
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(s)).catch(() => undefined);
}

async function readShared(): Promise<SharedMap> {
  try {
    const raw = await AsyncStorage.getItem(SHARED_KEY);
    return raw ? (JSON.parse(raw) as SharedMap) : {};
  } catch {
    return {};
  }
}

async function writeShared(m: SharedMap) {
  await AsyncStorage.setItem(SHARED_KEY, JSON.stringify(m)).catch(() => undefined);
  setStatus({ sharedCount: Object.keys(m).length });
}

async function readMeta(): Promise<Record<string, unknown>> {
  try {
    const raw = await AsyncStorage.getItem(TRIP_META_KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Tell open screens (the trip planner) that the saved trip plan changed outside them, so they reload it. */
export function notifyMetaChanged() {
  metaListeners.forEach((l) => l());
}

async function writeMeta(meta: Record<string, unknown>) {
  await AsyncStorage.setItem(TRIP_META_KEY, JSON.stringify(meta)).catch(() => undefined);
  metaListeners.forEach((l) => l());
}

/** The personal space: from iCloud Keychain / backup first, so a new device joins the same one. */
export async function getPersonalSpace(): Promise<SyncSpace> {
  const bridge = keyBridge();
  let fromKeychain: SyncSpace | null = null;
  if (bridge?.getSyncKey) {
    fromKeychain = parseSpace(await bridge.getSyncKey().catch(() => null));
  }
  const local = parseSpace(await AsyncStorage.getItem(LOCAL_SPACE_KEY).catch(() => null));
  if (fromKeychain) {
    if (!local || local.code !== fromKeychain.code) {
      await AsyncStorage.setItem(LOCAL_SPACE_KEY, JSON.stringify(fromKeychain)).catch(() => undefined);
      // joining another device's space: merge what is on this phone into it
      const st = await readState();
      await writeState({ ...st, version: null, dirty: true });
    }
    return fromKeychain;
  }
  const space = local ?? newSpace();
  if (!local) await AsyncStorage.setItem(LOCAL_SPACE_KEY, JSON.stringify(space)).catch(() => undefined);
  if (bridge?.setSyncKey) await bridge.setSyncKey(JSON.stringify(space)).catch(() => false);
  return space;
}

/** Link this device to another device's space (from its QR code or link). */
export async function linkToSpace(space: SyncSpace): Promise<boolean> {
  try {
    const remote = await getSpace(space);
    if (remote === undefined) return false;
  } catch {
    return false;
  }
  await AsyncStorage.setItem(LOCAL_SPACE_KEY, JSON.stringify(space)).catch(() => undefined);
  const bridge = keyBridge();
  if (bridge?.setSyncKey) await bridge.setSyncKey(JSON.stringify(space)).catch(() => false);
  const st = await readState();
  await writeState({ ...st, version: null, dirty: true, enabled: true });
  await syncNow();
  return true;
}

export function spaceLink(space: SyncSpace, kind: 'link' | 'join', tripName?: string): string {
  const q = `c=${encodeURIComponent(space.code)}&k=${encodeURIComponent(space.key)}`;
  // a web link, so any camera can open it: iPhones go straight into the app (universal link), Android cameras open
  // stayodds.com/link, whose button opens the app (a stayodds:// QR did nothing on Android, Oliver 18 Dec)
  if (kind === 'link') return `https://stayodds.com/link?${q}`;
  return `https://stayodds.com/join?${q}${tripName ? `&n=${encodeURIComponent(tripName)}` : ''}`;
}

/** the "Sync my devices" switch; the Passport's iCloud sync follows it too */
export const syncEnabled = async (): Promise<boolean> => (await readState()).enabled;

export async function setSyncEnabled(enabled: boolean) {
  const st = await readState();
  await writeState({ ...st, enabled });
  setStatus({ enabled });
  if (enabled) {
    void syncNow();
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      void (require('./cloudPassport') as typeof import('./cloudPassport')).syncPassport();
    } catch {}
  }
}

// ---- merging ----

function mergeTrips(local: TripCollection[], remote: TripCollection[], preferLocal: boolean): TripCollection[] {
  const byId = new Map<string, TripCollection>();
  for (const t of preferLocal ? remote : local) byId.set(t.id, t);
  for (const t of preferLocal ? local : remote) {
    const other = byId.get(t.id);
    byId.set(t.id, other ? { ...other, ...t, hotelIds: Array.from(new Set([...t.hotelIds, ...other.hotelIds])) } : t);
  }
  return Array.from(byId.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

function isPersonalDoc(v: unknown): v is PersonalDoc {
  return Boolean(v && typeof v === 'object' && Array.isArray((v as PersonalDoc).trips));
}

function isTripDoc(v: unknown): v is TripDoc {
  const t = (v as TripDoc | null)?.trip;
  return Boolean(t && typeof t.id === 'string' && Array.isArray(t.hotelIds));
}

// ---- the sync cycle ----

async function syncPersonal(shared: SharedMap) {
  if (!handlers) return;
  const st = await readState();
  if (!st.enabled) return;
  const space = await getPersonalSpace();
  const local = handlers.getLocal();
  const sharedIds = new Set(Object.keys(shared));
  const ownTrips = local.trips.filter((t) => t.id !== SHOWCASE_ID && !sharedIds.has(t.id));
  const meta = await readMeta();
  const ownMeta: Record<string, unknown> = {};
  for (const t of ownTrips) if (meta[t.id]) ownMeta[t.id] = meta[t.id];

  const remote = await getSpace(space);
  let remoteDoc = remote && isPersonalDoc(remote.data) ? remote.data : null;
  let remoteVersion = remote?.version ?? null;
  await adoptShared(remoteDoc, shared);
  // the other device's copy doesn't list a trip this phone shares yet (apps before this change): send ours
  const sharedMissing = Object.keys(shared).some((id) => !remoteDoc?.shared?.[id]);

  if (remoteDoc && remoteVersion !== st.version) {
    if (st.dirty) {
      // both sides changed: keep everything, this phone's edits win where they overlap
      const trips = mergeTrips(ownTrips, remoteDoc.trips, true);
      const shortlist = Array.from(new Set([...local.shortlist, ...remoteDoc.shortlist]));
      handlers.applyRemote({ shortlist, trips: [...trips, ...local.trips.filter((t) => t.id === SHOWCASE_ID || sharedIds.has(t.id))] });
      await writeMeta({ ...meta, ...remoteDoc.meta, ...ownMeta });
    } else {
      // only the other device changed: take its copy as it is (deletions included)
      handlers.applyRemote({
        shortlist: remoteDoc.shortlist,
        trips: [...remoteDoc.trips, ...local.trips.filter((t) => t.id === SHOWCASE_ID || sharedIds.has(t.id))],
      });
      await writeMeta({ ...meta, ...remoteDoc.meta });
      // still dirty when our shared trips are missing there, so the next run sends them (after this copy is in)
      await writeState({ ...st, version: remoteVersion, dirty: sharedMissing, lastSyncedAt: Date.now() });
      return;
    }
  } else if (!st.dirty && remoteDoc && !sharedMissing) {
    await writeState({ ...st, lastSyncedAt: Date.now() });
    return;
  }

  // push this phone's copy
  const fresh = handlers.getLocal();
  const freshMeta = await readMeta();
  const trips = fresh.trips.filter((t) => t.id !== SHOWCASE_ID && !sharedIds.has(t.id));
  const metaOut: Record<string, unknown> = {};
  for (const t of trips) if (freshMeta[t.id]) metaOut[t.id] = freshMeta[t.id];
  const doc: PersonalDoc = { v: 1, shortlist: fresh.shortlist, trips, meta: metaOut, updatedAt: Date.now(), shared: sharedSpaces(shared) };
  let put = await putSpace(space, 'personal', doc, remoteVersion);
  if (put.conflict && isPersonalDoc(put.data)) {
    remoteDoc = put.data;
    remoteVersion = put.version;
    const merged: PersonalDoc = {
      ...doc,
      trips: mergeTrips(doc.trips, remoteDoc.trips, true),
      shortlist: Array.from(new Set([...doc.shortlist, ...remoteDoc.shortlist])),
      meta: { ...remoteDoc.meta, ...doc.meta },
      shared: { ...(remoteDoc.shared ?? {}), ...(doc.shared ?? {}) },
    };
    put = await putSpace(space, 'personal', merged, remoteVersion);
  }
  if (!put.conflict) {
    await writeState({ ...st, version: put.version, dirty: false, lastSyncedAt: Date.now() });
  }
}

async function syncShared(shared: SharedMap) {
  if (!handlers || !Object.keys(shared).length) return;
  const meta = await readMeta();
  let metaChanged = false;
  let changed = false;
  for (const [tripId, entry] of Object.entries(shared)) {
    const local = handlers.getLocal().trips.find((t) => t.id === tripId);
    if (!local) {
      // a shared trip learnt from the other device: bring it onto this phone
      try {
        const remote = await getSpace(entry);
        if (remote && isTripDoc(remote.data)) {
          const doc = remote.data;
          applySharedTrip({ ...doc.trip, id: tripId });
          if (doc.meta) {
            meta[tripId] = doc.meta;
            metaChanged = true;
          }
          entry.version = remote.version;
          entry.lastHash = hash({ trip: { ...doc.trip, id: tripId }, meta: doc.meta ?? null });
          changed = true;
        }
      } catch {
        // try again next time
      }
      continue;
    }
    const localDoc = { trip: local, meta: meta[tripId] ?? null };
    const localHash = hash(localDoc);
    try {
      if (localHash !== entry.lastHash) {
        let put = await putSpace(entry, 'trip', { v: 1, ...localDoc, updatedAt: Date.now() }, entry.version);
        if (put.conflict && isTripDoc(put.data)) {
          const remote = put.data;
          const mergedTrip = mergeTrips([local], [remote.trip], true)[0];
          const doc = { trip: mergedTrip, meta: meta[tripId] ?? remote.meta ?? null };
          put = await putSpace(entry, 'trip', { v: 1, ...doc, updatedAt: Date.now() }, put.version);
          applySharedTrip(mergedTrip);
          entry.lastHash = hash(doc);
        } else {
          entry.lastHash = localHash;
        }
        if (!put.conflict) entry.version = put.version;
        changed = true;
      } else {
        const remote = await getSpace(entry);
        if (remote && remote.version !== entry.version && isTripDoc(remote.data)) {
          const doc = remote.data;
          applySharedTrip({ ...doc.trip, id: tripId });
          if (doc.meta) {
            meta[tripId] = doc.meta;
            metaChanged = true;
          }
          entry.version = remote.version;
          entry.lastHash = hash({ trip: { ...doc.trip, id: tripId }, meta: doc.meta ?? null });
          changed = true;
        }
      }
    } catch {
      // try again next time
    }
  }
  if (metaChanged) await writeMeta(meta);
  if (changed) await writeShared(shared);
}

function applySharedTrip(trip: TripCollection) {
  if (!handlers) return;
  const local = handlers.getLocal();
  const exists = local.trips.some((t) => t.id === trip.id);
  const trips = exists ? local.trips.map((t) => (t.id === trip.id ? { ...t, ...trip } : t)) : [trip, ...local.trips];
  handlers.applyRemote({ trips });
}

/** Runs one sync now (personal space, then shared trips). Safe to call often. */
export function syncNow(): Promise<void> {
  if (Platform.OS === 'web' || !handlers) return Promise.resolve();
  if (running) return running;
  setStatus({ busy: true, error: undefined });
  running = (async () => {
    try {
      const shared = await readShared();
      setStatus({ sharedCount: Object.keys(shared).length });
      await syncPersonal(shared);
      await syncShared(shared);
      const st = await readState();
      setStatus({ lastSyncedAt: st.lastSyncedAt, enabled: st.enabled });
    } catch (e) {
      setStatus({ error: e instanceof Error ? e.message : 'Sync failed' });
    } finally {
      setStatus({ busy: false });
      running = null;
    }
  })();
  return running;
}

/** Call after any local change to trips, shortlist or plans; pushes a few seconds later. */
export function noteLocalChange() {
  void readState().then((st) => writeState({ ...st, dirty: true }));
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), 3000);
}

/**
 * For a short time on 25 Dec 2026 an update could keep the Passport on our server ("My Passport too"). Oliver: "I'd rather
 * that information was not saved on the server but saved locally". Anyone who switched it on: our copy is emptied, the
 * phone keeps its own flights. Tried again at every start until the server says yes.
 */
async function clearPassportCopy() {
  const raw = await AsyncStorage.getItem(PASSPORT_KEY);
  if (!raw) return;
  const st = JSON.parse(raw) as { on?: boolean; wipe?: boolean; code?: string };
  if (st.on || st.wipe) {
    const personal = await getPersonalSpace();
    await putSpace({ code: st.code || `${personal.code}-log`, key: personal.key }, 'personal', { v: 1, off: true }, null);
  }
  await AsyncStorage.removeItem(PASSPORT_KEY);
}

/** Wires the engine to the app's store and starts syncing on open and whenever the app comes back. */
export function startSync(h: Handlers) {
  handlers = h;
  if (pendingImports.length) {
    const q = pendingImports.splice(0);
    q.forEach((x) => void importTripLocally(x.trip, x.meta));
  }
  if (started || Platform.OS === 'web') return;
  started = true;
  setTimeout(() => void syncNow(), 2500);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { (require('./cloudPassport') as typeof import('./cloudPassport')).startPassportSync(); } catch {}
  setTimeout(() => void clearPassportCopy().catch(() => undefined), 4000);
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void syncNow();
  });
  // shared trips stay in step while the app is open
  setInterval(() => {
    if (AppState.currentState === 'active') void syncNow();
  }, 45000);
}

// ---- trips planned on stayodds.com ----

const pendingImports: { trip: TripCollection; meta: Record<string, unknown> | null }[] = [];

/** Adds (or refreshes) a trip that arrived from the website's "Open in the app" link. Nothing goes to a server
 *  for the hand-over itself; the trip then syncs like any other trip on this phone. */
export async function importTripLocally(trip: TripCollection, meta: Record<string, unknown> | null) {
  if (!handlers) {
    pendingImports.push({ trip, meta });
    return;
  }
  applySharedTrip(trip);
  if (meta) {
    const all = await readMeta();
    all[trip.id] = meta;
    await writeMeta(all);
  }
  noteLocalChange();
}

// ---- shared trips ----

/** Makes a trip editable by anyone with the link, and returns the link to send. */
export async function shareTripForEditing(trip: TripCollection): Promise<string> {
  const shared = await readShared();
  let entry = shared[trip.id];
  if (!entry) {
    const space = newSpace();
    const meta = await readMeta();
    const doc = { trip, meta: meta[trip.id] ?? null };
    const put = await putSpace(space, 'trip', { v: 1, ...doc, updatedAt: Date.now() }, null);
    entry = { ...space, version: put.version, lastHash: hash(doc) };
    shared[trip.id] = entry;
    await writeShared(shared);
    noteLocalChange();
  }
  return spaceLink(entry, 'join', trip.name);
}

export async function isTripShared(tripId: string): Promise<boolean> {
  const shared = await readShared();
  return Boolean(shared[tripId]);
}

/** Opens a shared trip link: adds the trip to this phone and keeps it in step. Returns the trip id. */
export async function joinSharedTrip(space: SyncSpace): Promise<string | null> {
  const remote = await getSpace(space).catch(() => null);
  if (!remote || !isTripDoc(remote.data)) return null;
  const doc = remote.data;
  const shared = await readShared();
  const existingId = Object.entries(shared).find(([, e]) => e.code === space.code)?.[0];
  const tripId = existingId ?? doc.trip.id;
  shared[tripId] = { ...space, version: remote.version, lastHash: hash({ trip: { ...doc.trip, id: tripId }, meta: doc.meta ?? null }) };
  await writeShared(shared);
  applySharedTrip({ ...doc.trip, id: tripId });
  if (doc.meta) {
    const meta = await readMeta();
    meta[tripId] = doc.meta;
    await writeMeta(meta);
  }
  noteLocalChange();
  return tripId;
}

export async function stopSharingTrip(tripId: string) {
  const shared = await readShared();
  delete shared[tripId];
  await writeShared(shared);
}
