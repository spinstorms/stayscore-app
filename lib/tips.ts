/**
 * One-time tips (like Apple's TipKit, on iPhone and Android): a short, friendly hint shown at the moment it helps,
 * once per person. Each tip has a rule for when it may show (the screen passes `when`), and is never shown again after
 * "Got it", ✕ or doing the thing it describes (call markTipDone).
 *
 * - Saved under the same AsyncStorage prefix as components/FeatureTip.tsx (stayodds_tip_v1_<id>), so the Guide's
 *   "bring tips back" (resetFeatureTips) brings these back too.
 * - Never before the welcome tour has been seen, and only ONE of these tips per app session, so there's never a wall
 *   of hints.
 * - Mounted with <TipBubble tip="..." when={...} /> (components/TipBubble.tsx).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { demoLiveKind, isDemoLeg, onDemoLiveChange, readTripMeta } from './demoTrip';
import { onFlightBoard } from './flightBoard';
import { legTimes, useHomeTimeZone } from './homeTime';
import { useFoldablePosture } from './layout';
import { usePrivacyFold } from './privacyFold';
import type { TransportLeg } from './tripExport';

const PREFIX = 'stayodds_tip_v1_';
const WELCOME_SEEN_KEY = 'stayodds_welcome_tour_v1';

export type TipId = 'tent-flight-board' | 'book-trip-journal' | 'fold-hide-prices';

export type TipIcon = 'tent' | 'book' | 'fold';

export type TipDef = { id: TipId; title: string; message: string; icon: TipIcon };

export const TIPS: Record<TipId, TipDef> = {
  'tent-flight-board': {
    id: 'tent-flight-board',
    title: 'Your flight board',
    message: 'Stand your phone up like a tent to open the flight board.',
    icon: 'tent',
  },
  'book-trip-journal': {
    id: 'book-trip-journal',
    title: 'Your trip, day by day',
    message: 'Open your phone like a book on a trip for a day-by-day journal.',
    icon: 'book',
  },
  'fold-hide-prices': {
    id: 'fold-hide-prices',
    title: 'Keep prices private',
    message: 'Half close your phone to hide prices. Open it fully and they come straight back.',
    icon: 'fold',
  },
};

// ---- shared state: which tips are done, and the one tip this session may show ----
let done = new Set<TipId>();
let loaded = false;
let welcomed = false;
/** the tip showing (or shown) this session; only one per session */
let sessionTip: TipId | null = null;
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

let loading: Promise<void> | null = null;
/** Reads which tips are done from the phone. Runs again each time a TipBubble mounts, so a Guide reset is seen. */
export function loadTips(): Promise<void> {
  if (loading) return loading;
  const ids = Object.keys(TIPS) as TipId[];
  loading = AsyncStorage.multiGet([WELCOME_SEEN_KEY, ...ids.map((id) => PREFIX + id)])
    .then((pairs) => {
      welcomed = Boolean(pairs[0]?.[1]);
      const next = new Set<TipId>();
      pairs.slice(1).forEach(([key, value]) => {
        if (value) next.add(key.slice(PREFIX.length) as TipId);
      });
      // tips brought back from the Guide: let one show again this session
      if (sessionTip && !next.has(sessionTip) && done.has(sessionTip)) sessionTip = null;
      done = next;
      loaded = true;
    })
    .catch(() => {
      loaded = false;
    })
    .finally(() => {
      loading = null;
      emit();
    });
  return loading;
}

/** The person has seen it or done what it says: never show this tip again. */
export function markTipDone(id: TipId): void {
  if (done.has(id)) return;
  done.add(id);
  emit();
  void AsyncStorage.setItem(PREFIX + id, String(Date.now())).catch(() => undefined);
}

/**
 * Whether a tip should show now. `when` is the screen's own rule (a flight soon, a foldable...). The first eligible
 * tip of the session claims the slot; it stays until dismissed, then no other tip shows until the app is opened again.
 */
export function useTip(id: TipId, when: boolean): { visible: boolean; dismiss: () => void } {
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (Platform.OS !== 'web') void loadTips();
  }, []);
  const privacyOn = useDoneSignals(id);
  const eligible = Platform.OS !== 'web' && loaded && welcomed && when && privacyOn && !done.has(id);
  const free = sessionTip === null || sessionTip === id;
  useEffect(() => {
    if (eligible && sessionTip === null) {
      sessionTip = id;
      emit();
    }
  }, [eligible, id]);
  return { visible: eligible && free && sessionTip === id, dismiss: () => markTipDone(id) };
}

/**
 * Doing the gesture counts as having learnt the tip (TipKit's "invalidate on action"): tent pose or the flight board
 * opening, book pose, or prices hidden by the half-closed hinge. Returns false when the price privacy fold is turned
 * off, so the price tip doesn't promise something that won't happen.
 */
function useDoneSignals(id: TipId): boolean {
  const { isBook, isTabletop } = useFoldablePosture();
  const privacy = usePrivacyFold();
  useEffect(() => {
    if (id === 'tent-flight-board' && isTabletop) markTipDone(id);
    if (id === 'book-trip-journal' && isBook) markTipDone(id);
  }, [id, isBook, isTabletop]);
  useEffect(() => {
    if (id === 'fold-hide-prices' && privacy.hidden) markTipDone(id);
  }, [id, privacy.hidden]);
  useEffect(() => {
    if (id !== 'tent-flight-board') return;
    return onFlightBoard((open) => {
      if (open) markTipDone(id);
    });
  }, [id]);
  return id !== 'fold-hide-prices' || privacy.enabled;
}

// ---- rules used by the screens ----

/** True on a phone with a hinge (iPhone Duo, Galaxy Z Fold, Pixel Fold). */
export function useIsFoldable(): boolean {
  return useFoldablePosture().hinge != null;
}

/** True when a real flight leaves within `days` days, or the demo flight is playing. Checked every 5 minutes. */
export function useFlightSoon(days = 2): boolean {
  const homeZone = useHomeTimeZone();
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    let alive = true;
    const look = async () => {
      try {
        if ((await demoLiveKind()) === 'flight') {
          if (alive) setSoon(true);
          return;
        }
        const meta: Record<string, any> = readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2'));
        const now = Date.now();
        let found = false;
        for (const m of Object.values(meta || {})) {
          const legs = [m?.arrivalLeg, ...Object.values(m?.legsByPair || {}), m?.departureLeg].filter(Boolean) as TransportLeg[];
          for (const leg of legs) {
            if (leg.mode !== 'flight' || !leg.date || !leg.departTime || isDemoLeg(leg)) continue;
            const dep = legTimes(leg, homeZone).depart?.getTime();
            if (dep && dep > now - 3 * 3600000 && dep - now < days * 86400000) found = true;
          }
        }
        if (alive) setSoon(found);
      } catch {
        // leave it as it was
      }
    };
    void look();
    const off = onDemoLiveChange(() => void look());
    const id = setInterval(() => void look(), 5 * 60_000);
    return () => {
      alive = false;
      off();
      clearInterval(id);
    };
  }, [homeZone, days]);
  return soon;
}
