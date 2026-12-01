import AppIntents
import SwiftUI
import UIKit
import WidgetKit

// MARK: - Brand Palette & Bundled Artwork Loader
private enum Brand {
  static let espresso = Color(red: 0.114, green: 0.098, blue: 0.086)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let sand = Color(red: 0.980, green: 0.965, blue: 0.941)
}

private func loadBundleUIImage(_ name: String, ext: String) -> UIImage? {
  guard let path = Bundle.main.path(forResource: name, ofType: ext) else { return nil }
  return UIImage(contentsOfFile: path)
}

private struct StayOddsLogoMark: View {
  var light: Bool = true
  var height: CGFloat = 14

  var body: some View {
    if let uiImg = loadBundleUIImage(light ? "stayodds-logo-white" : "stayodds-logo", ext: "png") {
      Image(uiImage: uiImg)
        .resizable()
        .aspectRatio(contentMode: .fit)
        .frame(height: height)
    } else {
      Text("STAYODDS")
        .font(.system(size: 10, weight: .black))
        .foregroundStyle(light ? .white : Brand.coral)
    }
  }
}

private struct ResortArtworkBackdrop: View {
  let imageName: String
  var topOpacity: Double = 0.38
  var bottomOpacity: Double = 0.84

  var body: some View {
    ZStack {
      Brand.espresso
      if let uiImg = loadBundleUIImage(imageName, ext: "jpg") {
        Image(uiImage: uiImg)
          .resizable()
          .aspectRatio(contentMode: .fill)
      }
      LinearGradient(
        colors: [
          Color.black.opacity(topOpacity),
          Color.black.opacity(0.42),
          Color.black.opacity(bottomOpacity),
        ],
        startPoint: .top,
        endPoint: .bottom
      )
    }
  }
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
          HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 3) {
              HStack(spacing: 6) {
                StayOddsLogoMark(light: true, height: 12)
                Text("· TRIP PLANNER").font(.system(size: 9, weight: .heavy)).foregroundStyle(Brand.apricot)
              }
              Text(entry.trip?.name ?? "Plan Your Trip")
                .font(.system(size: 17, weight: .black))
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.4), radius: 2, y: 1)
                .lineLimit(1)
            }
            Spacer()
            if let days = entry.trip?.daysUntil {
              VStack(spacing: 0) {
                Text("\(days)").font(.system(size: 19, weight: .black, design: .rounded)).foregroundStyle(.white)
                Text("DAYS").font(.system(size: 8, weight: .heavy)).foregroundStyle(.white.opacity(0.9))
              }
              .padding(.horizontal, 10).padding(.vertical, 5)
              .background(Brand.coral, in: RoundedRectangle(cornerRadius: 12))
            }
          }
          Spacer(minLength: 2)
          if let stops = entry.trip?.stops.prefix(3), !stops.isEmpty {
            VStack(spacing: 4) {
              ForEach(Array(stops.enumerated()), id: \.element.id) { idx, stop in
                HStack(spacing: 6) {
                  Text("\(idx + 1)").font(.system(size: 9.5, weight: .black)).foregroundStyle(Brand.espresso)
                    .frame(width: 15, height: 15).background(Brand.apricot, in: Circle())
                  Text(stop.name).font(.system(size: 12, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                  Spacer()
                  if let odds = stop.stayOdds {
                    Text("\(odds)%").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.apricot)
                  }
                }
              }
            }
            .padding(.horizontal, 8).padding(.vertical, 6)
            .background(Color.black.opacity(0.45), in: RoundedRectangle(cornerRadius: 10))
          }
        }
        .padding(14)
        .containerBackground(for: .widget) {
          ResortArtworkBackdrop(imageName: "widget_maldives", topOpacity: 0.42, bottomOpacity: 0.86)
        }
      default: // systemSmall
        VStack(alignment: .leading, spacing: 5) {
          StayOddsLogoMark(light: true, height: 12)
          Text(entry.trip?.name ?? "Plan a Trip")
            .font(.system(size: 14, weight: .black))
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.45), radius: 2, y: 1)
            .lineLimit(2)
          Spacer()
          HStack(alignment: .lastTextBaseline, spacing: 4) {
            if let days = entry.trip?.daysUntil {
              Text("\(days)d").font(.system(size: 27, weight: .black, design: .rounded)).foregroundStyle(.white)
              Text("to go").font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.apricot)
            } else {
              Text("\(entry.trip?.stopCount ?? 0)").font(.system(size: 27, weight: .black, design: .rounded)).foregroundStyle(.white)
              Text("stops").font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.apricot)
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .containerBackground(for: .widget) {
          ResortArtworkBackdrop(imageName: "widget_maldives", topOpacity: 0.35, bottomOpacity: 0.85)
        }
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
struct CycleShortlistIntent: AppIntent {
  static var title: LocalizedStringResource = "Cycle Shortlisted Resort"
  static var description = IntentDescription("Step forward or backward through your shortlisted resorts right on the Home Screen.")

  @Parameter(title: "Step")
  var step: Int

  init() {
    self.step = 1
  }

  init(step: Int) {
    self.step = step
  }

  func perform() async throws -> some IntentResult {
    let list = SnapshotStore.load().shortlist
    guard !list.isEmpty else { return .result() }
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    let current = defaults?.integer(forKey: "stayodds_widget_shortlist_idx") ?? 0
    let next = (current + step + list.count * 10) % list.count
    defaults?.set(next, forKey: "stayodds_widget_shortlist_idx")
    defaults?.synchronize()
    WidgetCenter.shared.reloadTimelines(ofKind: "PinnedHotelWidget")
    return .result()
  }
}

@available(iOS 17.0, *)
struct PinnedHotelEntry: TimelineEntry {
  let date: Date
  let hotel: WidgetHotelSnapshot?
  let index: Int
  let total: Int
}

@available(iOS 17.0, *)
struct PinnedHotelProvider: AppIntentTimelineProvider {
  private func resolveHotel(for configuration: SelectHotelIntent) -> (WidgetHotelSnapshot?, Int, Int) {
    let list = SnapshotStore.load().shortlist
    guard !list.isEmpty else { return (nil, 0, 0) }
    if let sel = configuration.hotel, let idx = list.firstIndex(where: { $0.id == sel.id }) {
      return (list[idx], idx, list.count)
    }
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    let stored = defaults?.integer(forKey: "stayodds_widget_shortlist_idx") ?? 0
    let safeIdx = ((stored % list.count) + list.count) % list.count
    return (list[safeIdx], safeIdx, list.count)
  }

  func placeholder(in context: Context) -> PinnedHotelEntry {
    PinnedHotelEntry(date: Date(), hotel: StayOddsWidgetSnapshot.placeholder.shortlist.first, index: 0, total: 3)
  }
  func snapshot(for configuration: SelectHotelIntent, in context: Context) async -> PinnedHotelEntry {
    let (match, idx, total) = resolveHotel(for: configuration)
    return PinnedHotelEntry(date: Date(), hotel: match, index: idx, total: total)
  }
  func timeline(for configuration: SelectHotelIntent, in context: Context) async -> Timeline<PinnedHotelEntry> {
    let (match, idx, total) = resolveHotel(for: configuration)
    let entry = PinnedHotelEntry(date: Date(), hotel: match, index: idx, total: total)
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
        StayOddsLogoMark(light: true, height: 12)
        Spacer()
        if entry.total > 1 && family != .systemSmall {
          HStack(spacing: 4) {
            Button(intent: CycleShortlistIntent(step: -1)) {
              Image(systemName: "chevron.left")
                .font(.system(size: 10, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 22, height: 22)
                .background(Color.black.opacity(0.45), in: Circle())
            }
            .buttonStyle(.plain)
            Text("\(entry.index + 1)/\(entry.total)")
              .font(.system(size: 9.5, weight: .bold, design: .rounded))
              .foregroundStyle(.white.opacity(0.85))
            Button(intent: CycleShortlistIntent(step: 1)) {
              Image(systemName: "chevron.right")
                .font(.system(size: 10, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 22, height: 22)
                .background(Color.black.opacity(0.45), in: Circle())
            }
            .buttonStyle(.plain)
          }
        } else if let gap = h.gapLabel {
          Text(gap).font(.system(size: 9.5, weight: .bold)).foregroundStyle(.white)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(Color.black.opacity(0.55), in: Capsule())
        }
      }
      Spacer(minLength: 2)
      if family == .systemSmall {
        VStack(alignment: .leading, spacing: 4) {
          Text(h.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 26, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .padding(.horizontal, 9).padding(.vertical, 2)
            .background(Brand.coral, in: RoundedRectangle(cornerRadius: 10))
            .fixedSize()
          Text(h.name)
            .font(.system(size: 13.5, weight: .black))
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.5), radius: 2, y: 1)
            .lineLimit(2)
          Text(h.country)
            .font(.system(size: 10.5, weight: .semibold))
            .foregroundStyle(.white.opacity(0.85))
            .lineLimit(1)
        }
      } else {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(h.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 34, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .padding(.horizontal, 8).padding(.vertical, 2)
            .background(Brand.coral, in: RoundedRectangle(cornerRadius: 10))
            .fixedSize()
          VStack(alignment: .leading, spacing: 1) {
            Text(h.name)
              .font(.system(size: 14, weight: .black))
              .foregroundStyle(.white)
              .shadow(color: .black.opacity(0.5), radius: 2, y: 1)
              .lineLimit(1)
            Text(h.country)
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(.white.opacity(0.85))
              .lineLimit(1)
          }
        }
        HStack(spacing: 6) {
          pillar("GUESTS", h.guestScore.map { "\($0)%" } ?? "—")
          pillar("CRITICS", h.criticScore.map { "\($0)%" } ?? "—")
          pillar("AWARD", h.awardLabel ?? "Verified")
        }
      }
    }
    .padding(14)
    .containerBackground(for: .widget) {
      ResortArtworkBackdrop(imageName: "widget_bora_bora", topOpacity: 0.34, bottomOpacity: 0.86)
    }
    .widgetURL(URL(string: h.deepLink))
  }

  private func pillar(_ title: String, _ value: String) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(title).font(.system(size: 8, weight: .heavy)).foregroundStyle(.white.opacity(0.75))
      Text(value).font(.system(size: 12, weight: .black)).foregroundStyle(.white).lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 8).padding(.vertical, 6)
    .background(Color.black.opacity(0.48), in: RoundedRectangle(cornerRadius: 10))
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
        HStack(spacing: 6) {
          StayOddsLogoMark(light: true, height: 12)
          Text("· WATCHLIST").font(.system(size: 9.5, weight: .heavy)).foregroundStyle(Brand.apricot)
        }
        Spacer()
        Text("Compare →").font(.system(size: 10.5, weight: .bold)).foregroundStyle(.white)
      }
      VStack(spacing: 6) {
        ForEach(Array(entry.hotels.prefix(limit))) { h in
          HStack {
            VStack(alignment: .leading, spacing: 1) {
              Text(h.name).font(.system(size: 12.5, weight: .bold)).foregroundStyle(.white).lineLimit(1)
              Text(h.country).font(.system(size: 10, weight: .medium)).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
            }
            Spacer()
            if let gap = h.gapLabel {
              Text(gap).font(.system(size: 9.5, weight: .bold)).foregroundStyle(.white.opacity(0.8))
            }
            Text(h.stayOdds.map { "\($0)%" } ?? "—")
              .font(.system(size: 12, weight: .black, design: .rounded))
              .foregroundStyle(.white)
              .padding(.horizontal, 8).padding(.vertical, 3)
              .background(Brand.coral, in: Capsule())
          }
          .padding(.horizontal, 8).padding(.vertical, 4)
          .background(Color.black.opacity(0.45), in: RoundedRectangle(cornerRadius: 10))
        }
      }
      Spacer(minLength: 0)
    }
    .padding(14)
    .containerBackground(for: .widget) {
      ResortArtworkBackdrop(imageName: "widget_seychelles", topOpacity: 0.48, bottomOpacity: 0.88)
    }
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
        StayOddsLogoMark(light: true, height: 12)
        Spacer()
        if let odds = f.stayOdds {
          Text("\(odds)%").font(.system(size: 12, weight: .black)).foregroundStyle(.white)
            .padding(.horizontal, 8).padding(.vertical, 2)
            .background(Brand.coral, in: Capsule())
        }
      }
      Spacer()
      Text("NEW FILM").font(.system(size: 9, weight: .heavy)).foregroundStyle(Brand.apricot)
      Text(f.title)
        .font(.system(size: 14, weight: .black))
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.55), radius: 2, y: 1)
        .lineLimit(2)
      HStack(spacing: 4) {
        Image(systemName: "play.circle.fill").font(.system(size: 12)).foregroundStyle(Brand.coral)
        Text("Watch on StayOdds").font(.system(size: 10.5, weight: .bold)).foregroundStyle(.white.opacity(0.92))
      }
    }
    .padding(14)
    .containerBackground(for: .widget) {
      ResortArtworkBackdrop(imageName: "widget_bali", topOpacity: 0.34, bottomOpacity: 0.88)
    }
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
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      StayOddsTripLiveActivity()
    }
    #endif
  }
}
