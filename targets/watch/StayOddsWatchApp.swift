import SwiftUI
import WatchConnectivity
import Combine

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
            VStack(alignment: .leading, spacing: 4) {
              Text("UPCOMING TRIP")
                .font(.system(size: 10, weight: .heavy))
                .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
              Text(trip.name)
                .font(.headline)
              if let days = trip.daysUntil {
                Text("In \(days) days · \(trip.stopCount) stops")
                  .font(.caption2)
                  .foregroundStyle(.secondary)
              } else {
                Text("\(trip.stopCount) luxury stops")
                  .font(.caption2)
                  .foregroundStyle(.secondary)
              }
            }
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

@main
struct StayOddsWatchApp: App {
  @StateObject private var store = WatchDataStore()

  var body: some Scene {
    WindowGroup {
      TabView {
        TripsWatchView(store: store)
        ShortlistWatchView(store: store)
      }
      .tabViewStyle(.verticalPage)
    }
  }
}
