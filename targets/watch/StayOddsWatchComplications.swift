import SwiftUI
import WidgetKit

struct WatchComplicationEntry: TimelineEntry {
  let date: Date
  let snapshot: StayOddsWidgetSnapshot
}

struct WatchComplicationProvider: TimelineProvider {
  func placeholder(in context: Context) -> WatchComplicationEntry {
    WatchComplicationEntry(date: Date(), snapshot: .placeholder)
  }
  func getSnapshot(in context: Context, completion: @escaping (WatchComplicationEntry) -> Void) {
    completion(WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.load()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<WatchComplicationEntry>) -> Void) {
    let entry = WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.load())
    let next = Calendar.current.date(byAdding: .hour, value: 3, to: Date()) ?? Date().addingTimeInterval(10800)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

// MARK: - 1. Trip Countdown Complication (Circular, Corner, Rectangular, Inline)
struct TripCountdownComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let trip = entry.snapshot.upcomingTrip
    let days = trip?.daysUntil
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        Text("STAYODDS TRIP")
          .font(.system(size: 9, weight: .heavy))
          .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
        Text(trip?.name ?? "Plan a Trip")
          .font(.system(size: 13, weight: .black))
          .lineLimit(1)
        if let d = days {
          Text("In \(d) days · \(trip?.stopCount ?? 0) stops")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(.secondary)
        } else {
          Text("\(trip?.stopCount ?? 0) luxury stops")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      if let d = days {
        Label("\(d)d · \(trip?.name ?? "StayOdds Trip")", systemImage: "airplane")
      } else {
        Label("\(trip?.stopCount ?? 0) stops · \(trip?.name ?? "StayOdds")", systemImage: "globe")
      }
    default: // accessoryCircular & accessoryCorner
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(days.map { "\($0)d" } ?? "\(trip?.stopCount ?? 0)")
            .font(.system(size: 16, weight: .black, design: .rounded))
          Text(days != nil ? "TRIP" : "STOPS")
            .font(.system(size: 7.5, weight: .heavy))
        }
      }
      .widgetLabel(trip?.name ?? "StayOdds Trip")
    }
  }
}

struct TripCountdownComplication: Widget {
  let kind = "StayOddsWatchTripCountdown"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      TripCountdownComplicationView(entry: entry)
    }
    .configurationDisplayName("Trip Countdown")
    .description("Countdown to your next StayOdds trip across Circular, Corner, Rectangular & Inline watch faces.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 2. Pinned Hotel StayOdds Complication (Circular, Corner, Rectangular, Inline)
struct PinnedHotelComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let top = entry.snapshot.shortlist.first
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        HStack {
          Text("STAYODDS")
            .font(.system(size: 9, weight: .heavy))
            .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
          Spacer()
          Text(top?.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 12, weight: .black, design: .rounded))
        }
        Text(top?.name ?? "Shortlist a Hotel")
          .font(.system(size: 13, weight: .bold))
          .lineLimit(1)
        Text("G \(top?.guestScore.map { "\($0)%" } ?? "—") · C \(top?.criticScore.map { "\($0)%" } ?? "—")")
          .font(.system(size: 10.5))
          .foregroundStyle(.secondary)
      }
    case .accessoryInline:
      Label("\(top?.stayOdds.map { "\($0)%" } ?? "—") \(top?.name ?? "StayOdds")", systemImage: "star.fill")
    default: // accessoryCircular & accessoryCorner
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(top?.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 15, weight: .black, design: .rounded))
          Text("ODDS").font(.system(size: 7.5, weight: .heavy))
        }
      }
      .widgetLabel(top?.name ?? "StayOdds")
    }
  }
}

struct PinnedHotelComplication: Widget {
  let kind = "StayOddsWatchPinnedHotel"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      PinnedHotelComplicationView(entry: entry)
    }
    .configurationDisplayName("Pinned Hotel Score")
    .description("Your top shortlisted hotel's StayOdds score and Guest vs. Critic split.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 3. Next Flight & Starlink Wi-Fi Complication (Circular, Rectangular, Inline)
struct FlightStarlinkComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let flight = (entry.snapshot.flights ?? StayOddsWidgetSnapshot.placeholder.flights ?? []).first
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        HStack {
          Text(flight?.flightCode ?? "FLIGHT")
            .font(.system(size: 11, weight: .black))
            .foregroundStyle(Color(red: 1.0, green: 0.549, blue: 0.353))
          Spacer()
          if let dur = flight?.duration {
            Text(dur).font(.system(size: 10, weight: .bold)).foregroundStyle(.secondary)
          }
        }
        Text(flight?.route ?? "Add a trip flight")
          .font(.system(size: 12.5, weight: .bold))
          .lineLimit(1)
        Text(flight?.starlinkBadge ?? "Tap to time flight")
          .font(.system(size: 10, weight: .semibold))
          .foregroundStyle(flight?.starlinkBadge != nil ? Color(red: 0.369, green: 0.918, blue: 0.831) : .secondary)
          .lineLimit(1)
      }
    case .accessoryInline:
      Label(
        "\(flight?.flightCode ?? "Flight") · \(flight?.starlinkStatus == "live" ? "Starlink" : (flight?.route ?? "StayOdds"))",
        systemImage: "airplane"
      )
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 1) {
          Image(systemName: "airplane").font(.system(size: 12, weight: .bold))
          Text(flight?.flightCode.prefix(6) ?? "FLY")
            .font(.system(size: 9, weight: .black, design: .rounded))
        }
      }
      .widgetLabel(flight?.starlinkBadge ?? flight?.route ?? "StayOdds Flight")
    }
  }
}

struct FlightStarlinkComplication: Widget {
  let kind = "StayOddsWatchFlightStarlink"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      FlightStarlinkComplicationView(entry: entry)
    }
    .configurationDisplayName("Flight & Starlink")
    .description("Shows your upcoming trip flight, duration, and Starlink Wi-Fi availability.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}
