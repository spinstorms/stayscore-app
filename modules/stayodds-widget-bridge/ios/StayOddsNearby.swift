import ExpoModulesCore
import UIKit
import CoreLocation
import UserNotifications
import StoreKit
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit
#endif

/// Shared with the widget extension and the Shortcuts intents.
let stayOddsSharedGroup = "group.com.stayodds.app"

/// One row of hotel-catalog.json (written by the app): id, name, place, country, score, latitude, longitude.
struct NearbyCatalogHotel: Decodable {
  let id: String
  let n: String
  let l: String?
  let c: String?
  let s: Int?
  let a: Double?
  let o: Double?
}

/// "Best odds near you": keeps the user's last known position in the App Group (for the Near Me widget, which also
/// shows in CarPlay and StandBy) and, when the user turns on nearby alerts, watches the closest high-scoring hotels so
/// a notification appears as they get close. Only iOS region monitoring and significant location changes are used, so
/// the battery cost is tiny and nothing leaves the phone.
final class StayOddsNearby: NSObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
  static let shared = StayOddsNearby()

  private let manager = CLLocationManager()
  private var locationWaiters: [(CLLocation?) -> Void] = []
  private var authWaiters: [(String) -> Void] = []
  private var started = false
  private let regionPrefix = "so_"

  private var defaults: UserDefaults? { UserDefaults(suiteName: stayOddsSharedGroup) }

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
  }

  // MARK: settings

  var alertsEnabled: Bool { defaults?.bool(forKey: "stayodds_nearby_alerts") ?? false }

  var minScore: Int {
    let v = defaults?.integer(forKey: "stayodds_nearby_min") ?? 0
    return v > 0 ? v : 85
  }

  func status() -> String {
    switch manager.authorizationStatus {
    case .authorizedAlways: return "always"
    case .authorizedWhenInUse: return "whenInUse"
    case .denied: return "denied"
    case .restricted: return "restricted"
    default: return "notDetermined"
    }
  }

  private var isAuthorized: Bool {
    let s = manager.authorizationStatus
    return s == .authorizedAlways || s == .authorizedWhenInUse
  }

  // MARK: launch

  /// Called at app launch (including when iOS relaunches the app in the background for a region entry).
  func startup() {
    if started { return }
    started = true
    let center = UNUserNotificationCenter.current()
    if center.delegate == nil { center.delegate = self }
    if (alertsEnabled || !tripFences.isEmpty) && manager.authorizationStatus == .authorizedAlways {
      manager.startMonitoringSignificantLocationChanges()
    }
  }

  // MARK: N97 travel-day fences (Oliver 11 Dec): leaving the arrival airport and reaching the hotel, app closed

  /// [{id, kind: "leaveAirport"|"arriveHotel", lat, lng, radius, title, body, url}] from the app
  var tripFences: [[String: Any]] {
    (defaults?.array(forKey: "stayodds_trip_fences") as? [[String: Any]]) ?? []
  }

  /// Saves the fences and watches them (needs "Always"); iOS allows 20 regions, nearby hotels use the rest.
  func setTripFences(_ raw: [[String: Any]]) {
    // UserDefaults aborts the app on NSNull or any non property-list value (1.3.6 launch crash, 11 Dec): keep only
    // strings and numbers
    let fences: [[String: Any]] = raw.map { f in f.filter { $0.value is String || $0.value is NSNumber } }
    defaults?.set(fences, forKey: "stayodds_trip_fences")
    for region in manager.monitoredRegions where region.identifier.hasPrefix("trip_") {
      manager.stopMonitoring(for: region)
    }
    guard manager.authorizationStatus == .authorizedAlways, CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
    for f in fences.prefix(4) {
      guard let id = f["id"] as? String, let lat = f["lat"] as? Double, let lng = f["lng"] as? Double else { continue }
      let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng),
                               radius: min((f["radius"] as? Double) ?? 3000, manager.maximumRegionMonitoringDistance),
                               identifier: "trip_" + id)
      let kind = f["kind"] as? String
      r.notifyOnExit = kind == "leaveAirport"
      r.notifyOnEntry = kind == "arriveHotel"
      manager.startMonitoring(for: r)
    }
    if !fences.isEmpty { manager.startMonitoringSignificantLocationChanges() }
  }

  /// "Always" for the travel day, asked only after the app has explained why (iOS shows its own prompt).
  func requestAlways(_ done: @escaping (String) -> Void) {
    if manager.authorizationStatus == .authorizedAlways { done(status()); return }
    authWaiters.append(done)
    if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
    manager.requestAlwaysAuthorization()
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
      if !self.authWaiters.isEmpty {
        let waiters = self.authWaiters
        self.authWaiters.removeAll()
        waiters.forEach { $0(self.status()) }
      }
    }
  }

  private func handleTripFence(_ region: CLRegion, entered: Bool) {
    let id = String(region.identifier.dropFirst("trip_".count))
    guard let f = tripFences.first(where: { ($0["id"] as? String) == id }) else { return }
    let kind = f["kind"] as? String
    if (kind == "leaveAirport" && entered) || (kind == "arriveHotel" && !entered) { return }
    manager.stopMonitoring(for: region)
    if let loc = manager.location { save(loc) }
    let content = UNMutableNotificationContent()
    content.title = (f["title"] as? String) ?? "StayOdds"
    content.body = (f["body"] as? String) ?? ""
    content.sound = .default
    if let url = f["url"] as? String { content.userInfo = ["url": url] }
    content.threadIdentifier = "stayodds-trip"
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "trip-\(id)", content: content, trigger: nil), withCompletionHandler: nil)
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      Task {
        for a in Activity<StayOddsTripAttributes>.activities where a.attributes.mode == "flight" {
          if kind == "arriveHotel" {
            // at the hotel: the flight card is done (the app starts the hotel card when it next opens)
            await a.end(nil, dismissalPolicy: .default)
          } else {
            // off the airport: the card says landed and shows the way to the hotel
            var st = a.content.state
            st.phase = "landed"
            st.saidAt = Date()
            st.staleAt = nil
            if let hotel = f["hotel"] as? String { st.subtitle = "On the way to \(hotel)" }
            await a.update(ActivityContent(state: st, staleDate: nil))
          }
        }
        StayOddsPriceCheck.tendCards()
      }
    }
    #endif
    WidgetCenter.shared.reloadAllTimelines()
  }

  func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
    if region.identifier.hasPrefix("trip_") { handleTripFence(region, entered: false) }
  }

  // MARK: permissions

  func requestWhenInUse(_ done: @escaping (String) -> Void) {
    if manager.authorizationStatus == .notDetermined {
      authWaiters.append(done)
      manager.requestWhenInUseAuthorization()
    } else {
      done(status())
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let s = status()
    if s != "notDetermined" {
      let waiters = authWaiters
      authWaiters.removeAll()
      waiters.forEach { $0(s) }
    }
    if alertsEnabled && manager.authorizationStatus == .authorizedAlways {
      manager.startMonitoringSignificantLocationChanges()
    }
    if manager.authorizationStatus == .authorizedAlways && !tripFences.isEmpty && !manager.monitoredRegions.contains(where: { $0.identifier.hasPrefix("trip_") }) {
      setTripFences(tripFences)
    }
    if isAuthorized && !locationWaiters.isEmpty {
      manager.requestLocation()
    }
  }

  // MARK: location

  func currentLocation(_ done: @escaping (CLLocation?) -> Void) {
    guard isAuthorized else { done(nil); return }
    if let last = manager.location, abs(last.timestamp.timeIntervalSinceNow) < 600 {
      save(last)
      done(last)
      return
    }
    locationWaiters.append(done)
    manager.requestLocation()
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let loc = locations.last else { return }
    save(loc)
    StayOddsPriceCheck.tendCards()
    let waiters = locationWaiters
    locationWaiters.removeAll()
    waiters.forEach { $0(loc) }
    if alertsEnabled { refreshRegions(around: loc) }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    let fallback = manager.location
    let waiters = locationWaiters
    locationWaiters.removeAll()
    waiters.forEach { $0(fallback) }
  }

  /// Saves the position for the Near Me widget and refreshes widgets when the user has moved a fair way.
  private func save(_ loc: CLLocation) {
    guard let d = defaults else { return }
    let oldLat = d.object(forKey: "stayodds_last_lat") as? Double
    let oldLng = d.object(forKey: "stayodds_last_lng") as? Double
    d.set(loc.coordinate.latitude, forKey: "stayodds_last_lat")
    d.set(loc.coordinate.longitude, forKey: "stayodds_last_lng")
    d.set(Date().timeIntervalSince1970, forKey: "stayodds_last_loc_at")
    var moved = true
    if let la = oldLat, let ln = oldLng {
      moved = CLLocation(latitude: la, longitude: ln).distance(from: loc) > 400
    }
    if moved, #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  // MARK: catalog

  private func loadCatalog() -> [NearbyCatalogHotel] {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsSharedGroup),
          let data = try? Data(contentsOf: base.appendingPathComponent("hotel-catalog.json")),
          let list = try? JSONDecoder().decode([NearbyCatalogHotel].self, from: data) else { return [] }
    return list
  }

  // MARK: alerts

  /// Turns nearby alerts on or off. Asks for notification permission and "Always" location (iOS shows its own prompts).
  func setAlerts(enabled: Bool, minScore: Int, done: @escaping (String) -> Void) {
    defaults?.set(enabled, forKey: "stayodds_nearby_alerts")
    if minScore > 0 { defaults?.set(minScore, forKey: "stayodds_nearby_min") }
    if !enabled {
      manager.stopMonitoringSignificantLocationChanges()
      for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) {
        manager.stopMonitoring(for: region)
      }
      done(status())
      return
    }
    let center = UNUserNotificationCenter.current()
    if center.delegate == nil { center.delegate = self }
    center.requestAuthorization(options: [.alert, .sound]) { _, _ in
      DispatchQueue.main.async {
        if self.manager.authorizationStatus != .authorizedAlways {
          self.authWaiters.append(done)
          self.manager.requestAlwaysAuthorization()
          // iOS may not show a second prompt; answer anyway after a short wait
          DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
            if !self.authWaiters.isEmpty {
              let waiters = self.authWaiters
              self.authWaiters.removeAll()
              waiters.forEach { $0(self.status()) }
            }
          }
        } else {
          done(self.status())
        }
        self.manager.startMonitoringSignificantLocationChanges()
        if let loc = self.manager.location { self.refreshRegions(around: loc) }
      }
    }
  }

  /// Watches the 19 closest high-scoring hotels within 60 km (iOS allows 20 regions per app).
  private func refreshRegions(around loc: CLLocation) {
    guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
    let threshold = minScore
    let nearest = loadCatalog()
      .compactMap { h -> (NearbyCatalogHotel, CLLocationDistance)? in
        guard let s = h.s, s >= threshold, let a = h.a, let o = h.o else { return nil }
        let d = CLLocation(latitude: a, longitude: o).distance(from: loc)
        return d <= 60_000 ? (h, d) : nil
      }
      .sorted { $0.1 < $1.1 }
      .prefix(max(0, 19 - min(4, tripFences.count)))
    let wanted = Set(nearest.map { regionPrefix + $0.0.id })
    for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) && !wanted.contains(region.identifier) {
      manager.stopMonitoring(for: region)
    }
    let existing = Set(manager.monitoredRegions.map { $0.identifier })
    let radius = min(2500, manager.maximumRegionMonitoringDistance)
    for (h, _) in nearest {
      let id = regionPrefix + h.id
      if existing.contains(id) { continue }
      guard let a = h.a, let o = h.o else { continue }
      let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: a, longitude: o), radius: radius, identifier: id)
      region.notifyOnEntry = true
      region.notifyOnExit = false
      manager.startMonitoring(for: region)
    }
  }

  func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
    if region.identifier.hasPrefix("trip_") { handleTripFence(region, entered: true); return }
    guard alertsEnabled, region.identifier.hasPrefix(regionPrefix) else { return }
    let id = String(region.identifier.dropFirst(regionPrefix.count))
    guard let hotel = loadCatalog().first(where: { $0.id == id }), let score = hotel.s else { return }

    // one alert per hotel per week
    var lastSent = defaults?.dictionary(forKey: "stayodds_nearby_sent") as? [String: Double] ?? [:]
    let now = Date().timeIntervalSince1970
    if let t = lastSent[id], now - t < 7 * 24 * 3600 { return }
    lastSent[id] = now
    defaults?.set(lastSent, forKey: "stayodds_nearby_sent")

    let content = UNMutableNotificationContent()
    content.title = "\(hotel.n) is nearby"
    let place = [hotel.l, hotel.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    content.body = "StayOdds score \(score)%\(place.isEmpty ? "" : " · \(place)"). Tap to see why."
    content.sound = .default
    content.userInfo = ["url": "stayodds://hotel/\(id)"]
    content.threadIdentifier = "stayodds-nearby"
    let request = UNNotificationRequest(identifier: "nearby-\(id)", content: content, trigger: nil)
    UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
  }

  func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
    // a region can fail if the hotel list changes; the next significant move rebuilds the set
  }

  // MARK: notifications

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    if #available(iOS 14.0, *) {
      completionHandler([.banner, .list, .sound])
    } else {
      completionHandler([.alert, .sound])
    }
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    if let link = response.notification.request.content.userInfo["url"] as? String,
       let url = URL(string: link), url.scheme == "stayodds" {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
        UIApplication.shared.open(url, options: [:], completionHandler: nil)
      }
    }
    completionHandler()
  }

  // MARK: check-in reminders

  /// Replaces every pending StayOdds check-in reminder ("ci…" ids) with the list from the app.
  /// Asks only for quiet (provisional) permission, so no pop-up appears; full permission keeps working as before.
  /// Price-drop alert (and any other one-off message): shown straight away, opens `url` when tapped.
  func notifyNow(title: String, body: String, url: String, done: @escaping (Bool) -> Void) {
    let center = UNUserNotificationCenter.current()
    if center.delegate == nil { center.delegate = self }
    let post = {
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      content.threadIdentifier = "stayodds-price"
      content.userInfo = ["url": url]
      let id = "price-\(abs(url.hashValue))-\(Int(Date().timeIntervalSince1970))"
      center.add(UNNotificationRequest(identifier: id, content: content, trigger: nil)) { err in done(err == nil) }
    }
    center.getNotificationSettings { settings in
      switch settings.authorizationStatus {
      case .notDetermined:
        center.requestAuthorization(options: [.alert, .sound, .provisional]) { granted, _ in
          if granted { post() } else { done(false) }
        }
      case .denied:
        done(false)
      default:
        post()
      }
    }
  }

  func scheduleReminders(_ json: String, done: @escaping (Int) -> Void) {
    let center = UNUserNotificationCenter.current()
    if center.delegate == nil { center.delegate = self }
    guard let data = json.data(using: .utf8),
          let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
      done(0)
      return
    }
    center.getPendingNotificationRequests { pending in
      let old = pending.map { $0.identifier }.filter { $0.hasPrefix("ci") }
      center.removePendingNotificationRequests(withIdentifiers: old)
      center.getNotificationSettings { settings in
        let add = {
          var count = 0
          for item in list {
            guard let id = item["id"] as? String,
                  let title = item["title"] as? String,
                  let fire = item["fireAtMs"] as? Double else { continue }
            let date = Date(timeIntervalSince1970: fire / 1000)
            if date <= Date() { continue }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = (item["body"] as? String) ?? ""
            content.sound = .default
            content.threadIdentifier = "stayodds-checkin"
            content.userInfo = ["url": (item["url"] as? String) ?? "stayodds://trips"]
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger), withCompletionHandler: nil)
            count += 1
          }
          done(count)
        }
        switch settings.authorizationStatus {
        case .notDetermined:
          center.requestAuthorization(options: [.alert, .sound, .provisional]) { granted, _ in
            if granted { add() } else { done(0) }
          }
        case .denied:
          done(0)
        default:
          add()
        }
      }
    }
  }

  // MARK: rating prompt

  // N67: StoreKit's AppStore.requestReview(in:) (iOS 16+); SKStoreReviewController is deprecated. The timing rules
  // (milestones, 2 days after install, once per version / 120 days) live in lib/storeReview.ts.
  func requestReview() {
    Task { @MainActor in
      guard let scene = UIApplication.shared.connectedScenes
        .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene else { return }
      if #available(iOS 16.0, *) {
        AppStore.requestReview(in: scene)
      } else {
        SKStoreReviewController.requestReview(in: scene)
      }
    }
  }
}

/// Starts the nearby manager at launch, so a background relaunch for a region entry is handled.
public class StayOddsNearbyAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    StayOddsNearby.shared.startup()
    return true
  }
}
