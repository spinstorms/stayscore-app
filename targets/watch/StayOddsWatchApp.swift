import SwiftUI
import ImageIO
import UIKit
import WatchConnectivity
import Combine
import WidgetKit
import MapKit
import CoreLocation
import WatchKit

private func loadWatchImage(_ name: String, ext: String) -> UIImage? {
  guard let path = Bundle.main.path(forResource: name, ofType: ext) else { return nil }
  return UIImage(contentsOfFile: path)
}

private let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
private let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)

/// Empty until the iPhone has sent real data, so the Watch never shows the built-in sample trip.
private let emptySnapshot = StayOddsWidgetSnapshot(updatedAt: 0, upcomingTrip: nil, shortlist: [], latestFilm: nil, flights: nil)

final class WatchDataStore: NSObject, ObservableObject, WCSessionDelegate {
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

  func reloadFromAppGroup() {
    guard let loaded = SnapshotStore.loadIfSynced() else { return }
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
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    if let raw = applicationContext[stayOddsSnapshotKey] as? String {
      applyRawJson(raw)
    }
  }

  /// N1/N6: small hotel photos from the iPhone, saved where the Watch app and its complications read them
  func session(_ session: WCSession, didReceive file: WCSessionFile) {
    guard let key = file.metadata?["stayodds_photo"] as? String,
          let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) else { return }
    let dir = base.appendingPathComponent("widget-images", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let dest = dir.appendingPathComponent("\(key).jpg")
    try? FileManager.default.removeItem(at: dest)
    do {
      try FileManager.default.copyItem(at: file.fileURL, to: dest)
      WidgetCenter.shared.reloadAllTimelines()
      DispatchQueue.main.async { self.photoVersion += 1 }
    } catch {}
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

  private func applyRawJson(_ incoming: String, fromPhone: Bool = true) {
    // the phone's own snapshot is kept as it came; what the Watch shows has the Watch's delays on top
    if fromPhone { UserDefaults(suiteName: stayOddsAppGroup)?.set(incoming, forKey: "stayodds_phone_snapshot") }
    let raw = withManualDelays(incoming)
    if let defaults = UserDefaults(suiteName: stayOddsAppGroup) {
      defaults.set(raw, forKey: stayOddsSnapshotKey)
    }
    // refresh the watch face complications with the new data
    WidgetCenter.shared.reloadAllTimelines()
    guard let data = raw.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data) else { return }
    let extras = WatchExtrasStore.decode(raw)
    DispatchQueue.main.async {
      self.snapshot = decoded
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
  let hotel: WidgetHotelSnapshot

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        // N79: the hotel's own photo with its logo; never its country's (Westminster over Fairmont Windsor Park looked wrong)
        if let img = WatchThumb.picture(imageKey: hotel.imageKey, regionKey: nil) {
          Color.clear.frame(height: 78)
            .overlay(Image(uiImage: img).resizable().aspectRatio(contentMode: .fill))
            .overlay(alignment: .bottomLeading) {
              if let logo = SharedArtwork.logo(hotel.logoKey) {
                BareMark(image: logo, height: 16, onPhoto: true, maxWidthFactor: 6).padding(6)
              }
            }
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        } else if let logo = SharedArtwork.logo(hotel.logoKey) {
          BareMark(image: logo, height: 18, onPhoto: true, maxWidthFactor: 6)
        }
        Text(hotel.name).font(.headline)
        Text([hotel.location, hotel.country].filter { !$0.isEmpty }.joined(separator: ", ")).font(.caption2).foregroundStyle(.secondary)
        HStack {
          Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 28, weight: .black, design: .rounded))
            .foregroundStyle(coral)
          if let gap = hotel.gapLabel {
            Text(gap)
              .font(.system(size: 11, weight: .bold))
              .padding(.horizontal, 6).padding(.vertical, 2)
              .background(Color.white.opacity(0.16), in: Capsule())
          }
        }
        Divider()
        HStack {
          VStack(alignment: .leading) {
            Text("GUESTS").font(.system(size: 9, weight: .heavy)).foregroundStyle(.secondary)
            Text(hotel.guestScore.map { "\($0)%" } ?? "—").font(.system(size: 16, weight: .black))
          }
          Spacer()
          // N79: no bare dash when a hotel has no critics' score yet
          if let critics = hotel.criticScore {
            VStack(alignment: .trailing) {
              Text("CRITICS").font(.system(size: 9, weight: .heavy)).foregroundStyle(.secondary)
              Text("\(critics)%").font(.system(size: 16, weight: .black))
            }
          }
        }
        if let ours = hotel.ourStay {
          HStack {
            Text("OUR STAY").font(.system(size: 9, weight: .heavy)).foregroundStyle(.secondary)
            Spacer()
            Text(ours).font(.system(size: 16, weight: .black))
          }
        }
        if let award = hotel.awardLabel {
          Text(award).font(.caption2).foregroundStyle(apricot)
        }
        Text("Open StayOdds on your iPhone to see more: it appears in the app switcher.")
          .font(.system(size: 10))
          .foregroundStyle(.secondary)
      }
      .padding(.horizontal, 4)
    }
    .navigationTitle("Scorecard")
    .userActivity("com.stayodds.app.hotel") { activity in
      activity.title = hotel.name
      activity.userInfo = ["url": "stayodds://hotel/\(hotel.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? hotel.id)"]
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(hotel.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? hotel.id)/")
      activity.isEligibleForHandoff = true
    }
  }
}

/// One stay in a trip: dates, nights, score, directions, and the full scorecard when we have it.
struct StopWatchView: View {
  let stop: WidgetTripStop
  let number: Int
  let known: WidgetHotelSnapshot?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        Text("STOP \(number)").font(.system(size: 10, weight: .heavy)).foregroundStyle(apricot)
        // the hotel's own brand logo, the same file the phone shows
        if let logo = SharedArtwork.logo(stop.logoKey) {
          BareMark(image: logo, height: 18, onPhoto: true, maxWidthFactor: 6)
        }
        Text(stop.name).font(.headline)
        Text([stop.location, stop.country].filter { !$0.isEmpty }.joined(separator: ", ")).font(.caption2).foregroundStyle(.secondary)
        HStack(alignment: .firstTextBaseline) {
          Text(stop.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 28, weight: .black, design: .rounded))
            .foregroundStyle(coral)
          Text("StayOdds").font(.caption2).foregroundStyle(.secondary)
        }
        Text([stop.checkInLabel.map { "Check-in \($0)" }, "\(stop.nights) night\(stop.nights == 1 ? "" : "s")"].compactMap { $0 }.joined(separator: " · "))
          .font(.system(size: 13, weight: .bold))
        if stop.lat != nil && stop.lng != nil {
          Button {
            openDirections(name: stop.name, lat: stop.lat, lng: stop.lng)
          } label: {
            Label("Directions", systemImage: "car.fill")
          }
          .tint(coral)
        }
        if let h = known {
          NavigationLink {
            HotelScoreWatchView(hotel: h)
          } label: {
            Label("Guest & critic scores", systemImage: "chart.bar.fill")
          }
        }
      }
      .padding(.horizontal, 4)
    }
    .navigationTitle(stop.name)
    .userActivity("com.stayodds.app.hotel") { activity in
      activity.title = stop.name
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(stop.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? stop.id)/")
      activity.isEligibleForHandoff = true
    }
  }
}

/// A trip header card (photo, name, score, countdown).
struct TripHeaderCard: View {
  let trip: WidgetTripSnapshot

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      let cover = trip.stops.lazy.compactMap { stop -> UIImage? in
        let safe = String(stop.id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
        return SharedArtwork.cachedPhoto(stop.imageKey ?? "h_\(safe)")
      }.first
        ?? SharedArtwork.regionPhoto(trip.regionKey)
      if let bg = cover {
        Image(uiImage: bg)
          .resizable()
          .aspectRatio(contentMode: .fill)
          .frame(height: 92)
          .clipped()
          .overlay(
            LinearGradient(colors: [Color.black.opacity(0.25), Color.black.opacity(0.82)], startPoint: .top, endPoint: .bottom)
          )
          .clipShape(RoundedRectangle(cornerRadius: 12))
      } else {
        RoundedRectangle(cornerRadius: 12)
          .fill(LinearGradient(colors: [Color(red: 0.16, green: 0.13, blue: 0.11), Color(red: 0.08, green: 0.07, blue: 0.06)], startPoint: .top, endPoint: .bottom))
          .frame(height: 92)
      }
      VStack(alignment: .leading, spacing: 3) {
        if let logo = loadWatchImage("stayodds-logo-white", ext: "png") {
          Image(uiImage: logo).resizable().aspectRatio(contentMode: .fit).frame(height: 11)
        }
        HStack(alignment: .firstTextBaseline) {
          Fit(trip.name, 14, .black, lines: 2).foregroundStyle(.white)
          Spacer(minLength: 2)
          if let score = trip.tripScore {
            Text("\(score)%")
              .font(.system(size: 15, weight: .black, design: .rounded))
              .foregroundStyle(apricot)
              .accessibilityLabel("Trip score \(score) percent")
          }
        }
        Text(trip.whenText)
          .font(.caption2)
          .foregroundStyle(apricot)
      }
      .padding(8)
    }
  }
}

/// Every stop of one trip, each tappable, plus the top-rated hotel nearby.
struct TripDetailWatchView: View {
  let trip: WidgetTripSnapshot
  let known: (String) -> WidgetHotelSnapshot?

  var body: some View {
    List {
      Section {
        TripHeaderCard(trip: trip).listRowInsets(EdgeInsets())
      }
      Section("Itinerary") {
        ForEach(Array(trip.stops.enumerated()), id: \.element.id) { idx, stop in
          NavigationLink {
            StopWatchView(stop: stop, number: idx + 1, known: known(stop.id))
          } label: {
            HStack {
              VStack(alignment: .leading, spacing: 2) {
                if let logo = SharedArtwork.logo(stop.logoKey) {
                  BareMark(image: logo, height: crest(logo, 14), onPhoto: true, maxWidthFactor: 6)
                }
                Fit("\(idx + 1). \(stop.name)", 13, .bold, lines: 3)
                Text([stop.checkInLabel, "\(stop.nights)n", stop.location].compactMap { $0 }.joined(separator: " · "))
                  .font(.caption2).foregroundStyle(.secondary)
              }
              Spacer()
              if let odds = stop.stayOdds {
                Text("\(odds)%").font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(coral)
              }
            }
          }
        }
      }
      if let top = trip.topRated {
        Section("Top-rated in \(top.country)") {
          NavigationLink {
            HotelScoreWatchView(hotel: top)
          } label: {
            HStack {
              VStack(alignment: .leading, spacing: 2) {
                if let logo = SharedArtwork.logo(top.logoKey) {
                  BareMark(image: logo, height: crest(logo, 14), onPhoto: true, maxWidthFactor: 6)
                }
                Fit(top.name, 13, .bold, lines: 2)
              }
              Spacer()
              Text(top.stayOdds.map { "\($0)%" } ?? "—")
                .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(coral)
            }
          }
        }
      }
    }
    // N79: the card above already shows the trip name in full; the title said "Grand Asia & Ma"
    .navigationTitle("Trip")
    // N4: open this trip on the iPhone (StayOdds icon in the app switcher / Lock Screen)
    .userActivity("com.stayodds.app.trip") { activity in
      activity.title = trip.name
      activity.userInfo = ["url": "stayodds://my-trips?trip=\(trip.id.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? trip.id)"]
      activity.isEligibleForHandoff = true
    }
  }
}

struct TripsWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// N148: moves the TabView on to the Flights page (the next-page pill at the foot of the list)
  var onNext: () -> Void = {}

  private func known(_ id: String) -> WidgetHotelSnapshot? {
    let s = store.snapshot
    let pool = s.shortlist + (s.nearby ?? []) + s.allTrips.compactMap { $0.topRated }
    return pool.first { $0.id == id }
  }

  var body: some View {
    NavigationStack {
      List {
        let trips = store.snapshot.allTrips
        if trips.isEmpty {
          Text(store.hasSynced
               ? "Add a trip on StayOdds iPhone to see your stops here."
               : "Open StayOdds on your iPhone to send your trips and scores to your Watch.")
            .font(.footnote)
            .foregroundStyle(.secondary)
        } else {
          ForEach(trips) { trip in
            NavigationLink {
              TripDetailWatchView(trip: trip, known: known)
            } label: {
              TripHeaderCard(trip: trip)
            }
            .listRowInsets(EdgeInsets())
          }
        }
        // N148: last row, so it shows (empty state too) when the Crown reaches the end of the list
        NextPagePill(title: "Travel", first: true, action: onNext).nextPageRow()
      }
      .navigationTitle("Trips")
    }
  }
}

/// N127: a Near you row's background: the hotel's photo, else its country's, under a dark fade
private struct NearbyRowPhoto: View {
  let hotel: WidgetHotelSnapshot
  /// 1.3.8: the country photo only when no row above already used it, so one photo never repeats down the list
  var allowRegion: Bool = true
  static func ownPhoto(_ hotel: WidgetHotelSnapshot) -> UIImage? {
    let safe = String(hotel.id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
    return SharedArtwork.cachedPhoto(hotel.imageKey ?? "h_\(safe)")
  }
  var body: some View {
    let img = Self.ownPhoto(hotel) ?? (allowRegion ? SharedArtwork.regionPhoto(hotel.regionKey) : nil)
    ZStack {
      Color(red: 0.13, green: 0.11, blue: 0.10)
      if let img {
        Color.clear.overlay(Image(uiImage: img).resizable().aspectRatio(contentMode: .fill)).clipped()
        LinearGradient(colors: [.black.opacity(0.35), .black.opacity(0.8)], startPoint: .top, endPoint: .bottom)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
  }
}

/// The best-scoring hotels near where StayOdds last saw you.
struct NearbyWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// N148: moves the TabView on to the Shortlist page
  var onNext: () -> Void = {}

  var body: some View {
    NavigationStack {
      List {
        let near = store.snapshot.nearby ?? []
        if near.isEmpty {
          Text("Open StayOdds on your iPhone with location on to see the best hotels near you.")
            .font(.footnote).foregroundStyle(.secondary)
        } else {
          let firstWithoutPhoto = near.firstIndex { NearbyRowPhoto.ownPhoto($0) == nil }
          ForEach(Array(near.enumerated()), id: \.element.id) { index, hotel in
            NavigationLink {
              HotelScoreWatchView(hotel: hotel)
            } label: {
              HStack {
                VStack(alignment: .leading, spacing: 2) {
                  // N79: the hotel's own or brand logo on each row (the list was plain grey boxes)
                  if let logo = SharedArtwork.logo(hotel.logoKey) {
                    BareMark(image: logo, height: crest(logo, 14), onPhoto: true, maxWidthFactor: 6)
                  }
                  Fit(hotel.name, 13, .bold, lines: 2)
                  Text(hotel.location).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
                Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
                  .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(coral)
                  .shadow(color: .black.opacity(0.6), radius: 2)
              }
              .padding(.vertical, 6)
            }
            // N127: each hotel on its own photo (the hotel's saved photo, else its country's bundled one), darkened for
            // the text, instead of plain grey rows (QA 12 Dec 2026, watch/06)
            .listRowBackground(NearbyRowPhoto(hotel: hotel, allowRegion: index == firstWithoutPhoto))
          }
        }
        // N148: last row (empty state too); the Shortlist after this is the last page, so it has no pill
        NextPagePill(title: "Shortlist", action: onNext).nextPageRow()
      }
      .navigationTitle("Near you")
    }
  }
}

struct ShortlistWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// moves the TabView on to the Compare page
  var onNext: () -> Void = {}

  var body: some View {
    NavigationStack {
      List {
        ForEach(store.snapshot.shortlist) { hotel in
        NavigationLink {
          HotelScoreWatchView(hotel: hotel)
        } label: {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              if let logo = SharedArtwork.logo(hotel.logoKey) {
                BareMark(image: logo, height: crest(logo, 14), onPhoto: true, maxWidthFactor: 6)
              }
              Fit(hotel.name, 13, .bold, lines: 2)
              Text(hotel.country).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
              .font(.system(size: 13, weight: .black, design: .rounded))
              .foregroundStyle(coral)
          }
        }
        }
        NextPagePill(title: "Compare", action: onNext).nextPageRow()
      }
      .navigationTitle("Shortlist")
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

  private func words(_ pair: WidgetCompareSnapshot) -> (name: String, line: String)? {
    if let c = pair.closest { return ((c.id == pair.a.id ? pair.a : pair.b).name.components(separatedBy: ",")[0], "\(c.label), \(c.detail)") }
    let a = pair.a.stayOdds ?? 0, b = pair.b.stayOdds ?? 0
    guard a != b else { return nil }
    return ((a > b ? pair.a : pair.b).name.components(separatedBy: ",")[0], "StayOdds winner, +\(abs(a - b))")
  }

  var body: some View {
    NavigationStack {
      let pair = store.snapshot.compare
      let screen = WKInterfaceDevice.current().screenBounds.size
      ScrollView {
        VStack(alignment: .leading, spacing: 8) {
          if let pair {
            let pins = pair.pins
            if !pins.isEmpty {
              WatchCompareMap(pins: pins, size: CGSize(width: screen.width, height: (screen.height * 0.47).rounded()))
                .ignoresSafeArea(edges: .horizontal)
              HStack(alignment: .center, spacing: 9) {
                if let far = pair.apart(miles: store.snapshot.miles ?? (Locale.current.measurementSystem != .metric)) {
                  VStack(alignment: .leading, spacing: 0) {
                    Text(far).font(.system(size: 17, weight: .black, design: .rounded))
                    Text("apart").font(.system(size: 12, weight: .bold)).foregroundStyle(.secondary)
                  }
                  .fixedSize()
                }
                if let w = words(pair) {
                  VStack(alignment: .leading, spacing: 1) {
                    Fit(w.name, 14, .bold, lines: 2)
                    // one row where it fits, else two: never cut short
                    ViewThatFits(in: .horizontal) {
                      Text(w.line).font(.system(size: 12, weight: .semibold)).fixedSize()
                      Text(w.line).font(.system(size: 11, weight: .semibold)).fixedSize()
                      Text(w.line).font(.system(size: 12, weight: .semibold)).lineLimit(2)
                    }
                    .foregroundStyle(apricot)
                  }
                }
              }
              .padding(.horizontal, 10)
              .accessibilityElement(children: .combine)
            }
            ForEach([pair.a, pair.b]) { hotel in
              NavigationLink { HotelScoreWatchView(hotel: hotel) } label: { row(hotel) }.buttonStyle(.plain).padding(.horizontal, 6)
            }
            if !pair.pins.isEmpty { Text(WatchSatellite.credit).font(.system(size: 10)).foregroundStyle(.secondary).padding(.horizontal, 10) }
          } else {
            Text("Compare two hotels in StayOdds on your iPhone and they show here on the map.")
              .font(.footnote).foregroundStyle(.secondary).padding(.horizontal, 10)
          }
        }
        .padding(.bottom, 10)
      }
      .navigationTitle("Compare")
    }
  }

  private func row(_ hotel: WidgetHotelSnapshot) -> some View {
    HStack {
      VStack(alignment: .leading, spacing: 2) {
        if let logo = SharedArtwork.logo(hotel.logoKey) { BareMark(image: logo, height: crest(logo, 14), onPhoto: true, maxWidthFactor: 6) }
        Fit(hotel.name, 13, .bold, lines: 2)
        Text(hotel.location).font(.caption2).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
      }
      Spacer()
      Text(hotel.stayOdds.map { "\($0)%" } ?? "—").font(.system(size: 15, weight: .black, design: .rounded)).foregroundStyle(apricot)
        .shadow(color: .black.opacity(0.6), radius: 2)
    }
    .padding(.horizontal, 11).padding(.vertical, 9)
    .frame(maxWidth: .infinity, minHeight: 58)
    .background(NearbyRowPhoto(hotel: hotel))
  }
}

struct FlightsWatchView: View {
  @ObservedObject var store: WatchDataStore
  /// N148: moves the TabView on to the Taxi card page
  var onNext: () -> Void = {}
  @State private var timerRunning = false
  @State private var timerStart = Date()
  @State private var elapsedSeconds: Int = 0
  private let ticker = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

  /// the next flight with a departure time, for the plane-on-a-curve card
  private var nextFlight: WidgetFlightSnapshot? {
    let all = (store.snapshot.legs ?? store.snapshot.flights ?? []).filter { ($0.mode ?? "flight") == "flight" }
    let now = Date()
    return all.filter { ($0.arrivalDate ?? $0.departureDate?.addingTimeInterval(4 * 3600) ?? .distantPast) > now }
      .sorted { ($0.departureDate ?? .distantFuture) < ($1.departureDate ?? .distantFuture) }
      .first
  }

  private var formattedTimer: String {
    let h = elapsedSeconds / 3600
    let m = (elapsedSeconds % 3600) / 60
    let s = elapsedSeconds % 60
    return String(format: "%02d:%02d:%02d", h, m, s)
  }

  /// the airline's logo and the flight number, with the flight's length at the end where there is room
  private func gettingAroundHead(_ fl: WidgetFlightSnapshot, length: Bool) -> some View {
    HStack(spacing: 6) {
      if let logo = SharedArtwork.logo(fl.airlineLogoKey) {
        // N79: logos sized from their own shape, wide ones capped at 52 pt
        let aspect = logo.size.height > 0 ? logo.size.width / logo.size.height : 1
        let lw = min(52, 13 * aspect)
        Image(uiImage: logo).resizable().scaledToFit().frame(width: lw, height: lw / aspect)
          .padding(.horizontal, 5).padding(.vertical, 3).background(Capsule().fill(Color.white))
      } else {
        Image(systemName: fl.symbolName).foregroundStyle(apricot)
      }
      Text(fl.flightCode).font(.system(size: 14, weight: .black)).lineLimit(1).fixedSize()
      Spacer(minLength: 0)
      if length, let dur = fl.duration { Text(dur).lineLimit(1).fixedSize().font(.caption2).foregroundStyle(.secondary) }
    }
  }

  var body: some View {
    NavigationStack {
      List {
        if let next = nextFlight {
          Section {
            WatchFlightPath(flight: next, regionKey: next.regionKey)
              .listRowInsets(EdgeInsets())
          }
        }
        // N170: "We're delayed" on the Watch, until take-off
        // shown near departure, and always while a delay you set is on, so it can be taken off (Oliver 19 Dec: "no way
        // to remove the delay on the watch if you hit it by mistake")
        if let next = nextFlight, let dep = next.departureDate, store.manualDelay(for: next) > 0 || (Date() > dep.addingTimeInterval(-3 * 3600) && Date() < max(dep.addingTimeInterval(3 * 3600), next.arrivalDate ?? dep)) {
          Section(store.manualDelay(for: next) > 0 ? "Delayed \(store.manualDelay(for: next)) min (yours)" : "Running late? Set a delay") {
            if store.manualDelay(for: next) > 0 {
              Button("Remove my delay", role: .destructive) { store.setManualDelay(0, for: next) }
                .font(.system(size: 15, weight: .heavy))
            }
            HStack(spacing: 6) {
              ForEach([15, 30, 60], id: \.self) { m in
                // at most 3 hours in all, however often it's tapped (Oliver 19 Dec: LO 1285 ended up "departs 01:30")
                Button("+\(m)") { store.setManualDelay(min(180, max(store.manualDelay(for: next), next.delayMinutes ?? 0) + m), for: next) }
                  .font(.system(size: 14, weight: .heavy))
                  .frame(maxWidth: .infinity)
                  // a bordered style gives each button its own tap: in a List row plain buttons ALL fire on one tap, so
                  // "+60" added 15 + 30 + 60 (found 20 Dec on the Ultra simulator; LO 1285's watch said "departs 01:30")
                  .buttonStyle(.bordered)
                  .buttonBorderShape(.capsule)
                  .tint(Color(red: 0.984, green: 0.749, blue: 0.141))
              }
            }
          }
        }
        Section("Flight Timer") {
          VStack(alignment: .leading, spacing: 6) {
            Text(formattedTimer)
              .font(.system(size: 24, weight: .black, design: .monospaced))
              .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
            HStack(spacing: 8) {
              Button(timerRunning ? "Pause" : "Start") {
                if !timerRunning {
                  timerStart = Date().addingTimeInterval(TimeInterval(-elapsedSeconds))
                  // first start: the flight goes on the iPhone's Lock Screen and Dynamic Island too
                  if elapsedSeconds == 0 { store.startFlightOnPhone() }
                }
                timerRunning.toggle()
              }
              .buttonStyle(.bordered) // own tap each: plain buttons in one List row all fire together (20 Dec)
              .tint(Color(red: 0.910, green: 0.314, blue: 0.102))
              if elapsedSeconds > 0 {
                Button("Reset") {
                  timerRunning = false
                  elapsedSeconds = 0
                }
                .buttonStyle(.bordered)
              }
            }
          }
          .padding(.vertical, 4)
        }

        Section("Getting around") {
          let flights = store.snapshot.legs ?? store.snapshot.flights ?? []
          if flights.isEmpty {
            Text("Add flights, seaplanes, boats or transfers in StayOdds Trips (or import a booking) to see them here.")
              .font(.footnote)
              .foregroundStyle(.secondary)
          } else {
            ForEach(flights) { fl in
              VStack(alignment: .leading, spacing: 4) {
                // the flight number is never cut ("TG…"): on a small watch the length goes on its own line
                ViewThatFits(in: .horizontal) {
                  gettingAroundHead(fl, length: true)
                  VStack(alignment: .leading, spacing: 2) {
                    gettingAroundHead(fl, length: false)
                    if let dur = fl.duration { Text(dur).font(.caption2).foregroundStyle(.secondary) }
                  }
                }
                Text(fl.route)
                  .font(.caption)
                  .foregroundStyle(.white.opacity(0.85))
                if let departing = fl.departingLine {
                  Text(departing)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(.white)
                }
                if let landing = fl.arrivingLine {
                  Text(landing)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(apricot)
                }
                if let d = fl.departureDate, d > Date() {
                  HStack(spacing: 3) { Text("In"); WatchCountdown(to: d, now: Date()) }
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .foregroundStyle(apricot)
                } else if fl.dateLabel != nil || fl.departTime != nil {
                  Text([fl.dateLabel, fl.departTime].compactMap { $0 }.joined(separator: " · "))
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                }
                if let seat = fl.seat {
                  Text("Seat \(seat)").font(.caption2).foregroundStyle(.secondary)
                }
                if let badge = fl.starlinkBadge {
                  Text(badge)
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(Color(red: 0.369, green: 0.918, blue: 0.831))
                    .padding(.horizontal, 6).padding(.vertical, 2)
                    .background(Color(red: 0.08, green: 0.22, blue: 0.20), in: Capsule())
                }
              }
              .padding(.vertical, 2)
            }
          }
        }
        // N148: last row, outside the sections, so it reads as the way on rather than another leg
        NextPagePill(title: "Taxi card", action: onNext).nextPageRow()
      }
      .navigationTitle("Travel")
    .userActivity("com.stayodds.app.flight", isActive: timerRunning) { activity in
      activity.title = "Flight"
      activity.userInfo = ["url": "stayodds://live-flight"]
      activity.isEligibleForHandoff = true
    }
      .onReceive(ticker) { _ in
        if timerRunning {
          elapsedSeconds = max(0, Int(Date().timeIntervalSince(timerStart)))
        }
      }
    }
  }
}

/// N11: the flight as a plane on a straight line (same design as the complications): LHR ⟶ BKK, the flown part in
/// the flight's colour, departs-in / lands-in countdown. Redraws every 30 seconds.
struct WatchFlightPath: View {
  let flight: WidgetFlightSnapshot
  /// the plane and flown line in the flight's colour, as on the complications and Wear OS (Oliver 19 Dec): green on
  /// time, amber 15+ min late, red 45+
  /// only the timetable so far, nothing live (N254). Its countdown is white: the grey vanished on the photo (29 Dec 2026)
  private var timetableOnly: Bool {
    (flight.delayMinutes ?? 0) < 5 && flight.liveKnown != true && (flight.mode == nil || flight.mode == "flight") && (flight.departureDate ?? .distantPast) > Date()
  }
  private var pathTint: Color {
    let d = flight.delayMinutes ?? 0
    // no flight colour until live data has said how it is doing (N254)
    if timetableOnly { return Color(red: 0.541, green: 0.498, blue: 0.459) }
    return d >= 45 ? Color(red: 1, green: 0.318, blue: 0.278) : d >= 15 ? Color(red: 1, green: 0.639, blue: 0.102) : Color(red: 0.204, green: 0.780, blue: 0.435)
  }
  /** C+: the destination's picture behind the card (bundled region artwork on the Watch) */
  var regionKey: String? = nil

  var body: some View {
    TimelineView(.periodic(from: .now, by: 30)) { ctx in
      let now = ctx.date
      let dep = flight.departureDate
      let arr = flight.arrivalDate
      let p: Double = {
        guard let d = dep, let a = arr, a > d else { return 0 }
        return min(1, max(0, now.timeIntervalSince(d) / a.timeIntervalSince(d)))
      }()
      VStack(alignment: .leading, spacing: 4) {
        HStack {
          if SharedArtwork.logo(flight.airlineLogoKey) != nil || SharedArtwork.logo(flight.aircraftLogoKey) != nil {
            FlightLogoStrip(airlineKey: flight.airlineLogoKey, aircraftKey: flight.aircraftLogoKey, aircraft: nil, height: 11)
          } else {
            Image(systemName: "airplane").font(.system(size: 10, weight: .black)).foregroundStyle(apricot)
          }
          Text(flight.flightCode).font(.system(size: 11, weight: .heavy)).foregroundStyle(apricot)
          Spacer()
          if let badge = flight.starlinkBadge {
            Text(badge).font(.system(size: 9, weight: .bold)).foregroundStyle(Color(red: 0.369, green: 0.918, blue: 0.831))
          }
        }
        // the complications' straight line, the whole width of the card with the codes under its ends (Oliver 24 Dec, as on
        // Wear OS): on the old curve the plane sat on the code before take-off
        GeometryReader { geo in
          let w = geo.size.width, y = geo.size.height / 2, r: CGFloat = 8.5
          let x = r + (w - 2 * r) * p
          ZStack {
            Path { path in path.move(to: CGPoint(x: x, y: y)); path.addLine(to: CGPoint(x: w, y: y)) }
              .stroke(Color.white.opacity(0.45), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [2, 4]))
            if p > 0 {
              Path { path in path.move(to: CGPoint(x: 1.5, y: y)); path.addLine(to: CGPoint(x: x, y: y)) }
                .stroke(pathTint, style: StrokeStyle(lineWidth: 3, lineCap: .round))
            }
            ZStack {
              Circle().fill(pathTint).frame(width: 2 * r, height: 2 * r)
              Image(systemName: "airplane").font(.system(size: 9.5, weight: .black)).foregroundStyle(.white)
            }
            .position(x: x, y: y)
          }
        }
        .frame(height: 19)
        HStack {
          Text(flight.fromCode ?? "").font(.system(size: 17, weight: .black, design: .rounded))
          Spacer()
          Text(flight.toCode ?? "").font(.system(size: 17, weight: .black, design: .rounded))
        }
        if let d = dep, d > now {
          HStack(spacing: 4) {
            // N127: white with a shadow (grey .secondary vanished on the destination photo, QA 12 Dec 2026)
            Text("Departs in").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.92)).shadow(color: .black.opacity(0.7), radius: 2)
            WatchCountdown(to: d, now: now).font(.system(size: 14, weight: .black, design: .rounded)).foregroundStyle(timetableOnly ? .white : pathTint).shadow(color: .black.opacity(0.7), radius: 2).monospacedDigit()
          }
        } else if let a = arr, a > now {
          HStack(spacing: 4) {
            Text("Lands in").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.92)).shadow(color: .black.opacity(0.7), radius: 2)
            WatchCountdown(to: a, now: now).font(.system(size: 14, weight: .black, design: .rounded)).foregroundStyle(pathTint).monospacedDigit()
          }
          // N250: where the plane is, how high and how fast (two short lines on a small screen)
          if (dep ?? .distantFuture) <= now, let p = flight.plane?.current(now) {
            VStack(alignment: .leading, spacing: 1) {
              if let w = p.place(now) { Text(w).font(.system(size: 13, weight: .heavy)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8) }
              let up = [p.height, p.speed].compactMap { $0 }.joined(separator: " · ")
              if !up.isEmpty { Text(up).font(.system(size: 12, weight: .bold)).monospacedDigit().foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8) }
              if !p.old(now), let g = p.toGo { Text(g).font(.system(size: 11, weight: .bold)).monospacedDigit().foregroundStyle(.white.opacity(0.85)).lineLimit(1) }
            }
            .shadow(color: .black.opacity(0.7), radius: 2)
          }
        }
        if let departing = flight.departingLine {
          Text(departing).font(.system(size: 10, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
        }
        if let landing = flight.arrivingLine {
          Text(landing).font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.8)).lineLimit(2)
        }
        // home's clock now, while the flight or the Watch is on another clock (1.5.3, Oliver 20 Dec: "the local time of
        // the origin of the app remains visible at all times")
        if let tz = flight.homeZoneIfAway {
          HStack(spacing: 3) {
            Text("\(flight.homeName ?? "Home") now").foregroundStyle(.white.opacity(0.8))
            Text(now, format: WidgetFlightSnapshot.homeClockStyle(tz)).foregroundStyle(apricot).monospacedDigit()
          }
          .font(.system(size: 11, weight: .bold)).lineLimit(1)
        }
      }
      .padding(10)
      .background(
        ZStack {
          Color(red: 0.08, green: 0.07, blue: 0.06)
          // only the destination's own picture (never a stand-in from somewhere else)
          if let img = SharedArtwork.regionPhoto(regionKey) {
            Color.clear.overlay(Image(uiImage: img).resizable().aspectRatio(contentMode: .fill)).clipped()
            LinearGradient(colors: [.black.opacity(0.55), .black.opacity(0.35), .black.opacity(0.85)], startPoint: .top, endPoint: .bottom)
          }
        }
        .clipShape(RoundedRectangle(cornerRadius: 14))
      )
    }
  }
}

/// The pages of the Watch app, top to bottom (the Digital Crown moves between them)
enum WatchPage: Hashable {
  case trips, flights, taxi, bedside, nearby, shortlist, compare
}

/// N148 (Oliver 14 Dec, option A of the mock-up): a small "Flights ⌄" pill at the foot of every page but the last.
/// Nobody could tell the Watch app has seven pages, and the Crown felt inconsistent: the long pages (Trips, Flights,
/// Nearby) scroll their own list first and only then move on. As the last row of those lists the pill appears just as
/// the Crown is about to change page, which explains it; on the fixed pages (taxi, bedside) it sits in the bottom safe
/// area. Tapping it moves on too. "1 of 7 · " on the first page says how many there are. No permanent page marker of our
/// own: watchOS already shows its page indicator beside the Crown while it turns, and .verticalPage has no setting to
/// keep it up (.indexViewStyle only applies to the horizontal .page style), so a second marker would only clash with it.
struct NextPagePill: View {
  let title: String
  /// the first page adds a dim "1 of 7 · "
  var first: Bool = false
  /// the bedside clock's own version: dim amber on near-black, so it never lights up a dark room
  var bedside: Bool = false
  /// hidden in Always On (bedside: the room is dark; taxi: the card goes white on black for the driver)
  var hideInAlwaysOn: Bool = false
  let action: () -> Void
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    if !(hideInAlwaysOn && dim) {
      let ink: Color = bedside ? bedsideAmber : .white
      Button {
        withAnimation(.easeInOut(duration: 0.35)) { action() }
      } label: {
        HStack(spacing: 0) {
          if first {
            Text("1 of 7 · ").foregroundStyle(ink.opacity(0.45))
          }
          Text(title).foregroundStyle(ink.opacity(bedside ? 0.8 : 0.92))
          Image(systemName: "chevron.down")
            .font(.system(size: 10, weight: .heavy))
            .foregroundStyle(bedside ? bedsideAmber : apricot)
            .padding(.leading, 5)
        }
        .font(.system(size: 12, weight: .semibold, design: .rounded))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(Capsule().fill(bedside ? Color(red: 0.071, green: 0.047, blue: 0.024) : Color(red: 0.122, green: 0.122, blue: 0.133)))
        .overlay(Capsule().strokeBorder(bedside ? bedsideAmber.opacity(0.2) : Color(white: 0.2), lineWidth: 1))
        .opacity(bedside ? 0.55 : 1)
        .contentShape(Capsule())
      }
      .buttonStyle(.plain)
      .frame(maxWidth: .infinity)
      .accessibilityLabel("Next page, \(title)")
    }
  }
}

extension View {
  /// N148: the pill as a list's last row, with no row platter behind it
  func nextPageRow() -> some View {
    self
      .listRowBackground(Color.clear)
      .listRowInsets(EdgeInsets(top: 8, leading: 0, bottom: 4, trailing: 0))
  }
}

@main
struct StayOddsWatchApp: App {
  @StateObject private var store = WatchDataStore()
  @State private var page: WatchPage = .trips
  /// when a complication last opened a page (that page wins over "open on the flight")
  @State private var linkedAt = Date.distantPast
  /// open a page now and once more just after, so a cold start can't drop it
  private func go(_ p: WatchPage) {
    page = p
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { page = p }
  }

  var body: some Scene {
    WindowGroup {
      // N148: each page but the last gets a closure to the next one, for its next-page pill (the pill animates it)
      TabView(selection: $page) {
        TripsWatchView(store: store, onNext: { page = .flights }).tag(WatchPage.trips)
        FlightsWatchView(store: store, onNext: { page = .taxi }).tag(WatchPage.flights)
        TaxiCardPage(store: store, onNext: { page = .bedside }).tag(WatchPage.taxi)
        BedsideClockPage(store: store, onNext: { page = .nearby }).tag(WatchPage.bedside)
        NearbyWatchView(store: store, onNext: { page = .shortlist }).tag(WatchPage.nearby)
        ShortlistWatchView(store: store, onNext: { page = .compare }).tag(WatchPage.shortlist)
        CompareWatchView(store: store).tag(WatchPage.compare)
      }
      .tabViewStyle(.verticalPage)
      // while you're travelling (3 h before a flight leaves until 1 h after it lands) the app opens on the flight, above
      // the hotel (Oliver 19 Dec: "if you're flying, the flight information should be the top")
      // set again a moment later: on a cold start the page view ignores a change made as it appears (20 Dec watch sim:
      // it opened on Trips mid-flight, and a complication's link to the taxi card landed on Trips)
      .onAppear { if travelling(store.snapshot) { go(.flights) } }
      .onReceive(NotificationCenter.default.publisher(for: WKApplication.didBecomeActiveNotification)) { _ in
        if travelling(store.snapshot), Date().timeIntervalSince(linkedAt) > 3 { go(.flights) }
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
      .onChange(of: page) { _, now in
        WKApplication.shared().isAutorotating = (now == .taxi)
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

/// N79 (Oliver 9 Dec: Watch said "Departs in 5089:54:35"): a ticking timer only inside the last 24 hours;
/// then "30 h" up to 3 days, then "45 days", then "6 months", so each flight in a list reads differently.
struct WatchCountdown: View {
  let to: Date
  let now: Date
  var body: some View {
    let secs = to.timeIntervalSince(now)
    if secs < 86_400 {
      Text(to, style: .timer)
    } else {
      // calendar days, the same count the trip card uses ("In 213 days")
      let cal = Calendar.current
      let days = max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: to)).day ?? 1)
      if secs >= 7 * 86_400 {
        // two months or more away: months, then years, as in the app (Oliver, 27 Dec 2026)
        Text(farWords(days, from: now))
      } else {
        // a day to a week: days and hours ("2d 10h"), never "58 h" (Oliver 20 Dec), as the phone's Flights page
        let h = Int(secs / 3_600)
        Text(h % 24 == 0 ? "\(h / 24)d" : "\(h / 24)d \(h % 24)h")
      }
    }
  }
}


/// N79: hotel page photo, decoded at Watch size (under 120,000 pixels) so it stays light on memory.
enum WatchThumb {
  static func picture(imageKey: String?, regionKey: String?) -> UIImage? {
    var url: URL? = nil
    if let k = imageKey, !k.isEmpty,
       let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) {
      let u = base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(k).jpg")
      if FileManager.default.fileExists(atPath: u.path) { url = u }
    }
    if url == nil, let r = regionKey, !r.isEmpty {
      let k = r.replacingOccurrences(of: "-", with: "_")
      url = Bundle.main.url(forResource: "region_\(k)", withExtension: "jpg") ?? Bundle.main.url(forResource: "widget_\(k)", withExtension: "jpg")
    }
    guard let url, let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                 kCGImageSourceThumbnailMaxPixelSize: 440,
                                 kCGImageSourceCreateThumbnailWithTransform: true]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    return UIImage(cgImage: cg)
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
      ViewThatFits(in: .vertical) {
        ForEach(Self.fits, id: \.id) { f in
          card(size: f.size, driverOnly: f.driverOnly)
            .frame(width: geo.size.width)
            .fixedSize(horizontal: false, vertical: true)
        }
        ScrollView {
          card(size: 20).frame(width: geo.size.width)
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
        Image(systemName: "car.fill").font(.system(size: 12, weight: .bold)).foregroundStyle(accent)
        Text(head)
          .font(.system(size: 14, weight: .heavy))
          .foregroundStyle(accent)
          .lineLimit(2)
          .minimumScaleFactor(0.7)
        Spacer(minLength: 4)
        TaxiLogo(key: stop.logoKey, ink: ink)
      }
      .environment(\.layoutDirection, TaxiWords.isRightToLeft(head != "Please take me to" ? lang : nil) ? .rightToLeft : .leftToRight)

      VStack(alignment: .leading, spacing: max(3, size * 0.15)) {
        Text(big)
          .font(.system(size: size, weight: .heavy))
          .minimumScaleFactor(0.85)
          .fixedSize(horizontal: false, vertical: true)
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
          Text(stop.name).font(.system(size: 13, weight: .bold)).foregroundStyle(ink.opacity(0.75))
        }
        if !place.isEmpty {
          Text(place).font(.system(size: 12, weight: .medium)).foregroundStyle(ink.opacity(0.6))
        }
        if extra?.translated == true {
          Label("Name translated on iPhone", systemImage: "character.bubble")
            .font(.system(size: 10, weight: .semibold))
            .foregroundStyle(ink.opacity(0.5))
        }
      }
      }
    }
    // clear of the page dots down the right side: the logo and a long name ran into them (29 Dec 2026)
    .padding(.leading, 6)
    .padding(.trailing, 15)
    .padding(.vertical, 2)
  }
}

/// The Taxi page: tonight's hotel straight away, with a button to show another hotel of the trip.
struct TaxiCardPage: View {
  @ObservedObject var store: WatchDataStore
  /// N148: moves the TabView on to the Bedside clock page
  var onNext: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @State private var pickedId: String? = nil
  @State private var choosing = false

  var body: some View {
    let trip = WatchStay.trip(store.snapshot, demo: true)
    let stop = pickedId.flatMap { id in trip?.stops.first { $0.id == id } } ?? WatchStay.current(store.snapshot, demo: true)
    let bg: Color = stop != nil && !dim ? .white : .black

    NavigationStack {
      Group {
        if let stop {
          TaxiCardView(stop: stop, extra: store.extras?.stay(stop.id))
            // 1.3.8: the "another hotel" button sits under the card, not in the toolbar. A toolbar item on
            // this page (NavigationStack inside the vertical-page TabView) hit a UINavigationBar layout
            // assertion and closed the app as soon as the page showed a trip with more than one hotel.
            // N148: the next-page pill shares this bottom inset, so it never covers the card (the card's text just
            // picks a size that fits above it) and turns with the screen when the wrist turns for the driver. Side by
            // side with "Other hotels" when both fit, else stacked. Hidden in Always On / wrist down, so the driver
            // sees only the card.
            .safeAreaInset(edge: .bottom, spacing: 2) {
              let many = (trip?.stops.count ?? 0) > 1
              let pill = NextPagePill(title: "Bedside clock", hideInAlwaysOn: true, action: onNext)
              // always one row: stacked, the two buttons lay over the hotel's English name as soon as a card had a local
              // name and address (Capella Bangkok, 29 Dec 2026). The page's own colour behind them, so a long card
              // scrolls away under them and never shows through.
              ViewThatFits(in: .horizontal) {
                ForEach(["Other hotels", "Hotels", ""], id: \.self) { word in
                  HStack(spacing: 4) {
                    if many { otherHotelsButton(word) }
                    pill
                  }
                  .fixedSize(horizontal: true, vertical: false)
                }
              }
              .frame(maxWidth: .infinity)
              .padding(.top, 2)
              .background(bg)
            }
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
                      Fit(st.name, 14, .bold, lines: 2)
                      Text([st.checkInLabel, st.location].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.caption2).foregroundStyle(.secondary)
                    }
                  }
                }
              }
              .navigationTitle("Taxi to")
            }
        } else {
          VStack(spacing: 8) {
            Image(systemName: "car.fill").font(.system(size: 26, weight: .bold)).foregroundStyle(apricot)
            Text("Taxi card").font(.headline)
            Text(store.hasSynced
                 ? "Add a trip on StayOdds iPhone and your hotel shows here in the local language, ready for the driver."
                 : "Open StayOdds on your iPhone to send your trip to your Watch.")
              .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
          }
          .padding(.horizontal, 6)
          // N148: the empty state keeps the pill too
          .frame(maxHeight: .infinity)
          .safeAreaInset(edge: .bottom, spacing: 2) {
            NextPagePill(title: "Bedside clock", hideInAlwaysOn: true, action: onNext)
          }
        }
      }
      .containerBackground(bg, for: .navigation)
    }
    .containerBackground(bg, for: .tabView)
    .userActivity("com.stayodds.app.hotel", isActive: stop != nil) { activity in
      guard let stop else { return }
      activity.title = stop.name
      activity.webpageURL = URL(string: "https://stayodds.com/hotel/\(stop.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? stop.id)/")
      activity.isEligibleForHandoff = true
    }
  }

  /// "Other hotels" under the card (1.3.8), beside the N148 pill: as many words as the watch has room for, else its icon
  private func otherHotelsButton(_ word: String) -> some View {
    Button { choosing = true } label: {
      HStack(spacing: 4) {
        Image(systemName: "list.bullet")
        if !word.isEmpty { Text(word) }
      }
      .font(.system(size: 12, weight: .semibold))
      .foregroundStyle(dim ? apricot : taxiCoral)
      .lineLimit(1)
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
  /// N148: moves the TabView on to the Nearby page
  var onNext: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    // 1.3.8: a NavigationStack of its own, so hiding its bar really hides the system time (it repeated the big clock)
    NavigationStack {
      clockFace
        // N148: the pill in dim amber on near-black, pinned to the bottom and gone in Always On / Nightstand dimming,
        // so it never lights up a dark room. Outside the clock's combined accessibility element, so it stays a button.
        .safeAreaInset(edge: .bottom, spacing: 0) {
          NextPagePill(title: "Nearby", bedside: true, hideInAlwaysOn: true, action: onNext)
        }
    }
      .containerBackground(Color.black, for: .tabView)
  }

  private var clockFace: some View {
    // 1.3.8: the demo trip when it is the only trip, the same as the taxi card (said "Add a trip" next to it)
    let stop = WatchStay.current(store.snapshot, demo: true)
    let zone = store.hotelZone(for: stop)

    return TimelineView(.everyMinute) { ctx in
      let now = ctx.date
      let morning = Self.morning(now: now, zone: zone)
      let day = store.forecast(for: stop)?.days.first { $0.date == morning.date }
      let clock = Self.clock(now, zone: zone)
      let awayFromHome = zone.secondsFromGMT(for: now) != TimeZone.current.secondsFromGMT(for: now)

      VStack(spacing: 0) {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
          Text(clock.time)
            .font(.system(size: 64, weight: .light, design: .rounded))
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.5)
          if let ampm = clock.ampm {
            Text(ampm).font(.system(size: 15, weight: .medium, design: .rounded))
          }
        }
        Text(Self.dayLine(now, zone: zone))
          .font(.system(size: 13, weight: .semibold))
          .opacity(0.6)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        if awayFromHome, let stop, !stop.location.isEmpty {
          Text("\(stop.location) time")
            .font(.system(size: 11, weight: .medium))
            .opacity(0.45)
            .lineLimit(1)
        }

        Spacer(minLength: 6)

        if day?.sunrise != nil || day?.maxC != nil {
          HStack(alignment: .top, spacing: 14) {
            if let sunrise = day?.sunrise {
              VStack(spacing: 1) {
                Image(systemName: "sunrise.fill").font(.system(size: 14))
                Text(sunrise).font(.system(size: 17, weight: .medium, design: .rounded)).monospacedDigit()
                Text("Sunrise").font(.system(size: 10, weight: .semibold)).opacity(0.6)
              }
            }
            if let temps = WatchTemp.range(max: day?.maxC, min: day?.minC) {
              let words = WatchWeatherWords.of(day?.code)
              VStack(spacing: 1) {
                Image(systemName: words.symbol).font(.system(size: 14))
                Text(temps).font(.system(size: 17, weight: .medium, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                Text(Self.weatherLine(morning.label, words.label, rain: day?.rainPct))
                  .font(.system(size: 10, weight: .semibold)).opacity(0.6).lineLimit(1).minimumScaleFactor(0.7)
              }
            }
          }
          .symbolRenderingMode(.monochrome)
        }

        Spacer(minLength: 6)

        if let stop {
          HStack(spacing: 5) {
            TaxiLogo(key: stop.logoKey, ink: bedsideAmber, height: 11)
            Fit(stop.name, 11, .semibold)
          }
          .opacity(0.5)
        } else {
          Text("Add a trip on iPhone for your hotel's time and weather")
            .font(.system(size: 10, weight: .medium)).opacity(0.45)
            .multilineTextAlignment(.center)
        }
      }
      .foregroundStyle(bedsideAmber)
      .opacity(dim ? 0.6 : 0.92)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .task(id: "\(stop?.id ?? "")|\(morning.date)") {
        await store.refreshWeatherIfNeeded(stop: stop, morning: morning.date)
      }
    }
    .containerBackground(Color.black, for: .navigation)
    // N127: the system time repeated the big clock at the top (QA 12 Dec 2026, watch/05)
    .toolbar(.hidden, for: .navigationBar)
    .persistentSystemOverlays(.hidden)
    .accessibilityElement(children: .combine)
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
