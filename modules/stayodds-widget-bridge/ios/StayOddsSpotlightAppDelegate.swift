import ExpoModulesCore
import UIKit
#if canImport(CoreSpotlight)
import CoreSpotlight
#endif

/// Opens the right hotel when someone taps a StayOdds result in Spotlight search.
/// Each indexed item's identifier is the hotel's own app link (stayodds://hotel/<id>).
public class StayOddsSpotlightAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    continue userActivity: NSUserActivity,
    restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
  ) -> Bool {
    // Handoff from the Apple Watch: a trip, a hotel or the flight (N4 / N2)
    if userActivity.activityType.hasPrefix("com.stayodds.app."),
       let raw = userActivity.userInfo?["url"] as? String,
       let url = URL(string: raw), url.scheme == "stayodds" {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
        UIApplication.shared.open(url, options: [:], completionHandler: nil)
      }
      return true
    }
    #if canImport(CoreSpotlight)
    guard userActivity.activityType == CSSearchableItemActionType,
          let identifier = userActivity.userInfo?[CSSearchableItemActivityIdentifier] as? String,
          let url = URL(string: identifier),
          url.scheme == "stayodds" else {
      return false
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
      UIApplication.shared.open(url, options: [:], completionHandler: nil)
    }
    return true
    #else
    return false
    #endif
  }
}
