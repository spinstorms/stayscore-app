/**
 * Wake-up alarm (bedside clock) and on-device translation, build 1.3.4.
 * - iOS: AlarmKit (iOS 26+) refuses to schedule without NSAlarmKitUsageDescription in Info.plist. Apple's Translation
 *   framework needs no key or entitlement.
 * - Android: SET_ALARM is also declared in modules/stayodds-alarm's own manifest; added here too so it is in the app
 *   manifest even if the module's manifest merge changes. ML Kit translation needs nothing extra.
 * Safe to run twice.
 */
const { AndroidConfig, withAndroidManifest, withInfoPlist } = require('@expo/config-plugins');

const ALARM_TEXT = 'StayOdds sets the wake-up alarm you choose on the bedside clock, so it rings even on silent.';

module.exports = function withStayOddsWakeAlarm(config) {
  config = withInfoPlist(config, (mod) => {
    if (!mod.modResults.NSAlarmKitUsageDescription) mod.modResults.NSAlarmKitUsageDescription = ALARM_TEXT;
    return mod;
  });
  config = withAndroidManifest(config, (mod) => {
    AndroidConfig.Permissions.ensurePermissions(mod.modResults, ['com.android.alarm.permission.SET_ALARM']);
    return mod;
  });
  return config;
};
