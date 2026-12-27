/**
 * Loads each hotel's usual weather by month (data/climate-year.json, about 450 KB, the same file for everyone) once and
 * keeps it on the phone. The figures are averages of past years, so a month-old copy is still right; it is fetched again
 * for new hotels.
 */
import { useEffect, useMemo, useState } from 'react';
import { LIVE_BASE_URL } from './api';
import { readBig, writeBig } from './bigStore';
import { hotelClimate, type ClimateFile, type HotelClimate } from './climateMath';

const KEY = 'stayodds_climate_year_v2'; // v2: with the sea (a copy without it would have stayed for a month)
const FRESH = 30 * 24 * 60 * 60 * 1000;
let file: ClimateFile | null = null;
let started: Promise<void> | null = null;
const listeners = new Set<() => void>();

const ok = (j: unknown): j is ClimateFile => {
  const f = j as ClimateFile | null;
  return Boolean(f && f.v === 1 && f.h && typeof f.h === 'object');
};
const put = (f: ClimateFile) => {
  file = f;
  listeners.forEach((l) => l());
};

function load(): Promise<void> {
  started ??= (async () => {
    let savedAt = 0;
    try {
      const raw = await readBig(KEY);
      const s = raw ? (JSON.parse(raw) as { at: number; f: unknown }) : null;
      if (s && ok(s.f)) {
        savedAt = s.at;
        put(s.f);
      }
    } catch {}
    if (savedAt && Date.now() - savedAt < FRESH) return;
    try {
      const r = await fetch(`${LIVE_BASE_URL}/data/climate-year.json`, { headers: { Accept: 'application/json' } });
      const j = r.ok ? await r.json() : null;
      if (!ok(j)) throw new Error('no file');
      put(j);
      await writeBig(KEY, JSON.stringify({ at: Date.now(), f: j }));
    } catch {
      started = null; // offline: the saved copy stays, and the next hotel page tries again
    }
  })();
  return started;
}

/** the file, for anything that isn't a screen (the phone's AI) */
export const climateFile = () => load().then(() => file);

export function useClimateFile(): ClimateFile | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    void load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return file;
}

export function useHotelClimate(id: string): HotelClimate | null {
  const f = useClimateFile();
  return useMemo(() => hotelClimate(f, id), [f, id]);
}
