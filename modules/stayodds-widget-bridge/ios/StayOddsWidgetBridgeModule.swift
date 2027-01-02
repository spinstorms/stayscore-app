import ExpoModulesCore
import UIKit
import WidgetKit
import WatchConnectivity
import UserNotifications
import Security
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(CoreSpotlight)
import CoreSpotlight
import UniformTypeIdentifiers
import Vision

#endif

/// Every widget on the Home Screen, Lock Screen and in StandBy is drawn again by one request, and opening the app sent several within
/// seconds (trips, then flights, then photos): after an update to 1.9.2 they took minutes to come back (Oliver, 1 Jan 2027). The
/// first request goes at once; the others within two seconds of it become one, which always carries the newest data.
@available(iOS 14.0, *)
enum WidgetRedraw {
  private static let queue = DispatchQueue(label: "com.stayodds.widget-redraw")
  private static var last = Date.distantPast
  private static var waiting = false
  static let gap: TimeInterval = 2

  static func ask() {
    queue.async {
      if waiting { return }
      let since = Date().timeIntervalSince(last)
      if since >= gap || since < 0 { now(); return }
      waiting = true
      queue.asyncAfter(deadline: .now() + (gap - since)) { waiting = false; now() }
    }
  }

  private static func now() {
    last = Date()
    WidgetCenter.shared.reloadAllTimelines()
  }
}

/// JS numbers reach Swift as Double (or NSNumber), so `as? Int` dropped the score, nights and night index from
/// every Live Activity (Oliver 4 Dec: no StayOdds % on the hotel card). Accepts Int, Double and NSNumber.
func liveInt(_ v: Any?) -> Int? {
  if let i = v as? Int { return i }
  if let d = v as? Double, d.isFinite { return Int(d.rounded()) }
  if let n = v as? NSNumber { return n.intValue }
  return nil
}

private struct SpotlightHotelDTO: Decodable {
  let id: String
  let name: String
  let location: String
  let country: String
  let stayOdds: Int?
}

/// Keeps the phone's WatchConnectivity session alive. Without an activated session on the phone, nothing ever
/// reaches the Watch (it kept showing its built-in sample trip), so the session is activated as soon as the module
/// loads and the latest snapshot is re-sent once activation completes.
final class StayOddsWatchLink: NSObject, WCSessionDelegate {
  static let shared = StayOddsWatchLink()
  private var pendingJson: String?
  private let lock = NSLock()

  func activate() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    if session.delegate == nil { session.delegate = self }
    if session.activationState != .activated { session.activate() }
  }

  func send(_ json: String) {
    let json = Self.forWatch(json)
    lock.lock(); pendingJson = json; lock.unlock()
    activate()
    flush()
  }

  /// N149: the per-trip copies are for the iPhone widgets set to one trip; the Watch doesn't use them, and leaving them
  /// out keeps the Watch's copy small enough to be sent
  static func forWatch(_ json: String) -> String {
    guard let data = json.data(using: .utf8),
          var obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return json }
    for k in ["legsByTrip", "flightBoardByTrip", "tripWeatherByTrip", "packingByTrip", "priceWatches"] { obj.removeValue(forKey: k) }
    guard let out = try? JSONSerialization.data(withJSONObject: obj), let str = String(data: out, encoding: .utf8) else { return json }
    return str
  }

  private func flush() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
    lock.lock(); let json = pendingJson; lock.unlock()
    guard let json = json else { return }
    do {
      try session.updateApplicationContext(["stayodds_widget_snapshot_v1": json, "sentAt": Date().timeIntervalSince1970])
    } catch {
      // the application context can be refused when it is too large; the Watch then keeps its last copy
    }
    if session.isReachable {
      session.sendMessage(["stayodds_widget_snapshot_v1": json], replyHandler: nil, errorHandler: nil)
    }
    wakeFace(json, session)
  }

  /// N340: a new gate, delay, time or cancellation goes to the watch face at once. The ordinary copy above waits until the Watch
  /// next looks; this kind wakes it, and Apple allows about 50 a day, so only for news about a flight within a day.
  private func wakeFace(_ json: String, _ session: WCSession) {
    guard session.isComplicationEnabled, let data = json.data(using: .utf8), data.count < 60_000,
          let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
    if wakeForWidget(json, o, session) { return }
    guard let b = o["flightBoard"] as? [String: Any],
          let dep = (b["departEpochMs"] as? NSNumber)?.doubleValue, let arr = (b["arriveEpochMs"] as? NSNumber)?.doubleValue else { return }
    let now = Date().timeIntervalSince1970 * 1000
    guard dep - now < 24 * 3_600_000, now < arr + 3_600_000 else { return }
    let news = ["id", "departEpochMs", "arriveEpochMs", "gate", "terminal", "arriveTerminal", "baggage", "delayMinutes", "cancelled"].map { "\(b[$0] ?? "")" }.joined(separator: "|")
    let d = UserDefaults.standard
    guard d.string(forKey: "stayodds_watch_face_news") != news, session.remainingComplicationUserInfoTransfers > 0 else { return }
    d.set(news, forKey: "stayodds_watch_face_news")
    session.transferCurrentComplicationUserInfo(["stayodds_widget_snapshot_v1": json])
  }

  /// N349: a widget you just made or changed wakes the face as well: it could take ten seconds and another look (Oliver, 31 Dec 2026).
  /// Only what you chose counts, never the numbers in it, so an ordinary day spends none of Apple's 50.
  private func wakeForWidget(_ json: String, _ o: [String: Any], _ session: WCSession) -> Bool {
    let made = (o["customWidgets"] as? [[String: Any]] ?? []).prefix(12)
      .map { w in ["id", "name", "look", "picks"].map { "\(w[$0] ?? "")" }.joined(separator: ",") }.joined(separator: "|")
    let d = UserDefaults.standard, key = "stayodds_watch_made_widgets"
    let before = d.string(forKey: key)
    guard before != made else { return false }
    d.set(made, forKey: key)
    guard before != nil || !made.isEmpty, session.remainingComplicationUserInfoTransfers > 5 else { return false }
    session.transferCurrentComplicationUserInfo(["stayodds_widget_snapshot_v1": json])
    return true
  }

  /// N303: which photos this Watch has. Kept in the folder iOS deletes with the Watch app, so a Watch app installed again
  /// gets every photo again (the old list in UserDefaults said "sent" for ever).
  private func sentPhotosFile(_ session: WCSession) -> URL? {
    session.watchDirectoryURL?.appendingPathComponent("photos-sent-v2.plist")
  }
  private func sentPhotos(_ session: WCSession) -> [String: Double] {
    sentPhotosFile(session).flatMap { NSDictionary(contentsOf: $0) as? [String: Double] } ?? [:]
  }
  private var pendingPhotos: (keys: [String], appGroup: String)?
  private let photoQueue = DispatchQueue(label: "stayodds.watch.photos", qos: .utility)

  /// N1/N6: copies of the hotel photos for the Watch app and its complications (the Watch can't read the iPhone's App
  /// Group). Each photo is sent once per change. N303: the Watch app shows a photo over its whole upright screen (up to 422 x
  /// 514 pixels), so it is the height that counts: 420 pixels on the long side (236 tall) came out blurred there. It stays
  /// wide for the complications.
  func sendPhotos(keys: [String], appGroup: String) {
    guard WCSession.isSupported() else { return }
    lock.lock(); pendingPhotos = (keys, appGroup); lock.unlock()
    flushPhotos()
  }

  private func flushPhotos() {
    let session = WCSession.default
    guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
    lock.lock(); let p = pendingPhotos; pendingPhotos = nil; lock.unlock()
    guard let p, let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: p.appGroup) else { return }
    let dir = base.appendingPathComponent("widget-images", isDirectory: true)
    photoQueue.async {
      var sent = self.sentPhotos(session)
      for key in p.keys.prefix(40) {
        autoreleasepool {
          let file = dir.appendingPathComponent("\(key).jpg")
          // by its size, not its date: small photos are saved again at every sync, and went to the Watch again every time
          guard let attrs = try? FileManager.default.attributesOfItem(atPath: file.path),
                let bytes = (attrs[.size] as? NSNumber)?.doubleValue, sent[key] != bytes,
                let img = UIImage(contentsOfFile: file.path), let jpg = Self.watchPhoto(img) else { return }
          let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("watch-\(key).jpg")
          guard (try? jpg.write(to: tmp, options: .atomic)) != nil else { return }
          session.transferFile(tmp, metadata: ["stayodds_photo": key])
          sent[key] = bytes
        }
      }
      if let f = self.sentPhotosFile(session) { (sent as NSDictionary).write(to: f, atomically: true) }
    }
  }

  /// at most 560 pixels tall and 1000 wide (about 60 to 130 KB), never made bigger
  static func watchPhoto(_ img: UIImage) -> Data? {
    let s = img.size
    guard s.width > 0, s.height > 0 else { return nil }
    let k = min(1, 560 / s.height, 1000 / s.width)
    let size = CGSize(width: max(1, (s.width * k).rounded()), height: max(1, (s.height * k).rounded()))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    return UIGraphicsImageRenderer(size: size, format: format)
      .image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
      .jpegData(compressionQuality: 0.8)
  }

  /// a photo that never arrived is sent again next time
  func session(_ session: WCSession, didFinish fileTransfer: WCSessionFileTransfer, error: Error?) {
    guard error != nil, let key = fileTransfer.file.metadata?["stayodds_photo"] as? String else { return }
    photoQueue.async {
      var sent = self.sentPhotos(session)
      sent.removeValue(forKey: key)
      if let f = self.sentPhotosFile(session) { (sent as NSDictionary).write(to: f, atomically: true) }
    }
  }

  /// N2: the Watch's flight timer was started. Apple only lets an app start a Live Activity while it's open, so:
  /// open → start it now; in the background → a notification that opens StayOdds and starts it with one tap.
  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    handleWatchAction(message)
  }
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any]) {
    handleWatchAction(userInfo)
  }
  private func handleWatchAction(_ message: [String: Any]) {
    // N170: a delay entered on the Watch, picked up by the app (lib/flightStatus takeWatchDelay) next time it runs
    if (message["stayodds_action"] as? String) == "delay" {
      if let data = try? JSONSerialization.data(withJSONObject: message), let s = String(data: data, encoding: .utf8) {
        UserDefaults.standard.set(s, forKey: "stayodds_watch_delay")
      }
      return
    }
    // N303: the Watch shows a hotel whose photo never reached it: that one is sent again
    if (message["stayodds_action"] as? String) == "photo" {
      if let key = message["key"] as? String {
        photoQueue.async {
          var sent = self.sentPhotos(.default)
          if sent.removeValue(forKey: key) != nil, let f = self.sentPhotosFile(.default) { (sent as NSDictionary).write(to: f, atomically: true) }
          self.sendPhotos(keys: [key], appGroup: "group.com.stayodds.app")
        }
      }
      return
    }
    guard (message["stayodds_action"] as? String) == "startFlight" else { return }
    DispatchQueue.main.async {
      if UIApplication.shared.applicationState == .active {
        UIApplication.shared.open(URL(string: "stayodds://live-flight")!, options: [:], completionHandler: nil)
      } else {
        let content = UNMutableNotificationContent()
        content.title = "Flight timer started on your Watch"
        content.body = "Tap to put the flight on your Lock Screen and Dynamic Island."
        content.userInfo = ["url": "stayodds://live-flight"]
        content.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "stayodds-watch-flight", content: content, trigger: nil))
      }
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    if activationState == .activated { flush(); flushPhotos() }
  }
  func sessionWatchStateDidChange(_ session: WCSession) { flush(); flushPhotos() }
  func sessionReachabilityDidChange(_ session: WCSession) { flush() }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}

private struct WidgetImageJob: Decodable {
  let key: String
  let url: String
}

/// Saves hotel and destination photos for the widgets into the shared App Group, small enough for widget memory.
private enum WidgetImageCache {
  static func folder(_ appGroup: String) -> URL? {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { return nil }
    let dir = base.appendingPathComponent("widget-images", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  static func safeKey(_ key: String) -> String {
    String(key.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(80))
  }

  static func fetch(_ jobs: [WidgetImageJob], appGroup: String) async -> Int {
    guard let dir = folder(appGroup) else { return 0 }
    var saved = 0
    for job in jobs.prefix(40) {
      let file = dir.appendingPathComponent("\(safeKey(job.key)).jpg")
      if let attrs = try? FileManager.default.attributesOfItem(atPath: file.path),
         let modified = attrs[.modificationDate] as? Date,
         Date().timeIntervalSince(modified) < 14 * 24 * 3600,
         let bytes = attrs[.size] as? NSNumber, bytes.intValue > 140_000 {
        continue // fresh and already the sharp (1.2.1+) size
      }
      guard let url = URL(string: job.url), url.scheme == "https" || url.isFileURL else { continue }
      do {
        let data: Data
        if url.isFileURL {
          // a photo bundled in the app (1.3.0 build 31+): copied straight across, no download
          data = try Data(contentsOf: url)
        } else {
          var req = URLRequest(url: url)
          req.timeoutInterval = 20
          let (d, resp) = try await URLSession.shared.data(for: req)
          guard (resp as? HTTPURLResponse)?.statusCode ?? 0 < 400 else { continue }
          data = d
        }
        guard let img = UIImage(data: data) else { continue }
        let maxSide: CGFloat = 1200 // sharp on the large widget, StandBy and CarPlay
        let scale = min(1, maxSide / max(img.size.width, img.size.height))
        let size = CGSize(width: max(1, img.size.width * scale), height: max(1, img.size.height * scale))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let small = UIGraphicsImageRenderer(size: size, format: format).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        if let jpg = small.jpegData(compressionQuality: 0.86) {
          try jpg.write(to: file, options: .atomic)
          saved += 1
        }
      } catch {
        continue
      }
    }
    return saved
  }
}

public class StayOddsWidgetBridgeModule: Module {
  private var cloudObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("StayOddsWidgetBridge")

    // 1.3.0 build 31+: map annotation icons draw at their own size (plugins/withExpoMapsIconSize.js), so the app can
    // send wide logo plates instead of 50 x 50 pt badges
    // V2: expo-maps is built from source (package.json expo.autolinking.ios.buildFromSource), so the
    // withExpoMapsIconSize patch is really compiled in. Build 32 said "mapIconsFullSize" but used the prebuilt framework.
    Function("mapIconsFullSizeV2") { () -> Bool in true }
    // 1.3.0 build 31+: cacheWidgetImages also takes file:// photos from the app's own bundle
    Function("cachesLocalImages") { () -> Bool in true }
    // next build (N87): Info.plist has NSPhotoLibraryAddUsageDescription, so the share sheet can offer Save Image
    // (without it, Save Image would crash the app)
    Function("canSaveImageToPhotos") { () -> Bool in
      Bundle.main.object(forInfoDictionaryKey: "NSPhotoLibraryAddUsageDescription") != nil
    }
    // next build: the Live Activity shrinks photos to fit (N34), so the app can send hotel photos again
    Function("liveActivityFitsPhotos") { () -> Bool in true }
    // N39: how much of the map's bottom our glass sheet covers, so Apple's logo + Legal link sit just above it.
    Function("mapLegalInsetV1") { () -> Bool in true }
    // N66: the widgets, CarPlay, Live Activity and Watch carry each hotel's own logo (logo_h_<id>.png)
    Function("hotelLogosV1") { () -> Bool in true }
    Function("setMapBottomInset") { (points: Double) in
      UserDefaults.standard.set(max(0, min(points, 600)), forKey: "stayodds_map_bottom_inset")
    }
    // N132: how much of the map's left a full-height side panel covers (iPad landscape, open Duo), so MapKit centres
    // the map in the open part right of it and keeps Apple's logo + Legal clear of it
    Function("mapLeadingInsetV1") { () -> Bool in true }
    Function("setMapLeadingInset") { (points: Double) in
      UserDefaults.standard.set(max(0, min(points, 900)), forKey: "stayodds_map_leading_inset")
    }
    // N35: the running Live Activity's push token (hex), once Apple has given it; nil before that
    Function("liveActivityPushToken") { () -> String? in
      UserDefaults.standard.string(forKey: "stayodds_live_push_token")
    }

    OnDestroy {
      if let o = self.cloudObserver { NotificationCenter.default.removeObserver(o) }
    }

    OnCreate {
      // a side panel's inset left over from the last run would push the first map right until the app sends its own
      UserDefaults.standard.set(0, forKey: "stayodds_map_leading_inset")
      StayOddsWatchLink.shared.activate()
      // flights that arrive from the person's other devices while the app is open
      self.cloudObserver = NotificationCenter.default.addObserver(
        forName: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: NSUbiquitousKeyValueStore.default, queue: .main
      ) { [weak self] _ in self?.sendEvent("onCloudChange") }
      #if canImport(ActivityKit)
      if #available(iOS 17.2, *) { StayOddsPushToStart.shared.watch() }
      if #available(iOS 16.2, *) { StayOddsPriceCheck.tendCards() }
      #endif
    }

    // N137: Apple's push-to-start token (hex) for flight cards, once iOS has given it; nil before that or below iOS 17.2
    Function("liveActivityPushToStartToken") { () -> String? in
      UserDefaults.standard.string(forKey: "stayodds_live_push_to_start_token")
    }

    // N137: where a card that Supabase started registers its own update token (the app may not be running then)
    Function("setLivePushConfig") { (url: String, key: String) in
      UserDefaults.standard.set(url, forKey: "stayodds_live_push_url")
      UserDefaults.standard.set(key, forKey: "stayodds_live_push_key")
    }

    // MARK: best odds near you

    AsyncFunction("nearbyStatus") { () -> [String: Any] in
      return [
        "status": StayOddsNearby.shared.status(),
        "alerts": StayOddsNearby.shared.alertsEnabled,
        "minScore": StayOddsNearby.shared.minScore
      ]
    }.runOnQueue(.main)

    AsyncFunction("requestLocationPermission") { (promise: Promise) in
      StayOddsNearby.shared.requestWhenInUse { status in promise.resolve(status) }
    }.runOnQueue(.main)

    AsyncFunction("getCurrentLocation") { (promise: Promise) in
      StayOddsNearby.shared.currentLocation { loc in
        if let loc = loc {
          promise.resolve(["lat": loc.coordinate.latitude, "lng": loc.coordinate.longitude])
        } else {
          promise.resolve(nil)
        }
      }
    }.runOnQueue(.main)

    // N97: travel-day fences (leave the arrival airport, reach the hotel) that work with the app closed
    AsyncFunction("setTripFences") { (fences: [[String: Any]]) in
      StayOddsNearby.shared.setTripFences(fences)
    }.runOnQueue(.main)

    AsyncFunction("requestAlwaysLocation") { (promise: Promise) in
      StayOddsNearby.shared.requestAlways { status in promise.resolve(status) }
    }.runOnQueue(.main)

    AsyncFunction("setNearbyAlerts") { (enabled: Bool, minScore: Int, promise: Promise) in
      StayOddsNearby.shared.setAlerts(enabled: enabled, minScore: minScore) { status in promise.resolve(status) }
    }.runOnQueue(.main)

    // Share › StayOdds: the link or text the share extension left for the app (read once, then cleared)
    AsyncFunction("getPendingShare") { () -> String? in
      let d = UserDefaults(suiteName: "group.com.stayodds.app")
      guard let text = d?.string(forKey: "stayodds_pending_share"), !text.isEmpty else { return nil }
      d?.removeObject(forKey: "stayodds_pending_share")
      let at = d?.double(forKey: "stayodds_pending_share_at") ?? 0
      // ignore anything older than a day
      if at > 0 && Date().timeIntervalSince1970 - at > 86400 { return nil }
      return text
    }

    AsyncFunction("scheduleReminders") { (json: String, promise: Promise) in
      StayOddsNearby.shared.scheduleReminders(json) { count in promise.resolve(count) }
    }

    // N98: price alerts checked in the background about once a day while the app is closed
    Function("setPriceWatches") { (json: String) in
      StayOddsPriceCheck.setWatches(json)
    }
    Function("priceWatchLows") { () -> String in
      StayOddsPriceCheck.lowsJson()
    }

    AsyncFunction("notifyNow") { (title: String, body: String, url: String, promise: Promise) in
      StayOddsNearby.shared.notifyNow(title: title, body: body, url: url) { ok in promise.resolve(ok) }
    }

    // MARK: on-device Apple Intelligence (N68): free, private, iOS 26+ on Apple Intelligence iPhones

    Function("aiStatus") { () -> [String: Any] in
      StayOddsOnDeviceAI.status()
    }

    AsyncFunction("aiGenerate") { (instructions: String, prompt: String, maxTokens: Int, temperature: Double) async throws -> String in
      try await StayOddsOnDeviceAI.generate(instructions: instructions, prompt: prompt, maxTokens: maxTokens, temperature: temperature)
    }

    // MARK: Image Playground postcard (N154, iOS 18.1+ with Apple Intelligence)

    Function("imagePlaygroundAvailable") { () -> Bool in
      StayOddsImagePlayground.available()
    }

    AsyncFunction("makePlaygroundImage") { (concepts: [String], photoPath: String?, promise: Promise) in
      // fetch the hotel photo off the main thread, then open Apple's sheet
      DispatchQueue.global(qos: .userInitiated).async {
        let local = photoPath.flatMap { p -> String? in
          guard p.hasPrefix("http"), let u = URL(string: p), let d = try? Data(contentsOf: u) else { return p }
          let f = FileManager.default.temporaryDirectory.appendingPathComponent("stayodds-postcard-source.jpg")
          return (try? d.write(to: f)) != nil ? f.path : nil
        }
        DispatchQueue.main.async {
          StayOddsImagePlayground.make(concepts: concepts, photoPath: local) { url in promise.resolve(url) }
        }
      }
    }

    AsyncFunction("requestReview") { () -> Bool in
      StayOddsNearby.shared.requestReview()
      return true
    }

    // MARK: the Passport in the person's own iCloud (lib/cloudPassport.ts), 1 MB, never on our server
    Events("onCloudChange")
    /// false when this build has no iCloud in it
    Function("cloudStart") { () -> Bool in
      NSUbiquitousKeyValueStore.default.synchronize()
    }
    Function("cloudGet") { (key: String) -> String? in
      NSUbiquitousKeyValueStore.default.string(forKey: key)
    }
    Function("cloudSet") { (key: String, value: String) -> Bool in
      NSUbiquitousKeyValueStore.default.set(value, forKey: key)
      return NSUbiquitousKeyValueStore.default.synchronize()
    }

    // MARK: sync key (kept in iCloud Keychain so the user's other Apple devices pick it up)

    AsyncFunction("getSyncKey") { () -> String? in
      return StayOddsSyncKeychain.read()
    }

    AsyncFunction("setSyncKey") { (value: String) -> Bool in
      return StayOddsSyncKeychain.write(value)
    }

    AsyncFunction("cacheWidgetImages") { (jobsJson: String, appGroup: String) -> Int in
      guard let data = jobsJson.data(using: .utf8),
            let jobs = try? JSONDecoder().decode([WidgetImageJob].self, from: data) else { return 0 }
      let n = await WidgetImageCache.fetch(jobs, appGroup: appGroup)
      // the Watch gets small copies too (trip cards and photo complications)
      StayOddsWatchLink.shared.sendPhotos(keys: jobs.map { WidgetImageCache.safeKey($0.key) }, appGroup: appGroup)
      if n > 0, #available(iOS 14.0, *) {
        WidgetRedraw.ask()
      }
      return n
    }

    AsyncFunction("saveHotelCatalog") { (json: String, appGroup: String) -> Bool in
      // compact list (id, name, place, score) for Siri / Shortcuts questions like "what's the score for ..."
      guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { return false }
      do {
        try json.data(using: .utf8)?.write(to: base.appendingPathComponent("hotel-catalog.json"), options: .atomic)
        // let Siri learn the new hotel and place names (StayOddsShortcutsUpdater lives in the app target)
        if let cls = NSClassFromString("StayOddsShortcutsUpdater") {
          let updater = cls as AnyObject
          let sel = NSSelectorFromString("update")
          if updater.responds(to: sel) { _ = updater.perform(sel) }
        }
        return true
      } catch {
        return false
      }
    }

    AsyncFunction("syncSnapshot") { (json: String, appGroup: String) in
      // 1. Write lightweight JSON snapshot to shared App Group UserDefaults
      if let defaults = UserDefaults(suiteName: appGroup) {
        defaults.set(json, forKey: "stayodds_widget_snapshot_v1")
        defaults.synchronize()
      }

      // 2. Push to Apple Watch (activates the session first if needed, then sends once it is ready)
      StayOddsWatchLink.shared.send(json)

      // 3. Trigger immediate WidgetKit timeline reload
      if #available(iOS 14.0, *) {
        WidgetRedraw.ask()
      }
    }

    AsyncFunction("startLiveActivity") { (payload: [String: Any]) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        // N96: the Live Activity widget is registered on iOS 18+ only (with its Apple Watch layout); none on iOS 17
        guard #available(iOS 18.0, *) else { return false }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        // End any existing StayOdds Live Activity first so we keep one clean Dynamic Island slot
        for existing in Activity<StayOddsTripAttributes>.activities where !liveWaiting(existing) {
          await existing.end(nil, dismissalPolicy: .immediate)
        }
        var (attrs, state) = liveParts(payload)
        // a flight goes stale at its landing time, which flips the card to "Landed" even if the app isn't opened
        let stale = liveStaleDate(state)
        state.staleAt = state.departAt == nil ? nil : stale
        let content = ActivityContent(state: state, staleDate: stale)
        // N35: a push token, so Supabase can send the island a fresh "1h / 29m" every few minutes (Flighty-style);
        // falls back to no pushes if the app can't get one
        let activity = (try? Activity<StayOddsTripAttributes>.request(attributes: attrs, content: content, pushType: .token))
          ?? (try? Activity<StayOddsTripAttributes>.request(attributes: attrs, content: content, pushType: nil))
        UserDefaults.standard.removeObject(forKey: "stayodds_live_push_token")
        if let activity {
          Task {
            for await data in activity.pushTokenUpdates {
              let hex = data.map { String(format: "%02x", $0) }.joined()
              UserDefaults.standard.set(hex, forKey: "stayodds_live_push_token")
            }
          }
        }
        return activity != nil // false when iOS has no place left for it
      }
      #endif
      return false
    }

    // 1.3: change the running Live Activity (boarding, gate, landed, night 2 of 3…) without restarting it
    AsyncFunction("updateLiveActivity") { (payload: [String: Any]) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        // the card that is SHOWING: ended cards stay in this list for hours, so `.first` could be yesterday's card and
        // the late times never reached the Lock Screen (20 Dec, Duo simulator: app 00:54 / 02:19, Lock Screen 00:15 / 02:00)
        let running = Activity<StayOddsTripAttributes>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
        // N339: a flight's news only ever goes on a flight's card. A landed flight's belt was written onto the hotel's card,
        // which then lost its look (31 Dec 2026)
        let aboutFlight = ["departAtMs", "arriveAtMs", "delayMinutes", "departNew", "arriveNew", "gate", "baggage", "arriveTerminal", "cancelled", "plane", "liveKnown", "downAtMs", "leftAtMs", "landedAtMs", "divertedTo"].contains { payload[$0] != nil }
          || ["before", "boarding", "air", "landed"].contains((payload["phase"] as? String) ?? "")
        let kind = payload["cardMode"] as? String ?? (payload["phase"] as? String == "stay" ? "checkin" : aboutFlight ? "flight" : nil)
        guard let activity = kind == nil ? (running.first { $0.attributes.mode == "flight" } ?? running.first) : running.first(where: { ($0.attributes.mode == "flight") == (kind == "flight") }) else { return false }
        func str(_ k: String) -> String? { (payload[k] as? String).flatMap { $0.isEmpty ? nil : $0 } }
        func date(_ k: String) -> Date? { (payload[k] as? Double).map { Date(timeIntervalSince1970: $0 / 1000.0) } }
        var st = activity.content.state
        if let v = str("subtitle") { st.subtitle = v }
        if let v = date("targetTimestampMs") { st.targetDate = v }
        if let v = liveInt(payload["stayOdds"]) { st.stayOdds = v }
        if let v = payload["hasStarlink"] as? Bool { st.hasStarlink = v }
        if let v = str("statusLabel") { st.statusLabel = v }
        if let v = date("departAtMs") { st.departAt = v }
        if let v = date("arriveAtMs") { st.arriveAt = v }
        if let v = str("homeArrive") { st.homeArrive = v }
        if let v = str("phase") { st.phase = v }
        if let v = liveInt(payload["nightIndex"]) { st.nightIndex = v }
        if let v = str("gate") { st.gate = v }
        // N84: live flight facts (gate above); 0 / "" clear a delay that was made up
        if let v = liveInt(payload["delayMinutes"]) { st.delayMinutes = v > 0 ? v : nil }
        if let v = payload["departNew"] as? String { st.departNew = v.isEmpty ? nil : v }
        if let v = payload["arriveNew"] as? String { st.arriveNew = v.isEmpty ? nil : v }
        if let v = str("baggage") { st.baggage = v }
        if let v = str("arriveTerminal") { st.arriveTerminal = v }
        if let v = payload["cancelled"] as? Bool { st.cancelled = v }
        if let v = str("wxTemp") { st.wxTemp = v }
        if let v = str("wxSymbol") { st.wxSymbol = v }
        if let v = str("wxWords") { st.wxWords = v }
        if let v = str("homeTz") { st.homeTz = v }
        if let v = str("homeName") { st.homeName = v }
        if let v = payload["homeAway"] as? Bool { st.homeAway = v }
        if let v = payload["plane"] as? String { st.plane = v.isEmpty ? nil : v }
        if let v = payload["liveKnown"] as? Bool { st.liveKnown = v }
        // N367: 0 / "" take them off again
        if let v = payload["downAtMs"] as? Double { st.downAt = v > 0 ? Date(timeIntervalSince1970: v / 1000) : nil }
        if let v = payload["leftAtMs"] as? Double { st.leftAt = v > 0 ? Date(timeIntervalSince1970: v / 1000) : nil }
        if let v = payload["landedAtMs"] as? Double { st.landedAt = v > 0 ? Date(timeIntervalSince1970: v / 1000) : nil }
        if let v = payload["divertedTo"] as? String { st.divertedTo = v.isEmpty ? nil : v }
        if let v = payload["divertedCity"] as? String { st.divertedCity = v.isEmpty ? nil : v }
        if let v = date("heardAtMs") { st.heardAt = v }
        st.saidAt = Date()
        let stale = liveStaleDate(st)
        st.staleAt = st.departAt == nil ? nil : stale
        let alert: AlertConfiguration? = (payload["alertTitle"] as? String).map {
          AlertConfiguration(title: LocalizedStringResource(stringLiteral: $0), body: LocalizedStringResource(stringLiteral: (payload["alertBody"] as? String) ?? ""), sound: .default)
        }
        await activity.update(ActivityContent(state: st, staleDate: stale), alertConfiguration: alert)
        return true
      }
      #endif
      return false
    }

    // Is a StayOdds Live Activity really on the Lock Screen? The app used to trust its own timer, so after the card
    // was swiped away (or the app reinstalled) it still said "Demo flight · live now" with nothing showing.
    // N168 (Oliver 18 Dec, messaging Wi-Fi): what the running flight card was last pushed (delay, gate, new times,
    // belt), so the app shows it too when it has no internet of its own on plane Wi-Fi. JSON, or nil.
    Function("liveActivityState") { () -> String? in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        guard let a = Activity<StayOddsTripAttributes>.activities.first(where: { $0.activityState == .active || $0.activityState == .stale }) else { return nil }
        let c = a.content.state
        var o: [String: Any] = [:]
        // whose card it is (fixed when it starts): the app must never feed it another flight's gate (29 Dec 2026)
        if let v = a.attributes.fromCode { o["fromCode"] = v }
        if let v = a.attributes.toCode { o["toCode"] = v }
        if let v = c.pushedAt { o["pushedAt"] = v.timeIntervalSince1970 * 1000 }
        if let v = c.departAt { o["departAt"] = v.timeIntervalSince1970 * 1000 }
        if let v = c.arriveAt { o["arriveAt"] = v.timeIntervalSince1970 * 1000 }
        if let v = c.delayMinutes { o["delayMinutes"] = v }
        if let v = c.departNew { o["departNew"] = v }
        if let v = c.arriveNew { o["arriveNew"] = v }
        if let v = c.gate { o["gate"] = v }
        if let v = c.baggage { o["baggage"] = v }
        if let v = c.arriveTerminal { o["arriveTerminal"] = v }
        if let v = c.cancelled { o["cancelled"] = v }
        if let v = c.liveKnown { o["liveKnown"] = v }
        if let v = c.plane { o["plane"] = v }
        // a push that knew nothing about the plane: what the card kept from the one before (LiveCardStore)
        else if let d = UserDefaults(suiteName: "group.com.stayodds.app")?.dictionary(forKey: "stayodds_live_card_state"),
                d["fromCode"] as? String == a.attributes.fromCode, d["toCode"] as? String == a.attributes.toCode, let v = d["plane"] as? String { o["plane"] = v }
        guard let data = try? JSONSerialization.data(withJSONObject: o) else { return nil }
        return String(data: data, encoding: .utf8)
      }
      #endif
      return nil
    }

    // N173 (Oliver 18 Dec): read the text in a photo of the plane's flight timer (seat-back screen, Wi-Fi portal), on
    // the phone with Apple's Vision, nothing uploaded. Lines joined with "\n"; "" when nothing is found.
    AsyncFunction("recognizeText") { (uri: String, promise: Promise) in
      let path = uri.hasPrefix("file://") ? (URL(string: uri)?.path ?? uri) : uri
      guard let img = UIImage(contentsOfFile: path)?.cgImage else { promise.resolve(""); return }
      let req = VNRecognizeTextRequest { r, _ in
        let lines = (r.results as? [VNRecognizedTextObservation] ?? []).compactMap { $0.topCandidates(1).first?.string }
        promise.resolve(lines.joined(separator: "\n"))
      }
      req.recognitionLevel = .accurate
      req.usesLanguageCorrection = false
      DispatchQueue.global(qos: .userInitiated).async {
        do { try VNImageRequestHandler(cgImage: img, options: [:]).perform([req]) } catch { promise.resolve("") }
      }
    }

    // N172: the widgets' WidgetKit push token (hex), once iOS 26 has given it
    Function("widgetPushToken") { () -> String? in
      UserDefaults(suiteName: "group.com.stayodds.app")?.string(forKey: "stayodds_widget_push_token")
    }

    // N170: the last delay entered on the Watch (JSON), cleared once read
    Function("takeWatchDelay") { () -> String? in
      let v = UserDefaults.standard.string(forKey: "stayodds_watch_delay")
      UserDefaults.standard.removeObject(forKey: "stayodds_watch_delay")
      return v
    }

    Function("liveActivityRunning") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return Activity<StayOddsTripAttributes>.activities.contains { $0.activityState == .active || $0.activityState == .stale }
      }
      #endif
      return false
    }

    // N339 (Oliver, 31 Dec 2026): the hotel's Lock Screen card on the day itself, without opening StayOdds. iOS 26 keeps a card
    // for later and shows it at its time. The whole list is given each time; the ones still waiting are replaced. Nothing
    // is sent anywhere: the dates stay on the phone. Returns how many iOS took.
    AsyncFunction("scheduleStayCards") { (cards: [[String: Any]]) -> Int in
      #if canImport(ActivityKit)
      if #available(iOS 26.0, *) {
        // iOS wakes StayOdds in the background when a card comes up, and lets nobody ask for a new card there: the ones still
        // waiting were cleared and never came back (31 Dec 2026). Only with StayOdds in front; -1 = ask again then
        let front = await MainActor.run { UIApplication.shared.applicationState == .active }
        if !front, !cards.isEmpty { return -1 }
        for old in Activity<StayOddsTripAttributes>.activities where liveWaiting(old) { await old.end(nil, dismissalPolicy: .immediate) }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return 0 }
        var taken = 0
        for payload in cards {
          guard let at = payload["startAtMs"] as? Double, at / 1000 > Date().timeIntervalSince1970 + 60 else { continue }
          let (attrs, state) = liveParts(payload)
          let words = { (k: String) in LocalizedStringResource(stringLiteral: (payload[k] as? String) ?? "") }
          // the sound is a silent file: the card is news on the Lock Screen, not an alarm on holiday
          let alert = AlertConfiguration(title: words("alertTitle"), body: words("alertBody"), sound: .named("stayodds-quiet.caf"))
          do {
            _ = try Activity<StayOddsTripAttributes>.request(
              attributes: attrs, content: ActivityContent(state: state, staleDate: state.targetDate), pushType: nil,
              style: .standard, alertConfiguration: alert, start: Date(timeIntervalSince1970: at / 1000))
            taken += 1
          } catch { break } // iOS has a limit of cards; the next opening adds the later ones
        }
        return taken
      }
      #endif
      return 0
    }

    AsyncFunction("endLiveActivity") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        for existing in Activity<StayOddsTripAttributes>.activities where !liveWaiting(existing) {
          await existing.end(nil, dismissalPolicy: .immediate)
        }
        return true
      }
      #endif
      return false
    }

    AsyncFunction("indexSpotlight") { (hotelsJson: String) -> Int in
      #if canImport(CoreSpotlight)
      guard let data = hotelsJson.data(using: .utf8),
            let items = try? JSONDecoder().decode([SpotlightHotelDTO].self, from: data) else {
        return 0
      }
      let searchable: [CSSearchableItem] = items.prefix(600).map { h in
        let attr = CSSearchableItemAttributeSet(contentType: .content)
        attr.title = h.name
        let scorePart = h.stayOdds.map { "\($0)% StayOdds · " } ?? ""
        attr.contentDescription = "\(scorePart)\(h.location), \(h.country) · Verified Luxury Hotel"
        attr.keywords = [h.name, h.location, h.country, "StayOdds", "luxury hotel"]
        return CSSearchableItem(
          uniqueIdentifier: "stayodds://hotel/\(h.id)",
          domainIdentifier: "com.stayodds.hotels",
          attributeSet: attr
        )
      }
      CSSearchableIndex.default().indexSearchableItems(searchable) { _ in }
      return searchable.count
      #else
      return 0
      #endif
    }
  }
}


/// Stores the StayOdds sync space (code and key, as JSON) as a synchronizable keychain item, so iCloud Keychain carries
/// it to the user's iPad and other iPhones and they sync without signing in.
enum StayOddsSyncKeychain {
  private static let service = "com.stayodds.sync"
  private static let account = "sync-space"

  static func read() -> String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecAttrSynchronizable as String: kSecAttrSynchronizableAny,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
          let data = item as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  static func write(_ value: String) -> Bool {
    guard let data = value.data(using: .utf8) else { return false }
    let base: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecAttrSynchronizable as String: kSecAttrSynchronizableAny
    ]
    SecItemDelete(base as CFDictionary)
    if value.isEmpty { return true }
    let add: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecAttrSynchronizable as String: kCFBooleanTrue as Any,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock,
      kSecValueData as String: data
    ]
    return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
  }
}

#if canImport(ActivityKit)
/// a card iOS keeps for a later day (iOS 26)
@available(iOS 16.2, *)
func liveWaiting(_ a: Activity<StayOddsTripAttributes>) -> Bool {
  if #available(iOS 26.0, *) { return a.activityState == .pending }
  return false
}

/// what a card shows, from the app's words
@available(iOS 16.2, *)
func liveParts(_ payload: [String: Any]) -> (StayOddsTripAttributes, StayOddsTripAttributes.ContentState) {
    let tripName = (payload["tripName"] as? String) ?? "StayOdds Trip"
    let title = (payload["title"] as? String) ?? "Upcoming Stay"
    let subtitle = (payload["subtitle"] as? String) ?? ""
    let flightCode = payload["flightCode"] as? String
    let mode = (payload["mode"] as? String) ?? "flight"
    let deepLink = (payload["deepLink"] as? String) ?? "stayodds://trips"
    let stayOdds = liveInt(payload["stayOdds"])
    let hasStarlink = (payload["hasStarlink"] as? Bool) ?? false
    let statusLabel = (payload["statusLabel"] as? String) ?? "LIVE"
    let targetMs = (payload["targetTimestampMs"] as? Double) ?? (Date().addingTimeInterval(3600 * 4).timeIntervalSince1970 * 1000.0)
    let targetDate = Date(timeIntervalSince1970: targetMs / 1000.0)

    func str(_ k: String) -> String? { (payload[k] as? String).flatMap { $0.isEmpty ? nil : $0 } }
    func date(_ k: String) -> Date? { (payload[k] as? Double).map { Date(timeIntervalSince1970: $0 / 1000.0) } }
    let attrs = StayOddsTripAttributes(
      tripName: tripName,
      title: title,
      flightCode: flightCode,
      mode: mode,
      deepLink: deepLink,
      fromCode: str("fromCode"),
      toCode: str("toCode"),
      fromCity: str("fromCity"),
      toCity: str("toCity"),
      departTime: str("departTime"),
      arriveTime: str("arriveTime"),
      imageKey: str("imageKey"),
      regionKey: str("regionKey"),
      nights: liveInt(payload["nights"]),
      seat: str("seat"),
      terminal: str("terminal"),
      arrival: str("arrival"),
      airlineLogoKey: str("airlineLogoKey"),
      aircraftLogoKey: str("aircraftLogoKey"),
      aircraft: str("aircraft"),
      hotelName: str("hotelName"),
      hotelLogoKey: str("hotelLogoKey"),
      destFlag: str("destFlag")
    )
    var state = StayOddsTripAttributes.ContentState(
      subtitle: subtitle,
      targetDate: targetDate,
      stayOdds: stayOdds,
      hasStarlink: hasStarlink,
      statusLabel: statusLabel,
      departAt: date("departAtMs"),
      arriveAt: date("arriveAtMs"),
      homeArrive: str("homeArrive"),
      phase: str("phase"),
      nightIndex: liveInt(payload["nightIndex"]),
      gate: str("gate"),
      delayMinutes: liveInt(payload["delayMinutes"]),
      departNew: str("departNew"),
      arriveNew: str("arriveNew"),
      baggage: str("baggage"),
      arriveTerminal: str("arriveTerminal"),
      cancelled: payload["cancelled"] as? Bool,
      wxTemp: str("wxTemp"),
      wxSymbol: str("wxSymbol"),
      wxWords: str("wxWords")
    )
    state.homeTz = str("homeTz")
    state.homeName = str("homeName")
    state.homeAway = payload["homeAway"] as? Bool
    state.plane = str("plane")
    state.liveKnown = payload["liveKnown"] as? Bool
    state.downAt = date("downAtMs")
    state.leftAt = date("leftAtMs")
    state.landedAt = date("landedAtMs")
    state.divertedTo = str("divertedTo")
    state.divertedCity = str("divertedCity")
    state.checkOutAt = date("checkOutAtMs")
    state.stayTz = str("stayTz")
    return (attrs, state)
}
#endif

#if canImport(ActivityKit)
/// When a card counts as out of date: Apple draws it once more then, by itself, with no internet and StayOdds closed.
/// N367 (Oliver, 1 Jan 2027: "if the plane is scheduled to land and we lose internet, then say landed"): for a flight in the air that is the landing
/// time, the newest one known, and the card says "Landed". Once that has passed with the plane still up, five minutes after it was heard.
@available(iOS 16.2, *)
func liveStaleDate(_ st: StayOddsTripAttributes.ContentState) -> Date {
  let now = Date()
  guard let dep = st.departAt else { return min(st.targetDate.addingTimeInterval(3600), now.addingTimeInterval(15 * 60)) }
  // N372 (Oliver, 2 Jan 2027: "if you don't have internet, it doesn't track the flight at all"): before it leaves, that one redraw is
  // at take-off. The card then shows the flight under way (Apple's moving line, "Due to land 20:40") and not a countdown standing at 0.
  // Any word after take-off, also StayOdds woken offline, moves it on to the landing time
  if dep > now { return dep }
  let land = st.arriveAt ?? max(dep, now).addingTimeInterval(5 * 3600)
  if land > now { return land }
  return max(now.addingTimeInterval(60), (liveHeardUp(st) ?? land).addingTimeInterval(5 * 60))
}

/// when the plane was last heard in the air: its own signal, or our server's word at the landing time or after it
@available(iOS 16.2, *)
func liveHeardUp(_ st: StayOddsTripAttributes.ContentState) -> Date? {
  let own = st.plane.flatMap { $0.data(using: .utf8) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
    .flatMap { ($0["at"] as? NSNumber)?.doubleValue }.map { Date(timeIntervalSince1970: $0 / 1000) }
  let word = st.phase == "air" ? st.pushedAt.flatMap { p in st.arriveAt.map { p >= $0.addingTimeInterval(-60) } == true ? p : nil } : nil
  return [own, word].compactMap { $0 }.filter { $0 >= (st.departAt ?? .distantPast) }.max()
}

/// N367: a flight's card looked after with no internet, whenever StayOdds is awake: opened, put away, woken by the background refresh, by
/// leaving the airport or by a big move. It is drawn again when its stage has changed since (taken off, landed) and taken down when it is
/// over: 60 minutes after a landing somebody heard, 30 after one nobody heard. Only our server's push used to take it down.
@available(iOS 16.2, *)
enum StayOddsCards {
  private static var mine: [Activity<StayOddsTripAttributes>] {
    Activity<StayOddsTripAttributes>.activities.filter {
      $0.attributes.mode == "flight" && !liveWaiting($0) && ($0.activityState == .active || $0.activityState == .stale)
        && $0.content.state.statusLabel != "DEMO" && $0.content.state.departAt != nil
    }
  }
  /// the same times as FlightFacts.ends in targets/widgets/StayOddsSnapshot.swift
  static func over(_ c: StayOddsTripAttributes.ContentState) -> Date {
    let hour: TimeInterval = 3600, dep = c.departAt ?? c.targetDate
    if let down = c.landedAt { return down.addingTimeInterval(hour) }
    if c.cancelled == true { return min(dep.addingTimeInterval(3 * hour), (c.arriveAt ?? .distantFuture).addingTimeInterval(hour)) }
    guard let land = c.arriveAt else { return max(dep, liveHeardUp(c) ?? dep).addingTimeInterval(5 * hour) }
    if c.phase == "landed" { return land.addingTimeInterval(hour) }
    return max(land, liveHeardUp(c) ?? land).addingTimeInterval(hour / 2)
  }
  static func tend() async {
    for a in mine {
      let now = Date(), st = a.content.state, ends = over(st)
      if now >= ends { await a.end(nil, dismissalPolicy: .immediate); continue }
      let land = st.arriveAt ?? .distantFuture
      // down by the clock for a quarter of an hour and no internet (our server speaks every five minutes): Apple is told now when to take it
      // away, and does that by itself. Never while news gets through: an ended card can't be told its belt any more
      let quiet = [st.pushedAt, liveHeardUp(st)].compactMap { $0 }.max().map { now.timeIntervalSince($0) > 20 * 60 } ?? true
      if now >= land.addingTimeInterval(15 * 60), quiet, st.landedAt == nil, st.phase != "landed", st.cancelled != true {
        await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .after(ends)); continue
      }
      let drawn = [st.saidAt, st.pushedAt].compactMap { $0 }.max() ?? .distantPast
      guard [st.departAt, st.arriveAt].compactMap({ $0 }).contains(where: { $0 <= now && $0 > drawn }) else { continue }
      var fresh = st
      fresh.saidAt = now
      fresh.staleAt = liveStaleDate(fresh)
      await a.update(ActivityContent(state: fresh, staleDate: fresh.staleAt))
    }
  }
  /// when there is next something to do: take-off, the landing (a quarter of an hour after it the end can be fixed), the end
  static func next() -> Date? {
    let now = Date()
    return mine.flatMap { a -> [Date] in
      let c = a.content.state
      return [c.departAt?.addingTimeInterval(30), c.arriveAt?.addingTimeInterval(15 * 60 + 30), over(c)].compactMap { $0 }
    }.filter { $0 > now }.min()
  }
}

/// N137 (Oliver 13 Dec, "like Flighty"): the flight card appears on the Lock Screen by itself on the travel day. iOS 17.2+
/// gives a push-to-start token; the app hands it to Supabase with its upcoming flights, and about 12 hours before
/// take-off Supabase sends a "start" push. When a card starts that way the app is woken briefly: this hands the new
/// card's own update token to Supabase (so the 5-minute updates and the moving plane carry on) and ends any older card
/// for the same flight, so there are never two.
@available(iOS 17.2, *)
final class StayOddsPushToStart {
  static let shared = StayOddsPushToStart()
  private var started = false
  private var seen = Set<String>()

  func watch() {
    if started { return }
    started = true
    Task {
      for await data in Activity<StayOddsTripAttributes>.pushToStartTokenUpdates {
        UserDefaults.standard.set(data.map { String(format: "%02x", $0) }.joined(), forKey: "stayodds_live_push_to_start_token")
      }
    }
    Task {
      for await activity in Activity<StayOddsTripAttributes>.activityUpdates {
        if seen.contains(activity.id) { continue }
        seen.insert(activity.id)
        let a = activity.attributes
        guard a.mode == "flight" else { continue }
        for other in Activity<StayOddsTripAttributes>.activities where other.id != activity.id
          && other.attributes.mode == "flight" && other.attributes.fromCode == a.fromCode
          && other.attributes.departTime == a.departTime && other.attributes.flightCode == a.flightCode {
          await other.end(nil, dismissalPolicy: .immediate)
        }
        Task {
          for await data in activity.pushTokenUpdates {
            let hex = data.map { String(format: "%02x", $0) }.joined()
            UserDefaults.standard.set(hex, forKey: "stayodds_live_push_token")
            await register(token: hex, activity: activity)
          }
        }
      }
    }
  }

  private func register(token: String, activity: Activity<StayOddsTripAttributes>) async {
    let d = UserDefaults.standard
    guard let urlStr = d.string(forKey: "stayodds_live_push_url"), let url = URL(string: urlStr),
          let key = d.string(forKey: "stayodds_live_push_key") else { return }
    let st = activity.content.state
    func ms(_ x: Date?) -> Any { x.map { $0.timeIntervalSince1970 * 1000 } ?? NSNull() }
    var state: [String: Any] = ["subtitle": st.subtitle, "statusLabel": st.statusLabel, "hasStarlink": st.hasStarlink, "shortStale": true, "facts": true]
    if let v = st.stayOdds { state["stayOdds"] = v }
    if let v = st.homeArrive { state["homeArrive"] = v }
    if let v = st.gate { state["gate"] = v }
    if let v = st.homeTz { state["homeTz"] = v; state["homeName"] = st.homeName; state["homeAway"] = st.homeAway ?? false }
    let body: [String: Any] = [
      "action": "register", "token": token, "state": state,
      "departAt": ms(st.departAt), "arriveAt": ms(st.arriveAt), "targetAt": st.targetDate.timeIntervalSince1970 * 1000,
      "flightCode": activity.attributes.flightCode ?? NSNull(),
    ]
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(key, forHTTPHeaderField: "apikey")
    req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    req.httpBody = try? JSONSerialization.data(withJSONObject: body)
    _ = try? await URLSession.shared.data(for: req)
  }
}
#endif

