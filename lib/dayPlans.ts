import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { SHOWCASE_DEMO_PLANS, SHOWCASE_ID, type DayPlan } from './demoTrip';

export type { DayPlan } from './demoTrip';

/**
 * Day plans for the trip journal (Duo book mode, Oliver 12 Dec 2026): a few things to do each day of a trip, with an
 * optional time and place. Kept on this phone only, under their own key, so they never go into the synced trip plans
 * (stayodds_trip_plan_meta_v2) or anywhere online. The example trip shows example plans until you change them.
 */
const KEY = 'stayodds_trip_day_plans_v1';

type PlanMap = Record<string, DayPlan[]>;
let cache: PlanMap | null = null;
const listeners = new Set<() => void>();

async function readAll(): Promise<PlanMap> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const p = raw ? JSON.parse(raw) : {};
    cache = p && typeof p === 'object' ? (p as PlanMap) : {};
  } catch {
    cache = {};
  }
  return cache;
}

/** A trip's plans: what was saved, else the examples for the example trip, else none. Examples only ever go to the example trip. */
function plansFor(map: PlanMap, tripId: string): DayPlan[] {
  const saved = map[tripId];
  if (Array.isArray(saved)) return tripId === SHOWCASE_ID ? saved : saved.filter((p) => !p.demo);
  return tripId === SHOWCASE_ID ? SHOWCASE_DEMO_PLANS : [];
}

export async function saveDayPlans(tripId: string, plans: DayPlan[]): Promise<void> {
  const all = await readAll();
  // examples stay with the example trip
  const clean = tripId === SHOWCASE_ID ? plans : plans.filter((p) => !p.demo);
  cache = { ...all, [tripId]: clean };
  listeners.forEach((f) => f());
  await AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => undefined);
}

/** Earliest first; plans with no time go after the timed ones. */
export function sortPlans(list: DayPlan[]): DayPlan[] {
  return [...list].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title));
}

/** "9.30", "0930", "9:5"... to "09:30"; null when it can't be read as a time of day. */
export function normaliseTime(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?:[:.h ]?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export const newPlanId = () => `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/** The trip's plans, kept up to date as they change. */
export function useDayPlans(tripId: string | undefined): { plans: DayPlan[]; save: (next: DayPlan[]) => void } {
  const [plans, setPlans] = useState<DayPlan[]>(() => (cache && tripId ? plansFor(cache, tripId) : []));
  useEffect(() => {
    if (!tripId) return;
    let live = true;
    const load = () => void readAll().then((m) => live && setPlans(plansFor(m, tripId)));
    load();
    listeners.add(load);
    return () => {
      live = false;
      listeners.delete(load);
    };
  }, [tripId]);
  return { plans, save: (next) => (tripId ? void saveDayPlans(tripId, next) : undefined) };
}
