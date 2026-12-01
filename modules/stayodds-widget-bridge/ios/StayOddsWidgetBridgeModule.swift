import ExpoModulesCore
import WidgetKit
import WatchConnectivity

public class StayOddsWidgetBridgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsWidgetBridge")

    AsyncFunction("syncSnapshot") { (json: String, appGroup: String) in
      // 1. Write lightweight JSON snapshot to shared App Group UserDefaults
      if let defaults = UserDefaults(suiteName: appGroup) {
        defaults.set(json, forKey: "stayodds_widget_snapshot_v1")
        defaults.synchronize()
      }

      // 2. Push to Apple Watch via WatchConnectivity when paired & active
      if WCSession.isSupported() {
        let session = WCSession.default
        if session.activationState == .activated && session.isPaired {
          try? session.updateApplicationContext(["stayodds_widget_snapshot_v1": json])
        }
      }

      // 3. Trigger immediate WidgetKit timeline reload
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }
  }
}
