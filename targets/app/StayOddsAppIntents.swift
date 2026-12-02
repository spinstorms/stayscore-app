#if canImport(AppIntents)
import AppIntents
import Foundation
import UIKit

// MARK: - Hotel catalog (saved by the app into the shared App Group: id, name, place, country, score)
private struct CatalogHotel: Decodable {
  let id: String
  let n: String
  let l: String?
  let c: String?
  let s: Int?
}

private enum HotelCatalog {
  static func all() -> [CatalogHotel] {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.stayodds.app"),
          let data = try? Data(contentsOf: base.appendingPathComponent("hotel-catalog.json")),
          let list = try? JSONDecoder().decode([CatalogHotel].self, from: data) else { return [] }
    return list
  }

  static func fold(_ s: String) -> String {
    s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
      .replacingOccurrences(of: "the ", with: "")
      .trimmingCharacters(in: .whitespaces)
  }

  static func search(_ text: String) -> [CatalogHotel] {
    let q = fold(text)
    guard !q.isEmpty else { return [] }
    let words = q.split(separator: " ").map(String.init)
    return all()
      .filter { h in
        let hay = fold("\(h.n) \(h.l ?? "") \(h.c ?? "")")
        return words.allSatisfy { hay.contains($0) }
      }
      .sorted { ($0.s ?? 0) > ($1.s ?? 0) }
  }
}

@available(iOS 16.0, *)
struct StayOddsHotelEntity: AppEntity {
  let id: String
  let name: String
  let place: String
  let score: Int?

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotel"
  static var defaultQuery = StayOddsHotelQuery()

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(place)")
  }
}

@available(iOS 16.0, *)
struct StayOddsHotelQuery: EntityStringQuery {
  private func entity(_ h: CatalogHotel) -> StayOddsHotelEntity {
    StayOddsHotelEntity(id: h.id, name: h.n, place: [h.l, h.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "), score: h.s)
  }
  func entities(for identifiers: [String]) async throws -> [StayOddsHotelEntity] {
    HotelCatalog.all().filter { identifiers.contains($0.id) }.map(entity)
  }
  func entities(matching string: String) async throws -> [StayOddsHotelEntity] {
    Array(HotelCatalog.search(string).prefix(12)).map(entity)
  }
  func suggestedEntities() async throws -> [StayOddsHotelEntity] {
    Array(HotelCatalog.all().sorted { ($0.s ?? 0) > ($1.s ?? 0) }.prefix(20)).map(entity)
  }
}

// MARK: - "What's the StayOdds score for ..."
@available(iOS 16.0, *)
struct HotelScoreIntent: AppIntent {
  static var title: LocalizedStringResource = "Get a Hotel's StayOdds Score"
  static var description = IntentDescription("Hear a hotel's StayOdds score, built from guest reviews, critics, awards and our own stays.")
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Hotel", requestValueDialog: "Which hotel?")
  var hotel: StayOddsHotelEntity

  func perform() async throws -> some IntentResult & ProvidesDialog {
    if let score = hotel.score {
      return .result(dialog: "\(hotel.name) scores \(score) percent on StayOdds.")
    }
    return .result(dialog: "\(hotel.name) doesn't have a StayOdds score yet.")
  }
}

// MARK: - "Show Bali hotels in StayOdds"
@available(iOS 16.0, *)
enum StayOddsDestination: String, AppEnum {
  case bali, maldives, thailand, japan, dubai, paris, london, italy, greece, mexico, boraBora, seychelles, singapore, newYork, morocco

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Destination"
  static var caseDisplayRepresentations: [StayOddsDestination: DisplayRepresentation] = [
    .bali: "Bali", .maldives: "Maldives", .thailand: "Thailand", .japan: "Japan", .dubai: "Dubai",
    .paris: "Paris", .london: "London", .italy: "Italy", .greece: "Greece", .mexico: "Mexico",
    .boraBora: "Bora Bora", .seychelles: "Seychelles", .singapore: "Singapore", .newYork: "New York", .morocco: "Morocco",
  ]

  var searchText: String {
    switch self {
    case .boraBora: return "Bora Bora"
    case .newYork: return "New York"
    default: return rawValue.prefix(1).uppercased() + rawValue.dropFirst()
    }
  }
}

@available(iOS 16.0, *)
struct ShowDestinationHotelsIntent: AppIntent {
  static var title: LocalizedStringResource = "Show Hotels in a Destination"
  static var description = IntentDescription("Open StayOdds on the best-scoring hotels in a destination.")
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Destination")
  var place: StayOddsDestination

  @MainActor
  func perform() async throws -> some IntentResult {
    let q = place.searchText.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? place.searchText
    if let url = URL(string: "stayodds://explore?q=\(q)") {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

@available(iOS 16.0, *)
struct CheckNextTripIntent: AppIntent {
  static var title: LocalizedStringResource = "Check My Next StayOdds Trip"
  static var description = IntentDescription("See your next StayOdds trip: dates, stops and hotel scores.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    if let raw = defaults?.string(forKey: "stayodds_widget_snapshot_v1"),
       let data = raw.data(using: .utf8),
       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
       let trip = json["upcomingTrip"] as? [String: Any],
       let name = trip["name"] as? String {
      let stops = trip["stopCount"] as? Int ?? 0
      if let days = trip["daysUntil"] as? Int {
        return .result(dialog: "Your next trip is \(name) in \(days) days with \(stops) curated luxury stays.")
      }
      return .result(dialog: "Your active StayOdds trip is \(name) with \(stops) curated luxury stays.")
    }
    return .result(dialog: "You don't have an active StayOdds trip yet. Open StayOdds to plan one.")
  }
}

@available(iOS 16.0, *)
struct CheckTopShortlistIntent: AppIntent {
  static var title: LocalizedStringResource = "Check My Top StayOdds Hotel"
  static var description = IntentDescription("See the highest-scoring hotel on your StayOdds shortlist.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    if let raw = defaults?.string(forKey: "stayodds_widget_snapshot_v1"),
       let data = raw.data(using: .utf8),
       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
       let shortlist = json["shortlist"] as? [[String: Any]],
       let top = shortlist.first,
       let name = top["name"] as? String {
      let country = top["country"] as? String ?? ""
      if let odds = top["stayOdds"] as? Int {
        return .result(dialog: "Top of your StayOdds shortlist is \(name) in \(country) with a \(odds)% StayOdds score.")
      }
      return .result(dialog: "Top of your StayOdds shortlist is \(name) in \(country).")
    }
    return .result(dialog: "Your StayOdds shortlist is ready whenever you save a resort.")
  }
}

@available(iOS 16.0, *)
struct StayOddsAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: CheckNextTripIntent(),
      phrases: [
        "Check my next trip in \(.applicationName)",
        "What is my next \(.applicationName) trip"
      ],
      shortTitle: "Next StayOdds Trip",
      systemImageName: "airplane"
    )
    AppShortcut(
      intent: CheckTopShortlistIntent(),
      phrases: [
        "Check my shortlist in \(.applicationName)",
        "What is my top hotel in \(.applicationName)"
      ],
      shortTitle: "Top Shortlist Hotel",
      systemImageName: "star.fill"
    )
    AppShortcut(
      intent: HotelScoreIntent(),
      phrases: [
        "What's a hotel's score in \(.applicationName)",
        "Get a hotel score from \(.applicationName)"
      ],
      shortTitle: "Hotel Score",
      systemImageName: "percent"
    )
    AppShortcut(
      intent: ShowDestinationHotelsIntent(),
      phrases: [
        "Show \(\.$place) hotels in \(.applicationName)",
        "Find hotels in \(\.$place) on \(.applicationName)"
      ],
      shortTitle: "Destination Hotels",
      systemImageName: "globe"
    )
  }
}
#endif
