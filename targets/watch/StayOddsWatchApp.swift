import SwiftUI
import UIKit
import WatchConnectivity
import Combine

private func loadWatchImage(_ name: String, ext: String) -> UIImage? {
  guard let path = Bundle.main.path(forResource: name, ofType: ext) else { return nil }
  return UIImage(contentsOfFile: path)
}

final class WatchDataStore: NSObject, ObservableObject, WCSessionDelegate {
  @Published var snapshot: StayOddsWidgetSnapshot = SnapshotStore.load()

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
    let loaded = SnapshotStore.load()
    DispatchQueue.main.async {
      self.snapshot = loaded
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
    guard let data = raw.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data) else { return }
    DispatchQueue.main.async {
      self.snapshot = decoded
    }
  }
}

struct TripsWatchView: View {
  @ObservedObject var store: WatchDataStore

  var body: some View {
    NavigationStack {
      List {
        if let trip = store.snapshot.upcomingTrip {
          Section {
            ZStack(alignment: .bottomLeading) {
              if let bg = loadWatchImage("widget_maldives", ext: "jpg") {
                Image(uiImage: bg)
                  .resizable()
                  .aspectRatio(contentMode: .fill)
                  .frame(height: 92)
                  .clipped()
                  .overlay(
                    LinearGradient(
                      colors: [Color.black.opacity(0.25), Color.black.opacity(0.82)],
                      startPoint: .top,
                      endPoint: .bottom
                    )
                  )
                  .clipShape(RoundedRectangle(cornerRadius: 12))
              }
              VStack(alignment: .leading, spacing: 3) {
                if let logo = loadWatchImage("stayodds-logo-white", ext: "png") {
                  Image(uiImage: logo)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
                    .frame(height: 11)
                }
                Text(trip.name)
                  .font(.system(size: 14, weight: .black))
                  .foregroundStyle(.white)
                  .lineLimit(2)
                if let days = trip.daysUntil {
                  Text("In \(days) days · \(trip.stopCount) stops")
                    .font(.caption2)
                    .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
                } else {
                  Text("\(trip.stopCount) luxury stops")
                    .font(.caption2)
                    .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
                }
              }
              .padding(8)
            }
            .listRowInsets(EdgeInsets())
          }

          Section("Itinerary Stops") {
            ForEach(Array(trip.stops.enumerated()), id: \.element.id) { idx, stop in
              HStack {
                VStack(alignment: .leading, spacing: 2) {
                  Text("\(idx + 1). \(stop.name)")
                    .font(.system(size: 13, weight: .bold))
                    .lineLimit(2)
                  Text("\(stop.location) · \(stop.nights)n")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                }
                Spacer()
                if let odds = stop.stayOdds {
                  Text("\(odds)%")
                    .font(.system(size: 13, weight: .black, design: .rounded))
                    .foregroundStyle(Color(red: 0.910, green: 0.314, blue: 0.102))
                }
              }
            }
          }
        } else {
          Text("Add a trip on StayOdds iPhone to see your stops here.")
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
      }
      .navigationTitle("Trips")
    }
  }
}

struct ShortlistWatchView: View {
  @ObservedObject var store: WatchDataStore

  var body: some View {
    NavigationStack {
      List(store.snapshot.shortlist) { hotel in
        NavigationLink {
          ScrollView {
            VStack(alignment: .leading, spacing: 8) {
              Text(hotel.name).font(.headline)
              Text(hotel.country).font(.caption2).foregroundStyle(.secondary)
              HStack {
                Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
                  .font(.system(size: 28, weight: .black, design: .rounded))
                  .foregroundStyle(Color(red: 0.910, green: 0.314, blue: 0.102))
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
              if let award = hotel.awardLabel {
                Text(award).font(.caption2).foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
              }
            }
            .padding(.horizontal, 4)
          }
          .navigationTitle("Scorecard")
        } label: {
          HStack {
            VStack(alignment: .leading, spacing: 1) {
              Text(hotel.name).font(.system(size: 13, weight: .bold)).lineLimit(1)
              Text(hotel.country).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Text(hotel.stayOdds.map { "\($0)%" } ?? "—")
              .font(.system(size: 13, weight: .black, design: .rounded))
              .foregroundStyle(Color(red: 0.910, green: 0.314, blue: 0.102))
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

        Section("Trip Flights") {
          let flights = store.snapshot.flights ?? StayOddsWidgetSnapshot.placeholder.flights ?? []
          if flights.isEmpty {
            Text("Add a flight leg in StayOdds Trips to see flight times & Starlink Wi-Fi status here.")
              .font(.footnote)
              .foregroundStyle(.secondary)
          } else {
            ForEach(flights) { fl in
              VStack(alignment: .leading, spacing: 4) {
                HStack {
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
      .navigationTitle("Flights")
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
        ShortlistWatchView(store: store)
      }
      .tabViewStyle(.verticalPage)
    }
  }
}
