import AppIntents
import SwiftUI
import WidgetKit

// MARK: - Brand Palette
private enum Brand {
  static let espresso = Color(red: 0.114, green: 0.098, blue: 0.086)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let sand = Color(red: 0.980, green: 0.965, blue: 0.941)
}

// MARK: - 1. Trip Countdown & Itinerary Widget (Smart Stack High Priority when <= 7 days)
struct TripCountdownEntry: TimelineEntry {
  let date: Date
  let trip: WidgetTripSnapshot?
  let relevance: TimelineEntryRelevance?
}

struct TripCountdownProvider: TimelineProvider {
  func placeholder(in context: Context) -> TripCountdownEntry {
    TripCountdownEntry(date: Date(), trip: StayOddsWidgetSnapshot.placeholder.upcomingTrip, relevance: TimelineEntryRelevance(score: 100))
  }

  func getSnapshot(in context: Context, completion: @escaping (TripCountdownEntry) -> Void) {
    let snap = SnapshotStore.load()
    let rel: TimelineEntryRelevance? = (snap.upcomingTrip?.isUrgent == true) ? TimelineEntryRelevance(score: 100) : TimelineEntryRelevance(score: 25)
    completion(TripCountdownEntry(date: Date(), trip: snap.upcomingTrip, relevance: rel))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TripCountdownEntry>) -> Void) {
    let snap = SnapshotStore.load()
    let rel: TimelineEntryRelevance? = (snap.upcomingTrip?.isUrgent == true) ? TimelineEntryRelevance(score: 100) : TimelineEntryRelevance(score: 25)
    let entry = TripCountdownEntry(date: Date(), trip: snap.upcomingTrip, relevance: rel)
    let next = Calendar.current.date(byAdding: .hour, value: 3, to: Date()) ?? Date().addingTimeInterval(10800)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct TripCountdownWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: TripCountdownEntry

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: 1) {
            Text(entry.trip?.daysUntil.map { "\($0)d" } ?? "\(entry.trip?.stopCount ?? 0)")
              .font(.system(size: 16, weight: .black, design: .rounded))
            Text(entry.trip?.daysUntil != nil ? "TRIP" : "STOPS")
              .font(.system(size: 8, weight: .bold))
          }
        }
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 2) {
          Text("STAYODDS TRIP").font(.system(size: 9, weight: .heavy)).foregroundStyle(.secondary)
          Text(entry.trip?.name ?? "Plan a Trip").font(.system(size: 13, weight: .bold)).lineLimit(1)
          if let days = entry.trip?.daysUntil {
            Text("In \(days) days · \(entry.trip?.stopCount ?? 0) stops").font(.system(size: 11))
          } else {
            Text("\(entry.trip?.stopCount ?? 0) luxury stops").font(.system(size: 11))
          }
        }
      case .systemMedium:
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              Text("3D TRIP PLANNER").font(.system(size: 10, weight: .heavy)).foregroundStyle(Brand.apricot)
              Text(entry.trip?.name ?? "Plan Your Trip").font(.system(size: 17, weight: .black)).foregroundStyle(.white).lineLimit(1)
            }
            Spacer()
            if let days = entry.trip?.daysUntil {
              VStack(spacing: 0) {
                Text("\(days)").font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(.white)
                Text("DAYS").font(.system(size: 8, weight: .heavy)).foregroundStyle(.white.opacity(0.85))
              }
              .padding(.horizontal, 10).padding(.vertical, 5)
              .background(Brand.coral, in: RoundedRectangle(cornerRadius: 12))
            }
          }
          if let stops = entry.trip?.stops.prefix(3), !stops.isEmpty {
            VStack(spacing: 4) {
              ForEach(Array(stops.enumerated()), id: \.element.id) { idx, stop in
                HStack(spacing: 6) {
                  Text("\(idx + 1)").font(.system(size: 10, weight: .black)).foregroundStyle(Brand.espresso)
                    .frame(width: 16, height: 16).background(Brand.apricot, in: Circle())
                  Text(stop.name).font(.system(size: 12, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                  Spacer()
                  if let odds = stop.stayOdds {
                    Text("\(odds)%").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.apricot)
                  }
                }
              }
            }
          }
        }
        .padding(14)
        .containerBackground(Brand.espresso, for: .widget)
      default: // systemSmall
        VStack(alignment: .leading, spacing: 6) {
          Text("UPCOMING TRIP").font(.system(size: 9, weight: .heavy)).foregroundStyle(Brand.apricot)
          Text(entry.trip?.name ?? "Plan a Trip").font(.system(size: 15, weight: .black)).foregroundStyle(.white).lineLimit(2)
          Spacer()
          HStack(alignment: .lastTextBaseline) {
            if let days = entry.trip?.daysUntil {
              Text("\(days)d").font(.system(size: 28, weight: .black, design: .rounded)).foregroundStyle(Brand.coral)
              Text("to go").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.75))
            } else {
              Text("\(entry.trip?.stopCount ?? 0)").font(.system(size: 28, weight: .black, design: .rounded)).foregroundStyle(Brand.coral)
              Text("stops").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.75))
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .containerBackground(Brand.espresso, for: .widget)
      }
    }
    .widgetURL(URL(string: entry.trip?.deepLink ?? "stayodds://trips"))
  }
}

struct TripCountdownWidget: Widget {
  let kind = "TripCountdownWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: TripCountdownProvider()) { entry in
      TripCountdownWidgetView(entry: entry)
    }
    .configurationDisplayName("Trip Countdown")
    .description("Track your upcoming StayOdds itinerary and hotel stops.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
  }
}

// MARK: - 2. Pinned Hotel Scorecard Widget (AppIntent Configurable)
@available(iOS 17.0, *)
struct HotelAppEntity: AppEntity {
  let id: String
  let name: String
  let location: String
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Shortlisted Hotel"
  static var defaultQuery = HotelEntityQuery()
  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(location)")
  }
}

@available(iOS 17.0, *)
struct HotelEntityQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [HotelAppEntity] {
    SnapshotStore.load().shortlist
      .filter { identifiers.contains($0.id) }
      .map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
  func suggestedEntities() async throws -> [HotelAppEntity] {
    SnapshotStore.load().shortlist.map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
  func defaultResult() async -> HotelAppEntity? {
    SnapshotStore.load().shortlist.first.map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
}

@available(iOS 17.0, *)
struct SelectHotelIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Pinned Hotel"
  static var description = IntentDescription("Choose a shortlisted resort to pin on your Home Screen.")
  @Parameter(title: "Resort")
  var hotel: HotelAppEntity?
}

@available(iOS 17.0, *)
struct PinnedHotelEntry: TimelineEntry {
  let date: Date
  let hotel: WidgetHotelSnapshot?
}

@available(iOS 17.0, *)
struct PinnedHotelProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> PinnedHotelEntry {
    PinnedHotelEntry(date: Date(), hotel: StayOddsWidgetSnapshot.placeholder.shortlist.first)
  }
  func snapshot(for configuration: SelectHotelIntent, in context: Context) async -> PinnedHotelEntry {
    let list = SnapshotStore.load().shortlist
    let match = configuration.hotel.flatMap { sel in list.first(where: { $0.id == sel.id }) } ?? list.first
    return PinnedHotelEntry(date: Date(), hotel: match)
  }
  func timeline(for configuration: SelectHotelIntent, in context: Context) async -> Timeline<PinnedHotelEntry> {
    let list = SnapshotStore.load().shortlist
    let match = configuration.hotel.flatMap { sel in list.first(where: { $0.id == sel.id }) } ?? list.first
    let entry = PinnedHotelEntry(date: Date(), hotel: match)
    let next = Calendar.current.date(byAdding: .hour, value: 4, to: Date()) ?? Date().addingTimeInterval(14400)
    return Timeline(entries: [entry], policy: .after(next))
  }
}

@available(iOS 17.0, *)
struct PinnedHotelWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: PinnedHotelEntry

  var body: some View {
    let h = entry.hotel ?? StayOddsWidgetSnapshot.placeholder.shortlist.first!
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Text("STAYODDS SCORECARD").font(.system(size: 9.5, weight: .heavy)).foregroundStyle(Brand.coral)
        Spacer()
        if let gap = h.gapLabel {
          Text(gap).font(.system(size: 10, weight: .bold)).foregroundStyle(.white)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(Brand.espresso, in: Capsule())
        }
      }
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Text(h.stayOdds.map { "\($0)%" } ?? "—").font(.system(size: family == .systemSmall ? 30 : 36, weight: .black, design: .rounded)).foregroundStyle(Brand.coral)
        VStack(alignment: .leading, spacing: 1) {
          Text(h.name).font(.system(size: 14, weight: .black)).foregroundStyle(Brand.espresso).lineLimit(family == .systemSmall ? 2 : 1)
          Text(h.country).font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1)
        }
      }
      if family != .systemSmall {
        HStack(spacing: 8) {
          pillar("GUESTS", h.guestScore.map { "\($0)%" } ?? "—")
          pillar("CRITICS", h.criticScore.map { "\($0)%" } ?? "—")
          pillar("AWARD", h.awardLabel ?? "Verified")
        }
      }
    }
    .padding(14)
    .containerBackground(Brand.sand, for: .widget)
    .widgetURL(URL(string: h.deepLink))
  }

  private func pillar(_ title: String, _ value: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title).font(.system(size: 8.5, weight: .heavy)).foregroundStyle(.secondary)
      Text(value).font(.system(size: 12.5, weight: .black)).foregroundStyle(Brand.espresso).lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(8)
    .background(Color.white, in: RoundedRectangle(cornerRadius: 12))
  }
}

@available(iOS 17.0, *)
struct PinnedHotelWidget: Widget {
  let kind = "PinnedHotelWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: SelectHotelIntent.self, provider: PinnedHotelProvider()) { entry in
      PinnedHotelWidgetView(entry: entry)
    }
    .configurationDisplayName("Pinned Hotel Scorecard")
    .description("Pin any shortlisted resort with its StayOdds score and Guest vs. Critic split.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

// MARK: - 3. Shortlist Watchlist Widget
struct ShortlistEntry: TimelineEntry {
  let date: Date
  let hotels: [WidgetHotelSnapshot]
}

struct ShortlistProvider: TimelineProvider {
  func placeholder(in context: Context) -> ShortlistEntry {
    ShortlistEntry(date: Date(), hotels: StayOddsWidgetSnapshot.placeholder.shortlist)
  }
  func getSnapshot(in context: Context, completion: @escaping (ShortlistEntry) -> Void) {
    completion(ShortlistEntry(date: Date(), hotels: SnapshotStore.load().shortlist))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<ShortlistEntry>) -> Void) {
    let entry = ShortlistEntry(date: Date(), hotels: SnapshotStore.load().shortlist)
    let next = Calendar.current.date(byAdding: .hour, value: 4, to: Date()) ?? Date().addingTimeInterval(14400)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct ShortlistWatchlistView: View {
  @Environment(\.widgetFamily) var family
  let entry: ShortlistEntry

  var body: some View {
    let limit = family == .systemLarge ? 5 : 3
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Text("SHORTLIST WATCHLIST").font(.system(size: 10, weight: .heavy)).foregroundStyle(Brand.coral)
        Spacer()
        Text("Compare →").font(.system(size: 10.5, weight: .bold)).foregroundStyle(Brand.espresso)
      }
      ForEach(Array(entry.hotels.prefix(limit))) { h in
        HStack {
          VStack(alignment: .leading, spacing: 1) {
            Text(h.name).font(.system(size: 13, weight: .bold)).foregroundStyle(Brand.espresso).lineLimit(1)
            Text(h.country).font(.system(size: 10.5, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
          }
          Spacer()
          if let gap = h.gapLabel {
            Text(gap).font(.system(size: 10, weight: .bold)).foregroundStyle(.secondary)
          }
          Text(h.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 13, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Brand.coral, in: Capsule())
        }
      }
      Spacer(minLength: 0)
    }
    .padding(14)
    .containerBackground(Brand.sand, for: .widget)
    .widgetURL(URL(string: "stayodds://compare"))
  }
}

struct ShortlistWatchlistWidget: Widget {
  let kind = "ShortlistWatchlistWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: ShortlistProvider()) { entry in
      ShortlistWatchlistView(entry: entry)
    }
    .configurationDisplayName("Shortlist Watchlist")
    .description("Compare your top saved resorts side-by-side.")
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

// MARK: - 4. Latest Filmed Review Widget
struct LatestFilmEntry: TimelineEntry {
  let date: Date
  let film: WidgetFilmSnapshot?
}

struct LatestFilmProvider: TimelineProvider {
  func placeholder(in context: Context) -> LatestFilmEntry {
    LatestFilmEntry(date: Date(), film: StayOddsWidgetSnapshot.placeholder.latestFilm)
  }
  func getSnapshot(in context: Context, completion: @escaping (LatestFilmEntry) -> Void) {
    completion(LatestFilmEntry(date: Date(), film: SnapshotStore.load().latestFilm))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<LatestFilmEntry>) -> Void) {
    let entry = LatestFilmEntry(date: Date(), film: SnapshotStore.load().latestFilm)
    let next = Calendar.current.date(byAdding: .hour, value: 6, to: Date()) ?? Date().addingTimeInterval(21600)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct LatestFilmedView: View {
  let entry: LatestFilmEntry
  var body: some View {
    let f = entry.film ?? StayOddsWidgetSnapshot.placeholder.latestFilm!
    VStack(alignment: .leading, spacing: 6) {
      HStack {
        Text("UNCHARTED FILM").font(.system(size: 9.5, weight: .heavy)).foregroundStyle(.white.opacity(0.9))
        Spacer()
        if let odds = f.stayOdds {
          Text("\(odds)%").font(.system(size: 12, weight: .black)).foregroundStyle(Brand.espresso)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(Color.white, in: Capsule())
        }
      }
      Spacer()
      Text(f.title).font(.system(size: 14, weight: .black)).foregroundStyle(.white).lineLimit(3)
      Text("▶ Watch on StayOdds").font(.system(size: 10.5, weight: .bold)).foregroundStyle(.white.opacity(0.85))
    }
    .padding(14)
    .containerBackground(Brand.coral, for: .widget)
    .widgetURL(URL(string: f.deepLink))
  }
}

struct LatestFilmedWidget: Widget {
  let kind = "LatestFilmedWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: LatestFilmProvider()) { entry in
      LatestFilmedView(entry: entry)
    }
    .configurationDisplayName("Latest Filmed Review")
    .description("Watch the newest Uncharted Itinerary luxury hotel review.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - WidgetBundle Entry Point
@main
struct StayOddsWidgetBundle: WidgetBundle {
  var body: some Widget {
    TripCountdownWidget()
    if #available(iOS 17.0, *) {
      PinnedHotelWidget()
    }
    ShortlistWatchlistWidget()
    LatestFilmedWidget()
  }
}
