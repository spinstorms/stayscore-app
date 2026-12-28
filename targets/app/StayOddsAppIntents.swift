#if canImport(AppIntents)
import AppIntents
import Foundation
import UIKit
#if canImport(SwiftUI)
import SwiftUI
#endif
#if canImport(CoreSpotlight)
import CoreSpotlight
#endif
#if canImport(CryptoKit)
import CryptoKit
#endif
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
  /// N151: optional extras the app may add later (a short description, the brand, search words). They make the
  /// Apple Intelligence index richer ("the hotel with overwater villas"); older catalogues simply leave them out.
  let d: String?
  let b: String?
  let k: [String]?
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
  static func places(_ list: [CatalogHotel]? = nil) -> [(name: String, hotels: [CatalogHotel])] {
    var map: [String: (String, [CatalogHotel])] = [:]
    for h in list ?? all() {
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

/// Lets the app refresh Siri's list of hotel and place names after it saves the catalogue (the bridge calls this
/// right after writing hotel-catalog.json). N151: on iOS 18+ it also puts the hotels and places into Spotlight's
/// semantic index for Apple Intelligence, off the main thread and only when the catalogue actually changed.
@objc(StayOddsShortcutsUpdater)
public class StayOddsShortcutsUpdater: NSObject {
  @objc public static func update() {
    if #available(iOS 16.4, *) {
      StayOddsAppShortcuts.updateAppShortcutParameters()
    }
    if #available(iOS 18.0, *) {
      Task.detached(priority: .utility) {
        await StayOddsEntityIndexer.indexIfChanged()
      }
    }
  }
}

@available(iOS 16.4, *)
struct StayOddsHotelEntity: AppEntity {
  let id: String
  let name: String
  let place: String
  let score: Int?
  /// N151: for directions on the Siri card and the Apple Intelligence index
  var lat: Double? = nil
  var lng: Double? = nil
  var blurb: String? = nil
  var keywords: [String] = []

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotel"
  static var defaultQuery = StayOddsHotelQuery()

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(place)")
  }
}

@available(iOS 16.4, *)
struct StayOddsHotelQuery: EntityStringQuery {
  private func entity(_ h: CatalogHotel) -> StayOddsHotelEntity {
    StayOddsHotelEntity.from(h)
  }
  func entities(for identifiers: [String]) async throws -> [StayOddsHotelEntity] {
    var found = HotelCatalog.all().filter { identifiers.contains($0.id) }.map(entity)
    // a shortlist or trip hotel that isn't in the catalogue yet (the Siri card asks for it again when it refreshes)
    let missing = identifiers.filter { id in !found.contains { $0.id == id } }
    if !missing.isEmpty, let snap = SiriSnapshot.load() {
      for id in missing {
        if let h = snap.hotel(id) {
          found.append(StayOddsHotelEntity(id: id, name: h.name, place: h.place, score: h.score, lat: h.lat, lng: h.lng))
        } else if id.hasPrefix(stayOddsSearchPrefix) {
          let text = String(id.dropFirst(stayOddsSearchPrefix.count))
          found.append(StayOddsHotelEntity(id: id, name: text, place: "Search StayOdds", score: nil))
        }
      }
    }
    return found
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
  static var description = IntentDescription("Says a hotel's StayOdds score out of 100 and shows its card. The score is built from guest reviews, critics, awards and our own stays.", searchKeywords: ["rating", "review", "how good", "score", "worth it"])
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Hotel", description: "The hotel to look up, by its name", requestValueDialog: "Which hotel?")
  var hotel: StayOddsHotelEntity

  static var parameterSummary: some ParameterSummary { Summary("Get the StayOdds score for \(\.$hotel)") }

  func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
    if hotel.id.hasPrefix(stayOddsSearchPrefix) {
      let text = String(hotel.id.dropFirst(stayOddsSearchPrefix.count))
      throw needsToContinueInForegroundError("I'm not sure which hotel that is, so I'll search StayOdds for \(text).") {
        await openStayOddsSearch(text)
      }
    }
    let said: String
    if let score = hotel.score {
      said = "\(hotel.name) in \(hotel.place) scores \(score) percent on StayOdds."
    } else {
      said = "\(hotel.name) doesn't have a StayOdds score yet."
    }
    // N151: the hotel on its photo with its logo and score; on iOS 26 the same card with Open and Directions buttons
    if #available(iOS 26.0, *), stayOddsInteractiveSiriCards {
      return .result(opensIntent: StayOddsShowHotelCardIntent(hotel: hotel, note: nil), dialog: "\(said)", view: EmptyView())
    }
    return .result(dialog: "\(said)", view: SiriHotelCardView(card: SiriHotelModel.make(hotel), actions: EmptyView()))
  }
}

// MARK: - "Best hotels in Iceland on StayOdds" (answers out loud)
@available(iOS 16.4, *)
struct TopHotelsInPlaceIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Best Hotels in a Destination"
  static var description = IntentDescription("Says the three best-scoring StayOdds hotels in a country or town, without opening the app.", searchKeywords: ["best hotel", "top hotels", "where to stay", "recommend"])
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Destination", description: "A country or town that has StayOdds hotels, such as Bali or Iceland", requestValueDialog: "Which country or town?")
  var place: StayOddsPlaceEntity

  static var parameterSummary: some ParameterSummary { Summary("Best StayOdds hotels in \(\.$place)") }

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
  static var description = IntentDescription("Opens StayOdds on every hotel it scores in a country or town, best first, to browse them in the app.", searchKeywords: ["browse", "show me", "list"])
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Destination", description: "A country or town that has StayOdds hotels, such as Bali or Iceland", requestValueDialog: "Which country or town?")
  var place: StayOddsPlaceEntity

  static var parameterSummary: some ParameterSummary { Summary("Show \(\.$place) hotels in StayOdds") }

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
  static var description = IntentDescription("Opens Ask StayOdds with a description of the stay someone wants, and the app's on-device AI picks matching hotels from StayOdds scores with a reason for each. Use when the request describes a kind of stay rather than naming a hotel or a place.", searchKeywords: ["find me", "romantic", "quiet", "family", "honeymoon", "beach"])
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Request", description: "The stay in plain words, with any place, dates, budget or who is travelling, such as quiet beach hotel for two in May", requestValueDialog: "What kind of stay are you looking for?")
  var request: String

  static var parameterSummary: some ParameterSummary { Summary("Ask StayOdds for \(\.$request)") }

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
  static var description = IntentDescription("Shows the person's next StayOdds trip: how many days until it starts, its stops and hotel scores, or the next flight's live times and gate when a journey is close.", searchKeywords: ["my trip", "my flight", "when do I leave", "itinerary", "holiday"])
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
    // N151: "How's my flight?" answers with the Flight Board (live times, gate, countdown) while a journey is close;
    // otherwise the trip on its photo with each stay's logo and score
    let now = Date()
    let snap = SiriSnapshot.load()
    let said = SiriNextTripModel.make(snap, now: now).said
    if #available(iOS 26.0, *), stayOddsInteractiveSiriCards {
      return .result(opensIntent: StayOddsShowTripCardIntent(), dialog: "\(said)", view: EmptyView())
    }
    return .result(dialog: "\(said)", view: SiriNextTripView(model: SiriNextTripModel.make(snap, now: now), now: now, actions: EmptyView()))
  }
}

@available(iOS 16.4, *)
struct CheckTopShortlistIntent: AppIntent {
  static var title: LocalizedStringResource = "Check My Top StayOdds Hotel"
  static var description = IntentDescription("Shows the highest-scoring hotel the person saved to their StayOdds shortlist.", searchKeywords: ["saved", "favourite", "shortlist", "wishlist"])
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
    guard let top = SiriSnapshot.load()?.shortlist?.first(where: { ($0.id ?? "").isEmpty == false && $0.name != nil }),
          let id = top.id, let name = top.name else {
      return .result(dialog: "Your StayOdds shortlist is ready whenever you save a resort.", view: EmptyView())
    }
    let country = top.country ?? ""
    let said = top.stayOdds.map { "Top of your StayOdds shortlist is \(name) in \(country) with a \($0)% StayOdds score." }
      ?? "Top of your StayOdds shortlist is \(name) in \(country)."
    let place = [top.location, top.country].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    let base = id.components(separatedBy: "~r").first ?? id
    let cat = HotelCatalog.all().first { $0.id == base }
    let entity = StayOddsHotelEntity(id: base, name: name, place: place, score: top.stayOdds, lat: cat?.a, lng: cat?.o)
    if #available(iOS 26.0, *), stayOddsInteractiveSiriCards {
      return .result(opensIntent: StayOddsShowHotelCardIntent(hotel: entity, note: "Top of your shortlist"), dialog: "\(said)", view: EmptyView())
    }
    return .result(dialog: "\(said)", view: SiriHotelCardView(card: SiriHotelModel.make(entity, note: "Top of your shortlist"), actions: EmptyView()))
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
  static var description = IntentDescription("Finds the best-scoring StayOdds hotel within 150 kilometres of the person's last known location and offers driving directions in Maps.", searchKeywords: ["nearby", "around here", "close to me"])
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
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
    let entity = StayOddsHotelEntity.from(h)
    let note = stayOddsDistanceWords(best.1).capitalizedFirst
    // N151: on iOS 26 the hotel card with a Directions button instead of the "Want directions?" question
    if #available(iOS 26.0, *), stayOddsInteractiveSiriCards {
      return .result(opensIntent: StayOddsShowHotelCardIntent(hotel: entity, note: note), dialog: "\(said)", view: EmptyView())
    }
    guard let url = stayOddsMapsURL(lat: a, lng: o, name: h.n) else {
      return .result(dialog: "\(said)", view: SiriHotelCardView(card: SiriHotelModel.make(entity, note: note), actions: EmptyView()))
    }
    // Siri reads this and asks to continue; saying yes opens Maps with directions (works in CarPlay)
    throw needsToContinueInForegroundError("\(said) Want directions?") {
      _ = await UIApplication.shared.open(url)
    }
  }
}

@available(iOS 16.4, *)
struct DirectionsToHotelIntent: AppIntent, ForegroundContinuableIntent {
  static var title: LocalizedStringResource = "Directions to a StayOdds Hotel"
  static var description = IntentDescription("Opens driving directions in Maps to a hotel the person names.", searchKeywords: ["navigate", "take me to", "route", "how do I get to"])
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Hotel", description: "The hotel to drive to, by its name", requestValueDialog: "Which hotel?")
  var hotel: StayOddsHotelEntity

  static var parameterSummary: some ParameterSummary { Summary("Directions to \(\.$hotel)") }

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
  static var description = IntentDescription("Opens driving directions in Maps to the first hotel on the person's next StayOdds trip, without naming it.", searchKeywords: ["take me to my hotel", "navigate to my hotel"])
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
  static var description = IntentDescription("Puts the next flight from the person's StayOdds trip on the Lock Screen and in the Dynamic Island as a Live Activity, with times, gate and a countdown.", searchKeywords: ["live activity", "track my flight", "lock screen"])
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
        "What is my next \(.applicationName) trip",
        "How's my flight on \(.applicationName)",
        "Check my flight in \(.applicationName)",
        "When does my flight leave on \(.applicationName)",
        "How's my next trip on \(.applicationName)"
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

// MARK: - N151 Siri and Shortcuts cards (Oliver 16 Dec)
// Siri answers with a card as well as words: "How's my flight?" shows the Flight Board (airline logo, flight number,
// times, countdown, gate and terminal), "What's the score for <hotel>?" shows the hotel on its photo with its logo and
// StayOdds %. iOS 16.4 to 25 get the card as a picture; iOS 26 gets the same card with buttons (Refresh, Directions,
// Open) through Apple's interactive snippets (SnippetIntent). The widget data types live in the widget target, so the
// few fields the cards need are read here from the same App Group snapshot the widgets use.

/// Turns the iOS 26 buttons off in one place if Siri ever shows the cards badly (then every iOS gets the picture card).
let stayOddsInteractiveSiriCards = true

extension String {
  var capitalizedFirst: String { prefix(1).uppercased() + dropFirst() }
}

private struct SiriBoard: Decodable {
  var mode: String?
  var flightCode: String?
  var airlineLogoKey: String?
  var fromCode: String?
  var toCode: String?
  var fromCity: String?
  var toCity: String?
  var departTime: String?
  var departWas: String?
  var arriveTime: String?
  var arriveWas: String?
  var departEpochMs: Double?
  var arriveEpochMs: Double?
  var terminal: String?
  var gate: String?
  var seat: String?
  var arriveTerminal: String?
  var baggage: String?
  var delayMinutes: Int?
  /// N254: live data has said how this flight is doing; until then "Scheduled", never "On time"
  var liveKnown: Bool?
  var cancelled: Bool?
  var hotelName: String?
  var hotelLogoKey: String?
  var stayOdds: Int?
  var imageKey: String?
  var regionKey: String?
  var demo: Bool?
  var deepLink: String?

  enum Stage { case before, boarding, air, landed }

  var departDate: Date { Date(timeIntervalSince1970: (departEpochMs ?? 0) / 1000) }
  var arriveDate: Date { Date(timeIntervalSince1970: (arriveEpochMs ?? 0) / 1000) }
  var isValid: Bool { departEpochMs != nil && arriveEpochMs != nil && !(fromCode ?? "").isEmpty && !(toCode ?? "").isEmpty }
  var isFlight: Bool { mode == nil || mode == "flight" }
  var code: String { flightCode.flatMap { $0.isEmpty ? nil : $0 } ?? (isFlight ? "Flight" : modeWord) }
  var modeWord: String {
    switch mode ?? "flight" {
    case "seaplane": return "Seaplane"
    case "boat": return "Boat"
    case "train": return "Train"
    case "transfer": return "Transfer"
    default: return "Flight"
    }
  }
  var symbolName: String {
    switch mode ?? "flight" {
    case "seaplane": return "airplane.circle"
    case "boat": return "ferry"
    case "train": return "tram"
    case "transfer": return "car"
    default: return "airplane"
    }
  }
  /// the board keeps a journey until 3 hours after it lands (the belt, then the hotel), like the widget
  func isCurrent(_ now: Date) -> Bool { isValid && now < arriveDate.addingTimeInterval(3 * 3600) }

  func stage(_ now: Date) -> Stage {
    if now >= arriveDate { return .landed }
    if now >= departDate { return .air }
    if now >= departDate.addingTimeInterval(-45 * 60) { return .boarding }
    return .before
  }

  func progress(_ now: Date) -> Double {
    let span = max(60, arriveDate.timeIntervalSince(departDate))
    return min(1, max(0, now.timeIntervalSince(departDate) / span))
  }

  func onlyScheduled(_ stage: Stage) -> Bool { isFlight && stage == .before && liveKnown != true && cancelled != true && (delayMinutes ?? 0) < 5 }

  func ink(_ stage: Stage) -> Color {
    if cancelled == true { return SiriInk.bad }
    if onlyScheduled(stage) { return SiriInk.sub }
    let d = delayMinutes ?? 0
    return d >= 45 ? SiriInk.bad : d >= 15 ? SiriInk.late : SiriInk.onTime
  }

  func statusText(_ stage: Stage) -> String {
    if cancelled == true { return "Cancelled" }
    switch stage {
    case .before:
      if let d = delayMinutes, d >= 5 { return "Delayed \(d)m" }
      return isFlight && liveKnown != true ? "Scheduled" : "On time"
    case .boarding:
      if !isFlight { return mode == "train" ? "Leaving soon" : "Boarding soon" }
      if let g = gate, !g.isEmpty { return "Boarding · Gate \(g)" }
      return "Boarding soon"
    case .air:
      switch mode ?? "flight" {
      case "boat": return "At sea"
      case "train", "transfer": return "On the way"
      default: return "In the air"
      }
    case .landed:
      if !isFlight { return "Arrived" }
      if let belt = baggage, !belt.isEmpty { return "Landed · Belt \(belt)" }
      return "Landed"
    }
  }

  private func bare(_ t: String) -> String {
    let s = t.replacingOccurrences(of: "Terminal ", with: "")
    return s.hasPrefix("T") && s.count <= 3 ? String(s.dropFirst()) : s
  }

  func facts(_ stage: Stage) -> [(String, String)] {
    var out: [(String, String)] = []
    if !isFlight {
      if let s = seat, !s.isEmpty { out.append(("SEAT", s)) }
      return out
    }
    switch stage {
    case .before, .boarding:
      if let t = terminal, !t.isEmpty { out.append(("TERMINAL", bare(t))) }
      out.append(("GATE", gate.flatMap { $0.isEmpty ? nil : $0 } ?? "TBC"))
      if let s = seat, !s.isEmpty { out.append(("SEAT", s)) }
    case .air:
      if let s = seat, !s.isEmpty { out.append(("SEAT", s)) }
      if let t = arriveTerminal, !t.isEmpty { out.append(("ARRIVES", "T" + bare(t))) }
    case .landed:
      out.append(("BELT", baggage.flatMap { $0.isEmpty ? nil : $0 } ?? "TBC"))
      if let t = arriveTerminal, !t.isEmpty { out.append(("TERMINAL", bare(t))) }
    }
    return out
  }

  /// what Siri says
  func said(_ now: Date) -> String {
    let to = toCity ?? toCode ?? "your destination"
    if cancelled == true { return "\(code) to \(to) is cancelled. Open StayOdds for your options." }
    switch stage(now) {
    case .before, .boarding:
      var s = "Your next \(isFlight ? "flight" : modeWord.lowercased()), \(code) to \(to), leaves"
      if let t = departTime, !t.isEmpty { s += " at \(t)" }
      let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: now), to: Calendar.current.startOfDay(for: departDate)).day ?? 0
      s += days <= 0 ? " today" : days == 1 ? " tomorrow" : " in \(days) days"
      if isFlight {
        if let t = terminal, !t.isEmpty { s += ", terminal \(bare(t))" }
        if let g = gate, !g.isEmpty { s += ", gate \(g)" }
      }
      s += "."
      if let d = delayMinutes, d >= 5 { s += " It's running \(d) minutes late." }
      return s
    case .air:
      var s = "\(code) is on the way to \(to)"
      if let t = arriveTime, !t.isEmpty { s += " and arrives at \(t)" }
      return s + "."
    case .landed:
      var s = "\(code) has arrived in \(to)."
      if isFlight, let b = baggage, !b.isEmpty { s += " Your bags are on belt \(b)." }
      if let h = hotelName { s += " Next stop, \(h)." }
      return s
    }
  }
}

private struct SiriStop: Decodable {
  var id: String?
  var name: String?
  var location: String?
  var country: String?
  var stayOdds: Int?
  var nights: Int?
  var checkInLabel: String?
  var imageKey: String?
  var regionKey: String?
  var logoKey: String?
  var brand: String?
  var lat: Double?
  var lng: Double?
}

private struct SiriTrip: Decodable {
  var id: String?
  var name: String?
  var daysUntil: Int?
  var stopCount: Int?
  var stops: [SiriStop]?
  var deepLink: String?
  var tripScore: Int?
  var regionKey: String?
  var imageKey: String?
  var startLabel: String?
}

private struct SiriHotel: Decodable {
  var id: String?
  var name: String?
  var location: String?
  var country: String?
  var stayOdds: Int?
  var awardLabel: String?
  var deepLink: String?
  var imageKey: String?
  var regionKey: String?
  var logoKey: String?
  var brand: String?
}

/// The widget snapshot, read leniently: one odd field leaves that part out rather than the whole card.
private struct SiriSnapshot: Decodable {
  var upcomingTrip: SiriTrip?
  var shortlist: [SiriHotel]?
  var nearby: [SiriHotel]?
  var trips: [SiriTrip]?
  var flightBoard: SiriBoard?

  enum CodingKeys: String, CodingKey { case upcomingTrip, shortlist, nearby, trips, flightBoard }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    upcomingTrip = (try? c.decodeIfPresent(SiriTrip.self, forKey: .upcomingTrip)) ?? nil
    shortlist = (try? c.decodeIfPresent([SiriHotel].self, forKey: .shortlist)) ?? nil
    nearby = (try? c.decodeIfPresent([SiriHotel].self, forKey: .nearby)) ?? nil
    trips = (try? c.decodeIfPresent([SiriTrip].self, forKey: .trips)) ?? nil
    flightBoard = (try? c.decodeIfPresent(SiriBoard.self, forKey: .flightBoard)) ?? nil
  }

  static func load() -> SiriSnapshot? {
    guard let raw = UserDefaults(suiteName: "group.com.stayodds.app")?.string(forKey: "stayodds_widget_snapshot_v1"),
          let data = raw.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(SiriSnapshot.self, from: data)
  }

  /// photo, logo and award keys for a hotel the app already sent to the widgets
  struct Known {
    var name: String
    var place: String
    var score: Int?
    var imageKey: String?
    var regionKey: String?
    var logoKey: String?
    var brand: String?
    var award: String?
    var lat: Double?
    var lng: Double?
  }

  func hotel(_ id: String) -> Known? {
    let base = id.components(separatedBy: "~r").first ?? id
    for h in (shortlist ?? []) + (nearby ?? []) where (h.id ?? "").components(separatedBy: "~r").first == base {
      return Known(name: h.name ?? "", place: [h.location, h.country].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "),
                   score: h.stayOdds, imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey, brand: h.brand, award: h.awardLabel)
    }
    for t in [upcomingTrip].compactMap({ $0 }) + (trips ?? []) {
      for s in t.stops ?? [] where (s.id ?? "").components(separatedBy: "~r").first == base {
        return Known(name: s.name ?? "", place: [s.location, s.country].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "),
                     score: s.stayOdds, imageKey: s.imageKey, regionKey: s.regionKey, logoKey: s.logoKey, brand: s.brand, lat: s.lat, lng: s.lng)
      }
    }
    return nil
  }
}

// MARK: Pictures for the cards: hotel photos the app saved, destination photos and logos bundled in the widgets
private enum SiriArt {
  /// the widget extension inside the app carries the 75 destination photos, brand, hotel and airline logos
  static let widgetBundle: Bundle? = Bundle.main.builtInPlugInsURL.flatMap {
    Bundle(url: $0.appendingPathComponent("StayOddsWidgets.appex"))
  }

  static func bundled(_ name: String, _ ext: String) -> UIImage? {
    for b in [Bundle.main, widgetBundle].compactMap({ $0 }) {
      if let p = b.path(forResource: name, ofType: ext), let img = UIImage(contentsOfFile: p) { return img }
    }
    return nil
  }

  static func cachedPhotoURL(_ key: String?) -> URL? {
    guard let key = key, !key.isEmpty,
          let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.stayodds.app") else { return nil }
    let url = base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(key).jpg")
    return FileManager.default.fileExists(atPath: url.path) ? url : nil
  }

  static func cachedPhoto(_ key: String?) -> UIImage? {
    guard let url = cachedPhotoURL(key), let data = try? Data(contentsOf: url) else { return nil }
    return UIImage(data: data)
  }

  /// the key the app saves a hotel's photo under (lib/widgetSync.ts widgetImageKey, then the bridge's safeKey)
  static func photoKey(_ hotelId: String) -> String {
    let id = hotelId.components(separatedBy: "~r").first ?? hotelId
    let k = "h_" + String(id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
    return String(k.prefix(80))
  }

  static func slug(_ s: String) -> String {
    let folded = s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).replacingOccurrences(of: "&", with: " and ")
    let parts = folded.lowercased().unicodeScalars.split { !CharacterSet.alphanumerics.contains($0) }
    return parts.map { String(String.UnicodeScalarView($0)) }.joined(separator: "_")
  }

  static func region(_ key: String?) -> UIImage? {
    guard let r = key, !r.isEmpty else { return nil }
    let k = r.replacingOccurrences(of: "-", with: "_")
    return bundled("region_\(k)", "jpg") ?? bundled("widget_\(k)", "jpg")
  }

  /// the hotel's own photo, then its destination's photo; never a stand-in from somewhere else (Oliver 4 Dec)
  static func photo(imageKey: String?, regionKey: String?, hotelId: String?, country: String?) -> UIImage? {
    let img = cachedPhoto(imageKey) ?? hotelId.flatMap { cachedPhoto(photoKey($0)) }
      ?? region(regionKey) ?? country.flatMap { region(slug($0)) }
    return img.map { fit($0) }
  }

  static func logo(_ key: String?) -> UIImage? {
    guard let key = key, !key.isEmpty else { return nil }
    return bundled(key, "png")
  }

  /// brand logo names (logo_<brand>.png, not the hotels' own logo_h_ files)
  static let brandSlugs: [String] = {
    var out: Set<String> = []
    for b in [Bundle.main, widgetBundle].compactMap({ $0 }) {
      guard let dir = b.resourcePath, let files = try? FileManager.default.contentsOfDirectory(atPath: dir) else { continue }
      for f in files where f.hasPrefix("logo_") && f.hasSuffix(".png") && !f.hasPrefix("logo_h_") {
        out.insert(String(f.dropFirst(5).dropLast(4)))
      }
    }
    return out.sorted { $0.count > $1.count }
  }()

  /// the brand in a hotel's name ("Four Seasons Resort Koh Samui" → four_seasons), longest match first
  static func brandSlug(name: String, brand: String?) -> String? {
    if let b = brand, brandSlugs.contains(slug(b)) { return slug(b) }
    let n = "_" + slug(name) + "_"
    return brandSlugs.first { $0.count >= 3 && n.contains("_\($0)_") }
  }

  /// the hotel's own logo, else its brand's
  static func hotelLogo(id: String, name: String, logoKey: String?, brand: String?) -> UIImage? {
    if let img = logo(logoKey) { return img }
    let base = id.components(separatedBy: "~r").first ?? id
    if let img = logo("logo_h_" + base.replacingOccurrences(of: "-", with: "_")) { return img }
    return brandSlug(name: name, brand: brand).flatMap { logo("logo_" + $0) }
  }

  /// Siri sends the card as a picture: keep photos small so it appears at once
  static func fit(_ img: UIImage, width: CGFloat = 720) -> UIImage {
    guard img.size.width > width else { return img }
    let size = CGSize(width: width, height: (img.size.height * width / img.size.width).rounded())
    let format = UIGraphicsImageRendererFormat.default()
    format.scale = 1
    return UIGraphicsImageRenderer(size: size, format: format).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
  }

  static func isSolidBadge(_ image: UIImage) -> Bool {
    guard let cg = image.cgImage, let data = cg.dataProvider?.data, let ptr = CFDataGetBytePtr(data),
          cg.bitsPerPixel >= 32 else { return false }
    let first = cg.alphaInfo == .premultipliedFirst || cg.alphaInfo == .first || cg.alphaInfo == .noneSkipFirst
    let opaque = cg.alphaInfo == .none || cg.alphaInfo == .noneSkipLast || cg.alphaInfo == .noneSkipFirst
    if opaque { return true }
    return (first ? ptr[0] : ptr[3]) > 200
  }
}

// MARK: Card models
private struct SiriHotelModel {
  let id: String
  let name: String
  let place: String
  let score: Int?
  let award: String?
  let note: String?
  let photo: UIImage?
  let logo: UIImage?
  let lat: Double?
  let lng: Double?
  let searchOnly: Bool

  var link: String {
    searchOnly
      ? "stayodds://explore?q=\(name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? name)"
      : "stayodds://hotel/\(id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id)"
  }

  var directions: URL? {
    guard let a = lat, let o = lng else { return nil }
    return stayOddsMapsURL(lat: a, lng: o, name: name)
  }

  @available(iOS 16.4, *)
  static func make(_ e: StayOddsHotelEntity, note: String? = nil) -> SiriHotelModel {
    let base = e.id.components(separatedBy: "~r").first ?? e.id
    let searchOnly = e.id.hasPrefix(stayOddsSearchPrefix)
    let known = searchOnly ? nil : SiriSnapshot.load()?.hotel(base)
    let cat = searchOnly ? nil : HotelCatalog.all().first { $0.id == base }
    let country = cat?.c ?? e.place.components(separatedBy: ", ").last
    return SiriHotelModel(
      id: base,
      name: e.name,
      place: e.place,
      score: e.score ?? known?.score ?? cat?.s,
      award: known?.award,
      note: note,
      photo: searchOnly ? nil : SiriArt.photo(imageKey: known?.imageKey, regionKey: known?.regionKey, hotelId: base, country: country),
      logo: searchOnly ? nil : SiriArt.hotelLogo(id: base, name: e.name, logoKey: known?.logoKey, brand: known?.brand ?? cat?.b),
      lat: e.lat ?? cat?.a ?? known?.lat,
      lng: e.lng ?? cat?.o ?? known?.lng,
      searchOnly: searchOnly
    )
  }
}

private struct SiriStopModel: Identifiable {
  let id: String
  let name: String
  let place: String
  let score: Int?
  let nights: Int?
  let logo: UIImage?
}

private struct SiriNextTripModel {
  enum Kind { case flight(SiriBoard), trip, none }
  let kind: Kind
  let tripName: String?
  let daysUntil: Int?
  let stops: [SiriStopModel]
  let tripScore: Int?
  let photo: UIImage?
  let airlineLogo: UIImage?
  let hotelLogo: UIImage?
  let link: String
  /// where Directions goes: the airport before take-off, the first hotel after
  let directions: URL?
  let said: String

  static func make(_ snap: SiriSnapshot?, now: Date) -> SiriNextTripModel {
    let trip = snap?.upcomingTrip ?? snap?.trips?.first
    let stops: [SiriStopModel] = (trip?.stops ?? []).prefix(3).enumerated().map { i, s in
      let id = s.id ?? "stop\(i)"
      return SiriStopModel(id: "\(i)-\(id)", name: s.name ?? "", place: s.location ?? s.country ?? "", score: s.stayOdds, nights: s.nights,
                           logo: SiriArt.hotelLogo(id: id, name: s.name ?? "", logoKey: s.logoKey, brand: s.brand))
    }
    let firstStop = trip?.stops?.first
    let firstId = (firstStop?.id ?? "").components(separatedBy: "~r").first ?? ""
    let cat = firstId.isEmpty ? nil : HotelCatalog.all().first { $0.id == firstId }
    let hotelLat = firstStop?.lat ?? cat?.a
    let hotelLng = firstStop?.lng ?? cat?.o
    let hotelDirections: URL? = {
      guard let a = hotelLat, let o = hotelLng else { return nil }
      return stayOddsMapsURL(lat: a, lng: o, name: firstStop?.name ?? cat?.n ?? "Hotel")
    }()
    let tripLink = trip?.deepLink ?? "stayodds://my-trips"

    // the board while a journey is close: from 7 days before until 3 hours after it arrives
    if let b = snap?.flightBoard, b.isCurrent(now), b.departDate.timeIntervalSince(now) < 7 * 86400 {
      let stage = b.stage(now)
      var dir = hotelDirections
      if stage == .before || stage == .boarding {
        let q = b.isFlight ? "\(b.fromCode ?? "") airport\(b.terminal.map { " terminal \($0.replacingOccurrences(of: "Terminal ", with: ""))" } ?? "")" : (b.fromCity ?? b.fromCode ?? "")
        dir = URL(string: "maps://?daddr=\(q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")&dirflg=d")
      }
      return SiriNextTripModel(
        kind: .flight(b), tripName: trip?.name, daysUntil: trip?.daysUntil, stops: stops, tripScore: trip?.tripScore,
        photo: SiriArt.photo(imageKey: b.imageKey ?? trip?.imageKey, regionKey: b.regionKey ?? trip?.regionKey, hotelId: nil, country: nil),
        airlineLogo: SiriArt.logo(b.airlineLogoKey),
        hotelLogo: SiriArt.logo(b.hotelLogoKey),
        link: b.deepLink ?? tripLink, directions: dir, said: b.said(now))
    }
    guard let t = trip, let name = t.name else {
      return SiriNextTripModel(kind: .none, tripName: nil, daysUntil: nil, stops: [], tripScore: nil, photo: SiriArt.region("maldives"),
                               airlineLogo: nil, hotelLogo: nil, link: "stayodds://my-trips", directions: nil,
                               said: "You don't have an active StayOdds trip yet. Open StayOdds to plan one.")
    }
    let count = t.stopCount ?? t.stops?.count ?? 0
    let said = t.daysUntil.map { "Your next trip is \(name) in \($0) days with \(count) curated luxury stays." }
      ?? "Your active StayOdds trip is \(name) with \(count) curated luxury stays."
    let photo = SiriArt.photo(imageKey: t.imageKey ?? firstStop?.imageKey, regionKey: t.regionKey ?? firstStop?.regionKey,
                              hotelId: firstId.isEmpty ? nil : firstId, country: firstStop?.country)
    return SiriNextTripModel(kind: .trip, tripName: name, daysUntil: t.daysUntil, stops: stops, tripScore: t.tripScore, photo: photo,
                             airlineLogo: nil, hotelLogo: nil, link: tripLink, directions: hotelDirections, said: said)
  }
}

// MARK: Card views (StayOdds navy and orange, real photos, brand logos, big type)
private enum SiriInk {
  static let navy = Color(red: 0.043, green: 0.090, blue: 0.125) // #0B1720, the splash navy
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102) // #E8501A
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let time = Color(red: 1.0, green: 0.545, blue: 0.369) // #FF8B5E, the board's times
  static let sub = Color(red: 0.788, green: 0.749, blue: 0.702) // #C9BFB3
  static let onTime = Color(red: 0.204, green: 0.780, blue: 0.435)
  static let late = Color(red: 1.0, green: 0.639, blue: 0.102)
  static let bad = Color(red: 1.0, green: 0.318, blue: 0.278)
}

/// the photo filling the card, navy shade where the text sits; plain navy when there is no photo
private struct SiriBackdrop: View {
  let photo: UIImage?
  var top: Double = 0.45
  var bottom: Double = 0.92
  var body: some View {
    ZStack {
      SiriInk.navy
      if let img = photo {
        Color.clear.overlay(Image(uiImage: img).resizable().aspectRatio(contentMode: .fill)).clipped()
      }
      LinearGradient(stops: [.init(color: SiriInk.navy.opacity(top), location: 0), .init(color: SiriInk.navy.opacity(0.15), location: 0.42),
                             .init(color: SiriInk.navy.opacity(bottom), location: 1)], startPoint: .top, endPoint: .bottom)
    }
  }
}

/// a logo with no plate (Apple HIG): white on the photo, unless it is a solid badge with its own colours
private struct SiriMark: View {
  let image: UIImage
  let height: CGFloat
  var maxWidthFactor: CGFloat = 5
  var body: some View {
    let aspect = image.size.height > 0 ? image.size.width / image.size.height : 3
    let w = min(height * aspect, height * maxWidthFactor)
    Group {
      if SiriArt.isSolidBadge(image) {
        Image(uiImage: image).resizable().interpolation(.high).scaledToFit().clipShape(RoundedRectangle(cornerRadius: 4))
      } else {
        Image(uiImage: image).renderingMode(.template).resizable().interpolation(.high).scaledToFit()
          .foregroundStyle(.white).shadow(color: .black.opacity(0.35), radius: 2)
      }
    }
    .frame(width: w, height: w / max(aspect, 0.1))
    .accessibilityHidden(true)
  }
}

private struct SiriScoreBadge: View {
  let score: Int
  var size: CGFloat = 30
  var body: some View {
    VStack(spacing: 0) {
      Text("\(score)%").font(.system(size: size, weight: .black, design: .rounded)).foregroundStyle(.white).monospacedDigit()
      Text("STAYODDS").font(.system(size: max(9, size * 0.32), weight: .heavy)).kerning(1).foregroundStyle(SiriInk.apricot)
    }
    .padding(.horizontal, 12).padding(.vertical, 7)
    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(SiriInk.navy.opacity(0.78)))
    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(SiriInk.coral.opacity(0.85), lineWidth: 1.5))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("StayOdds \(score) percent")
  }
}

/// the journey as a gentle arc: flown part in the status colour, the vehicle on it
private struct SiriArc: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    p.move(to: CGPoint(x: rect.minX + 5, y: rect.maxY - 4))
    p.addQuadCurve(to: CGPoint(x: rect.maxX - 5, y: rect.maxY - 4), control: CGPoint(x: rect.midX, y: rect.minY - rect.height * 0.5))
    return p
  }
}

private struct SiriTrack: View {
  let progress: Double
  let landed: Bool
  let color: Color
  let symbol: String
  var body: some View {
    GeometryReader { geo in
      let rect = CGRect(origin: .zero, size: geo.size)
      let t = min(0.995, max(0.005, progress))
      let path = SiriArc().path(in: rect)
      let at = path.trimmedPath(from: 0, to: t).currentPoint ?? CGPoint(x: rect.minX, y: rect.maxY)
      let back = path.trimmedPath(from: 0, to: max(0, t - 0.02)).currentPoint ?? at
      let angle = atan2(at.y - back.y, at.x - back.x)
      ZStack(alignment: .topLeading) {
        SiriArc().stroke(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, dash: [1, 5]))
        SiriArc().trim(from: 0, to: landed ? 1 : t).stroke(color, style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
        Circle().fill(color).frame(width: 8, height: 8).position(x: rect.minX + 5, y: rect.maxY - 4)
        Circle().fill(landed ? color : Color.white.opacity(0.55)).frame(width: 8, height: 8).position(x: rect.maxX - 5, y: rect.maxY - 4)
        if !landed {
          ZStack {
            Circle().fill(.white).frame(width: 24, height: 24).shadow(color: .black.opacity(0.4), radius: 2)
            Image(systemName: symbol).font(.system(size: 12, weight: .black)).foregroundStyle(color)
              .rotationEffect(.radians(symbol == "airplane" ? angle : 0))
          }
          .position(at)
        }
      }
    }
    .accessibilityHidden(true)
  }
}

private struct SiriFlightCardView<Actions: View>: View {
  let model: SiriNextTripModel
  let b: SiriBoard
  let now: Date
  let actions: Actions

  private func codeBlock(_ code: String, _ time: String?, _ was: String?, _ alignment: HorizontalAlignment) -> some View {
    VStack(alignment: alignment, spacing: 0) {
      Text(code).font(.system(size: code.count > 4 ? 24 : 36, weight: .black)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.5)
      HStack(spacing: 4) {
        if let w = was, !w.isEmpty {
          Text(w).font(.system(size: 13, weight: .bold)).strikethrough().foregroundStyle(SiriInk.sub)
        }
        Text(time ?? "--:--").font(.system(size: 19, weight: .bold, design: .rounded)).monospacedDigit()
          .foregroundStyle(was == nil ? SiriInk.time : SiriInk.late)
      }
      .lineLimit(1).minimumScaleFactor(0.7)
    }
  }

  @ViewBuilder private func hero(_ stage: SiriBoard.Stage) -> some View {
    Group {
      switch stage {
      case .landed:
        Text(b.isFlight ? "Landed" : "Arrived")
      case .air:
        Text(timerInterval: now...max(now, b.arriveDate), countsDown: true)
      case .before, .boarding:
        if b.departDate.timeIntervalSince(now) > 24 * 3600 {
          let cal = Calendar.current
          let days = max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: b.departDate)).day ?? 1)
          Text(days == 1 ? "1 day" : "\(days) days")
        } else {
          Text(timerInterval: now...max(now, b.departDate), countsDown: true)
        }
      }
    }
    .font(.system(size: 30, weight: .heavy, design: .rounded)).monospacedDigit()
    .multilineTextAlignment(.center)
    .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.55)
  }

  private func caption(_ stage: SiriBoard.Stage) -> String {
    switch stage {
    case .before, .boarding:
      return b.departDate.timeIntervalSince(now) > 24 * 3600
        ? b.departDate.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated))
        : (b.isFlight ? "to take-off" : "to departure")
    case .air: return "to \(b.toCity ?? b.toCode ?? "")"
    case .landed: return "in \(b.toCity ?? b.toCode ?? "")"
    }
  }

  var body: some View {
    let stage = b.stage(now)
    let ink = b.ink(stage)
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 8) {
        if let img = model.airlineLogo {
          SiriMark(image: img, height: 22, maxWidthFactor: 4.5)
        } else {
          Image(systemName: b.symbolName).font(.system(size: 18, weight: .black)).foregroundStyle(ink)
        }
        Text(b.code).font(.system(size: 20, weight: .black)).foregroundStyle(.white).lineLimit(1).fixedSize()
        Spacer(minLength: 6)
        HStack(spacing: 6) {
          Circle().fill(ink).frame(width: 8, height: 8)
          Text(b.demo == true ? "Demo · \(b.statusText(stage))" : b.statusText(stage))
            .font(.system(size: 14, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.75)
        }
        .padding(.horizontal, 10).padding(.vertical, 5)
        .background(Capsule().fill(SiriInk.navy.opacity(0.7)))
        .overlay(Capsule().stroke(ink.opacity(0.8), lineWidth: 1))
      }
      HStack(alignment: .bottom, spacing: 6) {
        codeBlock(b.fromCode ?? "", b.departTime, b.departWas, .leading)
        VStack(spacing: 1) {
          hero(stage)
          Text(caption(stage)).font(.system(size: 14, weight: .semibold)).foregroundStyle(SiriInk.sub).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
        codeBlock(b.toCode ?? "", b.arriveTime, b.arriveWas, .trailing)
      }
      SiriTrack(progress: b.progress(now), landed: stage == .landed, color: ink, symbol: b.symbolName).frame(height: 26)
      HStack(spacing: 14) {
        ForEach(Array(b.facts(stage).enumerated()), id: \.offset) { _, f in
          VStack(alignment: .leading, spacing: 0) {
            Text(f.0).font(.system(size: 11, weight: .heavy)).kerning(0.5).foregroundStyle(SiriInk.sub)
            Text(f.1).font(.system(size: 20, weight: .black, design: .rounded))
              .foregroundStyle(f.0 == "BELT" && f.1 != "TBC" ? SiriInk.apricot : .white)
          }
          .lineLimit(1).minimumScaleFactor(0.7)
        }
        Spacer(minLength: 4)
        if b.hotelName != nil || model.hotelLogo != nil {
          HStack(spacing: 6) {
            if let img = model.hotelLogo {
              SiriMark(image: img, height: 20, maxWidthFactor: 4)
            } else if let n = b.hotelName {
              Text(n).font(.system(size: 14, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
            }
            if let s = b.stayOdds {
              Text("\(s)%").font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(SiriInk.apricot)
            }
          }
          .fixedSize()
        }
      }
      actions
    }
    .padding(16)
    .background(SiriBackdrop(photo: model.photo, top: 0.62, bottom: 0.94))
    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    .environment(\.colorScheme, .dark)
  }
}

private struct SiriTripCardView<Actions: View>: View {
  let model: SiriNextTripModel
  let actions: Actions
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 2) {
          Text("NEXT TRIP").font(.system(size: 12, weight: .heavy)).kerning(1).foregroundStyle(SiriInk.apricot)
          Text(model.tripName ?? "Plan your next trip").font(.system(size: 26, weight: .heavy)).foregroundStyle(.white)
            .lineLimit(2).minimumScaleFactor(0.7)
          if let d = model.daysUntil {
            Text(d <= 0 ? "Happening now" : d == 1 ? "Tomorrow" : "In \(d) days")
              .font(.system(size: 17, weight: .bold, design: .rounded)).foregroundStyle(SiriInk.time)
          }
        }
        Spacer(minLength: 8)
        if let s = model.tripScore { SiriScoreBadge(score: s, size: 26) }
      }
      Spacer(minLength: 30)
      ForEach(model.stops) { s in
        HStack(spacing: 10) {
          if let img = s.logo {
            SiriMark(image: img, height: 28, maxWidthFactor: 2.8).frame(width: 78, alignment: .center)
          }
          VStack(alignment: .leading, spacing: 0) {
            Text(s.name).font(.system(size: 16, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.75)
            Text([s.place, s.nights.map { $0 == 1 ? "1 night" : "\($0) nights" }].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
              .font(.system(size: 13, weight: .semibold)).foregroundStyle(SiriInk.sub).lineLimit(1)
          }
          Spacer(minLength: 4)
          if let sc = s.score {
            Text("\(sc)%").font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(SiriInk.apricot)
          }
        }
      }
      actions
    }
    .padding(16)
    .frame(minHeight: 220)
    .background(SiriBackdrop(photo: model.photo, top: 0.55, bottom: 0.95))
    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    .environment(\.colorScheme, .dark)
  }
}

private struct SiriNextTripView<Actions: View>: View {
  let model: SiriNextTripModel
  let now: Date
  let actions: Actions
  var body: some View {
    switch model.kind {
    case .flight(let b): SiriFlightCardView(model: model, b: b, now: now, actions: actions)
    case .trip, .none: SiriTripCardView(model: model, actions: actions)
    }
  }
}

private struct SiriHotelCardView<Actions: View>: View {
  let card: SiriHotelModel
  let actions: Actions
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top) {
        if let img = card.logo {
          SiriMark(image: img, height: 42, maxWidthFactor: 4)
        } else if let n = card.note {
          Text(n.uppercased()).font(.system(size: 12, weight: .heavy)).kerning(1).foregroundStyle(SiriInk.apricot)
        }
        Spacer(minLength: 8)
        if let s = card.score { SiriScoreBadge(score: s) }
      }
      Spacer(minLength: 70)
      if card.logo != nil, let n = card.note {
        Text(n.uppercased()).font(.system(size: 12, weight: .heavy)).kerning(1).foregroundStyle(SiriInk.apricot)
      }
      Text(card.name).font(.system(size: 26, weight: .heavy)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.7)
      HStack(spacing: 8) {
        if !card.place.isEmpty {
          Text(card.place).font(.system(size: 16, weight: .semibold)).foregroundStyle(.white.opacity(0.88)).lineLimit(1)
        }
        if let a = card.award, !a.isEmpty {
          Text(a).font(.system(size: 13, weight: .heavy)).foregroundStyle(SiriInk.navy)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Capsule().fill(SiriInk.apricot)).lineLimit(1)
        }
      }
      actions
    }
    .padding(16)
    .frame(minHeight: 240)
    .background(SiriBackdrop(photo: card.photo, top: 0.5, bottom: 0.95))
    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    .environment(\.colorScheme, .dark)
  }
}

// MARK: iOS 26 interactive cards: the buttons run these intents, then Siri redraws the card with fresh data
/// Opens a StayOdds link (a hotel, a trip, a search) from a card button.
@available(iOS 16.4, *)
struct StayOddsOpenLinkIntent: AppIntent {
  static var title: LocalizedStringResource = "Open in StayOdds"
  static var description = IntentDescription("Opens the hotel, trip or flight this card shows in StayOdds.")
  static var openAppWhenRun: Bool = true
  static var isDiscoverable: Bool = false

  @Parameter(title: "Link")
  var link: String

  init() {}
  init(link: String) { self.link = link }

  @MainActor
  func perform() async throws -> some IntentResult {
    if let url = URL(string: link), url.scheme == "stayodds" {
      await UIApplication.shared.open(url)
    }
    return .result()
  }
}

/// Refresh: reads the latest flight times, gate and scores the app saved; Siri then redraws the card.
@available(iOS 16.4, *)
struct StayOddsRefreshCardIntent: AppIntent {
  static var title: LocalizedStringResource = "Refresh StayOdds Card"
  static var openAppWhenRun: Bool = false
  static var isDiscoverable: Bool = false

  func perform() async throws -> some IntentResult {
    if #available(iOS 26.0, *) {
      StayOddsTripSnippetIntent.reload()
    }
    return .result()
  }
}

@available(iOS 26.0, *)
private struct SiriCardButton<I: AppIntent>: View {
  let title: String
  let symbol: String
  let intent: I
  var primary: Bool = false
  var body: some View {
    Button(intent: intent) {
      Label(title, systemImage: symbol)
        .font(.system(size: 15, weight: .bold))
        .lineLimit(1).minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 11)
        .foregroundStyle(.white)
        .background(Capsule().fill(primary ? SiriInk.coral : Color.white.opacity(0.2)))
    }
    .buttonStyle(.plain)
  }
}

@available(iOS 26.0, *)
struct StayOddsTripSnippetIntent: SnippetIntent {
  static var title: LocalizedStringResource = "My Next StayOdds Trip"
  static var isDiscoverable: Bool = false

  @MainActor
  func perform() async throws -> some IntentResult & ShowsSnippetView {
    let now = Date()
    let model = SiriNextTripModel.make(SiriSnapshot.load(), now: now)
    return .result(view: SiriNextTripView(model: model, now: now, actions: HStack(spacing: 8) {
      SiriCardButton(title: "Refresh", symbol: "arrow.clockwise", intent: StayOddsRefreshCardIntent())
      if let url = model.directions {
        SiriCardButton(title: "Directions", symbol: "arrow.triangle.turn.up.right.diamond.fill", intent: OpenURLIntent(url))
      }
      SiriCardButton(title: model.tripName == nil ? "Plan a trip" : "Open trip", symbol: "suitcase.rolling.fill",
                     intent: StayOddsOpenLinkIntent(link: model.link), primary: true)
    }))
  }
}

@available(iOS 26.0, *)
struct StayOddsHotelSnippetIntent: SnippetIntent {
  static var title: LocalizedStringResource = "StayOdds Hotel Card"
  static var isDiscoverable: Bool = false

  @Parameter(title: "Hotel")
  var hotel: StayOddsHotelEntity

  @Parameter(title: "Note")
  var note: String?

  init() {}
  init(hotel: StayOddsHotelEntity, note: String?) {
    self.hotel = hotel
    self.note = note
  }

  @MainActor
  func perform() async throws -> some IntentResult & ShowsSnippetView {
    let card = SiriHotelModel.make(hotel, note: note)
    return .result(view: SiriHotelCardView(card: card, actions: HStack(spacing: 8) {
      if let url = card.directions {
        SiriCardButton(title: "Directions", symbol: "arrow.triangle.turn.up.right.diamond.fill", intent: OpenURLIntent(url))
      }
      SiriCardButton(title: card.searchOnly ? "Search" : "Open", symbol: "building.2.fill", intent: StayOddsOpenLinkIntent(link: card.link), primary: true)
    }))
  }
}

/// What the spoken answers chain to on iOS 26: the interactive card.
@available(iOS 26.0, *)
struct StayOddsShowTripCardIntent: AppIntent {
  static var title: LocalizedStringResource = "Show My Next Trip Card"
  static var openAppWhenRun: Bool = false
  static var isDiscoverable: Bool = false

  func perform() async throws -> some IntentResult & ShowsSnippetIntent {
    .result(snippetIntent: StayOddsTripSnippetIntent())
  }
}

@available(iOS 26.0, *)
struct StayOddsShowHotelCardIntent: AppIntent {
  static var title: LocalizedStringResource = "Show Hotel Card"
  static var openAppWhenRun: Bool = false
  static var isDiscoverable: Bool = false

  @Parameter(title: "Hotel")
  var hotel: StayOddsHotelEntity

  @Parameter(title: "Note")
  var note: String?

  init() {}
  init(hotel: StayOddsHotelEntity, note: String?) {
    self.hotel = hotel
    self.note = note
  }

  func perform() async throws -> some IntentResult & ShowsSnippetIntent {
    .result(snippetIntent: StayOddsHotelSnippetIntent(hotel: hotel, note: note))
  }
}

// MARK: - N151 Apple Intelligence: hotels and places in Spotlight's semantic index (iOS 18+)
@available(iOS 16.4, *)
extension StayOddsHotelEntity {
  fileprivate static func from(_ h: CatalogHotel) -> StayOddsHotelEntity {
    let place = [h.l, h.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    var blurb = [h.s.map { "\($0)% StayOdds score" }, place.isEmpty ? nil : place, h.d].compactMap { $0 }.joined(separator: " · ")
    if blurb.isEmpty { blurb = "Luxury hotel on StayOdds" }
    return StayOddsHotelEntity(id: h.id, name: h.n, place: place, score: h.s, lat: h.a, lng: h.o, blurb: blurb, keywords: h.k ?? [])
  }
}

@available(iOS 18.0, *)
extension StayOddsHotelEntity: IndexedEntity {
  var attributeSet: CSSearchableItemAttributeSet {
    let a = defaultAttributeSet
    a.title = name
    a.displayName = name
    a.contentDescription = blurb ?? [score.map { "\($0)% StayOdds score" }, place].compactMap { $0 }.joined(separator: " · ")
    a.namedLocation = place
    var words = [name, place, "StayOdds", "luxury hotel", "hotel", "resort"] + place.components(separatedBy: ", ") + keywords
    if let brand = SiriArt.brandSlug(name: name, brand: nil) {
      words.append(brand.replacingOccurrences(of: "_", with: " "))
    }
    var seen: Set<String> = []
    a.keywords = words.filter { !$0.isEmpty && seen.insert($0.lowercased()).inserted }
    if let la = lat, let lo = lng {
      a.latitude = NSNumber(value: la)
      a.longitude = NSNumber(value: lo)
      a.supportsNavigation = NSNumber(value: true)
    }
    if let url = SiriArt.cachedPhotoURL(SiriArt.photoKey(id)) { a.thumbnailURL = url }
    return a
  }

  /// Spotlight already lists every hotel (the bridge's indexSpotlight rows); these entries are for Siri and Apple
  /// Intelligence, so they stay out of the Spotlight list rather than showing each hotel twice.
  var hideInSpotlight: Bool { true }
}

@available(iOS 18.0, *)
extension StayOddsPlaceEntity: IndexedEntity {
  var attributeSet: CSSearchableItemAttributeSet {
    let a = defaultAttributeSet
    a.title = name
    a.displayName = name
    a.contentDescription = "\(count) StayOdds hotels in \(name)"
    a.namedLocation = name
    a.keywords = [name, "StayOdds", "hotels in \(name)", "best hotels \(name)"]
    return a
  }

  var hideInSpotlight: Bool { true }
}

@available(iOS 18.0, *)
enum StayOddsEntityIndexer {
  /// bump the number when the entries change shape, so every phone indexes once more
  private static let signatureKey = "stayodds_entity_index_sig_v1"
  private static let version = "1"

  /// Indexes every catalogue hotel and place, only when hotel-catalog.json differs from the last time it was indexed.
  static func indexIfChanged() async {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.stayodds.app"),
          let data = try? Data(contentsOf: base.appendingPathComponent("hotel-catalog.json")) else { return }
    let signature = version + ":" + digest(data)
    let defaults = UserDefaults.standard
    guard defaults.string(forKey: signatureKey) != signature else { return }
    guard let rows = try? JSONDecoder().decode([CatalogHotel].self, from: data), !rows.isEmpty else { return }
    let hotels = rows.map(StayOddsHotelEntity.from)
    let places = HotelCatalog.places(rows).map { p in
      StayOddsPlaceEntity(id: HotelCatalog.fold(p.name), name: p.name, count: p.hotels.count)
    }
    let index = CSSearchableIndex.default()
    do {
      // start clean so hotels that left the catalogue leave the index too
      try await index.deleteAppEntities(ofType: StayOddsHotelEntity.self)
      try await index.deleteAppEntities(ofType: StayOddsPlaceEntity.self)
      var i = 0
      while i < hotels.count {
        try await index.indexAppEntities(Array(hotels[i..<min(i + 500, hotels.count)]))
        i += 500
      }
      if !places.isEmpty { try await index.indexAppEntities(places) }
      defaults.set(signature, forKey: signatureKey)
    } catch {
      // left unsigned, so the next catalogue save tries again
    }
  }

  private static func digest(_ data: Data) -> String {
    #if canImport(CryptoKit)
    return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    #else
    return "\(data.count)"
    #endif
  }
}

// MARK: - N151 Apple Intelligence search schema: "Search StayOdds for hotels with overwater villas"
@available(iOS 18.0, *)
@AppIntent(schema: .system.search)
struct StayOddsSearchIntent: ShowInAppSearchResultsIntent {
  static let searchScopes: [StringSearchScope] = [.general]
  var criteria: StringSearchCriteria

  @MainActor
  func perform() async throws -> some IntentResult {
    await openStayOddsSearch(criteria.term)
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
// MARK: - N163 iOS 27.3: StayOdds actions as tools Siri's model can choose, fill in and chain (Apple's "Bringing custom
// actions and content to Siri"). Existing actions get a gated ToolIntent conformance, so iOS 16.4 to 27.2 keep them
// exactly as before in Shortcuts, Spotlight and App Shortcuts. Adding any tool hides App Shortcuts from Siri's spoken
// phrases on 27.3, so every App Shortcut's action is a tool here. Apple turns tools on only for development builds and
// internal TestFlight testers during the developer preview; elsewhere the system ignores them, so this is safe to ship.
#if !os(watchOS) && !os(tvOS)
@available(iOS 27.3, *) extension HotelScoreIntent: ToolIntent {}
@available(iOS 27.3, *) extension TopHotelsInPlaceIntent: ToolIntent {}
@available(iOS 27.3, *) extension ShowDestinationHotelsIntent: ToolIntent {}
@available(iOS 27.3, *) extension AskStayOddsIntent: ToolIntent {}
@available(iOS 27.3, *) extension CheckNextTripIntent: ToolIntent {}
@available(iOS 27.3, *) extension CheckTopShortlistIntent: ToolIntent {}
@available(iOS 27.3, *) extension BestHotelNearMeIntent: ToolIntent {}
@available(iOS 27.3, *) extension DirectionsToHotelIntent: ToolIntent {}
@available(iOS 27.3, *) extension DriveToMyHotelIntent: ToolIntent {}
@available(iOS 27.3, *) extension StartTripLiveActivityIntent: ToolIntent {}
@available(iOS 27.3, *) extension OpenStayOddsHotelIntent: ToolIntent {}

/// A hotel the model reads gets its branded card (photo, logo, score) instead of a plain title and subtitle, in
/// answers and in the conversation transcript. Built from saved photos and logos only, so it's ready synchronously.
@available(iOS 27.3, *)
extension StayOddsHotelEntity: SnippetRepresentableEntity {
  static var snippet: some EntitySnippetContent<StayOddsHotelEntity> {
    CardSnippet(supportedFamilies: [.standard]) { hotel, _ in
      SiriHotelCardView(card: SiriHotelModel.make(hotel), actions: EmptyView())
    }
  }
}

/// Stay dates the model writes straight from the request ("four nights from 20 January"), with no lookup.
@available(iOS 27.3, *)
@AppEntity(.generable)
struct StayOddsStayDates: TransientAppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Stay Dates"

  @Property(title: "Check-in Date", description: "The day the guest arrives at the hotel. Today or later.")
  var checkIn: Date

  @Property(title: "Nights", description: "How many nights the guest stays, a whole number from 1 to 30, such as 4")
  var nights: Int

  init() {
    checkIn = Calendar.current.startOfDay(for: .now)
    nights = 1
  }

  var displayRepresentation: DisplayRepresentation {
    let n = max(1, nights)
    return DisplayRepresentation(title: "\(checkIn.formatted(date: .abbreviated, time: .omitted)), \(n) \(n == 1 ? "night" : "nights")")
  }
}

@available(iOS 27.3, *)
@AppIntent(.tool)
struct CheckHotelPricesIntent {
  static var title: LocalizedStringResource = "Check Hotel Prices"
  static var description = IntentDescription("Opens a hotel in StayOdds on its Prices tab for the stay dates, with live rates side by side, including a perks rate with breakfast and hotel credit where one is offered.", searchKeywords: ["price", "rate", "how much", "cost", "availability", "book", "deal"])
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Hotel", description: "The hotel to price, by its name")
  var hotel: StayOddsHotelEntity

  @Parameter(title: "Stay Dates", description: "The check-in day and the number of nights")
  var dates: StayOddsStayDates

  static var parameterSummary: some ParameterSummary { Summary("Check prices at \(\.$hotel) for \(\.$dates)") }

  @MainActor
  func perform() async throws -> some IntentResult & ReturnsValue<StayOddsHotelEntity> {
    guard !hotel.id.hasPrefix(stayOddsSearchPrefix) else {
      throw StayOddsCarError(message: "That hotel isn't in StayOdds yet, so there are no prices to check. Try its full name.")
    }
    let cal = Calendar.current
    let start = cal.startOfDay(for: dates.checkIn)
    guard start >= cal.startOfDay(for: .now) else {
      throw StayOddsCarError(message: "Those dates have passed. Choose a check-in date from today on.")
    }
    let nights = max(1, min(30, dates.nights))
    let end = cal.date(byAdding: .day, value: nights, to: start) ?? start
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    let id = hotel.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? hotel.id
    if let url = URL(string: "stayodds://hotel/\(id)?when=\(f.string(from: start))_\(f.string(from: end))") {
      await UIApplication.shared.open(url)
    }
    return .result(value: hotel)
  }
}

@available(iOS 27.3, *)
@AppIntent(.tool)
struct CompareHotelsIntent {
  static var title: LocalizedStringResource = "Compare Two Hotels"
  static var description = IntentDescription("Says which of two hotels has the higher StayOdds score, then opens them side by side in StayOdds on Compare.", searchKeywords: ["versus", "vs", "which is better", "difference between"])
  static var openAppWhenRun: Bool = false

  @Parameter(title: "First Hotel", description: "One of the two hotels, by its name")
  var first: StayOddsHotelEntity

  @Parameter(title: "Second Hotel", description: "The other hotel, by its name")
  var second: StayOddsHotelEntity

  static var parameterSummary: some ParameterSummary { Summary("Compare \(\.$first) with \(\.$second)") }

  func perform() async throws -> some IntentResult & ReturnsValue<[StayOddsHotelEntity]> & ProvidesDialog & OpensIntent {
    for h in [first, second] where h.id.hasPrefix(stayOddsSearchPrefix) {
      throw StayOddsCarError(message: "I couldn't find \(h.name) in StayOdds. Try its full name.")
    }
    guard first.id != second.id else {
      throw StayOddsCarError(message: "That's the same hotel twice. Name two different hotels to compare.")
    }
    let said: String
    switch (first.score, second.score) {
    case let (a?, b?) where a == b:
      said = "\(first.name) and \(second.name) both score \(a) percent on StayOdds."
    case let (a?, b?):
      let (win, lose, w, l) = a > b ? (first.name, second.name, a, b) : (second.name, first.name, b, a)
      said = "\(win) scores \(w) percent on StayOdds, ahead of \(lose) on \(l)."
    default:
      said = "Here are \(first.name) and \(second.name) side by side."
    }
    let q = { (s: String) in s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? s }
    let open = StayOddsOpenLinkIntent(link: "stayodds://compare?a=\(q(first.id))&b=\(q(second.id))")
    return .result(value: [first, second], opensIntent: open, dialog: "\(said)")
  }
}
#endif
#endif
