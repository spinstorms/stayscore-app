#if canImport(AppIntents)
import AppIntents
import Foundation

@available(iOS 16.0, *)
struct CheckNextTripIntent: AppIntent {
  static var title: LocalizedStringResource = "Check My Next StayOdds Trip"
  static var description = IntentDescription("Ask Siri for your upcoming StayOdds luxury trip itinerary and hotel scores.")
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
  static var description = IntentDescription("Ask Siri for the highest-rated resort on your StayOdds shortlist.")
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
  }
}
#endif
