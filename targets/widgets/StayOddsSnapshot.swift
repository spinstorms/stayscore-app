import Foundation

public let stayOddsAppGroup = "group.com.stayodds.app"
public let stayOddsSnapshotKey = "stayodds_widget_snapshot_v1"

public struct WidgetTripStop: Codable, Identifiable, Hashable {
  public let id: String
  public let name: String
  public let location: String
  public let country: String
  public let stayOdds: Int?
  public let nights: Int
}

public struct WidgetTripSnapshot: Codable, Identifiable, Hashable {
  public let id: String
  public let name: String
  public let targetMonth: Int?
  public let daysUntil: Int?
  public let isUrgent: Bool
  public let stopCount: Int
  public let stops: [WidgetTripStop]
  public let deepLink: String
}

public struct WidgetHotelSnapshot: Codable, Identifiable, Hashable {
  public let id: String
  public let name: String
  public let location: String
  public let country: String
  public let stayOdds: Int?
  public let guestScore: Int?
  public let criticScore: Int?
  public let gapDelta: Int?
  public let gapLabel: String?
  public let awardLabel: String?
  public let deepLink: String
}

public struct WidgetFilmSnapshot: Codable, Identifiable, Hashable {
  public let id: String
  public let title: String
  public let hotelId: String?
  public let hotelName: String?
  public let stayOdds: Int?
  public let publishedLabel: String?
  public let deepLink: String
}

public struct WidgetFlightSnapshot: Codable, Identifiable, Hashable {
  public let id: String
  public let flightCode: String
  public let route: String
  public let duration: String?
  public let departureEpochMs: Double?
  public let starlinkStatus: String? // "live" | "rolling_out" | "none"
  public let starlinkBadge: String?
}

public struct StayOddsWidgetSnapshot: Codable {
  public let updatedAt: Double
  public let upcomingTrip: WidgetTripSnapshot?
  public let shortlist: [WidgetHotelSnapshot]
  public let latestFilm: WidgetFilmSnapshot?
  public let flights: [WidgetFlightSnapshot]?

  public static let placeholder = StayOddsWidgetSnapshot(
    updatedAt: Date().timeIntervalSince1970 * 1000,
    upcomingTrip: WidgetTripSnapshot(
      id: "trip_showcase_asia_maldives",
      name: "Grand Asia & Maldives",
      targetMonth: 7,
      daysUntil: 5,
      isUrgent: true,
      stopCount: 5,
      stops: [
        WidgetTripStop(id: "capella-bangkok", name: "Capella Bangkok", location: "Bangkok", country: "Thailand", stayOdds: 97, nights: 3),
        WidgetTripStop(id: "st-regis-bali", name: "The St. Regis Bali", location: "Nusa Dua", country: "Indonesia", stayOdds: 91, nights: 3),
        WidgetTripStop(id: "w-maldives", name: "W Maldives", location: "North Ari Atoll", country: "Maldives", stayOdds: 94, nights: 4)
      ],
      deepLink: "stayodds://trips"
    ),
    shortlist: [
      WidgetHotelSnapshot(id: "capella-bangkok", name: "Capella Bangkok", location: "Bangkok", country: "Thailand", stayOdds: 97, guestScore: 98, criticScore: 95, gapDelta: 3, gapLabel: "+3 Guests", awardLabel: "3 MICHELIN Keys", deepLink: "stayodds://hotel/capella-bangkok"),
      WidgetHotelSnapshot(id: "the-sira-lombok", name: "The Sira, Lombok", location: "Lombok", country: "Indonesia", stayOdds: 96, guestScore: 96, criticScore: 95, gapDelta: 1, gapLabel: "Aligned", awardLabel: "1 MICHELIN Key", deepLink: "stayodds://hotel/the-sira-lombok"),
      WidgetHotelSnapshot(id: "w-maldives", name: "W Maldives", location: "North Ari Atoll", country: "Maldives", stayOdds: 94, guestScore: 95, criticScore: 92, gapDelta: 3, gapLabel: "+3 Guests", awardLabel: "2 MICHELIN Keys", deepLink: "stayodds://hotel/w-maldives")
    ],
    latestFilm: WidgetFilmSnapshot(
      id: "latest-film",
      title: "Inside Bali's Ultimate Clifftop Escape: The Ungasan",
      hotelId: "the-ungasan-clifftop-resort",
      hotelName: "The Ungasan Clifftop Resort",
      stayOdds: 95,
      publishedLabel: "2026-11-28",
      deepLink: "stayodds://watch"
    ),
    flights: [
      WidgetFlightSnapshot(
        id: "flight-demo-1",
        flightCode: "QR 836",
        route: "DOH → BKK",
        duration: "6h 45m",
        departureEpochMs: nil,
        starlinkStatus: "live",
        starlinkBadge: "🛰 Starlink Wi-Fi across the fleet"
      )
    ]
  )
}

public enum SnapshotStore {
  public static func load() -> StayOddsWidgetSnapshot {
    guard
      let defaults = UserDefaults(suiteName: stayOddsAppGroup),
      let raw = defaults.string(forKey: stayOddsSnapshotKey),
      let data = raw.data(using: .utf8),
      let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data)
    else {
      return .placeholder
    }
    return decoded
  }
}
