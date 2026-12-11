/**
 * "Plan together" (SharePlay, build 1.3.4+): the iPhone app needs the Group Activities capability to start or join
 * a SharePlay session on a FaceTime call or in Messages. This adds the entitlement to the main app only (Apple
 * doesn't allow Group Activities in widgets, extensions or the Watch app). EAS capability sync turns Group
 * Activities on for the App ID from this entitlement. The native code is modules/stayodds-shareplay (iOS only).
 * Android has no SharePlay, so nothing is added there. Safe to run twice.
 */
const { withEntitlementsPlist } = require('@expo/config-plugins');

module.exports = function withSharePlay(config) {
  return withEntitlementsPlist(config, (mod) => {
    mod.modResults['com.apple.developer.group-session'] = true;
    return mod;
  });
};
