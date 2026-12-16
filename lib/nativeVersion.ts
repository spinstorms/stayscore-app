import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

/**
 * The version of the app that is really installed (the one in TestFlight / the store), e.g. "1.4.5".
 *
 * Constants.nativeAppVersion no longer exists in expo-constants 58, so it was always empty and every version gate
 * treated phones as too old (Oliver 16 Dec: no Make a widget in Settings on 1.4.5). The runtime version follows the
 * app version (app.json runtimeVersion policy "appVersion"), so it is the installed version on every release build.
 * In development builds it falls back to app.json.
 */
export function nativeVersion(): string {
  const rt = (Updates as { runtimeVersion?: string | null }).runtimeVersion;
  if (rt && /^\d+\.\d+/.test(rt)) return rt;
  return String((Constants as { nativeAppVersion?: string | null }).nativeAppVersion ?? Constants.expoConfig?.version ?? '0');
}

/** True when the installed app is at least the given version, e.g. atLeastVersion(1, 4, 4). */
export function atLeastVersion(maj: number, min: number, patch = 0): boolean {
  const [a = 0, b = 0, c = 0] = nativeVersion().split('.').map((n) => parseInt(n, 10) || 0);
  return a !== maj ? a > maj : b !== min ? b > min : c >= patch;
}
