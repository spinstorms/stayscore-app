import SwiftUI
import ImageIO
import UIKit
import WatchConnectivity
import Combine
import WidgetKit
import MapKit
import CoreLocation
import WatchKit

private let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
private let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)

/// Empty until the iPhone has sent real data, so the Watch never shows the built-in sample trip.
private let emptySnapshot = StayOddsWidgetSnapshot(updatedAt: 0, upcomingTrip: nil, shortlist: [], latestFilm: nil, flights: nil)

final class WatchDataStore: NSObject, ObservableObject, WCSessionDelegate {
  /// N351: one for the whole app, made as it starts, also when the iPhone wakes it with the screen off
  static let shared = WatchDataStore()
  private var wakes: [WKWatchConnectivityRefreshBackgroundTask] = []
  /// Apple's wake-up is held until everything that came with it is saved and the face has been told
  func hold(_ task: WKWatchConnectivityRefreshBackgroundTask) {
    wakes.append(task)
    letGo()
    // never kept longer than this: watchOS closes an app that holds on
    DispatchQueue.main.asyncAfter(deadline: .now() + 12) { self.letGo(force: true) }
  }
  func letGo(force: Bool = false) {
    DispatchQueue.main.async {
      guard !self.wakes.isEmpty, force || (WCSession.default.activationState == .activated && !WCSession.default.hasContentPending) else { return }
      self.wakes.forEach { $0.setTaskCompletedWithSnapshot(false) }
      self.wakes = []
    }
  }
  /// bumps when a new photo arrives from the iPhone, so the cards redraw with it
  @Published var photoVersion = 0
  @Published var snapshot: StayOddsWidgetSnapshot = SnapshotStore.loadIfSynced() ?? emptySnapshot
  @Published var hasSynced: Bool = SnapshotStore.loadIfSynced() != nil
  /// 1.3.5: the taxi card's local-script name and address, the hotel's time zone and tomorrow's weather (sent by the
  /// iPhone inside the same snapshot, as `watchExtras`)
  @Published var extras: WatchExtras? = WatchExtrasStore.load()
  /// 1.3.5: the Watch's own forecast for the bedside clock, when the iPhone's is missing or out of date
  @Published var ownWeather: WatchWeather? = WatchExtrasStore.loadOwnWeather()

  override init() {
    super.init()
    reloadFromAppGroup()
    if WCSession.isSupported() {
      let session = WCSession.default
      session.delegate = self
      session.activate()
    }
  }

  /// N363: opened, or still open: the flight's news and the plane's place, asked for by the Watch itself (at most every four minutes)
  func freshNews() async {
    guard let s = await WatchNews.shared.snapshot() else { return }
    await MainActor.run { self.snapshot = s }
  }

  func reloadFromAppGroup() {
    guard let loaded = SnapshotStore.loadIfSynced() else { return }
    Self.freshChoices(loaded)
    let extras = WatchExtrasStore.load()
    DispatchQueue.main.async {
      self.snapshot = loaded
      self.extras = extras
      self.hasSynced = true
    }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    if let raw = message[stayOddsSnapshotKey] as? String {
      applyRawJson(raw)
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    if let raw = session.receivedApplicationContext[stayOddsSnapshotKey] as? String {
      applyRawJson(raw)
    }
    letGo()
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    if let raw = applicationContext[stayOddsSnapshotKey] as? String {
      applyRawJson(raw)
    }
    letGo()
  }

  /// N340: flight news for the watch face, sent so that it wakes the Watch
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    if let raw = userInfo[stayOddsSnapshotKey] as? String {
      applyRawJson(raw)
    }
    letGo()
  }

  /// N1/N6: small hotel photos from the iPhone, saved where the Watch app and its complications read them
  func session(_ session: WCSession, didReceive file: WCSessionFile) {
    defer { letGo() }
    guard let key = file.metadata?["stayodds_photo"] as? String,
          let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) else { return }
    let dir = base.appendingPathComponent("widget-images", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let dest = dir.appendingPathComponent("\(key).jpg")
    try? FileManager.default.removeItem(at: dest)
    do {
      try FileManager.default.copyItem(at: file.fileURL, to: dest)
      WatchThumb.forget()
      // N350: once, after the last of a batch of photos
      if !session.hasContentPending { WidgetCenter.shared.reloadAllTimelines() }
      DispatchQueue.main.async { self.photoVersion += 1 }
    } catch {}
  }

  /// N303: a hotel's photo that isn't on this Watch yet: the iPhone is asked for that one again, once each time the app runs.
  /// (The Watch can't fetch it from stayodds.com itself: those are WebP pictures and watchOS can't open them.)
  private var asked = Set<String>()
  func askForPhoto(_ key: String) {
    guard !WatchThumb.has(key), !asked.contains(key), WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    asked.insert(key)
    let msg: [String: Any] = ["stayodds_action": "photo", "key": key]
    let later = {
      if !session.outstandingUserInfoTransfers.contains(where: { $0.userInfo["key"] as? String == key }) { session.transferUserInfo(msg) }
    }
    if session.isReachable { session.sendMessage(msg, replyHandler: nil) { _ in later() } } else { later() }
  }

  /// N2: the flight timer started on the Watch also puts the flight on the iPhone (Lock Screen + Dynamic Island)
  func startFlightOnPhone() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    let msg: [String: Any] = ["stayodds_action": "startFlight", "at": Date().timeIntervalSince1970]
    if session.isReachable {
      session.sendMessage(msg, replyHandler: nil) { _ in session.transferUserInfo(msg) }
    } else {
      session.transferUserInfo(msg)
    }
  }

  // ---- N170 "We're delayed" on the Watch (Oliver 18 Dec, on BA612's messaging Wi-Fi: the phone couldn't get the new
  // times to the Watch). The delay moves this flight's times on the Watch and its complications at once, is kept
  // across syncs (only the part the phone hasn't already applied), and goes to the phone, which moves the Lock Screen.
  private let manualKey = "stayodds_watch_manual_delay"
  func manualDelay(for f: WidgetFlightSnapshot) -> Int {
    (UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: manualKey)?[f.id] as? Int) ?? 0
  }
  func setManualDelay(_ minutes: Int, for f: WidgetFlightSnapshot) {
    guard let d = UserDefaults(suiteName: stayOddsAppGroup) else { return }
    var m = d.dictionary(forKey: manualKey) ?? [:]
    // forget delays for flights more than a day old
    let now = Date().timeIntervalSince1970 * 1000
    if let legs = snapshot.legs ?? snapshot.flights {
      let live = Set(legs.filter { ($0.arrivalEpochMs ?? $0.departureEpochMs ?? 0) > now - 86_400_000 }.map { $0.id })
      m = m.filter { live.contains($0.key) }
    }
    if minutes > 0 { m[f.id] = minutes } else { m.removeValue(forKey: f.id) }
    d.set(m, forKey: manualKey)
    if let base = d.string(forKey: "stayodds_phone_snapshot") ?? d.string(forKey: stayOddsSnapshotKey) { applyRawJson(base, fromPhone: false) }
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    let msg: [String: Any] = ["stayodds_action": "delay", "minutes": minutes, "flightCode": f.flightCode, "departureEpochMs": f.departureEpochMs ?? 0, "at": Date().timeIntervalSince1970]
    if session.isReachable { session.sendMessage(msg, replyHandler: nil) { _ in session.transferUserInfo(msg) } } else { session.transferUserInfo(msg) }
  }
  /// the snapshot with the Watch's own delays added (HH:mm texts and moments moved by what the phone hasn't applied)
  private func withManualDelays(_ raw: String) -> String {
    guard let m = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: manualKey) as? [String: Int], !m.isEmpty,
          let data = raw.data(using: .utf8), var root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return raw }
    func shiftClock(_ v: Any?, _ mins: Int) -> Any? {
      guard let s = v as? String, s.count >= 5 else { return v }
      let digits = s.drop(while: { !$0.isNumber })
      let prefix = String(s.prefix(s.count - digits.count))
      let parts = digits.prefix(5).split(separator: ":")
      guard parts.count == 2, let h = Int(parts[0]), let mm = Int(parts[1]) else { return v }
      let t = ((h * 60 + mm + mins) % 1440 + 1440) % 1440
      return prefix + String(format: "%02d:%02d", t / 60, t % 60) + String(digits.dropFirst(5))
    }
    for key in ["legs", "flights"] {
      guard var arr = root[key] as? [[String: Any]] else { continue }
      for i in arr.indices {
        guard let id = arr[i]["id"] as? String, let want = m[id] else { continue }
        // a delay you set only holds until the plane has left: 45 minutes after the delayed departure the flight data
        // takes over, so it never holds a flight that's gone (Oliver 19 Dec: LO 492's watch delay kept Next leg off
        // the connection, LO 1285, for the rest of the day)
        let nowMs = Date().timeIntervalSince1970 * 1000
        let extra = want - ((arr[i]["delayMinutes"] as? Int) ?? 0)
        guard extra > 0 else { continue }
        // already in the air: a delay only moves the landing, so the plane stays where it is on the line (20 Dec sim:
        // +60 in the air moved the take-off too and the plane jumped back to the start). It holds until the new landing.
        if let d = arr[i]["departureEpochMs"] as? Double, nowMs >= d {
          if let a = arr[i]["arrivalEpochMs"] as? Double {
            if nowMs > a + Double(extra) * 60_000 { continue }
            arr[i]["arrivalEpochMs"] = a + Double(extra) * 60_000
          }
          for k in ["arriveLocal", "arriveHome", "arriveHomeHHMM"] { arr[i][k] = shiftClock(arr[i][k], extra) }
          arr[i]["delayMinutes"] = want
          continue
        }
        if let d = arr[i]["departureEpochMs"] as? Double { arr[i]["departureEpochMs"] = d + Double(extra) * 60_000 }
        if let a = arr[i]["arrivalEpochMs"] as? Double { arr[i]["arrivalEpochMs"] = a + Double(extra) * 60_000 }
        for k in ["departTime", "arriveLocal", "arriveHome", "arriveHomeHHMM"] { arr[i][k] = shiftClock(arr[i][k], extra) }
        arr[i]["delayMinutes"] = want
      }
      root[key] = arr
    }
    // the Flight board moves with it, so Next leg and Flight board always show the same times and colour (20 Dec)
    if var b = root["flightBoard"] as? [String: Any], let code = b["flightCode"] as? String {
      let norm = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
      let legs = ((root["legs"] as? [[String: Any]]) ?? []) + ((root["flights"] as? [[String: Any]]) ?? [])
      if let id = legs.first(where: { norm(($0["flightCode"] as? String) ?? "") == norm(code) })?["id"] as? String, let want = m[id] {
        let nowMs = Date().timeIntervalSince1970 * 1000
        let extra = want - ((b["delayMinutes"] as? Int) ?? 0)
        let dep = (b["departEpochMs"] as? Double) ?? 0, arrv = (b["arriveEpochMs"] as? Double) ?? 0
        let airborne = dep > 0 && nowMs >= dep
        let gone = airborne ? nowMs > arrv + Double(max(extra, 0)) * 60_000 : dep > 0 && nowMs > dep + Double(want + 45) * 60_000
        if extra > 0 && !gone {
          if b["arriveWas"] == nil || b["arriveWas"] is NSNull { b["arriveWas"] = b["arriveTime"] }
          if !airborne {
            if b["departWas"] == nil || b["departWas"] is NSNull { b["departWas"] = b["departTime"] }
            b["departEpochMs"] = dep + Double(extra) * 60_000
            b["departTime"] = shiftClock(b["departTime"], extra)
          }
          b["arriveEpochMs"] = arrv + Double(extra) * 60_000
          b["arriveTime"] = shiftClock(b["arriveTime"], extra)
          b["delayMinutes"] = want
          root["flightBoard"] = b
        }
      }
    }
    guard let out = try? JSONSerialization.data(withJSONObject: root), let s = String(data: out, encoding: .utf8) else { return raw }
    return s
  }

  /// N337: the names offered while you edit a watch face (the widgets you made, your hotels) are read once and kept by watchOS,
  /// so a widget made later was never offered: ask for them again whenever they change
  static func freshChoices(_ s: StayOddsWidgetSnapshot) {
    let hotels = (s.pinnedIds ?? []) + s.allTrips.flatMap { $0.stops.map(\.id) } + s.shortlist.map(\.id) + (s.nearby ?? []).map(\.id)
    let now = ((s.customWidgets ?? []).map { "\($0.id)=\($0.name)" } + hotels).joined(separator: "|")
    let store = UserDefaults(suiteName: stayOddsAppGroup), key = "stayodds_watch_choices"
    guard store?.string(forKey: key) != now else { return }
    store?.set(now, forKey: key)
    WidgetCenter.shared.invalidateConfigurationRecommendations()
  }

  private func applyRawJson(_ incoming: String, fromPhone: Bool = true) {
    // the phone's own snapshot is kept as it came; what the Watch shows has the Watch's delays on top
    if fromPhone { UserDefaults(suiteName: stayOddsAppGroup)?.set(incoming, forKey: "stayodds_phone_snapshot") }
    let raw = withManualDelays(incoming)
    // N350: the iPhone sends the same news up to three ways at once; each used to start the whole face drawing again
    if fromPhone, hasSynced, UserDefaults(suiteName: stayOddsAppGroup)?.string(forKey: stayOddsSnapshotKey) == raw { return }
    if let defaults = UserDefaults(suiteName: stayOddsAppGroup) {
      defaults.set(raw, forKey: stayOddsSnapshotKey)
    }
    // refresh the watch face complications with the new data
    WidgetCenter.shared.reloadAllTimelines()
    guard let data = raw.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data) else { return }
    Self.freshChoices(decoded)
    let extras = WatchExtrasStore.decode(raw)
    DispatchQueue.main.async {
      // N363: with what the face has heard by itself since (it said 17:06 while this page still said 17:08, 1 Jan 2027)
      self.snapshot = SnapshotStore.loadIfSynced() ?? decoded
      self.extras = extras
      self.hasSynced = true
    }
  }
}

/// Directions from the Watch: Apple Maps, driving.
private func openDirections(name: String, lat: Double?, lng: Double?) {
  guard let lat = lat, let lng = lng else { return }
  let item = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lng)))
  item.name = name
  item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDriving])
}

/// The full scorecard for a hotel (shortlist, nearby, top-rated), with "Open on iPhone" through Handoff.
/// A crest over its name (Capella, Four Seasons) is hard to read at a wordmark's height, so it is drawn taller (Oliver, 28 Dec 2026)
private func crest(_ logo: UIImage, _ height: CGFloat) -> CGFloat {
  let aspect = logo.size.height > 0 ? logo.size.width / logo.size.height : 3
  return height * (aspect < 2.7 ? 1.5 : aspect < 3.6 ? 1.25 : 1)
}

struct HotelScoreWatchView: View {
  @ObservedObject var store: WatchDataStore
  let hotel: WidgetHotelSnapshot

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 9) {
        // N79: the hotel's own photo with its logo; never its country's (Westminster over Fairmont Windsor Park looked wrong)
        HotelTop(store: store, imageKey: hotel.imageKey, logoKey: hotel.logoKey, score: hotel.stayOdds)
        Whole(text: hotel.name, size: max(16, 19 * scr))
        Text([hotel.location, hotel.country].filter { !$0.isEmpty }.joined(separator: ", ")).face(max(12, 14 * scr), .bold).foregroundStyle(Ink.soft)
        // N79: no bare dash when a hotel has no critics' score yet
        Figures(all: [hotel.guestScore.map { ("\($0)%", "guests") }, hotel.criticScore.map { ("\($0)%", "critics") }, hotel.ourStay.map { ($0, "our stay") }].compactMap { $0 })
        if let gap = hotel.gapLabel { line(gap, "arrow.up.right") }
        if let award = hotel.awardLabel { line(award, "trophy.fill") }
        if hotel.lat != nil, hotel.lng != nil {
          Button("Directions") { openDirections(name: hotel.name, lat: hotel.lat, lng: hotel.lng) }.buttonStyle(BigButton())
        }
        Text("Open StayOdds on your iPhone to see more: it appears in the app switcher.")
          .face(12, .medium).foregroundStyle(Ink.soft)
      }
      .padding(.horizontal, 5).padding(.bottom, 14)
    }
    .userActivity("com.stayodds.app.hotel") { activity in
      activity.title = hotel.name
      activity.userInfo = ["url": "stayodds://hotel/\(hotel.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? hotel.id)"]
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(hotel.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? hotel.id)/")
      activity.isEligibleForHandoff = true
    }
  }
  private func line(_ text: String, _ symbol: String) -> some View {
    Label(text, systemImage: symbol).face(max(12, 14 * scr), .bold).foregroundStyle(.white)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// the photo at the top of a hotel's page, with its score and its logo
private struct HotelTop: View {
  @ObservedObject var store: WatchDataStore
  let imageKey: String?, logoKey: String?, score: Int?
  var regionKey: String? = nil
  var body: some View {
    WatchPhoto(store: store, imageKey: imageKey, regionKey: regionKey, side: 600)
      .overlay { LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .center, endPoint: .bottom) }
      .frame(height: 104 * scr)
      .overlay(alignment: .bottom) {
        Growing { k in
          ViewThatFits(in: .horizontal) {
            foot(24 * scr * min(k, 1.3), 1)
            foot(24 * scr, 0.85)
            foot(24 * scr, 0)
          }
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 20 * scr, style: .continuous))
  }
}

private extension HotelTop {
  func foot(_ plate: CGFloat, _ mark: CGFloat) -> some View {
    HStack(alignment: .bottom, spacing: 0) {
      if let score { ScorePlate(score: score, size: plate) }
      Spacer(minLength: 8)
      if mark > 0, let logo = SharedArtwork.logo(logoKey) { BareMark(image: logo, height: crest(logo, 15) * mark, onPhoto: true, maxWidthFactor: 4.5).padding(2) }
    }
    .padding(8)
  }
}

/// One stay in a trip: dates, nights, score, directions, and the full scorecard when we have it.
struct StopWatchView: View {
  @ObservedObject var store: WatchDataStore
  let stop: WidgetTripStop
  let number: Int
  let known: WidgetHotelSnapshot?
  let open: (WatchPage) -> Void

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 9) {
        HotelTop(store: store, imageKey: stop.imageKey ?? hotelKey(stop.id), logoKey: stop.logoKey, score: stop.stayOdds, regionKey: stop.regionKey)
        Whole(text: stop.name, size: max(16, 19 * scr))
        Text("Stop \(number), " + [stop.location, stop.country].filter { !$0.isEmpty }.joined(separator: ", ")).face(max(12, 14 * scr), .bold).foregroundStyle(Ink.soft)
        Figures(all: [stop.checkInLabel.map { ($0, "check-in") }, ("\(stop.nights)", stop.nights == 1 ? "night" : "nights")].compactMap { $0 })
        if let h = known { Button("Scores") { open(.hotel(h)) }.buttonStyle(BigButton(fill: Ink.card, ink: Ink.paper)) }
        if stop.lat != nil && stop.lng != nil {
          Button("Directions") { openDirections(name: stop.name, lat: stop.lat, lng: stop.lng) }.buttonStyle(BigButton())
        }
      }
      .padding(.horizontal, 5).padding(.bottom, 14)
    }
    .userActivity("com.stayodds.app.hotel") { activity in
      activity.title = stop.name
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(stop.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? stop.id)/")
      activity.isEligibleForHandoff = true
    }
  }
}

// MARK: - N303 (Oliver, 30 Dec 2026: "big colors and the big buttons"): the new Watch app. A first screen of big buttons, then
// one big thing on each screen and the Crown for the next. Every colour is one of lib/palette.ts and lib/flightColors.ts.

private enum Ink {
  static let teal = Color(red: 0.043, green: 0.431, blue: 0.451)      // #0B6E73 flights and getting there
  static let care = Color(red: 1.0, green: 0.890, blue: 0.722)        // #FFE3B8 take care
  static let careInk = Color(red: 0.353, green: 0.180, blue: 0.020)   // #5A2E05
  static let plainInk = Color(red: 0.059, green: 0.169, blue: 0.200)  // #0F2B33
  static let card = Color(red: 0.149, green: 0.129, blue: 0.114)      // #26211D plain card at night
  static let paper = Color(red: 0.961, green: 0.949, blue: 0.925)     // #F5F2EC
  static let soft = Color(red: 0.769, green: 0.725, blue: 0.678)      // #C4B9AD
  static let onTime = Color(red: 0.204, green: 0.780, blue: 0.435)    // #34C76F
  static let late = Color(red: 1.0, green: 0.639, blue: 0.102)        // #FFA31A
  static let bad = Color(red: 1.0, green: 0.318, blue: 0.278)         // #FF5147
  static func flight(late m: Int) -> Color { m >= 45 ? bad : m >= 15 ? Ink.late : onTime }
}

/// sizes follow the screen: 1 on a 45 mm Watch, 0.82 on a 40 mm, 1.07 on an Ultra
private let scr: CGFloat = min(1.08, max(0.8, WKInterfaceDevice.current().screenBounds.width / 198))

/// "25 min", "1h", "1h 15m"
func watchMins(_ m: Int) -> String {
  m < 60 ? "\(m) min" : m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h \(m % 60)m"
}

/// "38 min", "2h 10m", "2d 10h", "9 days", "6 months": whole words and minutes, no ticking seconds
func watchGap(_ secs: TimeInterval, from now: Date) -> String {
  // whole minutes left, as the face and the phone say it (38 stood beside 37, 1 Jan 2027); this page is drawn right on the minute, a second
  // before the face drops one
  let m = max(1, Int((secs - 1) / 60))
  if m < 60 { return "\(m) min" }
  if m < 1440 { return m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h \(m % 60)m" }
  if m < 7 * 1440 { let h = m / 60; return h % 24 == 0 ? "\(h / 24)d" : "\(h / 24)d \(h % 24)h" }
  let cal = Calendar.current
  let days = max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: now.addingTimeInterval(secs))).day ?? 1)
  return farWords(days, from: now)
}

// MARK: the Watch's own text size (Oliver, 30 Dec 2026: "Check when we change the size of the font on the watch that it fits")
// Every word follows Settings > Text Size, 85% to 138% of what it is at the Watch's normal size. A page that has no room
// left makes its one big number smaller first, then scrolls: nothing is cut and no button is ever out of reach.

/// 1 at the size this Watch comes with (measured on 100: a scaled number is rounded to half points)
private struct Growing<Content: View>: View {
  @ScaledMetric(relativeTo: .body) private var hundred: CGFloat = 100
  private var k: CGFloat { hundred / 100 }
  @ViewBuilder let content: (CGFloat) -> Content
  var body: some View { content(k) }
}

private struct Face: ViewModifier {
  let size: CGFloat, weight: Font.Weight, design: Font.Design, cap: CGFloat
  @ScaledMetric(relativeTo: .body) private var hundred: CGFloat = 100
  private var k: CGFloat { hundred / 100 }
  // the smallest setting never goes under 11 points
  func body(content: Content) -> some View { content.font(.system(size: max(min(size, 11), size * min(k, cap)), weight: weight, design: design)) }
}
private extension View {
  func face(_ size: CGFloat, _ weight: Font.Weight = .bold, design: Font.Design = .rounded, cap: CGFloat = 2) -> some View {
    modifier(Face(size: size, weight: weight, design: design, cap: cap))
  }
}

/// the shared Fit (a name shortened by whole words, never "...") at the Watch's text size
private struct FitGrow: View {
  let text: String, size: CGFloat
  var weight: Font.Weight, design: Font.Design, lines: Int, least: CGFloat, align: TextAlignment
  @ScaledMetric(relativeTo: .body) private var hundred: CGFloat = 100
  private var k: CGFloat { hundred / 100 }
  init(_ text: String, _ size: CGFloat, _ weight: Font.Weight = .bold, design: Font.Design = .default, lines: Int = 1, least: CGFloat = 0.8, align: TextAlignment = .leading) {
    self.text = text; self.size = size; self.weight = weight; self.design = design; self.lines = lines; self.least = least; self.align = align
  }
  var body: some View { Fit(text, max(min(size, 11), size * k), weight, design: design, lines: lines, least: least, align: align) }
}

/// words that belong on one line: a little smaller if they must be, on two lines only when that is not enough
private struct OneLine: View {
  let text: String, size: CGFloat
  var weight: Font.Weight = .heavy, design: Font.Design = .rounded
  init(_ text: String, _ size: CGFloat, _ weight: Font.Weight = .heavy, design: Font.Design = .rounded) { self.text = text; self.size = size; self.weight = weight; self.design = design }
  var body: some View {
    ViewThatFits(in: .horizontal) {
      ForEach([1, 0.93, 0.86], id: \.self) { f in Text(text).face(size * f, weight, design: design).fixedSize() }
      Text(text).face(size, weight, design: design).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// A whole name on as many lines as it needs, for a page that scrolls: smaller only when its longest word is wider than the page
private struct Whole: View {
  let text: String, size: CGFloat
  var side: CGFloat = 16
  var body: some View {
    Growing { k in
      let s = max(min(size, 11), size * k)
      let wide = text.split(separator: " ").map { (String($0) as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: s, weight: .black)]).width }.max() ?? 1
      Text(text).font(.system(size: s * min(1, (WKInterfaceDevice.current().screenBounds.width - 2 * side) / (wide * 1.04)), weight: .heavy, design: .rounded))
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// A page that fills the screen, down into its round corners. `big` is how much of its size the one big number keeps: it
/// gives way first, and when even that is not enough the page scrolls.
private struct Roomy<Content: View>: View {
  var foot: CGFloat = 14 * scr
  @ViewBuilder let content: (_ big: CGFloat) -> Content
  var body: some View {
    ViewThatFits(in: .vertical) {
      content(1).padding(.bottom, foot)
      content(0.86).padding(.bottom, foot)
      content(0.74).padding(.bottom, foot)
      content(0.64).padding(.bottom, foot)
      ScrollView { content(0.86).padding(.bottom, foot + 14) }
    }
    .padding(.top, -5 * scr)
    .ignoresSafeArea(edges: .bottom)
  }
}

/// one line, as big as the width allows, never cut
private struct Big: View {
  let text: String, size: CGFloat
  var weight: Font.Weight = .black
  @ScaledMetric(relativeTo: .body) private var hundred: CGFloat = 100
  private var k: CGFloat { hundred / 100 }
  init(_ text: String, _ size: CGFloat, _ weight: Font.Weight = .black) { self.text = text; self.size = size; self.weight = weight }
  var body: some View {
    let s = size * scr * max(1, k)
    // real sizes, so the line is only as tall as its figures
    ViewThatFits(in: .horizontal) {
      ForEach(Array(stride(from: 1.0, through: 0.4, by: -0.04)), id: \.self) { f in
        Text(text).font(.system(size: s * f, weight: weight, design: .rounded)).monospacedDigit().fixedSize()
      }
      Text(text).font(.system(size: s * 0.4, weight: weight, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
    }
  }
}

/// the Watch's own clock is always white, so a pale page is shaded where it stands
private struct ClockShade: View {
  let colour: Color
  var body: some View {
    LinearGradient(stops: [.init(color: colour.opacity(0.72), location: 0), .init(color: colour.opacity(0.6), location: 0.11), .init(color: .clear, location: 0.24)], startPoint: .top, endPoint: .bottom)
      .ignoresSafeArea()
  }
}

private struct BigButton: ButtonStyle {
  var fill: Color = coral
  var ink: Color = .white
  func makeBody(configuration: Configuration) -> some View {
    // one line, a little smaller if it must be; two lines only for words longer than that
    ViewThatFits(in: .horizontal) {
      ForEach([1, 0.93, 0.86, 0.8], id: \.self) { f in
        configuration.label.face(max(15, 18 * scr) * f, .heavy).lineLimit(1).fixedSize()
      }
      configuration.label.face(max(15, 18 * scr) * 0.86, .heavy).lineLimit(3).minimumScaleFactor(0.7).multilineTextAlignment(.center)
    }
      .foregroundStyle(ink)
      .padding(.horizontal, 10).padding(.vertical, 5)
      .frame(maxWidth: .infinity, minHeight: max(38, 44 * scr))
      .background(fill, in: RoundedRectangle(cornerRadius: 20 * scr, style: .continuous))
      .opacity(configuration.isPressed ? 0.7 : 1)
      .contentShape(Rectangle())
  }
}

/// the one score plate: orange on white, wherever a score stands on a photo
private struct ScorePlate: View {
  let score: Int
  var size: CGFloat = 24
  var body: some View {
    Text("\(score)%").font(.system(size: size, weight: .black, design: .rounded)).foregroundStyle(coral)
      .padding(.horizontal, size * 0.4).padding(.vertical, size * 0.08)
      .background(.white, in: RoundedRectangle(cornerRadius: size * 0.45, style: .continuous))
      .fixedSize()
      // one shape, so a shadow falls behind the plate and never behind the figures on it
      .compositingGroup()
      .accessibilityLabel("\(score) percent")
  }
}

/// A hotel's own photo; then, only where the caller names one, the photo of the country it is in; then a plain card. A photo that isn't here yet is asked for from the iPhone.
private struct WatchPhoto: View {
  @ObservedObject var store: WatchDataStore
  let imageKey: String?
  var regionKey: String? = nil
  /// the longest side to decode: a wide photo over the whole screen needs about 920, a button 440
  var side: Int = 440
  var body: some View {
    let own = WatchThumb.picture(imageKey: imageKey, regionKey: nil, side: side)
    ZStack {
      Ink.card
      if let img = own ?? WatchThumb.picture(imageKey: nil, regionKey: regionKey, side: side) {
        Color.clear.overlay(Image(uiImage: img).resizable().interpolation(.high).aspectRatio(contentMode: .fill)).clipped()
      }
    }
    .accessibilityHidden(true)
    .task(id: "\(imageKey ?? "")|\(own == nil)") {
      guard own == nil, let k = imageKey, !k.isEmpty else { return }
      try? await Task.sleep(for: .seconds(1.5))
      if !Task.isCancelled { store.askForPhoto(k) }
    }
  }
}

private let hotelKey = { (id: String) -> String in
  "h_" + String(id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
}

// MARK: the first screen

struct HomeWatchView: View {
  @ObservedObject var store: WatchDataStore
  let open: (WatchPage) -> Void

  private struct Cover { var image: String? = nil; var region: String? = nil }
  /// a photo for each button, never the same one twice
  private var covers: (trip: Cover, near: Cover, short: Cover, pair: Cover) {
    var used = Set<String>()
    func pick(_ all: [(String?, String?)]) -> Cover {
      for (k, _) in all { if let k, !used.contains(k), WatchThumb.has(k) { used.insert(k); return Cover(image: k) } }
      for (_, r) in all { if let r, !used.contains(r) { used.insert(r); return Cover(image: all.first?.0, region: r) } }
      return Cover()
    }
    let s = store.snapshot
    let t = s.upcomingTrip ?? s.allTrips.first
    return (
      pick((t?.stops ?? []).map { ($0.imageKey ?? hotelKey($0.id), $0.regionKey) } + [(nil, t?.regionKey)]),
      pick((s.nearby ?? []).map { ($0.imageKey, $0.regionKey) }),
      pick(s.shortlist.map { ($0.imageKey, $0.regionKey) }),
      pick([s.compare?.b, s.compare?.a].compactMap { $0 }.map { ($0.imageKey, $0.regionKey) })
    )
  }

  var body: some View {
    let c = covers
    GeometryReader { geo in
      Growing { k in
        let gap: CGFloat = 5
        // the three rows fill the screen down to its round corners; Shortlist and Compare are one turn of the Crown below
        let full = geo.size.height + geo.safeAreaInsets.bottom - 8 - gap * 2
        // the flight's own words may need more than their share of it
        let top = max(full * 0.38, min(full * 0.46, 62 * scr * k + 12)), row = (full - top) / 2
        // very large text: one button a row, so its words have the whole width
        let one = k > 1.17
        let pair = one ? AnyLayout(VStackLayout(spacing: gap)) : AnyLayout(HStackLayout(spacing: gap))
        ScrollView {
          VStack(spacing: gap) {
            FlightButton(store: store, height: top) { open(.flights) }
            pair {
              photoButton("My trip", c.trip) { open(.trips) }.frame(height: row)
              plainButton("Taxi", fill: .white, ink: Ink.plainInk) { open(.taxi) }.frame(height: row)
            }
            pair {
              photoButton("Near me", c.near) { open(.nearby) }.frame(height: row)
              plainButton("Clock", fill: Color(red: 0.071, green: 0.047, blue: 0.024), ink: bedsideAmber, edge: bedsideAmber.opacity(0.35)) { open(.bedside) }.frame(height: row)
            }
            pair {
              photoButton("Shortlist", c.short) { open(.shortlist) }.frame(height: row)
              photoButton("Compare", c.pair) { open(.compare) }.frame(height: row)
            }
          }
          // every box the same width with the same gaps (Oliver, 30 Dec 2026), as wide as the lowest row may be before the
          // screen's round corners cut it
          .padding(.horizontal, one ? 3 : 3 + 7 * scr)
          .padding(.bottom, 14)
        }
      }
    }
  }

  private func label(_ text: String) -> some View {
    Text(text).face(max(14, 16.5 * scr), .heavy).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 5)
  }
  private func photoButton(_ text: String, _ cover: Cover, _ go: @escaping () -> Void) -> some View {
    Button(action: go) {
      ZStack {
        WatchPhoto(store: store, imageKey: cover.image, regionKey: cover.region)
        LinearGradient(colors: [.black.opacity(0.28), .black.opacity(0.5)], startPoint: .top, endPoint: .bottom)
        label(text).foregroundStyle(.white).shadow(color: .black.opacity(0.7), radius: 3)
      }
      .clipShape(RoundedRectangle(cornerRadius: 20 * scr, style: .continuous))
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain).accessibilityLabel(text)
  }
  private func plainButton(_ text: String, fill: Color, ink: Color, edge: Color = .clear, _ go: @escaping () -> Void) -> some View {
    Button(action: go) {
      let shape = RoundedRectangle(cornerRadius: 20 * scr, style: .continuous)
      label(text).foregroundStyle(ink).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(fill, in: shape).overlay(shape.strokeBorder(edge, lineWidth: 1)).contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }
}

/// the flight button: the countdown before you even tap it
private struct FlightButton: View {
  @ObservedObject var store: WatchDataStore
  let height: CGFloat
  let action: () -> Void
  var body: some View {
    Button(action: action) {
      TimelineView(.everyMinute) { ctx in
        let w = words(ctx.date)
        VStack(spacing: 1) {
          Image(systemName: w.symbol).face(15 * scr, .bold, design: .default)
          ViewThatFits(in: .horizontal) {
            Text(w.big).face(21 * scr, .black).fixedSize()
            Text(w.big).face(18.5 * scr, .black).fixedSize()
            Text(w.big).face(17 * scr, .black).fixedSize()
            Text(w.big).face(15.8 * scr, .black).fixedSize()
            Text(w.big).face(17 * scr, .black).multilineTextAlignment(.center)
          }
          if let s = w.small { Text(s).face(max(12, 13.5 * scr), .bold).multilineTextAlignment(.center) }
        }
        .foregroundStyle(.white).padding(.horizontal, 4).padding(.vertical, 5)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, minHeight: height)
        .background(Ink.teal, in: RoundedRectangle(cornerRadius: 24 * scr, style: .continuous))
        .contentShape(Rectangle())
      }
    }
    .buttonStyle(.plain)
  }
  private func words(_ now: Date) -> (big: String, small: String?, symbol: String) {
    if let f = WatchFlight.now(store.snapshot, now) {
      let way = f.way
      if f.cancelled { return ("Cancelled", [f.leg.flightCode, way].compactMap { $0 }.joined(separator: ", "), "airplane") }
      if let a = f.arr, now >= a { return f.belt.map { ("Bags on belt \($0)", way, "suitcase.rolling.fill") } ?? ("Landed", way, "airplane.arrival") }
      if let d = f.dep, now >= d { return (f.arr.map { "Lands in \(watchGap($0.timeIntervalSince(now), from: now))" } ?? "In the air", way, "airplane") }
      if let d = f.dep { return ("Departs in \(watchGap(d.timeIntervalSince(now), from: now))", f.gate.map { "Gate \($0)" } ?? way, "airplane") }
    }
    // no flight ahead: the next boat, train or car
    if let l = (store.snapshot.legs ?? store.snapshot.flights ?? []).first(where: { ($0.departureDate ?? .distantPast) > now }), let d = l.departureDate {
      return ("\(l.modeLabel) in \(watchGap(d.timeIntervalSince(now), from: now))", l.route, l.symbolName)
    }
    return ("Flights", nil, "airplane")
  }
}

// MARK: hotels, one a screen

private struct HotelPage: View {
  @ObservedObject var store: WatchDataStore
  let name: String
  let score: Int?
  var above: String? = nil
  var line: String? = nil
  let imageKey: String?
  var regionKey: String? = nil
  var logoKey: String? = nil
  var lat: Double? = nil
  var lng: Double? = nil
  var directions = true
  let open: () -> Void
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    // the whole name always; the lines round it go first when a long name needs the room, and at the largest text the page scrolls
    ViewThatFits(in: .vertical) {
      ForEach(0..<4, id: \.self) { page($0) }
      ScrollView { page(0, whole: true) }
    }
    .padding(.horizontal, 8 * scr)
    // words alone at the foot stand clear of the screen's round corners
    .padding(.top, 2).padding(.bottom, (directions && lat != nil && lng != nil && !dim ? 11 : 24) * scr)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .ignoresSafeArea(.container, edges: .bottom)
    .containerBackground(for: .tabView) {
      ZStack {
        WatchPhoto(store: store, imageKey: imageKey, regionKey: regionKey, side: 920)
        LinearGradient(stops: [.init(color: .black.opacity(0.35), location: 0), .init(color: .black.opacity(0.05), location: 0.3), .init(color: .black.opacity(0.78), location: 1)], startPoint: .top, endPoint: .bottom)
        if dim { Color.black.opacity(0.45) }
      }
      .ignoresSafeArea()
    }
  }
}

private extension HotelPage {
  func page(_ less: Int, whole: Bool = false) -> some View {
    VStack(alignment: .leading, spacing: 5) {
      Button(action: open) {
        words(less, whole: whole)
          .shadow(color: .black.opacity(0.75), radius: 3)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityHint("Shows its scores")
      if directions, lat != nil, lng != nil, !dim {
        Button("Directions") { openDirections(name: name, lat: lat, lng: lng) }.buttonStyle(BigButton())
      }
    }
  }
  func head(_ plate: CGFloat, mark: CGFloat) -> some View {
    HStack(spacing: 6) {
      if let score { ScorePlate(score: score, size: plate) }
      if mark > 0, let logo = SharedArtwork.logo(logoKey) { BareMark(image: logo, height: crest(logo, 17 * scr) * mark, onPhoto: true, maxWidthFactor: 4.2) }
      Image(systemName: "chevron.right").face(13 * scr, .black, cap: 1.2).foregroundStyle(.white).accessibilityHidden(true)
    }
    .fixedSize()
  }
  func words(_ less: Int, whole: Bool = false) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      if let above, less < 2 { FitGrow(above, max(12, 13.5 * scr), .heavy, design: .rounded, lines: 2).foregroundStyle(.white) }
      Growing { k in
        let plate = (less == 0 ? 25 : 22) * scr
        ViewThatFits(in: .horizontal) {
          head(plate * min(k, 1.3), mark: 1)
          head(plate, mark: 1)
          head(plate, mark: 0.8)
          head(plate, mark: 0)
        }
      }
      if whole { Whole(text: name, size: max(16, 19 * scr)).foregroundStyle(.white) }
      else { FitGrow(name, less == 0 ? max(16, 19 * scr) : max(15, 16.5 * scr), .heavy, design: .rounded, lines: 3).foregroundStyle(.white) }
      if let line, !line.isEmpty, less < 3 { Text(line).face(max(12, 13.5 * scr), .bold).foregroundStyle(.white.opacity(0.92)) }
    }
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// a page that only says something: nothing here yet
private struct EmptyPage: View {
  let symbol: String, text: String
  var body: some View {
    Roomy { b in VStack(spacing: 8) {
      Image(systemName: symbol).face(30 * scr * b, .bold, design: .default).foregroundStyle(apricot)
      Text(text).face(max(13, 15 * scr), .semibold).foregroundStyle(Ink.paper).multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    } }
    .padding(.horizontal, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

/// A trip: a screen for each hotel, the best hotel near them, then the trip itself and the other trips.
struct TripsWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// one trip, or the next one
  var tripId: String? = nil
  let open: (WatchPage) -> Void

  private func nights(_ s: WidgetTripStop) -> String {
    [s.checkInLabel, "\(s.nights) night\(s.nights == 1 ? "" : "s")"].compactMap { $0 }.joined(separator: ", ")
  }

  var body: some View {
    let trips = store.snapshot.allTrips
    let trip = trips.first { $0.id == tripId } ?? store.snapshot.upcomingTrip ?? trips.first
    if let trip {
      TabView {
        ForEach(Array(trip.stops.enumerated()), id: \.offset) { i, stop in
          HotelPage(store: store, name: stop.name, score: stop.stayOdds, above: i == 0 ? trip.whenText.components(separatedBy: " · ").first : nil, line: nights(stop),
                    imageKey: stop.imageKey ?? hotelKey(stop.id), regionKey: stop.regionKey, logoKey: stop.logoKey, lat: stop.lat, lng: stop.lng) { open(.stop(trip.id, i)) }
        }
        if let top = trip.topRated {
          HotelPage(store: store, name: top.name, score: top.stayOdds, above: "Top-rated in \(top.country)",
                    imageKey: top.imageKey, regionKey: nil, logoKey: top.logoKey, lat: top.lat, lng: top.lng, directions: false) { open(.hotel(top)) }
        }
        ScrollView {
          VStack(spacing: 6) {
            TripHeaderCard(store: store, trip: trip)
            ForEach(tripId == nil ? trips.filter { $0.id != trip.id } : []) { t in
              Button { open(.trip(t.id)) } label: { TripHeaderCard(store: store, trip: t) }.buttonStyle(.plain)
            }
          }
          .padding(.horizontal, 3).padding(.bottom, 14)
        }
        .containerBackground(Color.black, for: .tabView)
      }
      .tabViewStyle(.verticalPage)
      // N4: open this trip on the iPhone (StayOdds icon in the app switcher / Lock Screen)
      .userActivity("com.stayodds.app.trip") { activity in
        activity.title = trip.name
        activity.userInfo = ["url": "stayodds://my-trips?trip=\(trip.id.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? trip.id)"]
        activity.isEligibleForHandoff = true
      }
    } else {
      EmptyPage(symbol: "suitcase.fill", text: store.hasSynced
                ? "Add a trip on your iPhone and its hotels show here."
                : "Open StayOdds on your iPhone to send your trips to your Watch.")
    }
  }
}

/// a trip's own card: its photo, its name, how long until it starts and its score
private struct TripHeaderCard: View {
  @ObservedObject var store: WatchDataStore
  let trip: WidgetTripSnapshot
  var body: some View {
    let key = trip.stops.lazy.map { $0.imageKey ?? hotelKey($0.id) }.first { WatchThumb.has($0) }
    VStack(alignment: .leading, spacing: 3) {
      Spacer(minLength: 0)
      if let s = trip.tripScore { ScorePlate(score: s, size: 18 * scr) }
      Whole(text: trip.name, size: max(15, 17 * scr), side: 24)
      Text(trip.whenText).face(max(12, 13 * scr), .bold).fixedSize(horizontal: false, vertical: true)
    }
    .foregroundStyle(.white).shadow(color: .black.opacity(0.75), radius: 3)
    .padding(10)
    .frame(maxWidth: .infinity, minHeight: 116 * scr, alignment: .leading)
    .background {
      ZStack {
        WatchPhoto(store: store, imageKey: key ?? trip.imageKey, regionKey: trip.regionKey)
        LinearGradient(colors: [.black.opacity(0.15), .black.opacity(0.75)], startPoint: .top, endPoint: .bottom)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 20 * scr, style: .continuous))
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

/// The best-scoring hotels near where StayOdds last saw you, and the shortlist: one hotel a screen.
struct HotelsWatchView: View {
  @ObservedObject var store: WatchDataStore
  let hotels: [WidgetHotelSnapshot]
  let empty: (symbol: String, text: String)
  let directions: Bool
  let open: (WatchPage) -> Void
  var body: some View {
    if hotels.isEmpty {
      EmptyPage(symbol: empty.symbol, text: empty.text)
    } else {
      // 1.3.8: the country's photo for one hotel at most, so one photo never repeats down the list
      let stand = hotels.firstIndex { !WatchThumb.has($0.imageKey) }
      TabView {
        ForEach(Array(hotels.enumerated()), id: \.offset) { i, h in
          HotelPage(store: store, name: h.name, score: h.stayOdds, line: h.location.isEmpty ? h.country : h.location,
                    imageKey: h.imageKey, regionKey: h.imageKey == nil && i == stand ? h.regionKey : nil, logoKey: h.logoKey, lat: h.lat, lng: h.lng, directions: directions) { open(.hotel(h)) }
        }
      }
      .tabViewStyle(.verticalPage)
    }
  }
}

// MARK: Compare (page 7, Oliver 24 Dec 2026: "Surely you can create functionality where the watches also show the same
// information"): the two hotels you last compared on a satellite picture, how far apart they are and which is closest
// to the airport. The map never zooms or pans, so the Crown always scrolls the page.

/// a hotel's logo and score on a white plate whose tip is on the hotel, as on the iPhone
private struct WatchMapPlate: View {
  let pin: WidgetMapPin
  let best: Bool
  let lift: CGFloat
  /// smaller plates on the small Watches, so neither covers the other's stem
  static let k: CGFloat = min(1, WKInterfaceDevice.current().screenBounds.width / 198)
  static let height: CGFloat = (23 * k).rounded(), tip: CGFloat = 5

  static func markWidth(_ pin: WidgetMapPin) -> CGFloat {
    guard let img = SharedArtwork.logo(pin.logoKey), img.size.height > 0 else { return min(62, CGFloat(pin.name.count) * 5.6) * k }
    return min(11 * img.size.width / img.size.height, 54) * k + (SharedArtwork.isPaleLogo(pin.logoKey, img) ? 7 : 0)
  }
  static func width(_ pin: WidgetMapPin) -> CGFloat { markWidth(pin) + ((pin.score == nil ? 0 : 33) + 12) * k }

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 4) {
        if let img = SharedArtwork.logo(pin.logoKey) {
          let pale = SharedArtwork.isPaleLogo(pin.logoKey, img)
          Image(uiImage: img).resizable().interpolation(.high).scaledToFit()
            .frame(width: Self.markWidth(pin) - (pale ? 7 : 0), height: 11 * Self.k)
            .padding(.horizontal, pale ? 3.5 : 0).padding(.vertical, 2)
            .background(RoundedRectangle(cornerRadius: 4, style: .continuous).fill(pale ? Color(red: 0.114, green: 0.098, blue: 0.086) : .clear))
        } else {
          Text(pin.name).font(.system(size: 10 * Self.k, weight: .black)).foregroundStyle(.black).lineLimit(2).minimumScaleFactor(0.7).frame(maxWidth: 62 * Self.k)
        }
        if let v = pin.score {
          Text("\(v)%").font(.system(size: 12.5 * Self.k, weight: .black, design: .rounded))
            .foregroundStyle(best ? coral : Color(red: 0.42, green: 0.36, blue: 0.31)).fixedSize()
        }
      }
      .padding(.horizontal, 6 * Self.k)
      .frame(height: Self.height)
      .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(.white))
      Path { p in p.move(to: .zero); p.addLine(to: CGPoint(x: 10, y: 0)); p.addLine(to: CGPoint(x: 5, y: Self.tip)); p.closeSubpath() }
        .fill(.white).frame(width: 10, height: Self.tip)
      if lift > 0 { Capsule().fill(.white).frame(width: 2.5, height: lift + 2).padding(.top, -2) }
    }
    .shadow(color: .black.opacity(0.35), radius: 2.5, y: 1)
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(pin.score.map { "\(pin.name), \($0) percent" } ?? pin.name)
  }
}

/// Apple has no satellite map on the Watch (MapKit falls back to its dark road map), so the picture is stitched once from
/// EOxCloudless 2016 tiles (CC BY 4.0, the only year free for a commercial app; credited at the foot of the page), the
/// same as the Android watch, and kept. Without a connection Apple's own map stays.
private enum WatchSatellite {
  static let credit = "Satellite picture: EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017)"

  static func picture(_ r: MKMapRect, size: CGSize) async -> UIImage? {
    let scale: CGFloat = 2, world = MKMapSize.world.width
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("compare-maps", isDirectory: true)
    let file = dir.appendingPathComponent("v1_\(Int(r.minX))_\(Int(r.minY))_\(Int(r.width))_\(Int(size.width))x\(Int(size.height)).jpg")
    if let d = try? Data(contentsOf: file), let img = UIImage(data: d) { return img }
    let k = r.width / Double(size.width * scale) // map points in one pixel
    let z = min(14, max(1, Int((log2(world / (256 * k)) - 0.3).rounded(.up))))
    let n = 1 << z, side = world / Double(n)
    let xs = Int(floor(r.minX / side))...Int(floor(r.maxX / side))
    let ys = max(0, Int(floor(r.minY / side)))...min(n - 1, Int(floor(r.maxY / side)))
    guard xs.count * ys.count <= 30 else { return nil }
    var tiles: [(Int, Int, UIImage)] = []
    await withTaskGroup(of: (Int, Int, UIImage?).self) { g in
      for y in ys {
        for x in xs {
          g.addTask {
            guard let u = URL(string: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/\(z)/\(y)/\(((x % n) + n) % n).jpg"),
                  let (d, res) = try? await URLSession.shared.data(for: URLRequest(url: u, timeoutInterval: 20)), (res as? HTTPURLResponse)?.statusCode == 200 else { return (x, y, nil) }
            return (x, y, UIImage(data: d))
          }
        }
      }
      for await t in g { if let i = t.2 { tiles.append((t.0, t.1, i)) } }
    }
    // a hole in the map is worse than Apple's road map
    guard tiles.count == xs.count * ys.count else { return nil }
    let w = Int(size.width * scale), h = Int(size.height * scale)
    guard let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    c.interpolationQuality = .high
    for (x, y, img) in tiles {
      guard let cg = img.cgImage else { return nil }
      // whole pixels, so no seams show between the tiles; the drawing's y runs up from the foot
      let x0 = ((Double(x) * side - r.minX) / k).rounded(), x1 = ((Double(x + 1) * side - r.minX) / k).rounded()
      let y0 = ((Double(y) * side - r.minY) / k).rounded(), y1 = ((Double(y + 1) * side - r.minY) / k).rounded()
      c.draw(cg, in: CGRect(x: x0, y: Double(h) - y1, width: x1 - x0, height: y1 - y0))
    }
    guard let out = c.makeImage() else { return nil }
    let img = UIImage(cgImage: out)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    try? img.jpegData(compressionQuality: 0.88)?.write(to: file)
    return img
  }
}

private struct WatchCompareMap: View {
  @State private var satellite: UIImage?
  let pins: [WidgetMapPin]
  let size: CGSize

  /// the part of the world that fits both hotels with their whole plates, and how high the northern plate stands so it
  /// never covers the other
  private var frame: (rect: MKMapRect, lift: [CGFloat]) {
    let world = MKMapSize.world.width
    var pts = pins.map { MKMapPoint(CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lng)) }
    // hotels either side of the date line: go the short way round
    if abs(pts[0].x - pts[1].x) > world / 2 { pts = pts.map { $0.x < world / 2 ? MKMapPoint(x: $0.x + world, y: $0.y) : $0 } }
    let widths = pins.map(WatchMapPlate.width)
    let side = Double((widths.max() ?? 60) / 2 + 6), plate = Double(WatchMapPlate.height + WatchMapPlate.tip)
    let dx = abs(pts[0].x - pts[1].x), dy = abs(pts[0].y - pts[1].y)
    let nearest = 9.0 * MKMapPointsPerMeterAtLatitude(pins[0].lat) // the pictures are 10 m a dot: any closer turns to mush
    func fit(_ up: Double) -> (Double, MKMapRect) {
      let top = plate + 6 + up, foot = 14.0
      let w = max(20, Double(size.width) - side * 2), h = max(16, Double(size.height) - top - foot)
      let k = min(max(dx / w, dy / h, nearest), world / Double(max(size.width, size.height)))
      let cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2
      return (k, MKMapRect(x: cx - k * Double(size.width) / 2, y: cy - k * (top + h / 2), width: k * Double(size.width), height: k * Double(size.height)))
    }
    func lift(_ k: Double) -> Double {
      dx / k < Double(widths[0] + widths[1]) / 2 + 5 && dy / k < plate + 4 ? plate + 4 - dy / k : 0
    }
    let first = fit(0), up = lift(first.0)
    let r = up > 0 ? fit(up) : first
    let north = pts[0].y <= pts[1].y ? 0 : 1
    return (r.1, pins.indices.map { $0 == north ? CGFloat(lift(r.0)) : 0 })
  }

  var body: some View {
    let f = frame, top = pins.compactMap(\.score).max()
    ZStack(alignment: .topLeading) {
      if let satellite {
        Image(uiImage: satellite).resizable().frame(width: size.width, height: size.height)
        // the southern hotel is drawn last, over the other's stem
        ForEach(Array(pins.enumerated()).sorted { $0.element.lat > $1.element.lat }, id: \.element.id) { i, p in
          let at = point(p, in: f.rect)
          WatchMapPlate(pin: p, best: p.score == top, lift: f.lift[i])
            .position(x: at.x, y: at.y - (WatchMapPlate.height + WatchMapPlate.tip + f.lift[i]) / 2)
        }
      } else {
        Map(initialPosition: .rect(f.rect), interactionModes: []) {
          ForEach(Array(pins.enumerated()), id: \.element.id) { i, p in
            Annotation("", coordinate: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lng), anchor: .bottom) {
              WatchMapPlate(pin: p, best: p.score == top, lift: f.lift[i])
            }
          }
        }
      }
    }
    .frame(width: size.width, height: size.height)
    .clipped()
    // a new pair is a new map: the first position is only read once
    .id(pins.map { "\($0.id)\($0.lat)\($0.lng)" }.joined())
    .allowsHitTesting(false)
    .task(id: pins.map { "\($0.id)\($0.lat)\($0.lng)" }.joined()) {
      satellite = nil
      satellite = await WatchSatellite.picture(f.rect, size: size)
    }
  }

  private func point(_ p: WidgetMapPin, in r: MKMapRect) -> CGPoint {
    let m = MKMapPoint(CLLocationCoordinate2D(latitude: p.lat, longitude: p.lng))
    let x = m.x < r.minX ? m.x + MKMapSize.world.width : m.x
    return CGPoint(x: (x - r.minX) / r.width * Double(size.width), y: (m.y - r.minY) / r.height * Double(size.height))
  }
}

struct CompareWatchView: View {
  @ObservedObject var store: WatchDataStore
  let open: (WatchPage) -> Void

  private func words(_ pair: WidgetCompareSnapshot) -> (name: String, line: String)? {
    if let c = pair.closest { return ((c.id == pair.a.id ? pair.a : pair.b).name.components(separatedBy: ",")[0], "\(c.label), \(c.detail)") }
    let a = pair.a.stayOdds ?? 0, b = pair.b.stayOdds ?? 0
    guard a != b else { return nil }
    return ((a > b ? pair.a : pair.b).name.components(separatedBy: ",")[0], "StayOdds winner, +\(abs(a - b))")
  }

  var body: some View {
    Group {
      let pair = store.snapshot.compare
      let screen = WKInterfaceDevice.current().screenBounds.size
      ScrollView {
        VStack(alignment: .leading, spacing: 8) {
          if let pair {
            let pins = pair.pins
            if !pins.isEmpty {
              WatchCompareMap(pins: pins, size: CGSize(width: screen.width, height: (screen.height * 0.47).rounded()))
                .ignoresSafeArea(edges: .horizontal)
              Growing { k in
              (k > 1.17 ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: .center, spacing: 9))) {
                if let far = pair.apart(miles: store.snapshot.miles ?? (Locale.current.measurementSystem != .metric)) {
                  VStack(alignment: .leading, spacing: 0) {
                    Text(far).face(17, .black)
                    Text("apart").face(13, .bold).foregroundStyle(Ink.soft)
                  }
                  .fixedSize()
                }
                if let w = words(pair) {
                  VStack(alignment: .leading, spacing: 1) {
                    FitGrow(w.name, 15, .heavy, design: .rounded, lines: 2)
                    // one row where it fits, else two: never cut short
                    ViewThatFits(in: .horizontal) {
                      Text(w.line).face(13, .bold).fixedSize()
                      Text(w.line).face(12, .bold).fixedSize()
                      Text(w.line).face(13, .bold).fixedSize(horizontal: false, vertical: true)
                    }
                    .foregroundStyle(apricot)
                  }
                }
              }
              .padding(.horizontal, 10)
              .accessibilityElement(children: .combine)
              }
            }
            ForEach([pair.a, pair.b]) { hotel in
              Button { open(.hotel(hotel)) } label: { row(hotel) }.buttonStyle(.plain).padding(.horizontal, 6)
            }
            if !pair.pins.isEmpty { Text(WatchSatellite.credit).font(.system(size: 11)).foregroundStyle(.secondary).padding(.horizontal, 10) }
          } else {
            EmptyPage(symbol: "map.fill", text: "Compare two hotels on your iPhone and they show here on the map.").padding(.top, 24)
          }
        }
        .padding(.bottom, 10)
      }
    }
  }

  private func row(_ hotel: WidgetHotelSnapshot) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      if let v = hotel.stayOdds { ScorePlate(score: v, size: 17 * scr) }
      Whole(text: hotel.name, size: max(14, 16 * scr), side: 24).foregroundStyle(.white)
      Text(hotel.location.isEmpty ? hotel.country : hotel.location).face(max(12, 13 * scr), .bold).foregroundStyle(.white.opacity(0.9)).fixedSize(horizontal: false, vertical: true)
    }
    .shadow(color: .black.opacity(0.75), radius: 3)
    .padding(11)
    .frame(maxWidth: .infinity, minHeight: 96 * scr, alignment: .bottomLeading)
    .background {
      ZStack {
        WatchPhoto(store: store, imageKey: hotel.imageKey, regionKey: hotel.imageKey == nil ? hotel.regionKey : nil)
        LinearGradient(colors: [.black.opacity(0.15), .black.opacity(0.75)], startPoint: .top, endPoint: .bottom)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 20 * scr, style: .continuous))
    .contentShape(Rectangle())
  }
}

// MARK: the flight, one big thing at a time

/// the flight to show and all that is known of it: the leg, and the flight board's gate, belt and hotel when it is the same flight
struct WatchFlight {
  let leg: WidgetFlightSnapshot
  let board: WidgetFlightBoard?

  /// the next flight; one that has landed stays 3 hours for its belt, unless another leaves within 6 hours
  static func now(_ s: StayOddsWidgetSnapshot, _ now: Date) -> WatchFlight? {
    let all = (s.legs ?? s.flights ?? []).filter { ($0.mode ?? "flight") == "flight" }
    let lands = { (l: WidgetFlightSnapshot) -> Date in l.arrivalDate ?? l.departureDate?.addingTimeInterval(4 * 3600) ?? .distantPast }
    let next = all.filter { lands($0) > now }.min { ($0.departureDate ?? .distantFuture) < ($1.departureDate ?? .distantFuture) }
    let landed = all.filter { $0.arrivalDate != nil && lands($0) <= now && lands($0) > now.addingTimeInterval(-3 * 3600) }.max { lands($0) < lands($1) }
    let pick = landed != nil && (next?.departureDate ?? .distantFuture) > now.addingTimeInterval(6 * 3600) ? landed : next
    guard let leg = pick else { return nil }
    let norm = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
    let b = s.flightBoard.flatMap { b in
      norm(b.flightCode) == norm(leg.flightCode) && abs(b.departDate.timeIntervalSince(leg.departureDate ?? b.departDate)) < 12 * 3600 ? b : nil
    }
    return WatchFlight(leg: leg, board: b)
  }

  var dep: Date? { leg.departureDate }
  var arr: Date? { leg.arrivalDate }
  var cancelled: Bool { board?.cancelled == true }
  var gate: String? { board?.gate.flatMap { $0.isEmpty ? nil : $0 } }
  var gateWas: String? { board?.gateWas.flatMap { $0.isEmpty || $0 == gate ? nil : $0 } }
  var belt: String? { board?.baggage.flatMap { $0.isEmpty ? nil : $0 } }
  var seat: String? { leg.seat ?? board?.seat }
  var lateBy: Int { max(leg.delayMinutes ?? 0, board?.delayMinutes ?? 0) }
  /// only the timetable so far (N254): never "on time" until live data has said so
  var timetableOnly: Bool { lateBy < 5 && leg.liveKnown != true && board?.liveKnown != true }
  var plane: PlaneHeard? { leg.plane ?? board?.plane }
  var way: String? { leg.fromCode.flatMap { f in leg.toCode.map { "\(f) to \($0)" } } }
  var place: String { leg.arrivePlace ?? board?.toCity ?? leg.toCode ?? "" }
  var status: (text: String, colour: Color)? {
    if lateBy >= 5 { return ("\(watchMins(lateBy)) late", Ink.flight(late: lateBy)) }
    return timetableOnly ? nil : ("On time", Ink.onTime)
  }
  /// a delay can be set from 3 hours before it leaves until it lands, and taken off for as long as one is set
  func canBeLate(_ now: Date, manual: Int) -> Bool {
    if manual > 0 { return true }
    guard let d = dep, !cancelled else { return false }
    return now > d.addingTimeInterval(-3 * 3600) && now < max(d.addingTimeInterval(3 * 3600), arr ?? d)
  }
}

private extension String {
  /// "16:05 +1d" as its time and its day
  var timeAndDay: (time: String, day: String?) {
    let p = split(separator: " ", maxSplits: 1).map(String.init)
    return (p.first ?? self, p.count > 1 ? p[1] : nil)
  }
}

struct FlightsWatchView: View {
  @ObservedObject var store: WatchDataStore
  let open: (WatchPage) -> Void
  @State private var page = 0
  @AppStorage("flightTimerAt") private var timerAt: Double = 0

  var body: some View {
    TimelineView(.everyMinute) { ctx in
      let now = ctx.date
      let f = WatchFlight.now(store.snapshot, now)
      let others = (store.snapshot.legs ?? store.snapshot.flights ?? []).filter { $0.id != f?.leg.id }
      if f == nil && others.isEmpty {
        EmptyPage(symbol: "airplane", text: store.hasSynced
                  ? "Add a flight, boat or transfer on your iPhone and it shows here."
                  : "Open StayOdds on your iPhone to send your flights to your Watch.")
      } else {
        TabView(selection: $page) {
          if let f {
            FlightStage(flight: f, now: now, manual: store.manualDelay(for: f.leg), open: open).tag(0)
            if let d = f.dep, d <= now, (f.arr ?? .distantPast) > now, let p = f.plane?.current(now) { PlanePage(plane: p, now: now).tag(1) }
            FlightFacts(flight: f, now: now).tag(2)
            FlightButtons(flight: f, now: now, manual: store.manualDelay(for: f.leg), open: open).tag(3)
          }
          if !others.isEmpty { OtherLegs(legs: others, title: f == nil ? "Your journeys" : "More journeys").tag(4) }
        }
        .tabViewStyle(.verticalPage)
      }
    }
    .userActivity("com.stayodds.app.flight", isActive: timerAt > 0) { activity in
      activity.title = "Flight"
      activity.userInfo = ["url": "stayodds://live-flight"]
      activity.isEligibleForHandoff = true
    }
  }
}

/// the first screen of a flight: whichever one thing matters now, in its own colour
private struct FlightStage: View {
  let flight: WatchFlight
  let now: Date
  let manual: Int
  let open: (WatchPage) -> Void
  @Environment(\.isLuminanceReduced) private var dim

  private enum Kind { case cancelled, wait, gate, newGate, air, belt, landed }
  private var kind: Kind {
    if flight.cancelled { return .cancelled }
    if let a = flight.arr, now >= a { return flight.belt == nil ? .landed : .belt }
    if let d = flight.dep, now >= d { return .air }
    return flight.gate == nil ? .wait : flight.gateWas == nil ? .gate : .newGate
  }
  private var back: Color {
    // the wrist down: black, as the rest of Always On
    if dim { return .black }
    switch kind { case .gate, .belt: return Ink.teal; case .newGate: return Ink.care; default: return .black }
  }
  private var leaves: String { flight.dep.map { "Departs in \(watchGap($0.timeIntervalSince(now), from: now))" } ?? "" }

  var body: some View {
    Roomy { b in
      switch kind {
      case .cancelled:
        sign(flight.leg.flightCode, "Cancelled", flight.way, size: 37 * b, ink: .white, big: Ink.bad)
      case .gate:
        sign("Gate", flight.gate ?? "", leaves, size: 88 * b, ink: .white, extra: flight.lateBy >= 5 ? flight.status?.text : nil)
      case .newGate:
        sign("New gate", flight.gate ?? "", "was \(flight.gateWas ?? "")", size: 88 * b, ink: dim ? Ink.care : Ink.careInk, extra: leaves)
      case .belt:
        sign("Bags on belt", flight.belt ?? "", landedAt, size: 88 * b, ink: .white)
      case .landed:
        VStack(spacing: 6) {
          sign("Landed", landedTime, flight.place, size: 60 * b, ink: .white)
          if !dim { Button("Taxi card") { open(.taxi) }.buttonStyle(BigButton(fill: .white, ink: Ink.plainInk)) }
        }
      case .wait:
        VStack(spacing: 6) {
          VStack(spacing: 0) {
            Text("Departs in").face(small, .heavy)
            Big(flight.dep.map { watchGap($0.timeIntervalSince(now), from: now) } ?? "", 48 * b)
            if let s = flight.status { Text(s.text).face(small, .heavy).foregroundStyle(s.colour) }
            OneLine("Gate not out yet", small).foregroundStyle(Ink.soft)
          }
          .foregroundStyle(.white).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxHeight: .infinity)
          if !dim, flight.canBeLate(now, manual: manual) { lateButton }
        }
      case .air: air(b)
      }
    }
    .padding(.horizontal, 8 * scr)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .tabView) {
      back
      // the system's clock is always white: the pale page is darker behind it
      if kind == .newGate, !dim { ClockShade(colour: Ink.careInk) }
    }
  }

  private var small: CGFloat { max(14, 16 * scr) }
  private var landedTime: String { flight.board?.arriveTime ?? flight.leg.arriveLocal?.timeAndDay.time ?? "" }
  private var landedAt: String { landedTime.isEmpty ? "Landed" : "Landed \(landedTime)" }

  @ViewBuilder private var lateButton: some View {
    if manual > 0 {
      Button("Change or cancel") { open(.late) }.buttonStyle(BigButton(fill: Ink.care, ink: Ink.careInk))
    } else {
      Button("Running late?") { open(.late) }.buttonStyle(BigButton())
    }
  }

  private func sign(_ top: String, _ big: String, _ foot: String?, size: CGFloat, ink: Color, big bigInk: Color? = nil, extra: String? = nil) -> some View {
    VStack(spacing: 0) {
      Text(top).face(19 * scr, .heavy)
      Big(big, size).foregroundStyle(bigInk ?? ink).padding(.vertical, -size * 0.06)
      if let foot, !foot.isEmpty { OneLine(foot, 17 * scr) }
      if let extra, !extra.isEmpty { OneLine(extra, max(13, 15 * scr), .bold).padding(.top, 2) }
    }
    .foregroundStyle(ink).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity)
    .frame(maxHeight: .infinity)
    .accessibilityElement(children: .combine)
  }

  private func air(_ b: CGFloat) -> some View {
    let tint = flight.timetableOnly ? Color.white : Ink.flight(late: flight.lateBy)
    let here = flight.leg.arriveLocal?.timeAndDay, home = flight.leg.arriveHome == flight.leg.arriveLocal ? nil : flight.leg.arriveHome?.timeAndDay
    return VStack(spacing: 4 * scr) {
      if let a = flight.arr {
        VStack(spacing: -2) {
          Text("Lands in").face(17 * scr, .heavy)
          Big(watchGap(a.timeIntervalSince(now), from: now), 41 * b)
        }
        .foregroundStyle(tint)
        if let d = flight.dep, a > d { PlaneLineView(p: min(1, max(0, now.timeIntervalSince(d) / a.timeIntervalSince(d))), tint: tint) }
      } else {
        Big("In the air", 38 * b).foregroundStyle(tint)
      }
      Growing { k in
        // very large text: one time a row
        if k > 1.17 {
          VStack(spacing: 4) {
            if let here { clock(here, flight.place, .center) }
            if let home { clock(home, "at home", .center) }
          }
        } else {
          if let here, let home {
            VStack(spacing: 0) {
              ViewThatFits(in: .horizontal) {
                ForEach([1, 0.92, 0.84], id: \.self) { f in
                  HStack(spacing: 0) { stamp(here, f); Spacer(minLength: 8); stamp(home, f) }
                }
                HStack(alignment: .top, spacing: 0) {
                  VStack(alignment: .leading, spacing: -2) { stamp((here.time, nil)); if let d = here.day { day(d) } }
                  Spacer(minLength: 8)
                  VStack(alignment: .trailing, spacing: -2) { stamp((home.time, nil)); if let d = home.day { day(d) } }
                }
              }
              .foregroundStyle(.white)
              HStack(alignment: .top, spacing: 6) {
                under(flight.place, .leading)
                under("at home", .trailing)
              }
            }
          } else if let t = here ?? home { clock(t, here == nil ? "at home" : flight.place, .center) }
        }
      }
      if let w = flight.plane?.current(now)?.place(now) {
        FitGrow(w, max(13, 15.5 * scr), .heavy, design: .rounded, lines: 2, least: 0.9, align: .center).foregroundStyle(.white)
      }
    }
    .padding(.horizontal, 4)
    .frame(maxHeight: .infinity)
  }
  private func day(_ d: String, _ f: CGFloat = 1) -> some View { Text(d).face(max(11, 12 * scr * f), .bold).fixedSize() }
  private func stamp(_ t: (time: String, day: String?), _ f: CGFloat = 1) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 3) {
      Text(t.time).face(22 * scr * f, .heavy).monospacedDigit().fixedSize()
      if let d = t.day { day(d, f) }
    }
  }
  private func under(_ words: String, _ side: HorizontalAlignment) -> some View {
    FitGrow(words, max(12, 13.5 * scr), .bold, design: .rounded, lines: 2, align: side == .trailing ? .trailing : side == .center ? .center : .leading).foregroundStyle(Ink.soft)
      .frame(maxWidth: .infinity, alignment: side == .trailing ? .trailing : side == .center ? .center : .leading)
  }
  private func clock(_ t: (time: String, day: String?), _ words: String, _ side: HorizontalAlignment) -> some View {
    VStack(spacing: 0) {
      stamp(t).foregroundStyle(.white)
      under(words, side)
    }
  }
}

/// the plane on its line, the flown part in the flight's colour
private struct PlaneLineView: View {
  let p: Double, tint: Color
  var body: some View {
    GeometryReader { geo in
      let w = geo.size.width, r: CGFloat = 9, x = r + (w - 2 * r) * p
      ZStack(alignment: .leading) {
        Capsule().fill(Color(red: 0.227, green: 0.227, blue: 0.243)).frame(width: max(0, w - x - r - 1), height: 5).offset(x: x + r + 1)
        Capsule().fill(tint).frame(width: max(0, x - r - 1), height: 5)
        Image(systemName: "airplane").font(.system(size: 15, weight: .black)).foregroundStyle(tint).frame(width: 2 * r).offset(x: x - r)
      }
      .frame(height: geo.size.height)
    }
    .frame(height: 18)
    .accessibilityHidden(true)
  }
}

/// two figures side by side, each with its word under it
private struct Figures: View {
  let all: [(value: String, word: String)]
  var body: some View {
    Growing { k in
    let n = k > 1.17 ? 1 : 2
    let rows = stride(from: 0, to: all.count, by: n).map { Array(all[$0..<min($0 + n, all.count)]) }
    VStack(spacing: 8 * scr) {
      ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
        HStack(alignment: .top, spacing: 8) {
          ForEach(Array(row.enumerated()), id: \.offset) { _, f in
            VStack(spacing: 0) {
              Text(f.value).face(24 * scr, .heavy).monospacedDigit().foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.55)
              Text(f.word).face(max(12, 13.5 * scr), .bold).foregroundStyle(Ink.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .combine)
          }
        }
      }
    }
    }
  }
}

/// N250: where the plane was last heard, how high, how fast and how far there is to go
private struct PlanePage: View {
  let plane: PlaneHeard, now: Date
  private func split(_ s: String?, _ word: String? = nil) -> (value: String, word: String)? {
    guard let s, let i = s.firstIndex(of: " ") else { return nil }
    let unit = String(s[s.index(after: i)...])
    return (String(s[..<i]), word ?? ["ft": "feet", "m": "metres", "mi to go": "miles to go"][unit] ?? unit)
  }
  var body: some View {
    let m = max(0, Int((now.timeIntervalSince1970 * 1000 - plane.at) / 60_000))
    let over = plane.place(now).map { String($0.dropFirst(5)).components(separatedBy: " at ")[0] }.map { $0.hasPrefix("the ") ? "The " + $0.dropFirst(4) : $0 }
    Roomy { b in VStack(spacing: 8 * scr) {
      VStack(spacing: -1) {
        // clear of the page dots beside it
        OneLine(m < 1 ? "Heard just now" : "Heard \(watchGap(Double(m) * 60, from: now)) ago", max(13, 15 * scr)).foregroundStyle(Ink.soft).padding(.horizontal, 6)
        if let over { FitGrow(over, 30 * scr * b, .black, design: .rounded, lines: 2, least: 0.6, align: .center).foregroundStyle(.white) }
      }
      Figures(all: [split(plane.height), split(plane.speed), plane.old(now) ? nil : split(plane.toGo)].compactMap { $0 })
    } }
    .padding(.horizontal, 8 * scr)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(Color.black, for: .tabView)
  }
}

/// everything else about the flight
private struct FlightFacts: View {
  let flight: WatchFlight, now: Date
  private var facts: [(value: String, word: String)] {
    let l = flight.leg, b = flight.board
    var out: [(value: String, word: String)] = []
    let gone = (l.departureDate ?? .distantFuture) <= now
    if let t = l.departTime, !t.isEmpty { out.append((t, [gone ? "left" : "departs", l.fromCode].compactMap { $0 }.joined(separator: " ") + (b?.departWas.map { $0 == t ? "" : ", was \($0)" } ?? ""))) }
    if let a = l.arriveLocal?.timeAndDay { out.append((a.time, "lands \(l.toCode ?? flight.place)" + (a.day.map { " \($0)" } ?? ""))) }
    if let h = l.arriveHome?.timeAndDay, l.arriveHome != l.arriveLocal { out.append((h.time, "lands, home" + (h.day.map { " \($0)" } ?? ""))) }
    if let tz = l.homeZoneIfAway { out.append((now.formatted(WidgetFlightSnapshot.homeClockStyle(tz)), "home now")) }
    let term = { (t: String?) -> String? in t.flatMap { $0.isEmpty ? nil : "T" + $0.replacingOccurrences(of: "Terminal ", with: "").replacingOccurrences(of: "T", with: "") } }
    if let t = term(l.terminal ?? b?.terminal) { out.append((t, "terminal")) }
    if let g = flight.gate { out.append((g, "gate")) }
    if let s = flight.seat, !s.isEmpty { out.append((s, "seat")) }
    if !gone, let d = l.driveMinutes ?? b?.driveMinutes, d > 0 { out.append((watchGap(Double(d) * 60, from: now), "drive there")) }
    if gone, let t = term(b?.arriveTerminal) { out.append((t, "lands at")) }
    if let d = l.duration, !d.isEmpty { out.append((d, "flight")) }
    return out
  }
  var body: some View {
    ScrollView {
      VStack(spacing: 10 * scr) {
        LegHead(leg: flight.leg)
        Figures(all: facts)
        if let s = flight.leg.starlinkBadge { StarlinkLine(text: s) }
      }
      .padding(.horizontal, 6).padding(.bottom, 14)
    }
    .containerBackground(Color.black, for: .tabView)
  }
}

private struct StarlinkLine: View {
  let text: String
  var body: some View {
    Label(text, systemImage: "wifi").face(max(12, 14 * scr), .heavy).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
  }
}

/// the airline's logo on white, the flight number and the aircraft
private struct LegHead: View {
  let leg: WidgetFlightSnapshot
  var body: some View {
    let code = Text(leg.flightCode).face(18 * scr, .black).lineLimit(1).fixedSize()
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 7) { mark; code; if let a = leg.aircraft, !a.isEmpty { Text(a).face(max(12, 14 * scr), .bold).foregroundStyle(Ink.soft).fixedSize() } }
      HStack(spacing: 7) { mark; code }
      VStack(spacing: 3) { mark; code }
    }
    .foregroundStyle(.white)
    .accessibilityElement(children: .combine)
  }
  @ViewBuilder private var mark: some View {
    if let logo = SharedArtwork.logo(leg.airlineLogoKey) {
      let aspect = logo.size.height > 0 ? logo.size.width / logo.size.height : 1
      let w = min(72 * scr, 18 * scr * aspect)
      Image(uiImage: logo).resizable().interpolation(.high).scaledToFit().frame(width: w, height: w / aspect)
        .padding(.horizontal, 7).padding(.vertical, 4).background(Capsule().fill(.white))
    } else {
      Image(systemName: leg.symbolName).face(17 * scr, .bold, design: .default).foregroundStyle(.white)
    }
  }
}

/// what you can do about the flight: your own delay and the timer
private struct FlightButtons: View {
  let flight: WatchFlight, now: Date
  let manual: Int
  let open: (WatchPage) -> Void
  var body: some View {
    Roomy { _ in VStack(spacing: 8) {
      if flight.canBeLate(now, manual: manual) {
        if manual > 0 {
          Button("Change or cancel") { open(.late) }.buttonStyle(BigButton(fill: Ink.care, ink: Ink.careInk))
        } else {
          Button("Running late?") { open(.late) }.buttonStyle(BigButton())
        }
      }
      Button("Flight timer") { open(.timer) }.buttonStyle(BigButton(fill: Ink.card, ink: Ink.paper))
      Button("Taxi card") { open(.taxi) }.buttonStyle(BigButton(fill: .white, ink: Ink.plainInk))
    } }
    .padding(.horizontal, 8 * scr)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(Color.black, for: .tabView)
  }
}

/// every other flight, seaplane, boat, train and transfer
private struct OtherLegs: View {
  let legs: [WidgetFlightSnapshot]
  let title: String
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 6) {
        Text(title).face(17 * scr, .heavy).padding(.leading, 6)
        ForEach(legs) { l in
          VStack(alignment: .leading, spacing: 4) {
            LegHead(leg: l)
            FitGrow(l.route.replacingOccurrences(of: " → ", with: " to "), 16 * scr, .heavy, design: .rounded, lines: 2).foregroundStyle(.white)
            if let d = l.departureDate, d > Date() {
              Text("In \(watchGap(d.timeIntervalSinceNow, from: Date()))").face(20 * scr, .black).foregroundStyle(.white)
            }
            VStack(alignment: .leading, spacing: 1) {
              if let day = [l.dateLabel, l.departureDate == nil && l.departingLine == nil ? l.departTime : nil].compactMap({ $0 }).first { Text(day) }
              if let t = l.departingLine { Text(t.replacingOccurrences(of: " · ", with: ", ")) }
              // the time at home on a line of its own
              if let t = l.arrivingLine { Text(t.replacingOccurrences(of: " · ", with: "\n")) }
              if let d = l.duration, !d.isEmpty { Text(l.seat.map { "\(d), seat \($0)" } ?? d) } else if let s = l.seat { Text("Seat \(s)") }
            }
            .face(max(12, 13.5 * scr), .bold).foregroundStyle(Ink.soft)
            .fixedSize(horizontal: false, vertical: true)
            if let s = l.starlinkBadge { StarlinkLine(text: s) }
          }
          .padding(11).frame(maxWidth: .infinity, alignment: .leading)
          .background(Ink.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
          .accessibilityElement(children: .combine)
        }
      }
      .padding(.horizontal, 3).padding(.bottom, 14)
    }
    .containerBackground(Color.black, for: .tabView)
  }
}

// N170: "We're delayed" on the Watch: your own delay on this flight's times, taken off again with one tap (Oliver 19 Dec: "no way
// to remove the delay on the watch if you hit it by mistake"; 30 Dec: "I can cancel it in the watch app. We don't lose that")
struct LateWatchView: View {
  @ObservedObject var store: WatchDataStore
  @State private var changing = false
  /// redraws after a tap even before the new times are back
  @State private var set: Int? = nil

  var body: some View {
    if let f = WatchFlight.now(store.snapshot, Date()) {
      let mine = set ?? store.manualDelay(for: f.leg)
      if mine > 0 && !changing {
        Roomy { b in VStack(spacing: 6) {
          VStack(spacing: -3) {
            Text("Your flight is").face(14.5 * scr, .heavy)
            Big(watchMins(mine), 40 * b)
            Text("late").face(14.5 * scr, .heavy)
          }
          .foregroundStyle(.white).padding(.top, 5 * scr).frame(maxHeight: .infinity)
          if mine < 180 { Button("Change") { changing = true }.buttonStyle(BigButton(fill: Ink.care, ink: Ink.careInk)) }
          Button("Cancel the delay") { store.setManualDelay(0, for: f.leg); set = 0 }.buttonStyle(BigButton())
        } }
        .padding(.horizontal, 8 * scr)
      } else {
        // at most 3 hours in all, however often it's tapped (Oliver 19 Dec: LO 1285 ended up "departs 01:30")
        let now = max(mine, f.lateBy)
        Roomy { _ in VStack(spacing: 6) {
          Text(now >= 5 ? "Now \(watchMins(now)) late" : "How late?").face(small, .heavy).foregroundStyle(.white).multilineTextAlignment(.center)
          ForEach([15, 30, 60], id: \.self) { m in
            Button((now >= 5 ? "+" : "") + (m == 60 ? "1 hour" : "\(m) min")) {
              let v = min(180, now + m)
              store.setManualDelay(v, for: f.leg)
              set = v
              changing = false
            }
            .buttonStyle(BigButton(fill: Ink.care, ink: Ink.careInk))
          }
        } }
        .padding(.horizontal, 6)
      }
    } else {
      EmptyPage(symbol: "airplane", text: "No flight to change now.")
    }
  }
  private var small: CGFloat { 17 * scr }
}

struct TimerWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// when it was started (0: not running) and the seconds counted before that; kept, so leaving the page never stops it
  @AppStorage("flightTimerAt") private var at: Double = 0
  @AppStorage("flightTimerSaved") private var saved: Double = 0

  private func seconds(_ now: Date) -> Int { max(0, Int(saved + (at > 0 ? now.timeIntervalSince1970 - at : 0))) }
  var body: some View {
    Roomy { b in VStack(spacing: 6) {
      TimelineView(.periodic(from: .now, by: 1)) { ctx in
        let s = seconds(ctx.date)
        VStack(spacing: 0) {
          Text("Flight timer").face(17 * scr, .heavy)
          Big(String(format: "%02d:%02d:%02d", s / 3600, s % 3600 / 60, s % 60), 40 * b)
        }
        .foregroundStyle(.white).frame(maxHeight: .infinity)
      }
      if at == 0 && saved > 0 { Button("Reset") { saved = 0 }.buttonStyle(BigButton(fill: Ink.card, ink: Ink.paper)) }
      Button(at > 0 ? "Pause" : "Start") {
        if at > 0 {
          saved = Double(seconds(Date())); at = 0
        } else {
          // first start: the flight goes on the iPhone's Lock Screen and Dynamic Island too
          if saved == 0 { store.startFlightOnPhone() }
          at = Date().timeIntervalSince1970
        }
      }
      .buttonStyle(BigButton())
    } }
    .padding(.horizontal, 8 * scr)
    // one left running from a flight days ago starts again from nothing
    .onAppear { if at > 0, Date().timeIntervalSince1970 - at > 36 * 3600 { at = 0; saved = 0 } }
    .userActivity("com.stayodds.app.flight", isActive: at > 0) { activity in
      activity.title = "Flight"
      activity.userInfo = ["url": "stayodds://live-flight"]
      activity.isEligibleForHandoff = true
    }
  }
}

/// where the first screen's buttons, the links and the watch faces lead
enum WatchPage: Hashable {
  case trips, flights, taxi, bedside, nearby, shortlist, compare, late, timer
  case trip(String), stop(String, Int), hotel(WidgetHotelSnapshot)
}

/// N351: the iPhone's news is taken in while the Watch app is closed. Without this the store was only made when the app's screen
/// opened, so a new flight sat unread until you tapped the app (Oliver's Watch, 1 Jan 2027).
final class StayOddsWatchDelegate: NSObject, WKApplicationDelegate {
  func applicationDidFinishLaunching() { _ = WatchDataStore.shared }
  func handle(_ backgroundTasks: Set<WKRefreshBackgroundTask>) {
    for task in backgroundTasks {
      if let news = task as? WKWatchConnectivityRefreshBackgroundTask { WatchDataStore.shared.hold(news) }
      else { task.setTaskCompletedWithSnapshot(false) }
    }
  }
}

@main
struct StayOddsWatchApp: App {
  @Environment(\.scenePhase) private var phase
  @WKApplicationDelegateAdaptor(StayOddsWatchDelegate.self) private var delegate
  @StateObject private var store = WatchDataStore.shared
  @State private var path: [WatchPage] = []
  /// when a complication last opened a page (that page wins over "open on the flight")
  @State private var linkedAt = Date.distantPast
  @State private var leftAt = Date.distantPast
  /// open a page now and once more just after, so a cold start can't drop it
  private func go(_ p: WatchPage) {
    path = [p]
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { if path != [p] { path = [p] } }
  }
  private func open(_ p: WatchPage) { path.append(p) }
  private func known(_ id: String) -> WidgetHotelSnapshot? {
    let s = store.snapshot
    let pool = s.shortlist + (s.nearby ?? []) + s.allTrips.compactMap { $0.topRated } + [s.compare?.a, s.compare?.b].compactMap { $0 }
    return pool.first { $0.id == id }
  }

  @ViewBuilder private func screen(_ p: WatchPage) -> some View {
    switch p {
    case .trips: TripsWatchView(store: store, open: open)
    case .trip(let id): TripsWatchView(store: store, tripId: id, open: open)
    case .flights: FlightsWatchView(store: store, open: open)
    case .late: LateWatchView(store: store)
    case .timer: TimerWatchView(store: store)
    case .taxi: TaxiCardPage(store: store)
    case .bedside: BedsideClockPage(store: store)
    case .nearby:
      HotelsWatchView(store: store, hotels: store.snapshot.nearby ?? [], empty: ("location.fill", "Open StayOdds on your iPhone with location on to see the best hotels near you."), directions: true, open: open)
    case .shortlist:
      HotelsWatchView(store: store, hotels: store.snapshot.shortlist, empty: ("heart.fill", "Save a hotel to your shortlist on your iPhone and it shows here."), directions: false, open: open)
    case .compare: CompareWatchView(store: store, open: open)
    case .hotel(let h): HotelScoreWatchView(store: store, hotel: h)
    case .stop(let trip, let i):
      if let stops = store.snapshot.allTrips.first(where: { $0.id == trip })?.stops ?? store.snapshot.upcomingTrip?.stops, i < stops.count {
        StopWatchView(store: store, stop: stops[i], number: i + 1, known: known(stops[i].id), open: open)
      }
    }
  }

  var body: some Scene {
    WindowGroup {
      // one NavigationStack for the whole app: a second one inside a page closed the app on the taxi card (1.3.8)
      NavigationStack(path: $path) {
        HomeWatchView(store: store, open: open)
          .navigationDestination(for: WatchPage.self) { screen($0).navigationBarTitleDisplayMode(.inline) }
      }
      // while you're travelling (3 h before a flight leaves until 1 h after it lands) the app opens on the flight, above
      // the hotel (Oliver 19 Dec: "if you're flying, the flight information should be the top")
      // set again a moment later: on a cold start a change made as the page appears can be lost (20 Dec watch sim)
      .onAppear { if travelling(store.snapshot) { go(.flights) } }
      .task(id: phase) { while phase == .active, !Task.isCancelled { await store.freshNews(); try? await Task.sleep(nanoseconds: 60_000_000_000) } }
      .onReceive(NotificationCenter.default.publisher(for: WKApplication.willResignActiveNotification)) { _ in leftAt = Date() }
      .onReceive(NotificationCenter.default.publisher(for: WKApplication.didBecomeActiveNotification)) { _ in
        // a wrist raised again within two minutes stays where it was: the taxi card is still up for the driver
        if travelling(store.snapshot), Date().timeIntervalSince(linkedAt) > 3, Date().timeIntervalSince(leftAt) > 120 { go(.flights) }
      }
      // 1.3.5: the Taxi card complication opens stayodds-watch://taxi (and the clock stayodds-watch://bedside)
      .onOpenURL { url in
        linkedAt = Date()
        switch url.host {
        case "taxi": go(.taxi)
        case "bedside": go(.bedside)
        // 1.4.2 complications: Flight board, Passport and Price watch open Flights; Top pick and Head to head the
        // shortlist; Packing the trips
        case "flights": go(.flights)
        case "shortlist": go(.shortlist)
        case "compare": go(.compare)
        case "trips": go(.trips)
        case "nearby": go(.nearby)
        default: break
        }
      }
      // the taxi card turns the right way up for the driver when you turn your wrist to show it (Apple's
      // autorotation, the same thing Wallet does for a boarding pass); everywhere else it stays off
      .onChange(of: path) { _, now in
        WKApplication.shared().isAutorotating = now.last == .taxi
      }
    }
  }
}

/// from 3 h before a flight leaves until 1 h after it lands
func travelling(_ snap: StayOddsWidgetSnapshot, now: Date = Date()) -> Bool {
  (snap.legs ?? snap.flights ?? []).contains { l in
    guard let d = l.departureDate else { return false }
    let a = l.arrivalDate ?? d.addingTimeInterval(4 * 3600)
    return now >= d.addingTimeInterval(-3 * 3600) && now <= a.addingTimeInterval(3600)
  }
}

/// Photos decoded at the size they are shown at, never whole, and the last few kept: a full screen is 1.4 MB in memory, a button 0.4.
enum WatchThumb {
  private static let cache: NSCache<NSString, UIImage> = { let c = NSCache<NSString, UIImage>(); c.countLimit = 10; return c }()
  static func file(_ key: String?) -> URL? {
    guard let k = key, !k.isEmpty, let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) else { return nil }
    return base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(k).jpg")
  }
  /// this hotel's photo is on the Watch
  static func has(_ key: String?) -> Bool { file(key).map { FileManager.default.fileExists(atPath: $0.path) } ?? false }
  static func forget() { cache.removeAllObjects() }

  static func picture(imageKey: String?, regionKey: String?, side: Int = 440) -> UIImage? {
    var url: URL? = has(imageKey) ? file(imageKey) : nil
    if url == nil, let r = regionKey, !r.isEmpty {
      let k = r.replacingOccurrences(of: "-", with: "_")
      url = Bundle.main.url(forResource: "region_\(k)", withExtension: "jpg") ?? Bundle.main.url(forResource: "widget_\(k)", withExtension: "jpg")
    }
    guard let url else { return nil }
    let id = "\(url.lastPathComponent)|\(side)" as NSString
    if let hit = cache.object(forKey: id) { return hit }
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil), let cg = small(src, side) else { return nil }
    let img = UIImage(cgImage: cg)
    cache.setObject(img, forKey: id)
    return img
  }

  static func small(_ src: CGImageSource, _ side: Int) -> CGImage? {
    CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                                 kCGImageSourceThumbnailMaxPixelSize: side,
                                                 kCGImageSourceCreateThumbnailWithTransform: true,
                                                 kCGImageSourceShouldCacheImmediately: true] as [CFString: Any] as CFDictionary)
  }
}


// MARK: - 1.3.5: taxi card and bedside clock

/// The bedside clock's warm amber (#FFB066), the same as the iPhone's
private let bedsideAmber = Color(red: 1.0, green: 0.690, blue: 0.400)
/// The taxi card's heading colour on white (#E5532E, as on the iPhone)
private let taxiCoral = Color(red: 0.898, green: 0.325, blue: 0.180)
/// The built-in example trip is never "your hotel"
private let showcaseTripId = "trip_showcase_asia_maldives"

extension WidgetFlightSnapshot {
  /// "Arrives 11:30 · 04:30 UK" for a boat, a train or a transfer; a flight and a seaplane land (29 Dec 2026)
  var arrivingLine: String? {
    guard let line = landingLine, ["boat", "train", "transfer"].contains(mode ?? "") else { return landingLine }
    return line.replacingOccurrences(of: "Lands ", with: "Arrives ", options: .anchored)
  }
}

/// One stay's extras from the iPhone (lib/watchExtras.ts WatchStayExtra)
struct WatchStayExtra: Codable, Hashable {
  let hotelId: String
  var name: String? = nil
  var lang: String? = nil
  var localName: String? = nil
  var localAddress: String? = nil
  var head: String? = nil
  var translated: Bool? = nil
  var timeZone: String? = nil
}

/// One day's forecast at the hotel; `date` is YYYY-MM-DD in the hotel's time zone
struct WatchDay: Codable, Hashable {
  let date: String
  var sunrise: String? = nil
  var maxC: Double? = nil
  var minC: Double? = nil
  var rainPct: Double? = nil
  var code: Int? = nil
}

struct WatchWeather: Codable, Hashable {
  let hotelId: String
  var timeZone: String? = nil
  var days: [WatchDay] = []
  /** when the Watch fetched it itself (seconds since 1970); nil for the iPhone's */
  var fetchedAt: Double? = nil
}

struct WatchExtras: Codable {
  var v: Int? = nil
  var currentId: String? = nil
  var stays: [WatchStayExtra]? = nil
  var weather: WatchWeather? = nil

  func stay(_ id: String?) -> WatchStayExtra? {
    guard let id else { return nil }
    return stays?.first { $0.hotelId == id }
  }
}

private struct WatchExtrasEnvelope: Decodable {
  let watchExtras: WatchExtras?
}

enum WatchExtrasStore {
  private static let ownWeatherKey = "stayodds_watch_weather_v1"

  static func decode(_ raw: String?) -> WatchExtras? {
    guard let data = raw?.data(using: .utf8) else { return nil }
    return (try? JSONDecoder().decode(WatchExtrasEnvelope.self, from: data))?.watchExtras
  }

  static func load() -> WatchExtras? {
    decode(UserDefaults(suiteName: stayOddsAppGroup)?.string(forKey: stayOddsSnapshotKey))
  }

  static func loadOwnWeather() -> WatchWeather? {
    guard let data = UserDefaults(suiteName: stayOddsAppGroup)?.data(forKey: ownWeatherKey) else { return nil }
    return try? JSONDecoder().decode(WatchWeather.self, from: data)
  }

  static func saveOwnWeather(_ w: WatchWeather) {
    guard let data = try? JSONEncoder().encode(w) else { return }
    UserDefaults(suiteName: stayOddsAppGroup)?.set(data, forKey: ownWeatherKey)
  }
}

/// Which hotel is "yours" tonight. Same rule as lib/watchExtras.ts currentStop: the stay whose dates cover today,
/// else the next one, else the first.
enum WatchStay {
  private static let cal = Calendar(identifier: .gregorian)
  private static let iso: DateFormatter = {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
  }()

  /// `demo`: the example trip counts too (N127: the Taxi card said "Add a trip" while the Watch showed the demo trip;
  /// the bedside clock still ignores it, so it never pretends you're in Bangkok tonight)
  static func trip(_ s: StayOddsWidgetSnapshot, demo: Bool = false) -> WidgetTripSnapshot? {
    guard let t = s.upcomingTrip, demo || t.id != showcaseTripId, !t.stops.isEmpty else { return nil }
    return t
  }

  static func current(_ s: StayOddsWidgetSnapshot, now: Date = Date(), demo: Bool = false) -> WidgetTripStop? {
    guard let stops = trip(s, demo: demo)?.stops else { return nil }
    let today = iso.string(from: now)
    func checkout(_ st: WidgetTripStop) -> String? {
      guard let i = st.checkInISO, let d = iso.date(from: i),
            let o = cal.date(byAdding: .day, value: max(1, st.nights), to: d) else { return nil }
      return iso.string(from: o)
    }
    if let tonight = stops.first(where: { st in
      guard let i = st.checkInISO, let o = checkout(st) else { return false }
      return i <= today && today < o
    }) { return tonight }
    return stops.first(where: { ($0.checkInISO ?? "") > today }) ?? stops.first
  }

  /// YYYY-MM-DD of `date` in a time zone
  static func day(_ date: Date, in zone: TimeZone) -> String {
    var c = cal
    c.timeZone = zone
    let p = c.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", p.year ?? 0, p.month ?? 0, p.day ?? 0)
  }
}

/// "Please take me to" in the local language, for when the iPhone couldn't translate it. Only languages we're sure
/// of; anywhere else the card says it in English.
enum TaxiWords {
  static func lang(for country: String) -> String? {
    switch country.trimmingCharacters(in: .whitespaces).lowercased() {
    case "thailand": return "th"
    case "japan": return "ja"
    case "china", "hong kong", "taiwan", "macau": return "zh"
    case "south korea", "korea": return "ko"
    case "united arab emirates", "uae", "qatar", "oman", "saudi arabia", "egypt", "morocco", "jordan", "bahrain", "kuwait": return "ar"
    case "greece": return "el"
    case "russia": return "ru"
    case "vietnam": return "vi"
    case "israel": return "he"
    case "türkiye", "turkey": return "tr"
    case "indonesia": return "id"
    case "malaysia": return "ms"
    case "india": return "hi"
    case "cambodia": return "km"
    case "laos": return "lo"
    default: return nil
    }
  }

  static func head(lang: String?, country: String) -> String? {
    let traditional = ["hong kong", "taiwan", "macau"].contains(country.trimmingCharacters(in: .whitespaces).lowercased())
    switch lang {
    case "th": return "กรุณาไปส่งที่"
    case "ja": return "ここまでお願いします"
    case "zh": return traditional ? "請帶我去" : "请带我去"
    case "ko": return "여기로 가 주세요"
    case "ar": return "من فضلك خذني إلى"
    case "el": return "Παρακαλώ, πηγαίνετέ με εδώ"
    case "ru": return "Отвезите меня, пожалуйста, сюда"
    case "vi": return "Vui lòng đưa tôi đến"
    case "he": return "בבקשה, קח אותי לכאן"
    case "tr": return "Lütfen beni buraya götürün"
    case "id": return "Tolong antar saya ke"
    case "ms": return "Tolong bawa saya ke"
    case "hi": return "कृपया मुझे यहाँ ले चलिए"
    case "km": return "សូមជូនខ្ញុំទៅ"
    case "lo": return "ກະລຸນາພາຂ້ອຍໄປ"
    default: return nil
    }
  }

  static func isRightToLeft(_ lang: String?) -> Bool {
    ["ar", "he", "fa", "ur", "dv"].contains(lang ?? "")
  }
}

/// The hotel's brand logo, small, in the ink colour of the card (solid badges keep their own colours)
struct TaxiLogo: View {
  let key: String?
  let ink: Color
  var height: CGFloat = 14

  var body: some View {
    if let img = SharedArtwork.logo(key) {
      let aspect = img.size.height > 0 ? max(0.2, img.size.width / img.size.height) : 3
      let w = min(height * aspect, height * 4.5)
      if BareMark.isSolidBadge(img) {
        Image(uiImage: img).resizable().interpolation(.high).scaledToFit()
          .frame(width: w, height: w / aspect)
          .clipShape(RoundedRectangle(cornerRadius: 3))
          .accessibilityHidden(true)
      } else {
        Image(uiImage: img).renderingMode(.template).resizable().interpolation(.high).scaledToFit()
          .frame(width: w, height: w / aspect)
          .foregroundStyle(ink)
          .accessibilityHidden(true)
      }
    } else {
      Image(systemName: "bed.double.fill").font(.system(size: height * 0.85, weight: .bold)).foregroundStyle(ink.opacity(0.7))
        .accessibilityHidden(true)
    }
  }
}

/// Taxi card (Oliver 11 Dec, Watch 1.3.5): the hotel in the driver's own script, black on white, as big as the screen
/// allows. It picks the biggest size at which the whole card fits; when even the smallest doesn't, the Digital Crown
/// scrolls it. With Always On (or the wrist lowered to show the driver) it turns white on black, which stays readable
/// on the dimmed screen.
struct TaxiCardView: View {
  let stop: WidgetTripStop
  let extra: WatchStayExtra?
  @Environment(\.isLuminanceReduced) private var dim

  /// 19 and 17: the smallest watches fit the whole address instead of cutting it off mid-line (29 Dec 2026)
  private static let sizes: [CGFloat] = [40, 34, 29, 25, 22, 19, 17]
  /// Then, for the smallest watches, everything the driver reads without our own English lines under it. Each with its own
  /// id: ViewThatFits stops the app when two choices share one.
  private static let fits: [(id: Int, size: CGFloat, driverOnly: Bool)] =
    (sizes.map { ($0, false) } + [CGFloat(22), 19, 17, 15].map { ($0, true) }).enumerated().map { (id: $0.offset, size: $0.element.0, driverOnly: $0.element.1) }

  var body: some View {
    GeometryReader { geo in
      Growing { k in
        ViewThatFits(in: .vertical) {
          // with larger text set on the Watch the card is never set small to fit: it scrolls instead
          ForEach(Self.fits.filter { k <= 1.02 || $0.size >= 19 * k }, id: \.id) { f in
            card(size: f.size, driverOnly: f.driverOnly)
              .frame(width: geo.size.width)
              .fixedSize(horizontal: false, vertical: true)
          }
          ScrollView {
            card(size: 20 * max(1, k)).frame(width: geo.size.width).padding(.bottom, 14)
          }
        }
      }
    }
  }

  private func card(size: CGFloat, driverOnly: Bool = false) -> some View {
    let ink: Color = dim ? .white : .black
    let accent: Color = dim ? apricot : taxiCoral
    let lang = extra?.lang ?? TaxiWords.lang(for: stop.country)
    let localName = extra?.localName.flatMap { $0.isEmpty || $0 == stop.name ? nil : $0 }
    let address = extra?.localAddress.flatMap { $0.isEmpty ? nil : $0 }
    let big = localName ?? stop.name
    let head = extra?.head ?? TaxiWords.head(lang: lang, country: stop.country) ?? "Please take me to"
    let place = [stop.location, stop.country].filter { !$0.isEmpty }.joined(separator: ", ")

    return VStack(alignment: .leading, spacing: max(5, size * 0.2)) {
      HStack(alignment: .center, spacing: 5) {
        Image(systemName: "car.fill").face(12, .bold, design: .default).foregroundStyle(accent)
        Text(head)
          .face(14, .heavy, design: .default)
          .foregroundStyle(accent)
          .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 4)
        TaxiLogo(key: stop.logoKey, ink: ink)
      }
      .environment(\.layoutDirection, TaxiWords.isRightToLeft(head != "Please take me to" ? lang : nil) ? .rightToLeft : .leftToRight)

      VStack(alignment: .leading, spacing: max(3, size * 0.15)) {
        // on two lines it breaks between its words, not inside one (Thai has no spaces in a word)
        ViewThatFits(in: .horizontal) {
          Text(big).font(.system(size: size, weight: .heavy)).fixedSize()
          if localName != nil, big.contains(" ") {
            ForEach([1, 0.92, 0.85], id: \.self) { f in
              Text(big.replacingOccurrences(of: " ", with: "\n")).font(.system(size: size * f, weight: .heavy)).fixedSize()
            }
          }
          Text(big).font(.system(size: size, weight: .heavy)).fixedSize(horizontal: false, vertical: true)
        }
        if let address {
          Text(address)
            .font(.system(size: max(size < 20 ? 13 : 15, (size * 0.6).rounded()), weight: .bold))
            .fixedSize(horizontal: false, vertical: true)
        }
      }
      .foregroundStyle(ink)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, localName != nil || address != nil ? (TaxiWords.isRightToLeft(lang) ? .rightToLeft : .leftToRight) : .leftToRight)

      if !driverOnly {
        Rectangle().fill(ink.opacity(0.18)).frame(height: 1)

      VStack(alignment: .leading, spacing: 1) {
        if big != stop.name {
          Text(stop.name).face(13, .bold, design: .default).foregroundStyle(ink.opacity(0.75))
        }
        if !place.isEmpty {
          Text(place).face(12, .medium, design: .default).foregroundStyle(ink.opacity(0.6))
        }
        if extra?.translated == true {
          Label("Name translated on iPhone", systemImage: "character.bubble")
            .face(11, .semibold, design: .default)
            .foregroundStyle(ink.opacity(0.5))
        }
      }
      }
    }
    .padding(.horizontal, 7)
    .padding(.vertical, 2)
  }
}

/// The Taxi page: tonight's hotel straight away, with a button to show another hotel of the trip.
struct TaxiCardPage: View {
  @ObservedObject var store: WatchDataStore
  @Environment(\.isLuminanceReduced) private var dim
  @State private var pickedId: String? = nil
  @State private var choosing = false

  var body: some View {
    let trip = WatchStay.trip(store.snapshot, demo: true)
    let stop = pickedId.flatMap { id in trip?.stops.first { $0.id == id } } ?? WatchStay.current(store.snapshot, demo: true)
    let bg: Color = stop != nil && !dim ? .white : .black

      Group {
        if let stop {
          TaxiCardView(stop: stop, extra: store.extras?.stay(stop.id))
            // 1.3.8: the "another hotel" button sits under the card, not in the toolbar: a toolbar item on this page closed
            // the app. Hidden in Always On and wrist down, so the driver sees only the card. The page's own colour behind
            // it, so a long card scrolls away under it.
            .safeAreaInset(edge: .bottom, spacing: 2) {
              if (trip?.stops.count ?? 0) > 1, !dim { otherHotelsButton("Other hotels").frame(maxWidth: .infinity).padding(.bottom, 8)
                .background { bg.padding(.top, 6).overlay(alignment: .top) { LinearGradient(colors: [bg.opacity(0), bg], startPoint: .top, endPoint: .bottom).frame(height: 18).offset(y: -12) } } }
            }
            // down to the foot of the screen, so the driver's words are as big as they can be
            .ignoresSafeArea(.container, edges: .bottom)
            .sheet(isPresented: $choosing) {
              List {
                ForEach(trip?.stops ?? []) { st in
                  Button {
                    pickedId = st.id == WatchStay.current(store.snapshot, demo: true)?.id ? nil : st.id
                    choosing = false
                  } label: {
                    VStack(alignment: .leading, spacing: 2) {
                      if let logo = SharedArtwork.logo(st.logoKey) {
                        BareMark(image: logo, height: 13, onPhoto: true, maxWidthFactor: 6)
                      }
                      FitGrow(st.name, 16, .heavy, design: .rounded, lines: 2).foregroundStyle(.white)
                      Text([st.checkInLabel, st.location].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "))
                        .face(13, .bold).foregroundStyle(Ink.soft)
                    }
                  }
                  .listRowBackground(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Ink.card))
                }
              }
              .navigationTitle("Taxi to")
              // black behind it: the white card showing through made the names hard to read
              .presentationBackground(.black)
            }
        } else {
          EmptyPage(symbol: "car.fill", text: store.hasSynced
                    ? "Add a trip on your iPhone and your hotel shows here in the driver's language."
                    : "Open StayOdds on your iPhone to send your trip to your Watch.")
        }
      }
      .containerBackground(for: .navigation) {
        bg
        if stop != nil, !dim { ClockShade(colour: Ink.plainInk) }
      }
    .userActivity("com.stayodds.app.hotel", isActive: stop != nil) { activity in
      guard let stop else { return }
      activity.title = stop.name
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(stop.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? stop.id)/")
      activity.isEligibleForHandoff = true
    }
  }

  /// "Other hotels" under the card (1.3.8)
  private func otherHotelsButton(_ word: String) -> some View {
    Button { choosing = true } label: {
      HStack(spacing: 4) {
        Image(systemName: "list.bullet")
        if !word.isEmpty { Text(word) }
      }
      .face(14, .heavy, cap: 1.25)
      .foregroundStyle(dim ? apricot : taxiCoral)
      .lineLimit(1).minimumScaleFactor(0.75)
      .padding(.horizontal, 8)
      .padding(.vertical, 6)
      .contentShape(Capsule())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Show another hotel")
  }
}

/// Temperatures in the unit the Watch uses (Settings > General > Language & Region, through Locale): "12° / 4°C"
enum WatchTemp {
  static func usesFahrenheit() -> Bool {
    let f = MeasurementFormatter()
    f.locale = .current
    return f.string(from: Measurement(value: 0, unit: UnitTemperature.celsius)).contains("F")
  }

  /// "12°C", in the Watch's own unit
  static func one(_ c: Double) -> String {
    let f = MeasurementFormatter()
    f.locale = .current
    f.unitStyle = .medium
    f.numberFormatter.maximumFractionDigits = 0
    return f.string(from: Measurement(value: c, unit: UnitTemperature.celsius))
  }

  /// "12° / 4°C": the high without its unit, the low with it
  static func range(max hi: Double?, min lo: Double?) -> String? {
    guard let hi else { return lo.map(one) }
    guard let lo else { return one(hi) }
    let v = usesFahrenheit() ? hi * 9 / 5 + 32 : hi
    return "\(Int(v.rounded()))° / \(one(lo))"
  }
}

enum WatchWeatherWords {
  static func of(_ code: Int?) -> (label: String, symbol: String) {
    guard let c = code else { return ("", "cloud.sun.fill") }
    switch c {
    case 0: return ("Clear", "sun.max.fill")
    case 1...2: return ("Partly cloudy", "cloud.sun.fill")
    case 3: return ("Cloudy", "cloud.fill")
    case 4...48: return ("Fog", "cloud.fog.fill")
    case 49...67, 80...82: return ("Rain", "cloud.rain.fill")
    case 68...77, 85...86: return ("Snow", "cloud.snow.fill")
    default: return ("Storms", "cloud.bolt.rain.fill")
    }
  }
}

extension WatchDataStore {
  /// The forecast for a stay: the iPhone's, plus any days the Watch fetched itself
  func forecast(for stop: WidgetTripStop?) -> WatchWeather? {
    guard let stop else { return nil }
    var out = WatchWeather(hotelId: stop.id)
    if let w = extras?.weather, w.hotelId == stop.id {
      out.days = w.days
      out.timeZone = w.timeZone
    }
    if let own = ownWeather, own.hotelId == stop.id {
      for d in own.days where !out.days.contains(where: { $0.date == d.date }) { out.days.append(d) }
      if out.timeZone == nil { out.timeZone = own.timeZone }
    }
    return out.days.isEmpty && out.timeZone == nil ? nil : out
  }

  /// The hotel's time zone: from the iPhone, else from the forecast, else the Watch's own
  func hotelZone(for stop: WidgetTripStop?) -> TimeZone {
    let id = extras?.stay(stop?.id)?.timeZone ?? forecast(for: stop)?.timeZone
    return id.flatMap { TimeZone(identifier: $0) } ?? .current
  }

  /// Fetches the forecast on the Watch (Open-Meteo, free, no key) only when nothing covers the morning wanted, at most
  /// once an hour per hotel.
  func refreshWeatherIfNeeded(stop: WidgetTripStop?, morning: String) async {
    guard let stop, let lat = stop.lat, let lng = stop.lng else { return }
    if let f = forecast(for: stop), f.timeZone != nil, f.days.contains(where: { $0.date == morning }) { return }
    if let own = ownWeather, own.hotelId == stop.id, let at = own.fetchedAt, Date().timeIntervalSince1970 - at < 3600 { return }
    let url = URL(string: "https://api.open-meteo.com/v1/forecast?latitude=\(lat)&longitude=\(lng)&daily=sunrise,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3")!
    struct OpenMeteo: Decodable {
      struct Daily: Decodable {
        let time: [String]?
        let sunrise: [String?]?
        let temperature_2m_max: [Double?]?
        let temperature_2m_min: [Double?]?
        let precipitation_probability_max: [Double?]?
        let weather_code: [Int?]?
      }
      let timezone: String?
      let daily: Daily?
    }
    guard let (data, resp) = try? await URLSession.shared.data(from: url),
          (resp as? HTTPURLResponse)?.statusCode == 200,
          let om = try? JSONDecoder().decode(OpenMeteo.self, from: data),
          let d = om.daily, let times = d.time else { return }
    func at<T>(_ a: [T?]?, _ i: Int) -> T? { guard let a, i < a.count else { return nil }; return a[i] }
    let days: [WatchDay] = times.enumerated().map { i, date in
      WatchDay(
        date: date,
        sunrise: at(d.sunrise, i).map { String($0.suffix(5)) },
        maxC: at(d.temperature_2m_max, i),
        minC: at(d.temperature_2m_min, i),
        rainPct: at(d.precipitation_probability_max, i),
        code: at(d.weather_code, i)
      )
    }
    let w = WatchWeather(hotelId: stop.id, timeZone: om.timezone, days: days, fetchedAt: Date().timeIntervalSince1970)
    WatchExtrasStore.saveOwnWeather(w)
    await MainActor.run { self.ownWeather = w }
  }
}

/// Bedside clock (Watch 1.3.5): a dim amber clock in the hotel's time zone with sunrise and the weather for the
/// morning, for the nightstand (Nightstand mode while charging) and Always On. Black everywhere else, so it doesn't
/// light up the room.
struct BedsideClockPage: View {
  @ObservedObject var store: WatchDataStore
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    // 1.3.8: the demo trip when it is the only trip, the same as the taxi card (said "Add a trip" next to it)
    let stop = WatchStay.current(store.snapshot, demo: true)
    let zone = store.hotelZone(for: stop)

    return TimelineView(.everyMinute) { ctx in
      let now = ctx.date
      let morning = Self.morning(now: now, zone: zone)
      let day = store.forecast(for: stop)?.days.first { $0.date == morning.date }
      let clock = Self.clock(now, zone: zone)
      let awayFromHome = zone.secondsFromGMT(for: now) != TimeZone.current.secondsFromGMT(for: now)

      Roomy(foot: 7) { b in Growing { k in VStack(spacing: 0) {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
          // its line is taller than its figures: the room goes to the words under it
          Big(clock.time, 54 * b, .light).padding(.vertical, -6 * scr)
          if let ampm = clock.ampm {
            Text(ampm).face(15, .medium).fixedSize()
          }
        }
        OneLine(Self.dayLine(now, zone: zone), 13, .semibold, design: .default)
        .opacity(0.6)
        if awayFromHome, let stop, !stop.location.isEmpty {
          Text("\(stop.location) time")
            .face(12, .medium, design: .default)
            .opacity(0.45)
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }

        Spacer(minLength: 3)

        if day?.sunrise != nil || day?.maxC != nil {
          let temps = WatchTemp.range(max: day?.maxC, min: day?.minC), words = WatchWeatherWords.of(day?.code)
          Group {
            if k > 1.17 || b < 0.8 {
              // little room or large text: each picture beside its figure, a line each
              VStack(spacing: 1) {
                if let sunrise = day?.sunrise { figure("sunrise.fill", sunrise, beside: true).accessibilityLabel("Sunrise \(sunrise)") }
                if let temps {
                  figure(words.symbol, temps, beside: true)
                  OneLine(Self.weatherLine(morning.label, words.label, rain: day?.rainPct), 12, .semibold, design: .default).opacity(0.6)
                }
              }
            } else {
              HStack(alignment: .top, spacing: 14) {
                if let sunrise = day?.sunrise {
                  VStack(spacing: 1) {
                    figure("sunrise.fill", sunrise)
                    Text("Sunrise").face(12, .semibold, design: .default).opacity(0.6)
                  }
                }
                if let temps {
                  VStack(spacing: 1) {
                    figure(words.symbol, temps)
                    Text(Self.weatherLine(morning.label, words.label, rain: day?.rainPct))
                      .face(12, .semibold, design: .default).opacity(0.6).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                  }
                }
              }
            }
          }
          .symbolRenderingMode(.monochrome)
        }

        Spacer(minLength: 3)

        if let stop {
          HStack(spacing: 5) {
            TaxiLogo(key: stop.logoKey, ink: bedsideAmber, height: 13)
            FitGrow(stop.name, 13, .semibold)
          }
          .opacity(0.5)
        } else {
          Text("Add a trip on iPhone for your hotel's time and weather")
            .face(12, .medium, design: .default).opacity(0.45).padding(.horizontal, 14 * scr)
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }
      } } }
      .foregroundStyle(bedsideAmber)
      .opacity(dim ? 0.6 : 0.92)
      .padding(.horizontal, 3).padding(.top, 5 * scr)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .ignoresSafeArea(.container, edges: .bottom)
      .task(id: "\(stop?.id ?? "")|\(morning.date)") {
        await store.refreshWeatherIfNeeded(stop: stop, morning: morning.date)
      }
    }
    .containerBackground(Color.black, for: .navigation)
    .accessibilityElement(children: .combine)
  }

  private func figure(_ symbol: String, _ value: String, beside: Bool = false) -> some View {
    (beside ? AnyLayout(HStackLayout(spacing: 5)) : AnyLayout(VStackLayout(spacing: 1))) {
      Image(systemName: symbol).face(14, .regular, design: .default)
      Text(value).face(17, .medium).monospacedDigit().fixedSize()
    }
  }

  /// Before 4 am the morning that matters is today's; after that, tomorrow's
  static func morning(now: Date, zone: TimeZone) -> (date: String, label: String) {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = zone
    if cal.component(.hour, from: now) < 4 { return (WatchStay.day(now, in: zone), "This morning") }
    let next = cal.date(byAdding: .day, value: 1, to: now) ?? now.addingTimeInterval(86_400)
    return (WatchStay.day(next, in: zone), "Tomorrow")
  }

  /// "23:41", or "11:41" + "PM" where the Watch uses the 12-hour clock
  static func clock(_ d: Date, zone: TimeZone) -> (time: String, ampm: String?) {
    let twelve = (DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? "").contains("a")
    let f = DateFormatter()
    f.locale = .current
    f.timeZone = zone
    f.dateFormat = twelve ? "h:mm" : "HH:mm"
    guard twelve else { return (f.string(from: d), nil) }
    let a = DateFormatter()
    a.locale = .current
    a.timeZone = zone
    a.dateFormat = "a"
    return (f.string(from: d), a.string(from: d))
  }

  /// "Friday 12 December" in the hotel's time zone
  static func dayLine(_ d: Date, zone: TimeZone) -> String {
    let f = DateFormatter()
    f.locale = .current
    f.timeZone = zone
    f.setLocalizedDateFormatFromTemplate("EEEEdMMMM")
    return f.string(from: d)
  }

  static func weatherLine(_ when: String, _ words: String, rain: Double?) -> String {
    var s = when
    if !words.isEmpty { s += ", \(words.lowercased())" }
    if let r = rain, r >= 40 { s += ", \(Int(r))% rain" }
    return s
  }
}
