import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const KEY = 'stayodds_recent_hotels_v1';
type Entry = { id: string; at: number };
const listeners = new Set<(list: Entry[]) => void>();

/** Remember a hotel the user opened (newest first, 12 kept). Stays on the device. */
export async function recordHotelView(id: string): Promise<void> {
  if (!id) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list: Entry[] = raw ? JSON.parse(raw) : [];
    const next = [{ id, at: Date.now() }, ...list.filter((e) => e && e.id !== id)].slice(0, 12);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    listeners.forEach((fn) => fn(next));
  } catch {
    // best effort
  }
}

/** Hotels the user opened recently, newest first. */
export function useRecentHotelViews(): Entry[] {
  const [list, setList] = useState<Entry[]>([]);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => alive && setList(raw ? JSON.parse(raw) : []))
      .catch(() => undefined);
    const fn = (l: Entry[]) => alive && setList(l);
    listeners.add(fn);
    return () => {
      alive = false;
      listeners.delete(fn);
    };
  }, []);
  return list;
}
