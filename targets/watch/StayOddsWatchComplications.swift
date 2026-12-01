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

struct TripCountdownComplication: Widget {
  let kind = "StayOddsWatchTripCountdown"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      let days = entry.snapshot.upcomingTrip?.daysUntil
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(days.map { "\($0)d" } ?? "\(entry.snapshot.upcomingTrip?.stopCount ?? 0)")
            .font(.system(size: 16, weight: .black, design: .rounded))
          Text("TRIP").font(.system(size: 8, weight: .heavy))
        }
      }
      .widgetLabel(entry.snapshot.upcomingTrip?.name ?? "StayOdds Trip")
    }
    .configurationDisplayName("Trip Countdown")
    .description("Countdown to your next StayOdds luxury trip.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner])
  }
}

struct PinnedHotelComplication: Widget {
  let kind = "StayOddsWatchPinnedHotel"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      let top = entry.snapshot.shortlist.first
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(top?.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 15, weight: .black, design: .rounded))
          Text("ODDS").font(.system(size: 8, weight: .heavy))
        }
      }
      .widgetLabel(top?.name ?? "StayOdds")
    }
    .configurationDisplayName("Pinned Hotel Score")
    .description("StayOdds score badge for your top shortlisted hotel.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner])
  }
}
