import ExpoModulesCore
import UIKit

/// The app's icon on the Home Screen (lib/appIcon.ts). The icons are in the app's own asset catalog
/// (plugins/withAppIcons.js) as "AppIcon-night" and so on; "classic" is the normal one.
public class StayOddsAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsAppIcon")

    AsyncFunction("get") { () -> String in
      MainActor.assumeIsolated {
        UIApplication.shared.alternateIconName.map { $0.replacingOccurrences(of: "AppIcon-", with: "") } ?? "classic"
      }
    }.runOnQueue(.main)

    AsyncFunction("set") { (id: String, promise: Promise) in
      MainActor.assumeIsolated {
        guard UIApplication.shared.supportsAlternateIcons else {
          promise.resolve(false)
          return
        }
        UIApplication.shared.setAlternateIconName(id == "classic" ? nil : "AppIcon-\(id)") { error in
          promise.resolve(error == nil)
        }
      }
    }.runOnQueue(.main)
  }
}
