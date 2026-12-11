#if canImport(AppIntents)
import AppIntents
import Foundation
import UIKit
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(Vision)
import Vision
#endif
#if canImport(VisualIntelligence)
import VisualIntelligence
#endif

// MARK: - Hotel catalog (saved by the app into the shared App Group: id, name, place, country, score)
private struct CatalogHotel: Decodable {
  let id: String
  let n: String
  let l: String?
  let c: String?
  let s: Int?
  let a: Double?
  let o: Double?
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
      .replacingOccurrences(of: "&", with: " and ")
      .replacingOccurrences(of: "-", with: " ")
      .replacingOccurrences(of: ",", with: " ")
      .replacingOccurrences(of: "'", with: "")
      .trimmingCharacters(in: .whitespaces)
  }

  /// Words that say nothing about which hotel is meant ("the", "hotel", "resort", "score"...).
  static let filler: Set<String> = [
    "the", "a", "an", "and", "of", "at", "in", "on", "by", "for", "hotel", "hotels", "resort", "resorts", "spa",
    "stayodds", "stay", "odds", "score", "rating", "rated", "whats", "what", "is", "its", "me", "show",
  ]

  static func words(_ s: String) -> [String] {
    fold(s).split(separator: " ").map(String.init).filter { !$0.isEmpty && !filler.contains($0) }
  }

  /// Ranks every hotel by how many of the spoken words it matches, so a half-heard name
  /// ("Four Seasons Coastal movie" for Four Seasons Koh Samui) still finds the right hotel.
  static func search(_ text: String) -> [CatalogHotel] {
    let q = words(text)
    guard !q.isEmpty else { return [] }
    var scored: [(CatalogHotel, Double)] = []
    for h in all() {
      let nameWords = words(h.n)
      let placeWords = words("\(h.l ?? "") \(h.c ?? "")")
      var hits = 0.0
      for w in q {
        if nameWords.contains(w) { hits += 1 }
        else if nameWords.contains(where: { $0.hasPrefix(w) || (w.count >= 4 && w.hasPrefix($0) && $0.count >= 3) }) { hits += 0.7 }
        else if placeWords.contains(w) || placeWords.contains(where: { $0.hasPrefix(w) }) { hits += 0.8 }
      }
      let need = q.count <= 2 ? Double(q.count) : Double(q.count) * 0.5
      if hits >= need && hits > 0 {
        scored.append((h, hits + Double(h.s ?? 0) / 1000))
      }
    }
    return scored.sorted { $0.1 > $1.1 }.map { $0.0 }
  }

  /// Every country and town in the catalogue, best hotels first.
  static func places() -> [(name: String, hotels: [CatalogHotel])] {
    var map: [String: (String, [CatalogHotel])] = [:]
    for h in all() {
      for raw in [h.c, h.l] {
        guard let p = raw?.trimmingCharacters(in: .whitespaces), !p.isEmpty else { continue }
        let k = fold(p)
        var cur = map[k] ?? (p, [])
        cur.1.append(h)
        map[k] = cur
      }
    }
    return map.values
      .map { entry -> (name: String, hotels: [CatalogHotel]) in
        (name: entry.0, hotels: entry.1.sorted { a, b in (a.s ?? 0) > (b.s ?? 0) })
      }
      .sorted { a, b in a.hotels.count > b.hotels.count }
  }
}

/// Entities whose id starts with this aren't a match: Siri didn't find the name, so StayOdds opens on a search.
let stayOddsSearchPrefix = "search:"

@MainActor
func openStayOddsSearch(_ text: String) async {
  let q = text.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? text
  if let url = URL(string: "stayodds://explore?q=\(q)") {
    await UIApplication.shared.open(url)
  }
}

/// Lets the app refresh Siri's list of hotel and place names after it saves the catalogue.
@objc(StayOddsShortcutsUpdater)
public class StayOddsShortcutsUpdater: NSObject {
  @objc public static func update() {
    if #available(iOS 16.4, *) {
      StayOddsAppShortcuts.updateAppShortcutParameters()
    }
  }
}

@available(iOS 16.4, *)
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

@available(iOS 16.4, *)
struct StayOddsHotelQuery: EntityStringQuery {
  private func entity(_ h: CatalogHotel) -> StayOddsHotelEntity {
    StayOddsHotelEntity(id: h.id, name: h.n, place: [h.l, h.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "), score: h.s)
  }
  func entities(for identifiers: [String]) async throws -> [StayOddsHotelEntity] {
    HotelCatalog.all().filter { identifiers.contains($0.id) }.map(entity)
  }
  func entities(matching string: String) async throws -> [StayOddsHotelEntity] {
    let hits = Array(HotelCatalog.search(string).prefix(12)).map(entity)
    if !hits.isEmpty { return hits }
    // not sure which hotel: offer to open StayOdds on a search rather than doing nothing
    let text = string.trimmingCharacters(in: .whitespaces)
    guard !text.isEmpty else { return [] }
    return [StayOddsHotelEntity(id: stayOddsSearchPrefix + text, name: text, place: "Search StayOdds", score: nil)]
  }
  /// Names Siri listens for in "What's the StayOdds score for <hotel>": the best-scoring hotels.
  func suggestedEntities() async throws -> [StayOddsHotelEntity] {
    Array(HotelCatalog.all().sorted { ($0.s ?? 0) > ($1.s ?? 0) }.prefix(400)).map(entity)
  }
}

// MARK: - Places (every country and town with StayOdds hotels)
@available(iOS 16.4, *)
struct StayOddsPlaceEntity: AppEntity {
  let id: String
  let name: String
  let count: Int

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Destination"
  static var defaultQuery = StayOddsPlaceQuery()

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(count) hotels")
  }
}

@available(iOS 16.4, *)
struct StayOddsPlaceQuery: EntityStringQuery {
  private func entity(_ p: (name: String, hotels: [CatalogHotel])) -> StayOddsPlaceEntity {
    StayOddsPlaceEntity(id: HotelCatalog.fold(p.name), name: p.name, count: p.hotels.count)
  }
  func entities(for identifiers: [String]) async throws -> [StayOddsPlaceEntity] {
    HotelCatalog.places().filter { identifiers.contains(HotelCatalog.fold($0.name)) }.map(entity)
  }
  func entities(matching string: String) async throws -> [StayOddsPlaceEntity] {
    let q = HotelCatalog.fold(string)
    guard !q.isEmpty else { return [] }
    let hits = HotelCatalog.places()
      .filter { HotelCatalog.fold($0.name).hasPrefix(q) || HotelCatalog.fold($0.name).contains(q) }
      .prefix(12)
      .map(entity)
    if !hits.isEmpty { return Array(hits) }
    let text = string.trimmingCharacters(in: .whitespaces)
    return [StayOddsPlaceEntity(id: stayOddsSearchPrefix + text, name: text, count: 0)]
  }
  func suggestedEntities() async throws -> [StayOddsPlaceEntity] {
    Array(HotelCatalog.places().prefix(250)).map(entity)
  }
}

// MARK: - "What's the StayOdds score for ..."
@available(iOS 16.4, *)
struct HotelScoreIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Get a Hotel's StayOdds Score"
  static var description = IntentDescription("Hear a hotel's StayOdds score, built from guest reviews, critics, awards and our own stays.")
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Hotel", requestValueDialog: "Which hotel?")
  var hotel: StayOddsHotelEntity

  func perform() async throws -> some IntentResult & ProvidesDialog {
    if hotel.id.hasPrefix(stayOddsSearchPrefix) {
      let text = String(hotel.id.dropFirst(stayOddsSearchPrefix.count))
      throw needsToContinueInForegroundError("I'm not sure which hotel that is, so I'll search StayOdds for \(text).") {
        await openStayOddsSearch(text)
      }
    }
    if let score = hotel.score {
      return .result(dialog: "\(hotel.name) in \(hotel.place) scores \(score) percent on StayOdds.")
    }
    return .result(dialog: "\(hotel.name) doesn't have a StayOdds score yet.")
  }
}

// MARK: - "Best hotels in Iceland on StayOdds" (answers out loud)
@available(iOS 16.4, *)
struct TopHotelsInPlaceIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Best Hotels in a Destination"
  static var description = IntentDescription("Hear the best-scoring StayOdds hotels in a country or town.")
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Destination", requestValueDialog: "Which country or town?")
  var place: StayOddsPlaceEntity

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let key = place.id
    guard !key.hasPrefix(stayOddsSearchPrefix),
          let match = HotelCatalog.places().first(where: { HotelCatalog.fold($0.name) == key }), !match.hotels.isEmpty else {
      throw needsToContinueInForegroundError("I couldn't find StayOdds hotels in \(place.name), so I'll open a search.") {
        await openStayOddsSearch(place.name)
      }
    }
    let top = match.hotels.prefix(3).map { h -> String in
      if let s = h.s { return "\(h.n), \(s) percent" }
      return h.n
    }
    let more = match.hotels.count > 3 ? " Open StayOdds to see all \(match.hotels.count)." : ""
    return .result(dialog: "The best StayOdds hotels in \(match.name) are \(top.joined(separator: "; ")).\(more)")
  }
}

// MARK: - "Show Bali hotels in StayOdds" (opens the app on them)
@available(iOS 16.4, *)
struct ShowDestinationHotelsIntent: AppIntent {
  static var title: LocalizedStringResource = "Show Hotels in a Destination"
  static var description = IntentDescription("Open StayOdds on the best-scoring hotels in a destination.")
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Destination", requestValueDialog: "Which country or town?")
  var place: StayOddsPlaceEntity

  @MainActor
  func perform() async throws -> some IntentResult {
    let q = place.name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? place.name
    if let url = URL(string: "stayodds://explore?q=\(q)") {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

// MARK: - "Ask StayOdds" (N70): say what kind of stay you want; opens Ask StayOdds with it (on-device AI ranks real hotels)
@available(iOS 16.4, *)
struct AskStayOddsIntent: AppIntent {
  static var title: LocalizedStringResource = "Ask StayOdds"
  static var description = IntentDescription("Describe the stay you want and StayOdds finds matching hotels from its scores.")
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Request", requestValueDialog: "What kind of stay are you looking for?")
  var request: String

  @MainActor
  func perform() async throws -> some IntentResult {
    let q = request.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? request
    if let url = URL(string: "stayodds://explore?q=\(q)&ask=1") {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

@available(iOS 16.4, *)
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

@available(iOS 16.4, *)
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


// MARK: - In the car: "best hotel near me" and directions (Apple Maps shows in CarPlay)
func stayOddsMapsURL(lat: Double, lng: Double, name: String) -> URL? {
  let q = name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
  return URL(string: "maps://?daddr=\(lat),\(lng)&dirflg=d&q=\(q)")
}

/// The last place the app saved (it updates as you move when "hotels near me" alerts are on).
func stayOddsWhereAmI() async -> (Double, Double)? {
  let d = UserDefaults(suiteName: "group.com.stayodds.app")
  if let la = d?.object(forKey: "stayodds_last_lat") as? Double, let lo = d?.object(forKey: "stayodds_last_lng") as? Double {
    return (la, lo)
  }
  return nil
}

private func stayOddsKm(_ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double {
  let r = Double.pi / 180
  let x = sin((c - a) * r / 2), y = sin((d - b) * r / 2)
  let h = x * x + cos(a * r) * cos(c * r) * y * y
  return 6371 * 2 * atan2(sqrt(h), sqrt(1 - h))
}

private func stayOddsDistanceWords(_ km: Double) -> String {
  if km < 1 { return "under a kilometre away" }
  if km < 10 { return String(format: "%.1f kilometres away", km) }
  return "\(Int(km.rounded())) kilometres away"
}

@available(iOS 16.0, *)
struct StayOddsCarError: Error, CustomLocalizedStringResourceConvertible {
  let message: String
  var localizedStringResource: LocalizedStringResource { "\(message)" }
}

@available(iOS 16.4, *)
struct BestHotelNearMeIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Best StayOdds Hotel Near Me"
  static var description = IntentDescription("Hear the best-scoring hotel around you, then get driving directions in Maps.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard let here = await stayOddsWhereAmI() else {
      throw StayOddsCarError(message: "I don't know where you are yet. Open StayOdds once and allow location, then ask me again.")
    }
    let lat = here.0
    let lng = here.1
    let near = HotelCatalog.all().compactMap { h -> (CatalogHotel, Double, Int)? in
      guard let s = h.s, let a = h.a, let o = h.o else { return nil }
      return (h, stayOddsKm(lat, lng, a, o), s)
    }
    var pick: (CatalogHotel, Double, Int)?
    for radius in [25.0, 60.0, 150.0] {
      let inRange = near.filter { $0.1 <= radius }
      if !inRange.isEmpty {
        pick = inRange.max { $0.2 != $1.2 ? $0.2 < $1.2 : $0.1 > $1.1 }
        break
      }
    }
    guard let best = pick, let a = best.0.a, let o = best.0.o else {
      throw StayOddsCarError(message: "There are no StayOdds hotels within 150 kilometres of you yet.")
    }
    let h = best.0
    let said = "The best StayOdds hotel near you is \(h.n), \(best.2) percent, \(stayOddsDistanceWords(best.1))."
    guard let url = stayOddsMapsURL(lat: a, lng: o, name: h.n) else { return .result(dialog: "\(said)") }
    // Siri reads this and asks to continue; saying yes opens Maps with directions (works in CarPlay)
    throw needsToContinueInForegroundError("\(said) Want directions?") {
      _ = await UIApplication.shared.open(url)
    }
  }
}

@available(iOS 16.4, *)
struct DirectionsToHotelIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Directions to a StayOdds Hotel"
  static var description = IntentDescription("Get driving directions to a hotel in Maps.")
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Hotel", requestValueDialog: "Which hotel?")
  var hotel: StayOddsHotelEntity

  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard let h = HotelCatalog.all().first(where: { $0.id == hotel.id }), let a = h.a, let o = h.o else {
      throw StayOddsCarError(message: "I don't have a location for that hotel yet.")
    }
    guard let url = stayOddsMapsURL(lat: a, lng: o, name: h.n) else {
      return .result(dialog: "I couldn't open directions to \(h.n).")
    }
    throw needsToContinueInForegroundError("Opening directions to \(h.n) in Maps.") {
      _ = await UIApplication.shared.open(url)
    }
  }
}

@available(iOS 16.4, *)
struct DriveToMyHotelIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Drive to My StayOdds Hotel"
  static var description = IntentDescription("Directions to the hotel on your next StayOdds trip.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    guard let raw = defaults?.string(forKey: "stayodds_widget_snapshot_v1"),
          let data = raw.data(using: .utf8),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let trip = json["upcomingTrip"] as? [String: Any],
          let stops = trip["stops"] as? [[String: Any]],
          let first = stops.first, let sid = first["id"] as? String else {
      throw StayOddsCarError(message: "You don't have a StayOdds trip yet. Open StayOdds to plan one.")
    }
    let base = sid.components(separatedBy: "~r").first ?? sid
    guard let h = HotelCatalog.all().first(where: { $0.id == base }), let a = h.a, let o = h.o else {
      throw StayOddsCarError(message: "I don't have a location for your hotel yet.")
    }
    guard let url = stayOddsMapsURL(lat: a, lng: o, name: h.n) else {
      return .result(dialog: "I couldn't open directions to \(h.n).")
    }
    throw needsToContinueInForegroundError("Opening directions to \(h.n) in Maps.") {
      _ = await UIApplication.shared.open(url)
    }
  }
}


// MARK: - "Start my trip on the Lock Screen" (Apple HIG: offer an App Shortcut that starts your Live Activity)
// Opens StayOdds on stayodds://live-flight, the same path the Watch's flight timer uses: the app puts the next flight
// on the Lock Screen and Dynamic Island. Works with Siri, Spotlight, Shortcuts and the Action button.
@available(iOS 16.4, *)
struct StartTripLiveActivityIntent: AppIntent {
  static var title: LocalizedStringResource = "Start My Trip on the Lock Screen"
  static var description = IntentDescription("Show your next StayOdds flight on the Lock Screen and in the Dynamic Island.")
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    if let url = URL(string: "stayodds://live-flight") {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

@available(iOS 16.4, *)
struct StayOddsAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: StartTripLiveActivityIntent(),
      phrases: [
        "Start my trip on \(.applicationName)",
        "Show my flight with \(.applicationName)",
        "Start my \(.applicationName) countdown",
      ],
      shortTitle: "Start My Trip",
      systemImageName: "airplane.departure"
    )
    AppShortcut(
      intent: BestHotelNearMeIntent(),
      phrases: [
        "Best hotel near me on \(.applicationName)",
        "Find the best hotel near me with \(.applicationName)",
        "What's the best \(.applicationName) hotel near me",
      ],
      shortTitle: "Best Hotel Near Me",
      systemImageName: "location.fill"
    )
    AppShortcut(
      intent: DriveToMyHotelIntent(),
      phrases: [
        "Drive to my hotel with \(.applicationName)",
        "Take me to my \(.applicationName) hotel",
      ],
      shortTitle: "Drive to My Hotel",
      systemImageName: "car.fill"
    )
    AppShortcut(
      intent: DirectionsToHotelIntent(),
      phrases: [
        "Directions to \(\.$hotel) with \(.applicationName)",
        "Drive to \(\.$hotel) with \(.applicationName)",
      ],
      shortTitle: "Directions to a Hotel",
      systemImageName: "arrow.triangle.turn.up.right.diamond.fill"
    )
    AppShortcut(
      intent: HotelScoreIntent(),
      phrases: [
        "What's the \(.applicationName) score for \(\.$hotel)",
        "What's \(\.$hotel) rated on \(.applicationName)",
        "How good is \(\.$hotel) on \(.applicationName)",
        "\(.applicationName) score for \(\.$hotel)",
        "What's a hotel's score in \(.applicationName)",
        "Get a hotel score from \(.applicationName)",
      ],
      shortTitle: "Hotel Score",
      systemImageName: "percent"
    )
    AppShortcut(
      intent: TopHotelsInPlaceIntent(),
      phrases: [
        "Best hotels in \(\.$place) on \(.applicationName)",
        "List hotels in \(\.$place) on \(.applicationName)",
        "What are the best \(\.$place) hotels on \(.applicationName)",
        "Top hotels in \(\.$place) with \(.applicationName)",
        "Best hotels on \(.applicationName)",
      ],
      shortTitle: "Best Hotels In…",
      systemImageName: "list.number"
    )
    AppShortcut(
      intent: ShowDestinationHotelsIntent(),
      phrases: [
        "Show \(\.$place) hotels in \(.applicationName)",
        "Show me hotels in \(\.$place) on \(.applicationName)",
        "Find hotels in \(\.$place) on \(.applicationName)",
        "Open \(\.$place) in \(.applicationName)",
      ],
      shortTitle: "Show Destination",
      systemImageName: "globe"
    )
    AppShortcut(
      intent: AskStayOddsIntent(),
      phrases: [
        "Ask \(.applicationName)",
        "Ask \(.applicationName) for a hotel",
        "Find me a hotel with \(.applicationName)"
      ],
      shortTitle: "Ask StayOdds",
      systemImageName: "sparkles"
    )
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
  }
}

// MARK: - Focus filter: on a Travel Focus, StayOdds widgets show only the current trip (1.3.4)
// The system runs perform() when the Focus turns on, when its settings change and when it turns off (then with the
// default values, so the default must be "off"). The answer goes into the App Group, where the widgets read it
// (targets/widgets/StayOddsSnapshot.swift SnapshotStore.travelFocusOn).
let stayOddsFocusTripOnlyKey = "stayodds_focus_trip_only_v1"

@available(iOS 16.4, *)
struct StayOddsTravelFocusFilter: SetFocusFilterIntent {
  static var title: LocalizedStringResource = "Show My Current Trip"
  static var description: IntentDescription? = IntentDescription(
    "When this Focus is on, StayOdds widgets show only your current trip and its hotels."
  )

  @Parameter(title: "Only show my current trip", default: false)
  var onlyCurrentTrip: Bool

  var displayRepresentation: DisplayRepresentation {
    onlyCurrentTrip
      ? DisplayRepresentation(title: "Current trip only", subtitle: "Widgets show just your trip")
      : DisplayRepresentation(title: "Everything", subtitle: "Widgets show all your hotels")
  }

  func perform() async throws -> some IntentResult {
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    defaults?.set(onlyCurrentTrip, forKey: stayOddsFocusTripOnlyKey)
    #if canImport(WidgetKit)
    WidgetCenter.shared.reloadAllTimelines()
    #endif
    return .result()
  }
}

// MARK: - Open a hotel's StayOdds page (Visual Intelligence results, Spotlight, Shortcuts)
@available(iOS 16.4, *)
struct OpenStayOddsHotelIntent: OpenIntent {
  static var title: LocalizedStringResource = "Open Hotel in StayOdds"
  static var description = IntentDescription("Open a hotel's StayOdds page with its score and live prices.")

  @Parameter(title: "Hotel")
  var target: StayOddsHotelEntity

  @MainActor
  func perform() async throws -> some IntentResult {
    if target.id.hasPrefix(stayOddsSearchPrefix) {
      await openStayOddsSearch(String(target.id.dropFirst(stayOddsSearchPrefix.count)))
      return .result()
    }
    let id = target.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? target.id
    if let url = URL(string: "stayodds://hotel/\(id)") {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

// MARK: - Visual Intelligence (iOS 26): point the camera at a hotel, or take a screenshot of one, to see StayOdds
// Apple's labels are general ("building", "pool"), so the words in the picture are read on the phone with Vision
// (free, offline) and matched against the hotel catalogue the app saves (hotel-catalog.json).
private enum StayOddsVisualMatch {
  /// Text lines read from the picture, best first. Runs on the phone only.
  static func readText(_ pixelBuffer: CVPixelBuffer) -> [String] {
    #if canImport(Vision)
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, options: [:])
    guard (try? handler.perform([request])) != nil else { return [] }
    return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    #else
    return []
    #endif
  }

  /// Catalogue hotels named in the text, best match first.
  static func hotels(in lines: [String], limit: Int = 10) -> [CatalogHotel] {
    let clean = lines.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { $0.count >= 3 }
    guard !clean.isEmpty else { return [] }
    let everything = " " + clean.map { HotelCatalog.fold($0) }.joined(separator: " ") + " "
    var scores: [String: (CatalogHotel, Double)] = [:]

    // 1. the hotel's whole name appears in the picture (a sign, a booking page, a map card)
    for h in HotelCatalog.all() {
      let name = HotelCatalog.fold(h.n)
      guard name.count >= 6, HotelCatalog.words(h.n).count >= 1 else { continue }
      if everything.contains(" \(name) ") || everything.contains(" \(name)") {
        let place = HotelCatalog.fold("\(h.l ?? "") \(h.c ?? "")").split(separator: " ")
        let placeBonus = place.contains { $0.count >= 4 && everything.contains(" \($0) ") } ? 5.0 : 0
        scores[h.id] = (h, 100 + Double(name.count) + placeBonus + Double(h.s ?? 0) / 1000)
      }
    }

    // 2. a line that reads like a hotel name ("Four Seasons Bali") matched word by word
    for (i, line) in clean.prefix(25).enumerated() where HotelCatalog.words(line).count >= 2 {
      for (rank, h) in HotelCatalog.search(line).prefix(3).enumerated() where scores[h.id] == nil {
        scores[h.id] = (h, 50 - Double(rank) * 5 - Double(i) * 0.5 + Double(h.s ?? 0) / 1000)
      }
    }
    return scores.values.sorted { $0.1 > $1.1 }.prefix(limit).map { $0.0 }
  }

  @available(iOS 16.4, *)
  static func entity(_ h: CatalogHotel) -> StayOddsHotelEntity {
    let place = [h.l, h.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    return StayOddsHotelEntity(id: h.id, name: h.n, place: place, score: h.s)
  }
}

#if canImport(VisualIntelligence)
@available(iOS 26.0, *)
private func stayOddsLines(_ input: SemanticContentDescriptor) -> [String] {
  var lines: [String] = []
  if let buffer = input.pixelBuffer {
    lines = buffer.withUnsafeBuffer { StayOddsVisualMatch.readText($0) }
  }
  return lines + input.labels
}

@available(iOS 26.0, *)
struct StayOddsHotelVisualQuery: IntentValueQuery {
  func values(for input: SemanticContentDescriptor) async throws -> [StayOddsHotelEntity] {
    StayOddsVisualMatch.hotels(in: stayOddsLines(input)).map(StayOddsVisualMatch.entity)
  }
}

/// "More results" under the Visual Intelligence results: opens StayOdds on a search for what was read.
@available(iOS 26.0, *)
@AppIntent(schema: .visualIntelligence.semanticContentSearch)
struct StayOddsVisualSearchIntent: AppIntent {
  var semanticContent: SemanticContentDescriptor

  @MainActor
  func perform() async throws -> some IntentResult {
    let lines = stayOddsLines(semanticContent)
    let best = StayOddsVisualMatch.hotels(in: lines, limit: 1).first
    let query = best?.n ?? lines.first(where: { HotelCatalog.words($0).count >= 2 }) ?? "hotels"
    await openStayOddsSearch(query)
    return .result()
  }
}
#endif
#endif
