import SwiftUI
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
          VStack(alignment: .trailing) {
            Text("CRITICS").font(.system(size: 9, weight: .heavy)).foregroundStyle(.secondary)
            Text(hotel.criticScore.map { "\($0)%" } ?? "—").font(.system(size: 16, weight: .black))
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
      if let bg = loadWatchImage("widget_\(trip.regionKey ?? "maldives")", ext: "jpg") ?? loadWatchImage("widget_maldives", ext: "jpg") {
        Image(uiImage: bg)
          .resizable()
          .aspectRatio(contentMode: .fill)
          .frame(height: 92)
          .clipped()
          .overlay(
            LinearGradient(colors: [Color.black.opacity(0.25), Color.black.opacity(0.82)], startPoint: .top, endPoint: .bottom)
          )
          .clipShape(RoundedRectangle(cornerRadius: 12))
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
              Text(top.name).font(.system(size: 13, weight: .bold)).lineLimit(2)
              Spacer()
              Text(top.stayOdds.map { "\($0)%" } ?? "—")
                .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(coral)
            }
          }
        }
      }
    }
    .navigationTitle(trip.name)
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
                VStack(alignment: .leading, spacing: 1) {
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
            VStack(alignment: .leading, spacing: 1) {
              Text(hotel.name).font(.system(size: 13, weight: .bold)).lineLimit(1)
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

  private var formattedTimer: String {
    let h = elapsedSeconds / 3600
    let m = (elapsedSeconds % 3600) / 60
    let s = elapsedSeconds % 60
    return String(format: "%02d:%02d:%02d", h, m, s)
  }

  var body: some View {
    NavigationStack {
      List {
        Section("Flight Timer") {
          VStack(alignment: .leading, spacing: 6) {
            Text(formattedTimer)
              .font(.system(size: 24, weight: .black, design: .monospaced))
              .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
            HStack(spacing: 8) {
              Button(timerRunning ? "Pause" : "Start") {
                if !timerRunning {
                  timerStart = Date().addingTimeInterval(TimeInterval(-elapsedSeconds))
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
                  Image(systemName: fl.symbolName).foregroundStyle(apricot)
                  Text(fl.flightCode)
                    .font(.system(size: 14, weight: .black))
                  Spacer()
                  if let dur = fl.duration {
                    Text(dur)
                      .font(.caption2)
                      .foregroundStyle(.secondary)
                  }
                }
                Text(fl.route)
                  .font(.caption)
                  .foregroundStyle(.white.opacity(0.85))
                if let landing = fl.landingLine {
                  Text(landing)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(apricot)
                }
                if let d = fl.departureDate, d > Date() {
                  Text(d, style: .relative)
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
      .onReceive(ticker) { _ in
        if timerRunning {
          elapsedSeconds = max(0, Int(Date().timeIntervalSince(timerStart)))
        }
      }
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
