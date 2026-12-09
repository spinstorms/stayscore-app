import SwiftUI
import ImageIO
import UIKit
import WatchConnectivity
import Combine
import WidgetKit
import MapKit
import CoreLocation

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
    DispatchQueue.main.async {
      self.snapshot = loaded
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

  private func applyRawJson(_ raw: String) {
    if let defaults = UserDefaults(suiteName: stayOddsAppGroup) {
      defaults.set(raw, forKey: stayOddsSnapshotKey)
    }
    // refresh the watch face complications with the new data
    WidgetCenter.shared.reloadAllTimelines()
    guard let data = raw.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data) else { return }
    DispatchQueue.main.async {
      self.snapshot = decoded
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
          Text(trip.name).font(.system(size: 14, weight: .black)).foregroundStyle(.white).lineLimit(2)
          Spacer(minLength: 2)
          if let score = trip.tripScore {
            Text("\(score)%")
              .font(.system(size: 15, weight: .black, design: .rounded))
              .foregroundStyle(apricot)
              .accessibilityLabel("Trip score \(score) percent")
          }
        }
        Text(trip.daysUntil.map { "In \($0) days · \(trip.stopCount) stop\(trip.stopCount == 1 ? "" : "s")" } ?? "\(trip.stopCount) stop\(trip.stopCount == 1 ? "" : "s")")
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
                  BareMark(image: logo, height: 14, onPhoto: true, maxWidthFactor: 6)
                }
                Text("\(idx + 1). \(stop.name)").font(.system(size: 13, weight: .bold)).lineLimit(2)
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
                  BareMark(image: logo, height: 14, onPhoto: true, maxWidthFactor: 6)
                }
                Text(top.name).font(.system(size: 13, weight: .bold)).lineLimit(2)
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
      }
      .navigationTitle("Trips")
    }
  }
}

/// The best-scoring hotels near where StayOdds last saw you.
struct NearbyWatchView: View {
  @ObservedObject var store: WatchDataStore

  var body: some View {
    NavigationStack {
      List {
        let near = store.snapshot.nearby ?? []
        if near.isEmpty {
          Text("Open StayOdds on your iPhone with location on to see the best hotels near you.")
            .font(.footnote).foregroundStyle(.secondary)
        } else {
          ForEach(near) { hotel in
            NavigationLink {
              HotelScoreWatchView(hotel: hotel)
            } label: {
              HStack {
                VStack(alignment: .leading, spacing: 2) {
                  // N79: the hotel's own or brand logo on each row (the list was plain grey boxes)
                  if let logo = SharedArtwork.logo(hotel.logoKey) {
                    BareMark(image: logo, height: 14, onPhoto: true, maxWidthFactor: 6)
                  }
                  Text(hotel.name).font(.system(size: 13, weight: .bold)).lineLimit(2)
                  Text(hotel.location).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
                Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
                  .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(coral)
              }
            }
          }
        }
      }
      .navigationTitle("Near you")
    }
  }
}

struct ShortlistWatchView: View {
  @ObservedObject var store: WatchDataStore

  var body: some View {
    NavigationStack {
      List(store.snapshot.shortlist) { hotel in
        NavigationLink {
          HotelScoreWatchView(hotel: hotel)
        } label: {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              if let logo = SharedArtwork.logo(hotel.logoKey) {
                BareMark(image: logo, height: 14, onPhoto: true, maxWidthFactor: 6)
              }
              Text(hotel.name).font(.system(size: 13, weight: .bold)).lineLimit(2)
              Text(hotel.country).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
              .font(.system(size: 13, weight: .black, design: .rounded))
              .foregroundStyle(coral)
          }
        }
      }
      .navigationTitle("Shortlist")
    }
  }
}

struct FlightsWatchView: View {
  @ObservedObject var store: WatchDataStore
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

  var body: some View {
    NavigationStack {
      List {
        if let next = nextFlight {
          Section {
            WatchFlightPath(flight: next, regionKey: store.snapshot.upcomingTrip?.regionKey)
              .listRowInsets(EdgeInsets())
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
              .tint(Color(red: 0.910, green: 0.314, blue: 0.102))
              if elapsedSeconds > 0 {
                Button("Reset") {
                  timerRunning = false
                  elapsedSeconds = 0
                }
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
                HStack {
                  if let logo = SharedArtwork.logo(fl.airlineLogoKey) {
                    // N79: logos sized from their own shape, wide ones capped at 52 pt, so "SQ 949" and "13h 05m" stay on one line
                    let aspect = logo.size.height > 0 ? logo.size.width / logo.size.height : 1
                    let lw = min(52, 13 * aspect)
                    Image(uiImage: logo).resizable().scaledToFit().frame(width: lw, height: lw / aspect)
                      .padding(.horizontal, 5).padding(.vertical, 3).background(Capsule().fill(Color.white))
                  } else {
                    Image(systemName: fl.symbolName).foregroundStyle(apricot)
                  }
                  Text(fl.flightCode)
                    .font(.system(size: 14, weight: .black))
                    .lineLimit(1).minimumScaleFactor(0.8).layoutPriority(1)
                  Spacer()
                  if let dur = fl.duration {
                    Text(dur)
                      .lineLimit(1).fixedSize()
                      .font(.caption2)
                      .foregroundStyle(.secondary)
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
                if let landing = fl.landingLine {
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

/// N11: the flight as a plane on a curve (same design as the iPhone Live Activity): LHR ⟶ BKK, the flown part in
/// coral, the plane tilted along the path, departs-in / lands-in countdown. Redraws every 30 seconds.
struct WatchFlightPath: View {
  let flight: WidgetFlightSnapshot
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
        HStack(alignment: .center, spacing: 6) {
          Text(flight.fromCode ?? "").font(.system(size: 17, weight: .black, design: .rounded))
          GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let start = CGPoint(x: 3, y: h - 3), end = CGPoint(x: w - 3, y: h - 3), ctrl = CGPoint(x: w / 2, y: -h * 0.5)
            let pt = CGPoint(
              x: (1 - p) * (1 - p) * start.x + 2 * (1 - p) * p * ctrl.x + p * p * end.x,
              y: (1 - p) * (1 - p) * start.y + 2 * (1 - p) * p * ctrl.y + p * p * end.y
            )
            let dx = 2 * (1 - p) * (ctrl.x - start.x) + 2 * p * (end.x - ctrl.x)
            let dy = 2 * (1 - p) * (ctrl.y - start.y) + 2 * p * (end.y - ctrl.y)
            ZStack {
              Path { path in path.move(to: start); path.addQuadCurve(to: end, control: ctrl) }
                .stroke(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [2, 4]))
              Path { path in path.move(to: start); path.addQuadCurve(to: end, control: ctrl) }
                .trim(from: 0, to: p)
                .stroke(coral, style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
              ZStack {
                Circle().fill(coral).frame(width: 16, height: 16)
                Image(systemName: "airplane").font(.system(size: 8, weight: .black)).foregroundStyle(.white)
                  .rotationEffect(.radians(atan2(Double(dy), Double(dx))))
              }
              .position(pt)
            }
          }
          .frame(height: 26)
          Text(flight.toCode ?? "").font(.system(size: 17, weight: .black, design: .rounded))
        }
        if let d = dep, d > now {
          HStack(spacing: 4) {
            Text("Departs in").font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary)
            WatchCountdown(to: d, now: now).font(.system(size: 14, weight: .black, design: .rounded)).foregroundStyle(apricot).monospacedDigit()
          }
        } else if let a = arr, a > now {
          HStack(spacing: 4) {
            Text("Lands in").font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary)
            WatchCountdown(to: a, now: now).font(.system(size: 14, weight: .black, design: .rounded)).foregroundStyle(apricot).monospacedDigit()
          }
        }
        if let departing = flight.departingLine {
          Text(departing).font(.system(size: 10, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
        }
        if let landing = flight.landingLine {
          Text(landing).font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.8)).lineLimit(2)
        }
      }
      .padding(10)
      .background(
        ZStack {
          Color(red: 0.08, green: 0.07, blue: 0.06)
          // only the destination's own picture (never a stand-in from somewhere else)
          if let img = SharedArtwork.regionPhoto(regionKey) {
            Color.clear.overlay(Image(uiImage: img).resizable().aspectRatio(contentMode: .fill)).clipped()
            LinearGradient(colors: [.black.opacity(0.55), .black.opacity(0.15), .black.opacity(0.85)], startPoint: .top, endPoint: .bottom)
          }
        }
        .clipShape(RoundedRectangle(cornerRadius: 14))
      )
    }
  }
}

@main
struct StayOddsWatchApp: App {
  @StateObject private var store = WatchDataStore()

  var body: some Scene {
    WindowGroup {
      TabView {
        TripsWatchView(store: store)
        FlightsWatchView(store: store)
        NearbyWatchView(store: store)
        ShortlistWatchView(store: store)
      }
      .tabViewStyle(.verticalPage)
    }
  }
}


/// N79 (Oliver 9 Dec: Watch said "Departs in 5089:54:35"): a ticking timer only inside the last 24 hours;
/// then "30 h" up to 3 days, then "212 days" (months only past a year), so each flight in a list reads differently.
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
      if days > 365 {
        Text("\(Int((Double(days) / 30.44).rounded())) months")
      } else if secs >= 72 * 3_600 {
        Text("\(days) days")
      } else {
        Text("\(Int(secs / 3_600)) h")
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
