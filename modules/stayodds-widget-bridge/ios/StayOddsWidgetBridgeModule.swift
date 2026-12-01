import ExpoModulesCore
import WidgetKit
import WatchConnectivity
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(CoreSpotlight)
import CoreSpotlight
import UniformTypeIdentifiers
#endif

private struct SpotlightHotelDTO: Decodable {
  let id: String
  let name: String
  let location: String
  let country: String
  let stayOdds: Int?
}

public class StayOddsWidgetBridgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsWidgetBridge")

    AsyncFunction("syncSnapshot") { (json: String, appGroup: String) in
      // 1. Write lightweight JSON snapshot to shared App Group UserDefaults
      if let defaults = UserDefaults(suiteName: appGroup) {
        defaults.set(json, forKey: "stayodds_widget_snapshot_v1")
        defaults.synchronize()
      }

      // 2. Push to Apple Watch via WatchConnectivity when paired & active
      if WCSession.isSupported() {
        let session = WCSession.default
        if session.activationState == .activated && session.isPaired {
          try? session.updateApplicationContext(["stayodds_widget_snapshot_v1": json])
        }
      }

      // 3. Trigger immediate WidgetKit timeline reload
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }

    AsyncFunction("startLiveActivity") { (payload: [String: Any]) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        // End any existing StayOdds Live Activity first so we keep one clean Dynamic Island slot
        for existing in Activity<StayOddsTripAttributes>.activities {
          await existing.end(nil, dismissalPolicy: .immediate)
        }
        let tripName = (payload["tripName"] as? String) ?? "StayOdds Trip"
        let title = (payload["title"] as? String) ?? "Upcoming Stay"
        let subtitle = (payload["subtitle"] as? String) ?? ""
        let flightCode = payload["flightCode"] as? String
        let mode = (payload["mode"] as? String) ?? "flight"
        let deepLink = (payload["deepLink"] as? String) ?? "stayodds://trips"
        let stayOdds = payload["stayOdds"] as? Int
        let hasStarlink = (payload["hasStarlink"] as? Bool) ?? false
        let statusLabel = (payload["statusLabel"] as? String) ?? "LIVE"
        let targetMs = (payload["targetTimestampMs"] as? Double) ?? (Date().addingTimeInterval(3600 * 4).timeIntervalSince1970 * 1000.0)
        let targetDate = Date(timeIntervalSince1970: targetMs / 1000.0)

        let attrs = StayOddsTripAttributes(
          tripName: tripName,
          title: title,
          flightCode: flightCode,
          mode: mode,
          deepLink: deepLink
        )
        let state = StayOddsTripAttributes.ContentState(
          subtitle: subtitle,
          targetDate: targetDate,
          stayOdds: stayOdds,
          hasStarlink: hasStarlink,
          statusLabel: statusLabel
        )
        let content = ActivityContent(state: state, staleDate: targetDate.addingTimeInterval(3600))
        _ = try? Activity<StayOddsTripAttributes>.request(attributes: attrs, content: content, pushType: nil)
        return true
      }
      #endif
      return false
    }

    AsyncFunction("endLiveActivity") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        for existing in Activity<StayOddsTripAttributes>.activities {
          await existing.end(nil, dismissalPolicy: .immediate)
        }
        return true
      }
      #endif
      return false
    }

    AsyncFunction("indexSpotlight") { (hotelsJson: String) -> Int in
      #if canImport(CoreSpotlight)
      guard let data = hotelsJson.data(using: .utf8),
            let items = try? JSONDecoder().decode([SpotlightHotelDTO].self, from: data) else {
        return 0
      }
      let searchable: [CSSearchableItem] = items.prefix(600).map { h in
        let attr = CSSearchableItemAttributeSet(contentType: .content)
        attr.title = h.name
        let scorePart = h.stayOdds.map { "\($0)% StayOdds · " } ?? ""
        attr.contentDescription = "\(scorePart)\(h.location), \(h.country) · Verified Luxury Hotel"
        attr.keywords = [h.name, h.location, h.country, "StayOdds", "luxury hotel"]
        return CSSearchableItem(
          uniqueIdentifier: "stayodds://hotel/\(h.id)",
          domainIdentifier: "com.stayodds.hotels",
          attributeSet: attr
        )
      }
      CSSearchableIndex.default().indexSearchableItems(searchable) { _ in }
      return searchable.count
      #else
      return 0
      #endif
    }
  }
}
