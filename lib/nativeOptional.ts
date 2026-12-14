/**
 * Native extras added in build 1.3.6 (expo-brightness, expo-speech, expo-calendar, expo-notifications,
 * expo-store-review, expo-audio, expo-network). Their JS calls requireNativeModule() as soon as it is imported, which
 * throws on an older binary that doesn't have the native side. An over-the-air update can reach those older builds,
 * so every use goes through optionalPackage(): it checks the native module is really in this build first, and only
 * then require()s the package. On older builds, the web and Expo Go it returns null and the feature quietly hides.
 */
import { Platform } from 'react-native';

const seen: Record<string, boolean> = {};

/** Is the native module with this name in the running binary? */
export function hasNativeModule(name: string): boolean {
  if (name in seen) return seen[name];
  let ok = false;
  if (Platform.OS !== 'web') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { requireOptionalNativeModule } = require('expo-modules-core');
      ok = requireOptionalNativeModule(name) != null;
    } catch {
      ok = false;
    }
  }
  seen[name] = ok;
  return ok;
}

const loaded = new Map<string, unknown>();

/**
 * The package, or null when any of its native modules is missing. `load` must be a plain
 * `() => require('expo-xyz')` so Metro bundles it, while the require itself only runs here, after the check.
 */
export function optionalPackage<T>(nativeNames: string | string[], load: () => T): T | null {
  const names = Array.isArray(nativeNames) ? nativeNames : [nativeNames];
  const key = names.join('|');
  if (loaded.has(key)) return loaded.get(key) as T | null;
  let out: T | null = null;
  if (names.every(hasNativeModule)) {
    try {
      out = load();
    } catch {
      out = null;
    }
  }
  loaded.set(key, out);
  return out;
}
