import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { BRAND } from './brand';
import type { TripCollection } from './store';
import { dropDeleted, isDeleted, mergeDeletes, readDeletes, withoutDeleted, type TripDeletes } from './tripDeletes';
import { asTrip, contentKey, makeBase, mergeLists, mergePlans, mergeSides, mergeTripCopies, takeTheirs, type SyncBase } from './tripMerge';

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
const BASE_KEY = 'stayodds_sync_base_v1';
/** the saved hotels as both devices last had them, so one taken off stays off */
const BASE_LIST_KEY = 'stayodds_sync_base_list_v1';
const DELETED_KEY = 'stayodds_deleted_trips_v1';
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
  /** switched on here by hand: the next run may fill a copy that was deleted */
  refill?: boolean;
}

interface SharedEntry extends SyncSpace {
  version: number | null;
  lastHash: string;
  /** what both phones last had, to tell an added flight from a deleted one (only on this phone) */
  base?: { trip: TripCollection; meta: unknown };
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
  /** trips deleted (or brought back) and when, so a deletion reaches every device. Older apps ignore it. */
  deleted?: TripDeletes;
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
    if (shared[id] || isDeleted(deleted, id) || !sp || typeof sp.code !== 'string' || typeof sp.key !== 'string') continue;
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

async function readStateNow(): Promise<SyncState> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SyncState>) : {};
    return { version: v.version ?? null, dirty: v.dirty ?? true, lastSyncedAt: v.lastSyncedAt, enabled: v.enabled !== false, refill: v.refill === true };
  } catch {
    return { version: null, dirty: true, enabled: true };
  }
}

/** Changes some fields, one write at a time: a change made while a sync was finishing used to be marked as sent. */
let stateQueue: Promise<unknown> = Promise.resolve();
function patchState(patch: Partial<SyncState>): Promise<void> {
  const next = stateQueue.then(async () => {
    const now = await readStateNow();
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ ...now, ...patch })).catch(() => undefined);
  });
  stateQueue = next;
  return next;
}

async function readState(): Promise<SyncState> {
  await stateQueue;
  return readStateNow();
}

/** what each trip looked like at the last sync (lib/tripMerge.ts) */
async function readBase(): Promise<SyncBase> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(BASE_KEY)) || '{}');
    return v && typeof v === 'object' ? (v as SyncBase) : {};
  } catch {
    return {};
  }
}
const writeBase = (trips: TripCollection[], meta: Record<string, unknown>, shortlist: string[]) =>
  Promise.all([AsyncStorage.setItem(BASE_KEY, JSON.stringify(makeBase(trips, meta))), AsyncStorage.setItem(BASE_LIST_KEY, JSON.stringify(shortlist))]).catch(() => undefined);
async function readBaseList(): Promise<string[] | undefined> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(BASE_LIST_KEY)) || 'null');
    return Array.isArray(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** goes up with every change made on this device */
let edits = 0;

// ---- deleted trips ----

let deleted: TripDeletes = {};
let deletedLoaded: Promise<void> | null = null;

function loadDeleted(): Promise<void> {
  deletedLoaded ??= AsyncStorage.getItem(DELETED_KEY)
    .then((raw) => {
      deleted = mergeDeletes(readDeletes(raw ? JSON.parse(raw) : null), deleted);
    })
    .catch(() => undefined);
  return deletedLoaded;
}

async function saveDeleted(more: TripDeletes) {
  deleted = mergeDeletes(deleted, more);
  await loadDeleted();
  await AsyncStorage.setItem(DELETED_KEY, JSON.stringify(deleted)).catch(() => undefined);
}

/** The person deleted this trip here: it goes from all their devices. A shared trip stays with the people they share it
 *  with (its own space on the server is left alone). */
export function noteTripDeleted(tripId: string) {
  void saveDeleted({ [tripId]: Date.now() });
}

/** Joined again from its link, or sent again from the website. */
const noteTripBack = (tripId: string) => (isDeleted(deleted, tripId) ? saveDeleted({ [tripId]: -Date.now() }) : Promise.resolve());

/** Every change from a sync goes through here, so a deleted trip can't slip back in. */
function applyToStore(data: { shortlist?: string[]; trips: TripCollection[] }) {
  handlers?.applyRemote({ ...data, trips: withoutDeleted(data.trips, deleted) });
}

async function readShared(): Promise<SharedMap> {
  try {
    const raw = await AsyncStorage.getItem(SHARED_KEY);
    return raw ? dropDeleted(JSON.parse(raw) as SharedMap, deleted) : {};
  } catch {
    return {};
  }
}

async function writeShared(m: SharedMap) {
  await AsyncStorage.setItem(SHARED_KEY, JSON.stringify(dropDeleted(m, deleted))).catch(() => undefined);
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
  await AsyncStorage.setItem(TRIP_META_KEY, JSON.stringify(dropDeleted(meta, deleted))).catch(() => undefined);
  metaListeners.forEach((l) => l());
  // dates from iCloud or a trip partner: the widgets hear about them on every page, not only with the trip planner open
  // (Oliver, 28 Dec 2026: the widget stayed on the old trip)
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {}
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
      await patchState({ version: null, dirty: true });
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
  await patchState({ version: null, dirty: true, enabled: true, refill: true });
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
  await patchState({ enabled, refill: enabled });
  setStatus({ enabled });
  if (enabled) {
    void syncNow();
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      void (require('./cloudPassport') as typeof import('./cloudPassport')).syncPassport();
    } catch {}
  }
}

/**
 * "Delete my copy" (1 Jan 2027, after somebody asked on Reddit where their flight had come back from): the person's trips,
 * flights and saved hotels are emptied on the server and sync goes off on all their devices. What is on the phone stays, and a
 * trip shared with somebody stays with them. False when there was no internet: then nothing has changed.
 */
export async function deleteServerCopy(): Promise<boolean> {
  const { enabled } = await readState();
  if (pushTimer) clearTimeout(pushTimer);
  // off first, so nothing can go up again behind it
  await patchState({ enabled: false, refill: false });
  setStatus({ enabled: false, error: undefined });
  try {
    if (running) await running;
    const space = await getPersonalSpace();
    if (await getSpace(space)) await putSpace(space, 'personal', GONE, null);
    await patchState({ version: null, dirty: true, lastSyncedAt: undefined });
    setStatus({ enabled: false, lastSyncedAt: undefined });
    return true;
  } catch {
    await patchState({ enabled });
    setStatus({ enabled });
    return false;
  }
}

// ---- merging ----

function isPersonalDoc(v: unknown): v is PersonalDoc {
  return Boolean(v && typeof v === 'object' && Array.isArray((v as PersonalDoc).trips));
}

/** what is left on the server after "Delete my copy": nothing of the person's, only the note that it is gone, so their other
 *  devices stop too instead of sending it all back */
const GONE = { v: 1, gone: true } as const;
const isGone = (v: unknown) => Boolean(v && typeof v === 'object' && (v as { gone?: unknown }).gone === true);

function isTripDoc(v: unknown): v is TripDoc {
  const t = (v as TripDoc | null)?.trip;
  return Boolean(t && typeof t.id === 'string' && Array.isArray(t.hotelIds));
}

// ---- the sync cycle ----

async function syncPersonal(shared: SharedMap, tries = 0): Promise<void> {
  if (!handlers) return;
  if (!(await readState()).enabled) return;
  const space = await getPersonalSpace();
  const remote = await getSpace(space);
  const remoteDoc = remote && isPersonalDoc(remote.data) ? remote.data : null;
  const remoteVersion = remote?.version ?? null;
  // read after the download, so a change made while it ran counts
  const st = await readState();
  if (!st.enabled) return;
  if (isGone(remote?.data) && !st.refill) {
    // deleted from another device, or before the app was installed again: nothing goes up until it is switched on by hand
    await patchState({ enabled: false, version: null, dirty: true, lastSyncedAt: undefined });
    setStatus({ enabled: false, lastSyncedAt: undefined });
    return;
  }

  // deletions first, both ways
  const theirDeletes = readDeletes(remoteDoc?.deleted);
  if (Object.keys(theirDeletes).length) await saveDeleted(theirDeletes);
  const goneShared = Object.keys(shared).filter((id) => isDeleted(deleted, id));
  for (const id of goneShared) delete shared[id];
  if (goneShared.length) await writeShared(shared);

  const sharedIds = new Set(Object.keys(shared));
  const notOurs = (t: TripCollection) => t.id === SHOWCASE_ID || sharedIds.has(t.id);
  await adoptShared(remoteDoc, shared);
  // the other device's copy doesn't list a trip this phone shares yet, or still has one deleted here (apps before this
  // change): send ours
  const theirsIsBehind =
    Object.keys(shared).some((id) => !remoteDoc?.shared?.[id]) ||
    Object.entries(deleted).some(([id, at]) => theirDeletes[id] !== at) ||
    Boolean(remoteDoc?.trips.some((t) => isDeleted(deleted, t.id)));

  if (remoteDoc && remoteVersion !== st.version) {
    if (st.dirty) {
      // both sides changed: keep everything not deleted, each trip from the side that changed it
      const base = await readBase();
      // asked again: a trip made here while we waited is in it too (1 Jan 2027)
      const now = handlers.getLocal().trips, plansNow = await readMeta();
      const ownPlans = Object.fromEntries(now.filter((t) => !notOurs(t) && plansNow[t.id]).map((t) => [t.id, plansNow[t.id]]));
      const { trips, meta: plans } = mergeSides({ trips: now.filter((t) => !notOurs(t)), meta: ownPlans }, { trips: remoteDoc.trips, meta: remoteDoc.meta ?? {} }, base);
      const shortlist = mergeLists(await readBaseList(), handlers.getLocal().shortlist, remoteDoc.shortlist);
      applyToStore({ shortlist, trips: [...trips, ...now.filter(notOurs)] });
      await writeMeta({ ...plansNow, ...plans });
    } else {
      // only the other device changed: take its copy as it is (deletions included, but never a trip nobody deleted)
      const now = handlers.getLocal().trips;
      const { trips, kept } = takeTheirs(withoutDeleted(now, deleted).filter((t) => !notOurs(t) && !shared[t.id]), remoteDoc.trips);
      applyToStore({ shortlist: remoteDoc.shortlist, trips: [...trips, ...now.filter(notOurs)] });
      await writeMeta({ ...(await readMeta()), ...remoteDoc.meta });
      await writeBase(remoteDoc.trips, remoteDoc.meta ?? {}, remoteDoc.shortlist);
      // still to send when theirs is behind, so the next run does it (after this copy is in)
      await patchState({ version: remoteVersion, lastSyncedAt: Date.now(), ...(theirsIsBehind || kept ? { dirty: true } : {}) });
      return;
    }
  } else if (!st.dirty && remoteDoc && !theirsIsBehind) {
    await patchState({ lastSyncedAt: Date.now() });
    return;
  }

  // push this phone's copy
  const seen = edits;
  const freshMeta = await readMeta();
  const fresh = handlers.getLocal();
  const trips = withoutDeleted(fresh.trips, deleted).filter((t) => t.id !== SHOWCASE_ID && !shared[t.id]);
  const metaOut: Record<string, unknown> = {};
  for (const t of trips) if (freshMeta[t.id]) metaOut[t.id] = freshMeta[t.id];
  const doc: PersonalDoc = { v: 1, shortlist: fresh.shortlist, trips, meta: metaOut, updatedAt: Date.now(), shared: sharedSpaces(shared), deleted };
  const put = await putSpace(space, 'personal', doc, remoteVersion);
  if (put.conflict) {
    // another device saved in between: start again from its copy, so its changes come onto this phone too
    await patchState({ dirty: true });
    if (tries < 3) return syncPersonal(shared, tries + 1);
    return;
  }
  await writeBase(trips, metaOut, doc.shortlist);
  await patchState({ version: put.version, lastSyncedAt: Date.now(), refill: false, ...(edits === seen ? { dirty: false } : {}) });
}

/** the same copy: saved marks from before 1 Jan 2027 were made by field order */
const docKey = (doc: { trip: TripCollection; meta: unknown }) => contentKey({ trip: doc.trip, meta: doc.meta ?? null });
const unchanged = (doc: { trip: TripCollection; meta: unknown }, entry: SharedEntry) => entry.lastHash === docKey(doc) || entry.lastHash === hash(doc);

async function syncShared(shared: SharedMap) {
  if (!handlers || !Object.keys(shared).length) return;
  const meta = await readMeta();
  // plans that came in, and what this phone had when we asked
  const came: Record<string, { now: unknown; had: unknown }> = {};
  let changed = false;
  /** their copy onto this phone, and remembered as the one both have */
  const take = (tripId: string, entry: SharedEntry, doc: { trip: TripCollection; meta?: unknown }, version: number | null, had?: TripCollection) => {
    const trip = asTrip({ ...doc.trip, id: tripId });
    applySharedTrip(trip, had);
    if (doc.meta) came[tripId] = { now: doc.meta, had: meta[tripId] ?? null };
    entry.version = version;
    entry.base = { trip, meta: doc.meta ?? null };
    entry.lastHash = docKey(entry.base);
    changed = true;
  };
  for (const [tripId, entry] of Object.entries(shared)) {
    if (isDeleted(deleted, tripId)) continue;
    const local = handlers.getLocal().trips.find((t) => t.id === tripId);
    try {
      if (!local) {
        // a shared trip learnt from the other device: bring it onto this phone
        const remote = await getSpace(entry);
        if (remote && isTripDoc(remote.data)) take(tripId, entry, remote.data, remote.version);
        continue;
      }
      const localDoc = { trip: local, meta: meta[tripId] ?? null };
      if (unchanged(localDoc, entry)) {
        const remote = await getSpace(entry);
        if (remote && remote.version !== entry.version && isTripDoc(remote.data)) take(tripId, entry, remote.data, remote.version, local);
        continue;
      }
      const put = await putSpace(entry, 'trip', { v: 1, ...localDoc, updatedAt: Date.now() }, entry.version);
      if (!put.conflict) {
        entry.version = put.version;
        entry.base = localDoc;
        entry.lastHash = docKey(localDoc);
        changed = true;
      } else if (isTripDoc(put.data)) {
        // both changed it: every change is kept, and the result goes out
        const theirs = { ...put.data.trip, id: tripId };
        const doc = { trip: mergeTripCopies(entry.base?.trip, local, theirs), meta: mergePlans(entry.base?.meta ?? undefined, localDoc.meta, put.data.meta ?? null) ?? null };
        const again = await putSpace(entry, 'trip', { v: 1, ...doc, updatedAt: Date.now() }, put.version);
        // somebody saved once more in between: nothing is marked as sent, so the next run merges again
        if (!again.conflict) take(tripId, entry, doc, again.version, local);
      }
    } catch {
      // try again next time
    }
  }
  if (Object.keys(came).length) {
    // read again: a flight added, moved or deleted here while we waited for the network counts too (31 Dec 2026)
    const latest = await readMeta();
    for (const [id, c] of Object.entries(came)) {
      const here = latest[id] ?? null;
      latest[id] = contentKey(here) === contentKey(c.had) ? c.now : mergePlans(c.had ?? {}, here, c.now);
    }
    await writeMeta(latest);
  }
  if (changed) await writeShared(shared);
}

/** `had` is this phone's trip when we asked: a change made while we waited is kept */
function applySharedTrip(trip: TripCollection, had?: TripCollection) {
  if (!handlers) return;
  const local = handlers.getLocal();
  const exists = local.trips.some((t) => t.id === trip.id);
  const put = (t: TripCollection) => (had && contentKey(t) !== contentKey(had) ? mergeTripCopies(had, t, trip) : asTrip({ ...t, ...trip, flightOnly: trip.flightOnly }));
  const trips = exists ? local.trips.map((t) => (t.id === trip.id ? put(t) : t)) : [trip, ...local.trips];
  applyToStore({ trips });
}

/** Runs one sync now (personal space, then shared trips). Safe to call often. */
export function syncNow(): Promise<void> {
  if (Platform.OS === 'web' || !handlers) return Promise.resolve();
  if (running) return running;
  setStatus({ busy: true, error: undefined });
  running = (async () => {
    try {
      await loadDeleted();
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
  edits++;
  void patchState({ dirty: true });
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
  await loadDeleted();
  await noteTripBack(trip.id);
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
    // a flight on its own that you plan with somebody is a trip from now on, on both phones
    const doc = { trip: asTrip(trip), meta: meta[trip.id] ?? null };
    const put = await putSpace(space, 'trip', { v: 1, ...doc, updatedAt: Date.now() }, null);
    entry = { ...space, version: put.version, lastHash: docKey(doc), base: doc };
    shared[trip.id] = entry;
    await writeShared(shared);
    if (trip.flightOnly) applySharedTrip(doc.trip);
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
  await loadDeleted();
  const shared = await readShared();
  const existingId = Object.entries(shared).find(([, e]) => e.code === space.code)?.[0];
  const tripId = existingId ?? doc.trip.id;
  await noteTripBack(tripId);
  const joined = { trip: asTrip({ ...doc.trip, id: tripId }), meta: doc.meta ?? null };
  shared[tripId] = { ...space, version: remote.version, lastHash: docKey(joined), base: joined };
  await writeShared(shared);
  applySharedTrip(joined.trip);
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
