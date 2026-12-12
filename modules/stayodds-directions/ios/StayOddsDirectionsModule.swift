import ExpoModulesCore

/// In-app directions (build 1.3.6+): Apple Maps routes shown inside StayOdds instead of sending people to Maps.
/// The work is in DirectionsService.swift (plain MapKit). Older builds don't have this module, so the JavaScript
/// (lib/directionsRoute.ts) falls back to the free OSRM router there.
public class StayOddsDirectionsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsDirections")

    /// 1 = drive / walk routes with steps, transit times only
    Function("version") { () -> Int in
      return 1
    }

    AsyncFunction("route") { (fromLat: Double, fromLng: Double, toLat: Double, toLng: Double, mode: String, promise: Promise) in
      DirectionsService.shared.route(fromLat: fromLat, fromLng: fromLng, toLat: toLat, toLng: toLng, mode: mode) { value in
        promise.resolve(value)
      }
    }

    Function("cancel") {
      DirectionsService.shared.cancelAll()
    }
  }
}
