import CoreLocation
import Foundation
import MapKit

/// In-app directions from Apple Maps (MapKit MKDirections): free, no key. Driving and walking give the route line,
/// distance, expected time and Apple's own step instructions (already in the phone's language). Public transport
/// gives the time only (MKDirections.calculateETA), because MapKit has no transit lines or stops to draw.
/// Plain MapKit with no ExpoModulesCore, so it can be type-checked on its own. Answers come back on the main queue
/// as plain dictionaries the Expo bridge passes straight to JavaScript.
final class DirectionsService: @unchecked Sendable {
  static let shared = DirectionsService()

  /// requests still running, kept alive until they answer (MKDirections is released early otherwise)
  private var running: [ObjectIdentifier: MKDirections] = [:]

  /// at most this many points in the route line (a long drive can have thousands; the map only needs the shape)
  private let maxPoints = 700

  private func mapItem(_ lat: Double, _ lng: Double) -> MKMapItem {
    let coord = CLLocationCoordinate2D(latitude: lat, longitude: lng)
    if #available(iOS 26.0, *) {
      return MKMapItem(location: CLLocation(latitude: lat, longitude: lng), address: nil)
    }
    return MKMapItem(placemark: MKPlacemark(coordinate: coord))
  }

  private func transportType(_ mode: String) -> MKDirectionsTransportType {
    switch mode {
    case "walk": return .walking
    case "transit": return .transit
    default: return .automobile
    }
  }

  private func request(fromLat: Double, fromLng: Double, toLat: Double, toLng: Double, mode: String) -> MKDirections.Request {
    let r = MKDirections.Request()
    r.source = mapItem(fromLat, fromLng)
    r.destination = mapItem(toLat, toLng)
    r.transportType = transportType(mode)
    r.requestsAlternateRoutes = false
    if mode == "transit" { r.departureDate = Date() }
    return r
  }

  private func finish(_ d: MKDirections, _ completion: @escaping ([String: Any]?) -> Void, _ value: [String: Any]?) {
    DispatchQueue.main.async {
      self.running[ObjectIdentifier(d)] = nil
      completion(value)
    }
  }

  /// The route line as a flat [lat, lng, lat, lng, ...] list, thinned to maxPoints (first and last kept).
  private func flatLine(_ polyline: MKPolyline) -> [Double] {
    let n = polyline.pointCount
    guard n > 0 else { return [] }
    var coords = [CLLocationCoordinate2D](repeating: kCLLocationCoordinate2DInvalid, count: n)
    polyline.getCoordinates(&coords, range: NSRange(location: 0, length: n))
    var out: [Double] = []
    out.reserveCapacity(min(n, maxPoints + 1) * 2)
    if n <= maxPoints {
      for c in coords {
        out.append(c.latitude)
        out.append(c.longitude)
      }
      return out
    }
    let step = Double(n) / Double(maxPoints)
    for i in 0..<maxPoints {
      let c = coords[Int(Double(i) * step)]
      out.append(c.latitude)
      out.append(c.longitude)
    }
    let last = coords[n - 1]
    out.append(last.latitude)
    out.append(last.longitude)
    return out
  }

  /// mode: "drive", "walk" or "transit". Calls back with nil when Apple has no route (or no network).
  ///  drive / walk: ["mode", "seconds", "meters", "line" (flat lat/lng list), "steps" ([["text", "meters"]])]
  ///  transit:      ["mode", "seconds", "meters", "departAt", "arriveAt"] (ms since 1970), no line or steps
  func route(fromLat: Double, fromLng: Double, toLat: Double, toLng: Double, mode: String, completion: @escaping ([String: Any]?) -> Void) {
    DispatchQueue.main.async {
      let req = self.request(fromLat: fromLat, fromLng: fromLng, toLat: toLat, toLng: toLng, mode: mode)
      let d = MKDirections(request: req)
      self.running[ObjectIdentifier(d)] = d
      if mode == "transit" {
        d.calculateETA { eta, _ in
          guard let eta = eta, eta.expectedTravelTime > 0 else {
            self.finish(d, completion, nil)
            return
          }
          self.finish(d, completion, [
            "mode": "transit",
            "seconds": eta.expectedTravelTime,
            "meters": eta.distance,
            "departAt": eta.expectedDepartureDate.timeIntervalSince1970 * 1000,
            "arriveAt": eta.expectedArrivalDate.timeIntervalSince1970 * 1000,
          ])
        }
        return
      }
      d.calculate { response, _ in
        guard let r = response?.routes.first else {
          self.finish(d, completion, nil)
          return
        }
        let steps: [[String: Any]] = r.steps.compactMap { s in
          let text = s.instructions.trimmingCharacters(in: .whitespacesAndNewlines)
          if text.isEmpty { return nil }
          var step: [String: Any] = ["text": text, "meters": s.distance]
          if let notice = s.notice, !notice.isEmpty { step["notice"] = notice }
          return step
        }
        self.finish(d, completion, [
          "mode": mode == "walk" ? "walk" : "drive",
          "seconds": r.expectedTravelTime,
          "meters": r.distance,
          "line": self.flatLine(r.polyline),
          "steps": steps,
          "name": r.name,
        ])
      }
    }
  }

  /// Stops every request still running (the sheet was closed).
  func cancelAll() {
    DispatchQueue.main.async {
      self.running.values.forEach { $0.cancel() }
      self.running.removeAll()
    }
  }
}
