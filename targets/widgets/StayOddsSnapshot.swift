import Foundation
#if canImport(UIKit)
import UIKit
#endif
#if canImport(SwiftUI)
import SwiftUI
#endif

public let stayOddsAppGroup = "group.com.stayodds.app"
public let stayOddsSnapshotKey = "stayodds_widget_snapshot_v1"

public struct WidgetTripStop: Codable, Identifiable, Hashable {
  public let id: String
  public let name: String
  public let location: String
  public let country: String
  public let stayOdds: Int?
  public let nights: Int
  public var checkInLabel: String? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var logoKey: String? = nil
  public var brand: String? = nil
  public var checkInISO: String? = nil
  public var lat: Double? = nil
  public var lng: Double? = nil
  public var deepLink: String? = nil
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
  public var tripScore: Int? = nil
  public var regionKey: String? = nil
  public var imageKey: String? = nil
  public var topRated: WidgetHotelSnapshot? = nil
  public var startLabel: String? = nil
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
  public var ourStay: String? = nil
  public var ourStay100: Int? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var logoKey: String? = nil
  public var brand: String? = nil
}

public struct WidgetCompareSnapshot: Codable, Hashable {
  public let a: WidgetHotelSnapshot
  public let b: WidgetHotelSnapshot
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
  public var departureEpochMs: Double?
  public let starlinkStatus: String? // "live" | "rolling_out" | "none"
  public let starlinkBadge: String?
  public var mode: String? = nil // flight | seaplane | boat | train | transfer
  public var departTime: String? = nil
  public var dateLabel: String? = nil
  public var seat: String? = nil
  public var terminal: String? = nil
  public var bookingRef: String? = nil
  /// "17:00 +1d" at the destination, "09:00 +1d" at home, "UK", "+7h", "Bangkok" (1.2.1+)
  public var arriveLocal: String? = nil
  public var arriveHome: String? = nil
  public var homeName: String? = nil
  public var zoneDiff: String? = nil
  /// 1.5.3: home's time zone ("Europe/London") and whether either airport is on another clock, for a live home clock
  /// on the watch and widgets (Oliver 20 Dec: "the local time of the origin of the app remains visible at all times")
  public var homeTz: String? = nil
  public var homeAway: Bool? = nil
  /// 1.5.4: minutes to drive to the departure airport from where the phone is
  public var driveMinutes: Int? = nil
  public var arrivePlace: String? = nil
  /** real landing moment (only when the flight's times are known), for the Watch flight path */
  public var arrivalEpochMs: Double? = nil
  public var fromCode: String? = nil
  public var toCode: String? = nil
  /// bundled logo names (airline_<iata>, aircraft_<maker>) and the model ("787-9")
  public var airlineLogoKey: String? = nil
  public var aircraftLogoKey: String? = nil
  public var aircraft: String? = nil
  /// N170: minutes late already in these times (the phone's live data or its "We're delayed")
  public var delayMinutes: Int? = nil

  public var arrivalDate: Date? { arrivalEpochMs.map { Date(timeIntervalSince1970: $0 / 1000) } }

  /// "Departs 21:35 LHR · T5" (Oliver 9 Dec: the Watch showed when he lands but not when he leaves)
  public var departingLine: String? {
    guard let time = departTime, !time.isEmpty else { return nil }
    var s = "Departs \(time)"
    if let from = fromCode, !from.isEmpty { s += " \(from)" }
    if let t = terminal, !t.isEmpty { s += " · T\(t.replacingOccurrences(of: "Terminal ", with: "").replacingOccurrences(of: "T", with: ""))" }
    // on the way to the airport: how long the drive is (1.5.4, Oliver 20 Dec)
    if let d = driveMinutes, d > 0, (departureDate ?? .distantPast) > Date() { s += " · \(d) min drive" }
    return s
  }

  /// "Lands 16:00 +1d Bangkok · 09:00 +1d UK"
  public var landingLine: String? {
    guard let local = arriveLocal else { return nil }
    var s = "Lands \(local)"
    if let place = arrivePlace { s += " \(place)" }
    if let home = arriveHome, let name = homeName, home != local { s += " · \(home) \(name)" }
    return s
  }

  public var modeLabel: String {
    switch mode ?? "flight" {
    case "seaplane": return "Seaplane"
    case "boat": return "Boat"
    case "train": return "Train"
    case "transfer": return "Transfer"
    default: return "Flight"
    }
  }

  public var symbolName: String {
    switch mode ?? "flight" {
    case "seaplane": return "airplane.circle"
    case "boat": return "ferry"
    case "train": return "tram"
    case "transfer": return "car"
    default: return "airplane"
    }
  }

  public var departureDate: Date? {
    departureEpochMs.map { Date(timeIntervalSince1970: $0 / 1000) }
  }
}

/// 1.3.5 Flight board widget: the next or current flight as the tent board shows it (lib/flightBoardWidget.ts).
/// The app sends the live-adjusted times, gate, delay and belt; the widget works out the stage from the times, so it
/// moves from boarding to in the air to landed with the app closed.
public struct WidgetFlightBoard: Codable, Hashable {
  public enum Stage { case before, boarding, air, landed }

  public let id: String
  /// nil for a flight; seaplane, boat, train or transfer (1.4.2: the board shows your next journey of any kind)
  public var mode: String? = nil
  public let flightCode: String
  public var airlineLogoKey: String? = nil
  public let fromCode: String
  public let toCode: String
  public var fromCity: String? = nil
  public var toCity: String? = nil
  public var departTime: String? = nil
  public var departWas: String? = nil
  public var arriveTime: String? = nil
  public var arriveWas: String? = nil
  public var departEpochMs: Double
  public var arriveEpochMs: Double
  public var terminal: String? = nil
  public var gate: String? = nil
  public var seat: String? = nil
  public var arriveTerminal: String? = nil
  public var baggage: String? = nil
  public var delayMinutes: Int? = nil
  public var cancelled: Bool? = nil
  public var hotelName: String? = nil
  public var hotelLogoKey: String? = nil
  public var stayOdds: Int? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var demo: Bool? = nil
  /// 1.5.4: minutes to drive to the departure airport from where the phone is
  public var driveMinutes: Int? = nil
  public var deepLink: String? = nil

  public var departDate: Date { Date(timeIntervalSince1970: departEpochMs / 1000) }
  public var arriveDate: Date { Date(timeIntervalSince1970: arriveEpochMs / 1000) }
  public var isFlight: Bool { mode == nil || mode == "flight" }
  /// the vehicle on the line and in the header
  public var symbolName: String {
    switch mode ?? "flight" {
    case "seaplane": return "airplane.circle"
    case "boat": return "ferry"
    case "train": return "tram"
    case "transfer": return "car"
    default: return "airplane"
    }
  }
  /// boarding shows for the last 45 minutes before the (live) departure
  public var boardingDate: Date { departDate.addingTimeInterval(-45 * 60) }
  /// the board keeps the flight for 3 hours after landing (the belt, then the hotel)
  public var expiresDate: Date { arriveDate.addingTimeInterval(3 * 3600) }

  public func stage(at now: Date) -> Stage {
    if now >= arriveDate { return .landed }
    if now >= departDate { return .air }
    if now >= boardingDate { return .boarding }
    return .before
  }

  /// 0 before take-off, 1 after landing, the share of the flight flown in between
  public func progress(at now: Date) -> Double {
    let span = max(60, arriveDate.timeIntervalSince(departDate))
    return min(1, max(0, now.timeIntervalSince(departDate) / span))
  }

  /// the gallery's sample board: BA 800 London to Reykjavik, an hour into the flight
  public static var sample: WidgetFlightBoard {
    let dep = Date().addingTimeInterval(-62 * 60)
    let fmt = DateFormatter()
    fmt.locale = Locale(identifier: "en_GB")
    fmt.dateFormat = "HH:mm"
    fmt.timeZone = TimeZone(identifier: "Europe/London")
    var b = WidgetFlightBoard(id: "sample", flightCode: "BA 800", fromCode: "LHR", toCode: "KEF",
                              departEpochMs: dep.timeIntervalSince1970 * 1000,
                              arriveEpochMs: (dep.timeIntervalSince1970 + 3 * 3600 + 5 * 60) * 1000)
    b.airlineLogoKey = "airline_ba"
    b.fromCity = "London"
    b.toCity = "Reykjavik"
    b.departTime = fmt.string(from: dep)
    fmt.timeZone = TimeZone(identifier: "Atlantic/Reykjavik")
    b.arriveTime = fmt.string(from: b.arriveDate)
    b.terminal = "5"
    b.gate = "A10"
    b.seat = "3A"
    b.hotelName = "The Reykjavik EDITION"
    b.hotelLogoKey = "logo_edition"
    b.stayOdds = 93
    b.regionKey = "iceland"
    return b
  }
}

/// N141: Trip weather widget (iPhone, Watch, Android): each stop of the next trip with its days' weather
public struct WidgetWeatherDay: Codable, Hashable {
  public let date: String
  public let hi: Double
  public let lo: Double
  public let code: Int
  public let rain: Int
  public var usual: Bool? = nil
}

public struct WidgetWeatherStop: Codable, Identifiable, Hashable {
  public let id: String
  public let place: String
  public var hotel: String? = nil
  public var logoKey: String? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public let dates: String
  public let checkIn: String
  public let checkOut: String
  public let days: [WidgetWeatherDay]
  public var sea: Double? = nil
  public var deepLink: String? = nil
}

/// 1.4.2: your flights this year (lib/widgetExtras.ts)
public struct WidgetPassport: Codable, Hashable {
  public let year: Int
  public let flights: Int
  public let flown: Int
  public let miles: Int
  public let hours: Int
  public let airports: Int
  public let laps: Double
  public let route: [String]

  public static let sample = WidgetPassport(year: 2026, flights: 14, flown: 11, miles: 41260, hours: 92, airports: 9, laps: 1.7, route: ["LHR", "BKK", "DPS", "SIN", "MLE", "LHR"])
}

/// 1.4.2: a watched or booked stay's price (lib/widgetExtras.ts)
public struct WidgetPriceWatch: Codable, Hashable {
  public let hotelId: String
  public let hotelName: String
  public let checkIn: String
  public let checkOut: String
  public let symbol: String
  public let total: Int
  public let startTotal: Int
  public var dropFrom: Int? = nil
  public var booked: Bool? = nil
  /// 1.4.3: not watched yet: the next stay's live price, offered with "Tap to watch"
  public var suggest: Bool? = nil
  public var isSuggestion: Bool { suggest == true }

  /// money saved against the start price (or the price paid), 0 when it went up
  public var saved: Int { max(0, (dropFrom ?? startTotal) - total) }

  public static let sample = WidgetPriceWatch(hotelId: "four-seasons-koh-samui", hotelName: "Four Seasons Resort Koh Samui", checkIn: "2027-01-20", checkOut: "2027-01-24", symbol: "£", total: 7349, startTotal: 7713, dropFrom: 7713, booked: false)
}

/// 1.4.2: packing for your next trip (lib/widgetExtras.ts)
public struct WidgetPacking: Codable, Hashable {
  public let tripId: String
  public let tripName: String
  public let done: Int
  public let total: Int
  public let inDays: Int
  public let start: String

  public var fraction: Double { total > 0 ? Double(done) / Double(total) : 0 }

  public static let sample = WidgetPacking(tripId: "sample", tripName: "Thailand", done: 9, total: 16, inDays: 3, start: "2026-12-17")
}

public struct WidgetTripWeather: Codable, Hashable {
  public let tripName: String
  public var fahrenheit: Bool? = nil
  public let stops: [WidgetWeatherStop]
  public var deepLink: String? = nil

  /// the stop you're at today, else the next one still to come
  public func current(_ now: Date = Date()) -> WidgetWeatherStop? {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    let today = f.string(from: now)
    return stops.first(where: { $0.checkIn <= today && $0.checkOut > today }) ?? stops.first(where: { $0.checkIn > today }) ?? stops.last
  }

  /// the days from today on (all of them before the stay starts)
  public func daysAhead(_ s: WidgetWeatherStop, _ now: Date = Date()) -> [WidgetWeatherDay] {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    let today = f.string(from: now)
    let left = s.days.filter { $0.date >= today }
    return left.isEmpty ? s.days : left
  }

  public func temp(_ c: Double) -> String {
    let v = fahrenheit == true ? c * 9 / 5 + 32 : c
    return "\(Int(v.rounded()))°"
  }

  public static let sample = WidgetTripWeather(
    tripName: "Thailand",
    stops: [
      WidgetWeatherStop(id: "capella-bangkok", place: "Bangkok", hotel: "Capella Bangkok", dates: "Thu 17 to Sun 20 Dec", checkIn: "2026-12-17", checkOut: "2026-12-20",
                        days: [WidgetWeatherDay(date: "2026-12-17", hi: 35, lo: 28, code: 61, rain: 80), WidgetWeatherDay(date: "2026-12-18", hi: 36, lo: 27, code: 2, rain: 40), WidgetWeatherDay(date: "2026-12-19", hi: 35, lo: 26, code: 2, rain: 50)]),
      WidgetWeatherStop(id: "koh-chang", place: "Koh Chang", hotel: "The Retreat Koh Chang", dates: "Sun 20 to Wed 23 Dec", checkIn: "2026-12-20", checkOut: "2026-12-23",
                        days: [WidgetWeatherDay(date: "2026-12-20", hi: 33, lo: 25, code: 0, rain: 5), WidgetWeatherDay(date: "2026-12-21", hi: 32, lo: 24, code: 1, rain: 10), WidgetWeatherDay(date: "2026-12-22", hi: 32, lo: 25, code: 0, rain: 5)], sea: 31)
    ],
    deepLink: "stayodds://trip-weather"
  )
}

/// SF Symbol and words for a WMO weather code (as the app's weather page)
public enum WxLook {
  public static func symbol(_ code: Int) -> String {
    if code >= 95 { return "cloud.bolt.rain.fill" }
    if code == 85 || code == 86 || (code >= 71 && code <= 77) { return "cloud.snow.fill" }
    if code == 65 || code == 82 { return "cloud.heavyrain.fill" }
    if code >= 80 && code <= 81 { return "cloud.sun.rain.fill" }
    if code >= 61 && code <= 67 { return "cloud.rain.fill" }
    if code >= 51 && code <= 57 { return "cloud.drizzle.fill" }
    if code == 45 || code == 48 { return "cloud.fog.fill" }
    if code == 3 { return "cloud.fill" }
    if code == 2 { return "cloud.sun.fill" }
    return "sun.max.fill"
  }
  public static func words(_ code: Int) -> String {
    if code >= 95 { return "Storms" }
    if code == 85 || code == 86 || (code >= 71 && code <= 77) { return "Snow" }
    if code == 65 || code == 82 { return "Heavy rain" }
    if code >= 80 && code <= 81 { return "Showers" }
    if code >= 61 && code <= 67 { return "Rain" }
    if code >= 51 && code <= 57 { return "Drizzle" }
    if code == 45 || code == 48 { return "Fog" }
    if code == 3 { return "Cloudy" }
    if code == 2 { return "Partly cloudy" }
    if code == 1 { return "Mostly sunny" }
    return "Sunny"
  }
  public static func dayLetter(_ iso: String) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "UTC")
    f.dateFormat = "yyyy-MM-dd"
    guard let d = f.date(from: iso) else { return "" }
    let o = DateFormatter()
    o.timeZone = TimeZone(identifier: "UTC")
    o.dateFormat = "EEE"
    return o.string(from: d)
  }
}

/// N152 (1.4.4): a widget the user made in the app ("Make a widget", lib/widgetMaker.ts). The phone's own AI (or
/// the user's taps) chose the blocks; the app filled every value from StayOdds data, so the widget only draws it.
public struct WidgetCustomTile: Codable, Hashable {
  public let label: String
  public let value: String
  public var symbol: String? = nil
  public var detail: String? = nil
  /// a moment to count down to (ms), drawn live by the widget instead of `value`
  public var countdownMs: Double? = nil
  public var airlineLogoKey: String? = nil
}

public struct WidgetCustomRow: Codable, Hashable {
  public let title: String
  public let value: String
  public var detail: String? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var logoKey: String? = nil
}

public struct WidgetCustom: Codable, Hashable, Identifiable {
  public let id: String
  /// the name the user gave it (Edit Widget lists it)
  public let name: String
  public let title: String
  public var subtitle: String? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var logoKey: String? = nil
  /// coral | navy | gold | sea | forest | plum
  public var accent: String? = nil
  /// photo | dark | light
  public var look: String? = nil
  public var hero: WidgetCustomTile? = nil
  public let tiles: [WidgetCustomTile]
  public var rows: [WidgetCustomRow]? = nil
  public var deepLink: String? = nil
  /// 0 to 100: how much it matters today, for the Smart Stack (travel day high)
  public var relevance: Double? = nil
  /// 1.4.6: "cards" draws the hotels as big photo cards on every size; "list" (or unset) as rows
  public var rowStyle: String? = nil

  public static let sample = WidgetCustom(
    id: "sample", name: "Koh Samui", title: "Koh Samui", subtitle: "Four Seasons Resort · 20 to 24 Jan",
    imageKey: nil, regionKey: "thailand", logoKey: "logo_four_seasons", accent: "coral", look: "photo",
    hero: WidgetCustomTile(label: "Trip starts", value: "in 35 days", symbol: "airplane.departure"),
    tiles: [WidgetCustomTile(label: "StayOdds", value: "94%", symbol: "star.fill"),
            WidgetCustomTile(label: "Weather", value: "31° Sunny", symbol: "sun.max.fill"),
            WidgetCustomTile(label: "Best price", value: "£7,349", symbol: "tag.fill")],
    rows: nil, deepLink: "stayodds://trips")
}

public struct StayOddsWidgetSnapshot: Codable {
  public let updatedAt: Double
  public var upcomingTrip: WidgetTripSnapshot?
  public let shortlist: [WidgetHotelSnapshot]
  public let latestFilm: WidgetFilmSnapshot?
  public var flights: [WidgetFlightSnapshot]?
  public var legs: [WidgetFlightSnapshot]? = nil
  public var compare: WidgetCompareSnapshot? = nil
  /// top-scoring hotels near the user's last known position (1.2.0+)
  public var nearby: [WidgetHotelSnapshot]? = nil
  /// every trip of the user's own, soonest first (1.2.1+)
  public var trips: [WidgetTripSnapshot]? = nil
  /// hotels pinned with "Pin to widget" in the app, newest first (1.3.0+); they also head `shortlist`
  public var pinnedIds: [String]? = nil
  /// the next or current flight for the Flight board widget (1.3.5+)
  public var flightBoard: WidgetFlightBoard? = nil
  /// the next trip's weather, stop by stop, for the Trip weather widget (1.4.2+)
  public var tripWeather: WidgetTripWeather? = nil
  /// your flights this year, for the Passport widget and complication (1.4.2+)
  public var passport: WidgetPassport? = nil
  /// the watched or booked stay with news first, for the Price watch widget and complication (1.4.2+)
  public var priceWatch: WidgetPriceWatch? = nil
  /// your own trip starting soon and how much is packed, for the Packing widget and complication (1.4.2+)
  public var packing: WidgetPacking? = nil
  /// N149 (1.4.3): the same per trip, keyed by trip id, for widgets set to one trip (Edit Widget)
  public var legsByTrip: [String: [WidgetFlightSnapshot]]? = nil
  public var flightBoardByTrip: [String: WidgetFlightBoard?]? = nil
  public var tripWeatherByTrip: [String: WidgetTripWeather?]? = nil
  public var packingByTrip: [String: WidgetPacking?]? = nil
  /// N149: every watched or booked stay, news first
  public var priceWatches: [WidgetPriceWatch]? = nil
  /// N152: widgets the user made in the app
  public var customWidgets: [WidgetCustom]? = nil

  /// all trips to flip through: the list when the app sent one, else just the upcoming trip
  public var allTrips: [WidgetTripSnapshot] {
    if let t = trips, !t.isEmpty { return t }
    return upcomingTrip.map { [$0] } ?? []
  }

  /** The next leg still ahead (by its departure time), else the first leg with no time. */
  public var nextLeg: WidgetFlightSnapshot? {
    let all = legs ?? flights ?? []
    let now = Date()
    // N95: a leg stays "next" until 3 h after it lands (or 1 h after it leaves when the landing time is unknown), so
    // complications and widgets can follow it in the air and then show the hotel (Oliver 11 Dec)
    if let timed = all.filter({ ($0.arrivalDate?.addingTimeInterval(3 * 3600) ?? ($0.departureDate ?? .distantPast).addingTimeInterval(3600)) > now })
      .sorted(by: { ($0.departureDate ?? .distantFuture) < ($1.departureDate ?? .distantFuture) }).first {
      return timed
    }
    return all.first(where: { $0.departureDate == nil })
  }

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
    flights: [placeholderFlight]
  )

  /// The sample flight in the widget gallery: a full departures board (time, countdown, airline + aircraft logos,
  /// landing line) rather than a bare route (Oliver 4 Dec: the Next Flight preview looked empty)
  public static var placeholderFlight: WidgetFlightSnapshot {
    let depart = Date().addingTimeInterval(2 * 3600 + 15 * 60)
    let fmt = DateFormatter()
    fmt.locale = Locale(identifier: "en_GB")
    fmt.dateFormat = "HH:mm"
    var f = WidgetFlightSnapshot(
      id: "flight-demo-1",
      flightCode: "TG 917",
      route: "LHR → BKK",
      duration: "11h 25m",
      departureEpochMs: depart.timeIntervalSince1970 * 1000,
      starlinkStatus: nil,
      starlinkBadge: nil
    )
    f.mode = "flight"
    f.departTime = fmt.string(from: depart)
    f.dateLabel = "Today"
    f.seat = "2A"
    f.terminal = "2"
    f.arriveLocal = "15:00"
    f.arrivePlace = "Bangkok"
    f.arrivalEpochMs = (depart.timeIntervalSince1970 + 11.4 * 3600) * 1000
    f.fromCode = "LHR"
    f.toCode = "BKK"
    f.airlineLogoKey = "airline_tg"
    f.aircraftLogoKey = "aircraft_boeing"
    f.aircraft = "777-300ER"
    return f
  }
}

public enum SnapshotStore {
  /// The phone's real data, or nil when the app has never synced to this device yet.
  public static func loadIfSynced() -> StayOddsWidgetSnapshot? {
    guard
      let defaults = UserDefaults(suiteName: stayOddsAppGroup),
      let raw = defaults.string(forKey: stayOddsSnapshotKey),
      let data = raw.data(using: .utf8)
    else { return nil }
    return (try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data)).map(applyFocus)
  }

  /// Travel Focus (1.3.4): the StayOdds Focus filter (targets/app StayOddsTravelFocusFilter) is on.
  public static var travelFocusOn: Bool {
    UserDefaults(suiteName: stayOddsAppGroup)?.bool(forKey: "stayodds_focus_trip_only_v1") ?? false
  }

  static func applyFocus(_ snap: StayOddsWidgetSnapshot) -> StayOddsWidgetSnapshot {
    let s = snap.scoped(scope)
    return travelFocusOn && scope.tripId == nil ? s.onlyCurrentTrip() : s
  }

  /// N149: what the widget being drawn was set to with Edit Widget (a trip, a hotel, two hotels, a watched stay). The
  /// widget's provider draws inside `SnapshotStore.$scope.withValue(...)`, so every load() below sees only that.
  @TaskLocal public static var scope = WidgetScope()

  public static func load() -> StayOddsWidgetSnapshot {
    guard
      let defaults = UserDefaults(suiteName: stayOddsAppGroup),
      let raw = defaults.string(forKey: stayOddsSnapshotKey),
      let data = raw.data(using: .utf8),
      let decoded = try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data)
    else {
      return .placeholder
    }
    return applyLiveCard(applyFocus(decoded))
  }

  /// N171 (Oliver 18 Dec, BA612 on messaging Wi-Fi: the phone's widgets kept the timetable). The Lock Screen card keeps
  /// getting the flight's new times through Apple's push service even when the phone has no internet; it saves the
  /// last state it drew (LiveCardStore in StayOddsLiveActivity.swift). The widgets take the new take-off, landing and
  /// delay from it for the same flight when it's newer than the app's own snapshot.
  public static func applyLiveCard(_ snap: StayOddsWidgetSnapshot) -> StayOddsWidgetSnapshot {
    guard let d = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: "stayodds_live_card_state"),
          let from = d["fromCode"] as? String, let to = d["toCode"] as? String,
          let pushed = d["savedAt"] as? Double, pushed >= snap.updatedAt,
          let depAt = d["departAt"] as? Double else { return snap }
    var out = snap
    func fix(_ legs: [WidgetFlightSnapshot]?) -> [WidgetFlightSnapshot]? {
      guard var legs = legs else { return nil }
      for i in legs.indices {
        let l = legs[i]
        guard l.fromCode == from, l.toCode == to, let dep = l.departureEpochMs, abs(dep - depAt) < 12 * 3600 * 1000 else { continue }
        legs[i].departureEpochMs = depAt
        if let a = d["arriveAt"] as? Double { legs[i].arrivalEpochMs = a }
        if let dn = d["departNew"] as? String, !dn.isEmpty { legs[i].departTime = dn }
        if let an = d["arriveNew"] as? String, !an.isEmpty, let cur = l.arriveLocal {
          let rest = cur.drop(while: { !$0.isNumber }).dropFirst(5)
          legs[i].arriveLocal = an + rest
        }
        if let dm = d["delayMinutes"] as? Int { legs[i].delayMinutes = dm }
      }
      return legs
    }
    out.legs = fix(snap.legs)
    out.flights = fix(snap.flights)
    // N175: the Flight Board widget takes the same delay, new times, gate, terminals and belt as the Next Leg widget
    func board(_ b: WidgetFlightBoard?) -> WidgetFlightBoard? {
      guard var b = b, b.isFlight, b.fromCode == from, b.toCode == to, abs(b.departEpochMs - depAt) < 12 * 3600 * 1000 else { return b }
      if b.departEpochMs != depAt, b.departWas == nil { b.departWas = b.departTime }
      b.departEpochMs = depAt
      if let a = d["arriveAt"] as? Double {
        if b.arriveEpochMs != a, b.arriveWas == nil { b.arriveWas = b.arriveTime }
        b.arriveEpochMs = a
      }
      if let dn = d["departNew"] as? String, !dn.isEmpty { b.departTime = dn }
      if let an = d["arriveNew"] as? String, !an.isEmpty { b.arriveTime = an }
      if let dm = d["delayMinutes"] as? Int { b.delayMinutes = dm }
      if let g = d["gate"] as? String { b.gate = g }
      if let t = d["terminal"] as? String { b.terminal = t }
      if let t = d["arriveTerminal"] as? String { b.arriveTerminal = t }
      if let bg = d["baggage"] as? String { b.baggage = bg }
      if d["cancelled"] as? Bool == true { b.cancelled = true }
      return b
    }
    out.flightBoard = board(snap.flightBoard)
    if let m = snap.flightBoardByTrip { out.flightBoardByTrip = m.mapValues { board($0) } }
    return out
  }
}

/// N149: one widget's choices from Edit Widget; nil everywhere means "automatic", as before 1.4.3
public struct WidgetScope: Sendable {
  public var tripId: String? = nil
  /// a hotel stop of a trip (Drive to your hotel): its trip becomes the trip and the stop goes first
  public var stopId: String? = nil
  /// only this trip's hotels in the shortlist (Top pick, Shortlist)
  public var tripHotelsOnly = false
  public var compareA: String? = nil
  public var compareB: String? = nil
  /// a watched stay, "hotelId|checkIn|checkOut"
  public var watchKey: String? = nil
  public init(tripId: String? = nil, stopId: String? = nil, tripHotelsOnly: Bool = false, compareA: String? = nil, compareB: String? = nil, watchKey: String? = nil) {
    self.tripId = tripId; self.stopId = stopId; self.tripHotelsOnly = tripHotelsOnly
    self.compareA = compareA; self.compareB = compareB; self.watchKey = watchKey
  }
}

extension WidgetPriceWatch {
  public var watchKey: String { "\(hotelId)|\(checkIn)|\(checkOut)" }
}

extension StayOddsWidgetSnapshot {
  /// N149: this snapshot as one widget was set up: its trip in place of the next one (with that trip's journeys,
  /// board, weather and packing), its two hotels to compare, its watched stay
  public func scoped(_ s: WidgetScope) -> StayOddsWidgetSnapshot {
    var snap = self
    var tripId = s.tripId
    if let stopId = s.stopId, let t = allTrips.first(where: { $0.stops.contains(where: { $0.id == stopId }) }) {
      tripId = t.id
    }
    if let id = tripId, let trip = allTrips.first(where: { $0.id == id }) {
      var t = trip
      if let stopId = s.stopId, let i = t.stops.firstIndex(where: { $0.id == stopId }) {
        var stops = t.stops
        let stop = stops.remove(at: i)
        t = WidgetTripSnapshot(id: t.id, name: t.name, targetMonth: t.targetMonth, daysUntil: t.daysUntil, isUrgent: t.isUrgent,
                               stopCount: t.stopCount, stops: [stop] + stops, deepLink: t.deepLink, tripScore: t.tripScore,
                               regionKey: t.regionKey, imageKey: t.imageKey, topRated: t.topRated, startLabel: t.startLabel)
      }
      let isNext = id == upcomingTrip?.id
      snap.upcomingTrip = t
      snap.trips = [t] + (trips ?? []).filter { $0.id != id }
      if !isNext {
        let legs = legsByTrip?[id] ?? []
        snap.legs = legs
        snap.flights = legs.filter { $0.mode == nil || $0.mode == "flight" }
        snap.flightBoard = flightBoardByTrip?[id] ?? nil
        snap.tripWeather = tripWeatherByTrip?[id] ?? nil
        snap.packing = packingByTrip?[id] ?? nil
      }
      if s.tripHotelsOnly { snap = snap.onlyCurrentTrip() }
    }
    if let a = s.compareA, let b = s.compareB, a != b {
      let pool = shortlist + allTrips.flatMap { $0.topRated.map { [$0] } ?? [] }
      if let ha = pool.first(where: { $0.id == a }), let hb = pool.first(where: { $0.id == b }) {
        snap.compare = WidgetCompareSnapshot(a: ha, b: hb)
      }
    }
    if let k = s.watchKey, let w = priceWatches?.first(where: { $0.watchKey == k }) {
      snap.priceWatch = w
    }
    return snap
  }

  /// Only the current trip and its hotels, in trip order (Travel Focus). Unchanged when there is no trip.
  public func onlyCurrentTrip() -> StayOddsWidgetSnapshot {
    guard let trip = upcomingTrip ?? trips?.first else { return self }
    let byId = Dictionary(shortlist.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    var seen = Set<String>()
    var hotels: [WidgetHotelSnapshot] = []
    for stop in trip.stops {
      let base = stop.id.components(separatedBy: "~r").first ?? stop.id
      guard seen.insert(base).inserted else { continue }
      if let known = byId[base] {
        hotels.append(known)
        continue
      }
      var h = WidgetHotelSnapshot(
        id: base, name: stop.name, location: stop.location, country: stop.country, stayOdds: stop.stayOdds,
        guestScore: nil, criticScore: nil, gapDelta: nil, gapLabel: nil, awardLabel: nil,
        deepLink: stop.deepLink ?? "stayodds://hotel/\(base)"
      )
      h.imageKey = stop.imageKey
      h.regionKey = stop.regionKey
      h.logoKey = stop.logoKey
      h.brand = stop.brand
      hotels.append(h)
    }
    var snap = StayOddsWidgetSnapshot(
      updatedAt: updatedAt, upcomingTrip: trip, shortlist: hotels.isEmpty ? shortlist : hotels,
      latestFilm: latestFilm, flights: flights
    )
    snap.legs = legs
    snap.compare = compare
    snap.nearby = nearby
    snap.trips = [trip]
    snap.pinnedIds = pinnedIds?.filter { seen.contains($0) }
    snap.flightBoard = flightBoard
    return snap
  }
}


/// Pictures for widgets and the Watch: a hotel photo saved by the app, else bundled destination artwork.
public enum SharedArtwork {
  #if canImport(UIKit)
  public static func cachedPhoto(_ key: String?) -> UIImage? {
    guard let key = key, !key.isEmpty,
          let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) else { return nil }
    let url = base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(key).jpg")
    guard let data = try? Data(contentsOf: url) else { return nil }
    return UIImage(data: data)
  }

  public static func bundled(_ name: String, ext: String) -> UIImage? {
    guard let path = Bundle.main.path(forResource: name, ofType: ext) else { return nil }
    return UIImage(contentsOfFile: path)
  }

  /// The destination's own bundled photo (region_<key>.jpg, 75 countries and regions; 1.3.0+), else the older artwork.
  public static func regionPhoto(_ regionKey: String?) -> UIImage? {
    guard let r = regionKey, !r.isEmpty else { return nil }
    let k = r.replacingOccurrences(of: "-", with: "_")
    return bundled("region_\(k)", ext: "jpg") ?? bundled("widget_\(k)", ext: "jpg")
  }

  /// the hotel's own photo, then its country's or region's photo (75 bundled), and nothing else: never a stand-in
  /// Maldives beach for somewhere that isn't the Maldives (Oliver 4 Dec). Callers draw the brand colour when nil.
  public static func picture(imageKey: String?, regionKey: String?, fallback: String? = nil) -> UIImage? {
    if let img = cachedPhoto(imageKey) { return img }
    if let img = regionPhoto(regionKey) { return img }
    return fallback.flatMap { bundled($0, ext: "jpg") }
  }

  public static func logo(_ key: String?) -> UIImage? {
    guard let key = key, !key.isEmpty else { return nil }
    return bundled(key, ext: "png")
  }
  #endif
}


#if canImport(SwiftUI) && canImport(UIKit)
/// Airline logo and aircraft maker logo + model on small white plates (widgets, CarPlay, StandBy, Live Activity, Watch).
/// Shows nothing for a logo that isn't bundled, so it never leaves an empty box.

/// A brand, airline or StayOdds logo with no plate behind it (Apple HIG: "display it without a container").
/// On a photo, logos drawn on a see-through background show as a white mark; logos that are a solid badge (some
/// airlines) keep their own colours, and on a light background every logo keeps its own colours.
public struct BareMark: View {
  let image: UIImage
  let height: CGFloat
  var onPhoto: Bool
  var maxWidthFactor: CGFloat

  // wide wordmarks (Bulgari 10:1) may run to 6x the height so they stay readable instead of shrinking to a sliver
  public init(image: UIImage, height: CGFloat, onPhoto: Bool = true, maxWidthFactor: CGFloat = 6.0) {
    self.image = image
    self.height = height
    self.onPhoto = onPhoto
    self.maxWidthFactor = maxWidthFactor
  }

  static func isSolidBadge(_ image: UIImage) -> Bool {
    guard let cg = image.cgImage, let data = cg.dataProvider?.data, let ptr = CFDataGetBytePtr(data),
          cg.bitsPerPixel >= 32 else { return false }
    let first = cg.alphaInfo == .premultipliedFirst || cg.alphaInfo == .first || cg.alphaInfo == .noneSkipFirst
    let opaque = cg.alphaInfo == .none || cg.alphaInfo == .noneSkipLast || cg.alphaInfo == .noneSkipFirst
    if opaque { return true }
    return (first ? ptr[0] : ptr[3]) > 200
  }

  public var body: some View {
    let aspect = image.size.height > 0 ? image.size.width / image.size.height : 3
    let w = min(height * aspect, height * maxWidthFactor)
    if onPhoto && !BareMark.isSolidBadge(image) {
      Image(uiImage: image).renderingMode(.template).resizable().interpolation(.high).scaledToFit()
        .frame(width: w, height: w / max(aspect, 0.1))
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.35), radius: 2)
        .accessibilityHidden(true)
    } else {
      Image(uiImage: image).resizable().interpolation(.high).scaledToFit()
        .frame(width: w, height: w / max(aspect, 0.1))
        .clipShape(RoundedRectangle(cornerRadius: 3))
        .accessibilityHidden(true)
    }
  }
}

public struct FlightLogoStrip: View {
  let airlineKey: String?
  let aircraftKey: String?
  let aircraft: String?
  let height: CGFloat

  public init(airlineKey: String?, aircraftKey: String?, aircraft: String?, height: CGFloat = 14) {
    self.airlineKey = airlineKey
    self.aircraftKey = aircraftKey
    self.aircraft = aircraft
    self.height = height
  }

  public var body: some View {
    // HIG: logo marks without plates; the aircraft as plain text beside the airline's mark
    HStack(spacing: 6) {
      if let img = SharedArtwork.logo(airlineKey) {
        BareMark(image: img, height: height)
      }
      if let a = aircraft, !a.isEmpty {
        Text(a)
          .font(.system(size: max(11, height * 0.8), weight: .bold))
          .foregroundStyle(.white.opacity(0.9))
          .lineLimit(1)
      }
    }
  }
}
#endif


/// The home clock is shown when the flight or the device is on a different clock from home (1.5.3)
public extension WidgetFlightSnapshot {
  var homeZoneIfAway: TimeZone? {
    guard let id = homeTz, let tz = TimeZone(identifier: id) else { return nil }
    return homeAway == true || tz.secondsFromGMT() != TimeZone.current.secondsFromGMT() ? tz : nil
  }
  /// "01:05"-style 24-hour clock at home for live text
  static func homeClockStyle(_ tz: TimeZone) -> Date.FormatStyle {
    Date.FormatStyle(locale: Locale(identifier: "en_GB"), timeZone: tz).hour(.twoDigits(amPM: .omitted)).minute(.twoDigits)
  }
}
