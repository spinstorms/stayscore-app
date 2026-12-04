import SwiftUI
import UIKit
import WidgetKit

// Watch face complications. The Watch app saves the snapshot the iPhone sends into the Watch's App Group, and these
// read it from there. Before the first sync they show a plain StayOdds mark, never sample data.

private let orange = Color(red: 1.0, green: 0.549, blue: 0.353)

struct WatchComplicationEntry: TimelineEntry {
  let date: Date
  let snapshot: StayOddsWidgetSnapshot?
}

struct WatchComplicationProvider: TimelineProvider {
  func placeholder(in context: Context) -> WatchComplicationEntry {
    WatchComplicationEntry(date: Date(), snapshot: .placeholder)
  }

  func getSnapshot(in context: Context, completion: @escaping (WatchComplicationEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced() ?? (context.isPreview ? .placeholder : nil)
    completion(WatchComplicationEntry(date: Date(), snapshot: snap))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WatchComplicationEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    let now = Date()
    var entries = [WatchComplicationEntry(date: now, snapshot: snap)]
    // refresh at each upcoming hour so countdowns tick over without the phone
    for h in 1...6 {
      if let d = Calendar.current.date(byAdding: .hour, value: h, to: now) {
        entries.append(WatchComplicationEntry(date: d, snapshot: snap))
      }
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

/// N3 + N6: in the Smart Stack (and on faces that show backgrounds) each complication sits on the hotel's own photo,
/// darkened so the score reads; with no photo yet, the dark StayOdds card. On tinted faces Apple shows it see-through.
struct ComplicationBackdrop: View {
  let photoKey: String?
  /** the destination's bundled photo when the hotel's own photo hasn't reached the Watch */
  var regionKey: String? = nil
  var body: some View {
    ZStack {
      Color(red: 0.078, green: 0.071, blue: 0.063)
      if let img = SharedArtwork.cachedPhoto(photoKey) ?? SharedArtwork.regionPhoto(regionKey) {
        Image(uiImage: img)
          .resizable()
          .scaledToFill()
          .opacity(0.9)
        // brighter photo: only a light shade behind the text so the hotel or destination shows clearly
        LinearGradient(colors: [Color.black.opacity(0.45), Color.black.opacity(0.08), Color.black.opacity(0.5)], startPoint: .leading, endPoint: .trailing)
      }
    }
  }
}

/// On the watch FACE Apple removes the container background (it shows only in the Smart Stack). On full-colour faces
/// the rectangular complication still draws its own content in colour, so the photo goes in as content there.
private struct FacePhoto: ViewModifier {
  @Environment(\.showsWidgetContainerBackground) private var shows
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.widgetFamily) private var family
  let photoKey: String?
  let regionKey: String?
  func body(content: Content) -> some View {
    if !shows && mode == .fullColor && family == .accessoryRectangular {
      content.background(ComplicationBackdrop(photoKey: photoKey, regionKey: regionKey).clipShape(RoundedRectangle(cornerRadius: 10)))
    } else {
      content
    }
  }
}

private extension View {
  func facePhoto(photoKey: String?, regionKey: String?) -> some View {
    modifier(FacePhoto(photoKey: photoKey, regionKey: regionKey))
  }
}

/// The photo each complication uses: the next trip's first hotel, your top saved hotel, the nearest top hotel.
private func photoKey(id: String?, imageKey: String?) -> String? {
  if let k = imageKey, !k.isEmpty { return k }
  guard let id = id else { return nil }
  // same naming as the app's widgetImageKey(): h_<id with odd characters as _>
  let safe = String(id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
  return "h_\(safe)"
}

private func tripPhotoKey(_ s: StayOddsWidgetSnapshot?) -> String? {
  guard let stop = s?.upcomingTrip?.stops.first else { return nil }
  return photoKey(id: stop.id, imageKey: stop.imageKey)
}

private func pct(_ v: Int?) -> String { v.map { "\($0)%" } ?? "—" }

private func countdown(to date: Date?, from now: Date) -> String? {
  guard let date = date else { return nil }
  let secs = date.timeIntervalSince(now)
  if secs <= 0 { return "now" }
  let hours = Int(secs / 3600)
  if hours < 1 { return "\(max(1, Int(secs / 60)))m" }
  if hours < 48 { return "\(hours)h" }
  return "\(hours / 24)d"
}

// MARK: - 1. Trip: days to go and the trip score

struct TripComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let trip = entry.snapshot?.upcomingTrip
    let days = trip?.daysUntil
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack {
          Text("STAYODDS TRIP").font(.system(size: 11, weight: .heavy)).foregroundStyle(orange)
          Spacer()
          if let score = trip?.tripScore {
            Text("\(score)%").font(.system(size: 12, weight: .black, design: .rounded))
          }
        }
        Text(trip?.name ?? "Plan a trip").font(.system(size: 13, weight: .black)).lineLimit(1)
        Text(days.map { "In \($0) days · \(trip?.stopCount ?? 0) stops" } ?? (trip == nil ? "Open StayOdds on iPhone" : "\(trip?.stopCount ?? 0) stops"))
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    case .accessoryInline:
      if let d = days {
        Label("\(d)d · \(trip?.name ?? "StayOdds trip")", systemImage: "suitcase.rolling")
      } else {
        Label(trip?.name ?? "StayOdds", systemImage: "suitcase.rolling")
      }
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(days.map { "\($0)d" } ?? pct(trip?.tripScore))
            .font(.system(size: 16, weight: .black, design: .rounded))
            .minimumScaleFactor(0.6)
          Text(days != nil ? "TRIP" : "SCORE").font(.system(size: 7.5, weight: .heavy))
        }
      }
      .widgetLabel(trip?.tripScore.map { "Trip score \($0)%" } ?? trip?.name ?? "StayOdds")
    }
  }
}

struct TripComplication: Widget {
  let kind = "StayOddsWatchTripCountdown"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      TripComplicationView(entry: entry).facePhoto(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey) }
    }
    .configurationDisplayName("Trip countdown")
    .description("See the days to your next trip and its StayOdds trip score.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 2. Hotel score: your top saved hotel

/// The hotel the Hotel Score complication shows. Oliver 4 Dec: with two trips planned and nothing saved it said
/// "Save a hotel" (the only fallback was a top-rated pick near the trip, and Iceland has none), so the order is:
/// your top saved hotel, then the best-scoring hotel of your next trip, then the trip's top-rated pick, then the
/// best near you. Only with none of those does it ask you to save one.
struct HotelPick {
  let id: String?
  let name: String
  let stayOdds: Int?
  let detail: String
  let imageKey: String?
  let regionKey: String?

  static func resolve(_ s: StayOddsWidgetSnapshot?) -> HotelPick? {
    guard let s else { return nil }
    func scores(_ h: WidgetHotelSnapshot) -> String {
      if let g = h.guestScore, let c = h.criticScore { return "Guests \(g)% · Critics \(c)%" }
      if let g = h.guestScore { return "Guests \(g)% · \(h.location)" }
      if let c = h.criticScore { return "Critics \(c)% · \(h.location)" }
      return h.location
    }
    func pick(_ h: WidgetHotelSnapshot, _ detail: String) -> HotelPick {
      HotelPick(id: h.id, name: h.name, stayOdds: h.stayOdds, detail: detail, imageKey: h.imageKey, regionKey: h.regionKey)
    }
    if let h = s.shortlist.first { return pick(h, scores(h)) }
    for trip in s.allTrips {
      if let st = trip.stops.max(by: { ($0.stayOdds ?? -1) < ($1.stayOdds ?? -1) }) {
        let when = trip.daysUntil.map { $0 == 0 ? "Today" : "In \($0) days" }
        return HotelPick(id: st.id, name: st.name, stayOdds: st.stayOdds,
                         detail: [when, trip.name].compactMap { $0 }.joined(separator: " · "),
                         imageKey: st.imageKey, regionKey: st.regionKey ?? trip.regionKey)
      }
    }
    if let h = s.upcomingTrip?.topRated { return pick(h, scores(h)) }
    if let h = s.nearby?.first { return pick(h, h.location) }
    return nil
  }

  var photoKeyValue: String? { photoKey(id: id, imageKey: imageKey) }
}

struct HotelScoreComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let top = HotelPick.resolve(entry.snapshot)
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack {
          Text("STAYODDS").font(.system(size: 11, weight: .heavy)).foregroundStyle(orange)
          Spacer()
          if let odds = top?.stayOdds {
            Text("\(odds)%").font(.system(size: 13, weight: .black, design: .rounded))
          }
        }
        Text(top?.name ?? (entry.snapshot == nil ? "Open StayOdds on iPhone" : "Save a hotel")).font(.system(size: 13, weight: .bold)).lineLimit(1).minimumScaleFactor(0.8)
        Text(top?.detail ?? "Its score shows here")
          .font(.system(size: 11))
          .foregroundStyle(.secondary)
          .lineLimit(1).minimumScaleFactor(0.8)
      }
    case .accessoryInline:
      Label([top?.stayOdds.map { "\($0)%" }, top?.name ?? "StayOdds"].compactMap { $0 }.joined(separator: " "), systemImage: "star.fill")
    default:
      Gauge(value: Double(top?.stayOdds ?? 0), in: 0...100) {
        Text("ODDS")
      } currentValueLabel: {
        Text(top?.stayOdds.map { "\($0)" } ?? "—").font(.system(size: 15, weight: .black, design: .rounded))
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(orange)
      .widgetLabel(top?.name ?? "StayOdds")
    }
  }
}

struct HotelScoreComplication: Widget {
  let kind = "StayOddsWatchPinnedHotel"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      let top = HotelPick.resolve(entry.snapshot)
      HotelScoreComplicationView(entry: entry).facePhoto(photoKey: top?.photoKeyValue, regionKey: top?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: top?.photoKeyValue, regionKey: top?.regionKey) }
    }
    .configurationDisplayName("Hotel score")
    .description("See your top saved hotel's StayOdds score, or your next trip's best hotel.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 3. Next leg: flight, seaplane, boat, train or drive

struct NextLegComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let entry: WatchComplicationEntry

  var body: some View {
    let leg = entry.snapshot?.nextLeg
    let left = countdown(to: leg?.departureDate, from: entry.date)
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack {
          // full-colour faces show the airline's own logo; tinted faces keep the plain symbol
          if renderingMode == .fullColor, let logo = SharedArtwork.logo(leg?.airlineLogoKey) {
            Image(uiImage: logo).resizable().scaledToFit().frame(height: 10)
              .padding(.horizontal, 4).padding(.vertical, 2).background(Capsule().fill(Color.white))
          } else {
            Image(systemName: leg?.symbolName ?? "airplane").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          }
          Text(leg?.flightCode.isEmpty == false ? leg!.flightCode : (leg?.modeLabel.uppercased() ?? "NEXT LEG"))
            .font(.system(size: 11, weight: .black))
            .foregroundStyle(orange)
            .lineLimit(1)
          Spacer()
          if let left = left {
            Text(left).font(.system(size: 11, weight: .bold, design: .rounded))
          }
        }
        Text(leg?.route ?? "Add travel in StayOdds").font(.system(size: 12.5, weight: .bold)).lineLimit(1)
        Text([leg?.dateLabel, leg?.departTime, leg?.seat.map { "Seat \($0)" }].compactMap { $0 }.joined(separator: " · "))
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    case .accessoryInline:
      Label("\(leg?.route ?? "StayOdds")\(left.map { " · \($0)" } ?? "")", systemImage: leg?.symbolName ?? "airplane")
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 1) {
          Image(systemName: leg?.symbolName ?? "airplane").font(.system(size: 12, weight: .bold))
          Text(left ?? "—").font(.system(size: 11, weight: .black, design: .rounded)).minimumScaleFactor(0.6)
        }
      }
      .widgetLabel(leg?.route ?? "Next leg")
    }
  }
}

struct NextLegComplication: Widget {
  let kind = "StayOddsWatchFlightStarlink"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      NextLegComplicationView(entry: entry).facePhoto(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey) }
    }
    .configurationDisplayName("Next leg")
    .description("Count down to your next flight, seaplane, boat, train or drive.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 4. Best odds near you

struct NearMeComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let top = entry.snapshot?.nearby?.first
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack {
          Image(systemName: "location.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          Text("BEST NEAR YOU").font(.system(size: 11, weight: .heavy)).foregroundStyle(orange)
          Spacer()
          Text(pct(top?.stayOdds)).font(.system(size: 13, weight: .black, design: .rounded))
        }
        Text(top?.name ?? "Open StayOdds nearby").font(.system(size: 13, weight: .bold)).lineLimit(1)
        Text(top.map { $0.location } ?? "Turn on location in StayOdds")
          .font(.system(size: 11))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    case .accessoryInline:
      Label("\(pct(top?.stayOdds)) \(top?.name ?? "Best near you")", systemImage: "location.fill")
    default:
      Gauge(value: Double(top?.stayOdds ?? 0), in: 0...100) {
        Image(systemName: "location.fill")
      } currentValueLabel: {
        Text(top?.stayOdds.map { "\($0)" } ?? "—").font(.system(size: 15, weight: .black, design: .rounded))
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(orange)
      .widgetLabel(top?.name ?? "Best near you")
    }
  }
}

struct NearMeComplication: Widget {
  let kind = "StayOddsWatchNearMe"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      NearMeComplicationView(entry: entry).facePhoto(photoKey: photoKey(id: entry.snapshot?.nearby?.first?.id, imageKey: entry.snapshot?.nearby?.first?.imageKey), regionKey: entry.snapshot?.nearby?.first?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: photoKey(id: entry.snapshot?.nearby?.first?.id, imageKey: entry.snapshot?.nearby?.first?.imageKey), regionKey: entry.snapshot?.nearby?.first?.regionKey) }
    }
    .configurationDisplayName("Best near you")
    .description("See the highest-scoring hotel near you.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

@main
struct StayOddsWatchWidgetsBundle: WidgetBundle {
  var body: some Widget {
    TripComplication()
    HotelScoreComplication()
    NextLegComplication()
    NearMeComplication()
  }
}
