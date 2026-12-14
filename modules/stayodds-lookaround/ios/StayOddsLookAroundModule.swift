import ExpoModulesCore
import UIKit

/// "Look around" on the hotel page (build 1.3.4+): Apple Maps street-level imagery of the hotel's entrance.
/// iOS 16 and later; on older systems every call says "not available" and the button stays hidden.
public class StayOddsLookAroundModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsLookAround")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.0, *) { return true }
      return false
    }

    AsyncFunction("hasLookAround") { (lat: Double, lng: Double, promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve(false)
        return
      }
      LookAroundService.shared.scene(lat: lat, lng: lng) { promise.resolve($0 != nil) }
    }

    AsyncFunction("snapshot") { (lat: Double, lng: Double, width: Double, height: Double, promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve(nil)
        return
      }
      LookAroundService.shared.snapshot(lat: lat, lng: lng, width: width, height: height) { promise.resolve($0) }
    }

    AsyncFunction("open") { (lat: Double, lng: Double, title: String?, promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve(false)
        return
      }
      DispatchQueue.main.async {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(false)
          return
        }
        LookAroundService.shared.present(lat: lat, lng: lng, title: title, from: presenter) { promise.resolve($0) }
      }
    }
  }
}
