#if canImport(ActivityKit)
import ActivityKit
import Foundation

@available(iOS 16.2, *)
public struct StayOddsTripAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var subtitle: String
    public var targetDate: Date
    public var stayOdds: Int?
    public var hasStarlink: Bool
    public var statusLabel: String
    // 1.3 flight path (all optional so older payloads still decode)
    public var departAt: Date?
    public var arriveAt: Date?
    /** "08:00 at home" style line shown under the route */
    public var homeArrive: String?
    /** "boarding" | "air" | "landed" | "stay" (nil = work it out from the times) */
    public var phase: String?
    /** hotel stays: which night tonight is (1-based) */
    public var nightIndex: Int?
    public var gate: String?
    /** N35: pushed by Supabase every 5 minutes (Flighty-style): when it was sent and the time left then */
    public var pushedAt: Date?
    public var hoursLeft: Int?
    public var minutesLeft: Int?
    // N84 (Oliver 9 Dec, journey design): live flight facts from the flight API, all optional
    /** minutes late at departure (5+ shows amber, 30+ red) */
    public var delayMinutes: Int?
    /** the new local departure / arrival time when delayed ("22:20") */
    public var departNew: String?
    public var arriveNew: String?
    /** baggage belt and arrival terminal, shown after landing */
    public var baggage: String?
    public var arriveTerminal: String?
    public var cancelled: Bool?
    // 1.4.2 (Oliver 14 Dec: weather on the Live Activity): the weather where you land, or today's at the hotel
    /** "31°" */
    public var wxTemp: String?
    /** an SF Symbol name, e.g. "cloud.sun.rain.fill" */
    public var wxSymbol: String?
    /** "Showers", "Sunny" */
    public var wxWords: String?
    // 1.5.3 (Oliver 20 Dec: "the local time of the origin of the app remains visible at all times"): home's time zone
    // ("Europe/London") and short name ("UK"), for a live home clock; homeAway when either airport is on another clock
    public var homeTz: String?
    public var homeName: String?
    public var homeAway: Bool?
    // N250 (Oliver 27 Dec 2026: "squeeze as much information as you can into the free messaging Wi-Fi"): where the plane is,
    // its height, speed and more, as JSON text (made by supabase/functions/_shared/onboard.ts), so a new figure never
    // breaks a card
    public var plane: String?
    /** N254: live data has said how this flight is doing. Left out (older pushes) = not known: "Scheduled", never "On time" */
    public var liveKnown: Bool?
    /** N339: a check-in card also knows when you check out: once check-in time comes it turns into "Night 1 of 3" by itself */
    public var checkOutAt: Date?
    /** the hotel's own time zone ("Asia/Singapore"), so 11:00 there never reads 03:00 on a phone still at home */
    public var stayTz: String?
    /** N367: past its time and last heard to be still on the ground at this moment: "Waiting to take off" */
    public var downAt: Date?
    /** N367: when it was heard to have left and to have landed */
    public var leftAt: Date?
    public var landedAt: Date?
    /** N367: the airport it is really going to ("MAN"), and its city, when it was sent somewhere else */
    public var divertedTo: String?
    public var divertedCity: String?
    /** N367: when StayOdds itself last changed the card (pushedAt is only ever our server's) */
    public var saidAt: Date?
    /** N367: when the times, gate and belt StayOdds gave it were heard, so the widgets know which news is the newest */
    public var heardAt: Date?
    /** N367: when this card counts as out of date, Apple's one redraw with no internet: the landing time. Missing = an older sender's rule */
    public var staleAt: Date?

    public init(
      subtitle: String,
      targetDate: Date,
      stayOdds: Int? = nil,
      hasStarlink: Bool = false,
      statusLabel: String = "TRIP",
      departAt: Date? = nil,
      arriveAt: Date? = nil,
      homeArrive: String? = nil,
      phase: String? = nil,
      nightIndex: Int? = nil,
      gate: String? = nil,
      pushedAt: Date? = nil,
      hoursLeft: Int? = nil,
      minutesLeft: Int? = nil,
      delayMinutes: Int? = nil,
      departNew: String? = nil,
      arriveNew: String? = nil,
      baggage: String? = nil,
      arriveTerminal: String? = nil,
      cancelled: Bool? = nil,
      wxTemp: String? = nil,
      wxSymbol: String? = nil,
      wxWords: String? = nil
    ) {
      self.subtitle = subtitle
      self.targetDate = targetDate
      self.stayOdds = stayOdds
      self.hasStarlink = hasStarlink
      self.statusLabel = statusLabel
      self.departAt = departAt
      self.arriveAt = arriveAt
      self.homeArrive = homeArrive
      self.phase = phase
      self.nightIndex = nightIndex
      self.gate = gate
      self.pushedAt = pushedAt
      self.hoursLeft = hoursLeft
      self.minutesLeft = minutesLeft
      self.delayMinutes = delayMinutes
      self.departNew = departNew
      self.arriveNew = arriveNew
      self.baggage = baggage
      self.arriveTerminal = arriveTerminal
      self.cancelled = cancelled
      self.wxTemp = wxTemp
      self.wxSymbol = wxSymbol
      self.wxWords = wxWords
    }
  }

  public var tripName: String
  public var title: String
  public var flightCode: String?
  public var mode: String // "flight" | "checkin"
  public var deepLink: String
  // 1.3: route and picture
  public var fromCode: String?
  public var toCode: String?
  public var fromCity: String?
  public var toCity: String?
  public var departTime: String?
  public var arriveTime: String?
  /** hotel id of a photo the app saved to the App Group (widget-images/<key>.jpg) */
  public var imageKey: String?
  /** bundled destination artwork fallback (widget_<region>.jpg) */
  public var regionKey: String?
  public var nights: Int?
  public var seat: String?
  public var terminal: String?
  /** how you get to the hotel: "flight" | "drive" | "none" (no flight or drive planned: a plain check-in card) */
  public var arrival: String?
  /** bundled logo names: airline_<iata> (e.g. airline_tg) and aircraft_<maker> (e.g. aircraft_boeing) */
  public var airlineLogoKey: String?
  public var aircraftLogoKey: String?
  /** "787-9" */
  public var aircraft: String?
  /** the hotel the flight takes you to: its name and bundled brand logo (logo_<slug>) for the C+ plate */
  public var hotelName: String?
  public var hotelLogoKey: String?
  /** the destination's flag emoji for the island ring ("🇹🇭") */
  public var destFlag: String?

  public init(
    tripName: String,
    title: String,
    flightCode: String? = nil,
    mode: String = "flight",
    deepLink: String = "stayodds://trips",
    fromCode: String? = nil,
    toCode: String? = nil,
    fromCity: String? = nil,
    toCity: String? = nil,
    departTime: String? = nil,
    arriveTime: String? = nil,
    imageKey: String? = nil,
    regionKey: String? = nil,
    nights: Int? = nil,
    seat: String? = nil,
    terminal: String? = nil,
    arrival: String? = nil,
    airlineLogoKey: String? = nil,
    aircraftLogoKey: String? = nil,
    aircraft: String? = nil,
    hotelName: String? = nil,
    hotelLogoKey: String? = nil,
    destFlag: String? = nil
  ) {
    self.tripName = tripName
    self.title = title
    self.flightCode = flightCode
    self.mode = mode
    self.deepLink = deepLink
    self.fromCode = fromCode
    self.toCode = toCode
    self.fromCity = fromCity
    self.toCity = toCity
    self.departTime = departTime
    self.arriveTime = arriveTime
    self.imageKey = imageKey
    self.regionKey = regionKey
    self.nights = nights
    self.seat = seat
    self.terminal = terminal
    self.arrival = arrival
    self.airlineLogoKey = airlineLogoKey
    self.aircraftLogoKey = aircraftLogoKey
    self.aircraft = aircraft
    self.hotelName = hotelName
    self.hotelLogoKey = hotelLogoKey
    self.destFlag = destFlag
  }
}
#endif
