import ExpoModulesCore
import UIKit

/// Receives the Home Screen quick action. Under the scene life cycle Expo's scene delegate forwards both the cold-start
/// shortcut (connectionOptions.shortcutItem) and a shortcut tapped while running to this method.
public class StayOddsQuickActionsAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // only set on the older app life cycle; kept so a launch shortcut is never lost
    if let item = launchOptions?[.shortcutItem] as? UIApplicationShortcutItem,
       let action = QuickActionStore.action(from: item.type) {
      QuickActionStore.shared.receive(action)
    }
    return true
  }

  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let action = QuickActionStore.action(from: shortcutItem.type) else {
      completionHandler(false)
      return
    }
    QuickActionStore.shared.receive(action)
    completionHandler(true)
  }
}
