import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

/**
 * Settings, Data saving (Oliver, 30 Dec 2026: "what happens if someone doesn't have 1GB of storage available? Or wants to use
 * the app without downloading lots of photos?"). Two switches, both off until somebody turns them on:
 *  data:    the small photos built into the app instead of the full-size ones, and nothing fetched ahead (SafeImage)
 *  storage: iPhone and iPad keep saved photos under 300 MB (Android always stays under about 250 MB)
 * Each is a small file, read at once, so the first page after a start already knows.
 */
export type Saving = 'data' | 'storage';
export const PHOTO_LIMIT = 300 * 1024 * 1024;
const WEB = process.env.EXPO_OS === 'web';
const fileOf = (k: Saving) => new File(Paths.document, `stayodds_saving_${k}.txt`);
const read = (k: Saving): boolean => {
  try {
    return !WEB && fileOf(k).exists;
  } catch {
    return false;
  }
};
const on: Record<Saving, boolean> = { data: read('data'), storage: read('storage') };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const isSaving = (k: Saving): boolean => on[k];
const isData = () => on.data;
const isStorage = () => on.storage;
export const useSaving = (k: Saving): boolean => useSyncExternalStore(subscribe, k === 'data' ? isData : isStorage, k === 'data' ? isData : isStorage);
export function onSaving(l: () => void) {
  return subscribe(l);
}
export function setSaving(k: Saving, v: boolean) {
  on[k] = v;
  listeners.forEach((l) => l());
  try {
    const f = fileOf(k);
    if (v && !f.exists) f.create();
    if (!v && f.exists) f.delete();
  } catch {
    // no room for even an empty file: it holds until the app closes
  }
}
