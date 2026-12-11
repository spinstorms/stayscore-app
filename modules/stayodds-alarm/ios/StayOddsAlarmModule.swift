import ExpoModulesCore
import Foundation

/// JS: requireOptionalNativeModule('StayOddsAlarm') in lib/alarm.ts. AlarmKit wake-up alarms (iOS 26+); earlier
/// iPhones get isAvailable() == false and the bedside clock hides its alarm button.
public class StayOddsAlarmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsAlarm")

    Function("isAvailable") { () -> Bool in StayOddsAlarms.isAvailable }

    Function("authorizationStatus") { () -> String in StayOddsAlarms.authorization }

    /// fireAtMs: when to ring (epoch ms). Resolves { ok, id?, reason? }.
    AsyncFunction("setAlarm") { (fireAtMs: Double, label: String, promise: Promise) in
      Task {
        let when = Date(timeIntervalSince1970: fireAtMs / 1000)
        if let id = await StayOddsAlarms.schedule(fireAt: when, label: label) {
          promise.resolve(["ok": true, "id": id])
        } else {
          promise.resolve(["ok": false, "reason": StayOddsAlarms.authorization == "denied" ? "denied" : "failed"])
        }
      }
    }

    Function("cancelAlarm") { (id: String) -> Bool in StayOddsAlarms.cancel(id) }
  }
}
