import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Trip countdown on the Lock Screen (Live Activity on iPhone, live notification on Android): starts by itself on
 * trip days unless switched off here. Apple's guidance: let people turn a Live Activity off inside the app, so they
 * don't switch off Live Activities for StayOdds altogether in Settings. Starting one yourself (the trip planner's
 * button, Siri, the Action button, the Watch) still works when this is off.
 */
const KEY = 'stayodds_auto_live_v1';
let cached: boolean | null = null;
const listeners = new Set<(on: boolean) => void>();

export async function autoLiveEnabled(): Promise<boolean> {
  if (cached != null) return cached;
  try {
    cached = (await AsyncStorage.getItem(KEY)) !== 'off';
  } catch {
    cached = true;
  }
  return cached;
}

export async function setAutoLiveEnabled(on: boolean): Promise<void> {
  cached = on;
  listeners.forEach((l) => l(on));
  try {
    await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // keep the in-memory choice
  }
}

export function onAutoLiveChange(cb: (on: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
