/**
 * "Plan together" (SharePlay, build 1.3.4+, iPhone and iPad on iOS 15+). On a FaceTime call (or SharePlay in
 * Messages) everyone with StayOdds sees the same trip live: its hotels, which hotel someone has opened, hotels
 * anyone adds, and a heart per person per hotel.
 *
 * Native side: modules/stayodds-shareplay (GroupActivities). It only sends small JSON messages; the shared trip
 * lives here, in memory, and is merged on every phone (hotels are only ever added, votes keep each person's newest
 * set), so phones that join late or miss a message still end up the same.
 *
 * Older builds, Android (no SharePlay there, and no free equivalent) and the web have no native module, so
 * isSharePlaySupported() is false and the "Plan together" button is simply not shown.
 */
import { Platform } from 'react-native';

export interface SharedTrip {
  id: string;
  name: string;
  hotelIds: string[];
}

export interface SharePlayState {
  supported: boolean;
  onCall: boolean;
  active: boolean;
  /** people in the session, you included */
  participants: number;
  localId: string;
  /** this phone started the session */
  isHost: boolean;
  trip: SharedTrip | null;
  /** participant id -> that person's hearts (v = their own counter, newest wins) */
  votes: Record<string, { v: number; ids: string[] }>;
  /** start() is waiting for the system */
  starting: boolean;
}

/** A session that ended, waiting for the trip page to offer "keep a copy". */
export interface EndedSession {
  trip: SharedTrip;
  wasHost: boolean;
}

type Msg =
  | { k: 'hello' }
  | { k: 'snap'; trip: SharedTrip; votes: SharePlayState['votes']; host?: boolean }
  | { k: 'open'; id: string }
  | { k: 'add'; id: string }
  | { k: 'vote'; ids: string[]; v: number };

type Sub = { remove: () => void };
type NativeSharePlay = {
  isAvailable?: () => boolean;
  getState?: () => Promise<{ available?: boolean; onCall?: boolean; active?: boolean; participants?: number; localId?: string; tripId?: string; tripName?: string }>;
  start?: (tripId: string, name: string, hotelIds: string[]) => Promise<string>;
  send?: (json: string) => Promise<boolean>;
  leave?: (forEveryone: boolean) => Promise<void>;
  addListener?: (event: string, cb: (e: Record<string, unknown>) => void) => Sub;
};

let cached: NativeSharePlay | null | undefined;
function mod(): NativeSharePlay | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsSharePlay') as NativeSharePlay | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** True on builds with the SharePlay module (iOS 15+). Android and older builds: false, so the button hides. */
export function isSharePlaySupported(): boolean {
  try {
    return Boolean(mod()?.isAvailable?.());
  } catch {
    return false;
  }
}

const EMPTY: SharePlayState = {
  supported: false,
  onCall: false,
  active: false,
  participants: 0,
  localId: 'me',
  isHost: false,
  trip: null,
  votes: {},
  starting: false,
};

let state: SharePlayState = EMPTY;
let ended: EndedSession | null = null;
let pendingStart: SharedTrip | null = null;
let myVoteCounter = 0;
const listeners = new Set<() => void>();
const openListeners = new Set<(hotelId: string) => void>();

function set(patch: Partial<SharePlayState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getSharePlayState(): SharePlayState {
  return state;
}

export function subscribeSharePlay(l: () => void): () => void {
  ensureStarted();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Someone on the call opened a hotel: the trip page navigates there. */
export function onRemoteOpen(cb: (hotelId: string) => void): () => void {
  openListeners.add(cb);
  return () => {
    openListeners.delete(cb);
  };
}

/** The session that just ended, once (whoever takes it offers "keep a copy"). */
export function takeEndedSession(): EndedSession | null {
  const e = ended;
  ended = null;
  return e;
}

function send(m: Msg) {
  const n = mod();
  if (!n?.send || !state.active) return;
  n.send(JSON.stringify(m)).catch(() => {});
}

function snapshot(): Msg | null {
  if (!state.trip) return null;
  return { k: 'snap', trip: state.trip, votes: state.votes, host: state.isHost };
}

function addIds(trip: SharedTrip, ids: string[]): SharedTrip {
  const have = new Set(trip.hotelIds);
  const extra = ids.filter((id) => typeof id === 'string' && id && !have.has(id));
  return extra.length ? { ...trip, hotelIds: [...trip.hotelIds, ...extra] } : trip;
}

function mergeVotes(a: SharePlayState['votes'], b: SharePlayState['votes']): SharePlayState['votes'] {
  const out = { ...a };
  for (const [pid, vv] of Object.entries(b || {})) {
    if (!vv || !Array.isArray(vv.ids)) continue;
    if (!out[pid] || (vv.v ?? 0) > (out[pid].v ?? 0)) out[pid] = { v: vv.v ?? 0, ids: vv.ids.filter((x) => typeof x === 'string') };
  }
  return out;
}

function handleMessage(json: string, from: string) {
  let m: Msg;
  try {
    m = JSON.parse(json) as Msg;
  } catch {
    return;
  }
  if (!m || typeof m !== 'object') return;
  switch (m.k) {
    case 'hello': {
      // answer with what we have; merging is harmless if several phones answer
      const s = snapshot();
      if (s && state.trip?.hotelIds.length) setTimeout(() => send(s), state.isHost ? 0 : 150 + Math.random() * 400);
      break;
    }
    case 'snap': {
      if (!m.trip?.id) break;
      const base: SharedTrip = state.trip ?? { id: m.trip.id, name: m.trip.name, hotelIds: [] };
      let trip = addIds(base, Array.isArray(m.trip.hotelIds) ? m.trip.hotelIds : []);
      if (m.host && m.trip.name) trip = { ...trip, name: m.trip.name };
      set({ trip, votes: mergeVotes(state.votes, m.votes) });
      break;
    }
    case 'add': {
      if (state.trip && m.id) set({ trip: addIds(state.trip, [m.id]) });
      break;
    }
    case 'vote': {
      if (!Array.isArray(m.ids)) break;
      set({ votes: mergeVotes(state.votes, { [from]: { v: m.v ?? 0, ids: m.ids } }) });
      break;
    }
    case 'open': {
      if (typeof m.id === 'string' && m.id) openListeners.forEach((l) => l(m.id));
      break;
    }
  }
}

function joined(e: Record<string, unknown>) {
  const tripId = String(e.tripId ?? '');
  const tripName = String(e.tripName ?? '');
  const isHost = Boolean(pendingStart && pendingStart.id === tripId);
  const trip: SharedTrip = isHost && pendingStart ? pendingStart : state.trip?.id === tripId ? state.trip : { id: tripId, name: tripName, hotelIds: [] };
  pendingStart = null;
  set({
    active: true,
    starting: false,
    isHost,
    participants: Number(e.participants ?? 1) || 1,
    localId: String(e.localId ?? 'me'),
    trip,
    votes: state.trip?.id === tripId ? state.votes : {},
  });
  // everyone asks for the trip; the host also sends it straight away
  send({ k: 'hello' });
  const s = snapshot();
  if (isHost && s) send(s);
}

let started = false;
function ensureStarted() {
  if (started) return;
  started = true;
  const n = mod();
  if (!n) return;
  state = { ...state, supported: isSharePlaySupported() };
  try {
    n.addListener?.('onSessionJoined', joined);
    n.addListener?.('onSessionEnded', () => {
      if (state.trip && state.trip.hotelIds.length) ended = { trip: state.trip, wasHost: state.isHost };
      set({ active: false, participants: 0, isHost: false, trip: null, votes: {}, starting: false });
    });
    n.addListener?.('onParticipantsChanged', (e) => {
      const count = Number(e.participants ?? 0) || 0;
      const grew = count > state.participants;
      set({ participants: count });
      // someone new: the host brings them up to date
      if (grew && state.isHost) {
        const s = snapshot();
        if (s) send(s);
      }
    });
    n.addListener?.('onMessage', (e) => handleMessage(String(e.json ?? ''), String(e.from ?? '')));
    n.addListener?.('onCallChanged', (e) => set({ onCall: Boolean(e.onCall) }));
  } catch {
    // no events: the button still starts SharePlay, the live bar just won't update
  }
  n.getState?.()
    .then((s) => {
      if (!s) return;
      set({ onCall: Boolean(s.onCall) });
      if (s.active) joined(s as Record<string, unknown>);
    })
    .catch(() => {});
}

/**
 * Starts "Plan together" for a trip. On a call the system asks to start SharePlay; with no call Apple's sheet
 * opens to pick people in FaceTime or Messages. Returns started / sheet / cancelled / disabled / no-call /
 * unavailable / error.
 */
export async function startSharePlay(trip: SharedTrip): Promise<string> {
  ensureStarted();
  const n = mod();
  if (!n?.start) return 'unavailable';
  pendingStart = { id: trip.id, name: trip.name, hotelIds: [...trip.hotelIds] };
  set({ starting: true });
  try {
    const r = await n.start(trip.id, trip.name, trip.hotelIds);
    if (r !== 'started' && r !== 'sheet') pendingStart = null;
    return r;
  } catch {
    pendingStart = null;
    return 'error';
  } finally {
    set({ starting: false });
  }
}

/** Opens a hotel on everyone's phone (the caller opens it on this one). */
export function shareOpenHotel(hotelId: string) {
  send({ k: 'open', id: hotelId });
}

/** Adds hotels to the shared trip, for everyone. */
export function shareAddHotels(ids: string[]) {
  if (!state.trip) return;
  const next = addIds(state.trip, ids);
  if (next === state.trip) return;
  const added = next.hotelIds.filter((id) => !state.trip!.hotelIds.includes(id));
  set({ trip: next });
  added.forEach((id) => send({ k: 'add', id }));
}

/** Hearts or un-hearts a hotel for this person. */
export function toggleShareVote(hotelId: string) {
  const me = state.localId;
  const mine = state.votes[me]?.ids ?? [];
  const ids = mine.includes(hotelId) ? mine.filter((x) => x !== hotelId) : [...mine, hotelId];
  myVoteCounter = Math.max(myVoteCounter, state.votes[me]?.v ?? 0) + 1;
  set({ votes: { ...state.votes, [me]: { v: myVoteCounter, ids } } });
  send({ k: 'vote', ids, v: myVoteCounter });
}

/** Hearts per hotel, and whether this person hearted it. */
export function votesFor(s: SharePlayState, hotelId: string): { count: number; mine: boolean } {
  let count = 0;
  for (const v of Object.values(s.votes)) if (v.ids.includes(hotelId)) count++;
  return { count, mine: Boolean(s.votes[s.localId]?.ids.includes(hotelId)) };
}

export async function leaveSharePlay(forEveryone = false) {
  try {
    await mod()?.leave?.(forEveryone);
  } catch {
    // ignore
  }
}
