import Foundation
import ImageIO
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

  /// N280: the day you leave home. daysUntil stays 0 for the whole trip, so the date itself says it ("29 Dec 2026")
  public var leavesToday: Bool {
    guard daysUntil == 0, let startLabel else { return false }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "d MMM yyyy"
    return f.string(from: Date()) == startLabel
  }
  /// the day you leave home, as a day here
  private var starts: Date? {
    guard let startLabel else { return nil }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "d MMM yyyy"
    return f.date(from: startLabel)
  }
  /// The days to go on a given day, for a picture made ahead: the saved count froze at the last word from the iPhone. Nil once the last
  /// night is over, so a past trip never says "Now" for ever (N367)
  public func days(at now: Date) -> Int? {
    guard let daysUntil else { return nil }
    let cal = Calendar.current, today = cal.startOfDay(for: now)
    if let out = stops.compactMap(Self.out).max(), today > cal.startOfDay(for: out) { return nil }
    guard let starts else { return daysUntil }
    return max(0, cal.dateComponents([.day], from: today, to: cal.startOfDay(for: starts)).day ?? daysUntil)
  }
  private static func out(_ st: WidgetTripStop) -> Date? {
    let iso = DateFormatter()
    iso.locale = Locale(identifier: "en_US_POSIX"); iso.dateFormat = "yyyy-MM-dd"
    return st.checkInISO.flatMap(iso.date(from:)).flatMap { Calendar.current.date(byAdding: .day, value: max(1, st.nights), to: $0) }
  }
  /// The hotel you are on your way to or staying at. Nil on the flight home: it offered the hotel you had just left
  public func stay(at now: Date) -> WidgetTripStop? {
    let today = Calendar.current.startOfDay(for: now)
    return stops.first { Self.out($0).map { $0 > today } ?? true }
  }
  public func leaves(on now: Date) -> Bool { starts.map { Calendar.current.isDate($0, inSameDayAs: now) } ?? false }
  /// "3 stops", "1 stop"
  public var stopsText: String { "\(stopCount) stop\(stopCount == 1 ? "" : "s")" }
  /// "Today · 1 stop", "Now · 3 stops", "Tomorrow · 1 stop", "In 5 days · 3 stops"
  public var whenText: String {
    guard let d = daysUntil else { return stopsText }
    return (leavesToday ? "Today" : d <= 0 ? "Now" : d == 1 ? "Tomorrow" : "In \(farWords(d))") + " · " + stopsText
  }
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
  /// where it is, for the comparison map widget (1.6.6+)
  public var lat: Double? = nil
  public var lng: Double? = nil
}

public struct WidgetCompareClosest: Codable, Hashable {
  public let id: String
  public let label: String
  public let detail: String
}
/// A hotel on a widget's satellite map: its logo and score stand where it is (1.6.6+)
public struct WidgetMapPin: Codable, Hashable {
  public let id: String
  public let name: String
  public var logoKey: String? = nil
  public var score: Int? = nil
  public let lat: Double
  public let lng: Double
}
public struct WidgetCompareSnapshot: Codable, Hashable {
  public let a: WidgetHotelSnapshot
  public let b: WidgetHotelSnapshot
  /// which is closest to the airport, or the shorter flight (1.6.6+)
  public var closest: WidgetCompareClosest? = nil

  /// both hotels with their positions, or nothing when either has none
  public var pins: [WidgetMapPin] {
    let p = [a, b].compactMap { h -> WidgetMapPin? in
      guard let la = h.lat, let ln = h.lng else { return nil }
      return WidgetMapPin(id: h.id, name: h.name, logoKey: h.logoKey, score: h.stayOdds, lat: la, lng: ln)
    }
    return p.count == 2 ? p : []
  }

  /// "1.6 mi": how far apart the two are in a straight line
  public func apart(miles: Bool) -> String? {
    let p = pins
    guard p.count == 2 else { return nil }
    let r = Double.pi / 180
    let dLat = (p[1].lat - p[0].lat) * r, dLng = (p[1].lng - p[0].lng) * r
    let h = pow(sin(dLat / 2), 2) + cos(p[0].lat * r) * cos(p[1].lat * r) * pow(sin(dLng / 2), 2)
    let km = 2 * 6371.0 * asin(min(1, sqrt(h)))
    let v = miles ? km / 1.609344 : km
    let n = v < 10 ? String(format: "%.1f", v) : Int(v.rounded()).formatted(.number.locale(Locale(identifier: "en_GB")))
    return "\(n) \(miles ? "mi" : "km")"
  }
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

/// A fact that may be missing, or written by another version in another shape: then it is not known, and everything else still draws. One
/// field that did not read used to lose the whole saved picture, and every face with it
@propertyWrapper public struct Soft<T: Codable & Hashable>: Codable, Hashable {
  public var wrappedValue: T?
  public init(wrappedValue: T?) { self.wrappedValue = wrappedValue }
  public init(from d: Decoder) throws { wrappedValue = try? d.singleValueContainer().decode(T.self) }
  public func encode(to e: Encoder) throws { var c = e.singleValueContainer(); if let wrappedValue { try c.encode(wrappedValue) } else { try c.encodeNil() } }
}
extension KeyedDecodingContainer {
  public func decode<T>(_: Soft<T>.Type, forKey k: Key) throws -> Soft<T> { ((try? decodeIfPresent(Soft<T>.self, forKey: k)) ?? nil) ?? Soft(wrappedValue: nil) }
}

/// N250 (Oliver 27 Dec 2026): what the plane itself was last heard to be doing: where, how high, how fast, how far to go.
/// It comes with every flight push, so it gets through a plane's free messaging Wi-Fi, and only ever says what was heard.
public struct PlaneHeard: Codable, Hashable {
  /// when, in ms since 1970
  public var at: Double
  public var over: String? = nil
  public var altM: Double? = nil
  public var kmh: Double? = nil
  public var climbM: Double? = nil
  /// km to the landing airport
  public var left: Double? = nil

  public static func read(_ json: String?) -> PlaneHeard? {
    guard let d = json?.data(using: .utf8), !d.isEmpty else { return nil }
    return try? JSONDecoder().decode(PlaneHeard.self, from: d)
  }
  /// nothing to say once it is three hours old
  public func current(_ now: Date) -> PlaneHeard? { now.timeIntervalSince1970 * 1000 - at < 3 * 3_600_000 ? self : nil }
  /// out of every receiver's hearing for a while (an ocean, or no Wi-Fi on board): the time it was heard goes with it
  public func old(_ now: Date) -> Bool { now.timeIntervalSince1970 * 1000 - at > 12 * 60_000 }
  private var miles: Bool { Locale.current.measurementSystem != .metric }
  private func n(_ v: Double, _ step: Double) -> String { Int((v / step).rounded() * step).formatted(.number.locale(PlaneHeard.figures)) }
  /// N377: "11.900 m" in German, "11 900 m" in French: with the English comma it read as 11.9 m. Arabic and Persian keep the figures used everywhere else here
  private static var figures: Locale { ["ar", "fa"].contains(Locale.current.language.languageCode?.identifier ?? "") ? Locale(identifier: "en_GB") : .current }
  public var height: String? { altM.flatMap { $0 > 30 ? (miles ? "\(n($0 * 3.28084, 100)) ft" : "\(n($0, 100)) m") : nil } }
  public var speed: String? { kmh.flatMap { $0 > 30 ? (miles ? "\(n($0 / 1.609344, 1)) mph" : "\(n($0, 1)) km/h") : nil } }
  public var toGo: String? { left.flatMap { $0 > 5 ? (miles ? "\(n($0 / 1.609344, 1)) mi" : "\(n($0, 1)) km") + " to go" : nil } }
  /// "at 14:05" when it was a while ago, else nil
  private func heardAt(_ now: Date) -> String? {
    old(now) ? "at " + Date(timeIntervalSince1970: at / 1000).formatted(Date.FormatStyle(locale: Locale(identifier: "en_GB")).hour(.twoDigits(amPM: .omitted)).minute(.twoDigits)) : nil
  }
  public func place(_ now: Date) -> String? {
    guard let over, !over.isEmpty else { return nil }
    let short = ["the United Arab Emirates": "the UAE", "the United Kingdom": "the UK", "the United States": "the US"][over] ?? over
    return ["Over \(short)", heardAt(now)].compactMap { $0 }.joined(separator: " ")
  }
  /// the same for one narrow line on a watch face: "North Sea · 28,000 ft · 450 mph", without "Over the"
  public func faceLines(_ now: Date) -> [String] {
    let where_ = over.map { $0.hasPrefix("the ") ? String($0.dropFirst(4)) : $0 }, t = heardAt(now)
    let sets: [[String?]] = t == nil ? [[where_, height, speed], [where_, height], [height, speed], [where_], [height]] : [[where_, t]]
    var out: [String] = []
    for x in sets { let l = x.compactMap { $0 }.joined(separator: " · "); if !l.isEmpty, !out.contains(l) { out.append(l) } }
    return out
  }
  /// the longest line first, each a fact shorter: where it is matters most, then height, speed, the way still to go. A figure
  /// from a while ago never stands without its time
  public func lines(_ now: Date) -> [String] {
    let p = place(now), h = height, s = speed, g = old(now) ? nil : toGo, t = heardAt(now)
    let bare: [[String?]] = t == nil ? [[h, s], [p], [h]] : [[p], [h.map { "\($0) \(t ?? "")" }]]
    let all: [[String?]] = [[p, h, s, g], [p, h, s], [p, h]] + bare
    var out: [String] = []
    for x in all where p != nil || t == nil || x.count == 1 { let l = x.compactMap { $0 }.joined(separator: " · "); if !l.isEmpty, !out.contains(l) { out.append(l) } }
    return out
  }
}

/// that line, whole at any width: the longest that fits
public struct PlaneLine: View {
  let plane: PlaneHeard, now: Date, size: CGFloat, weight: Font.Weight
  public init(_ plane: PlaneHeard, now: Date, size: CGFloat, weight: Font.Weight = .bold) { self.plane = plane; self.now = now; self.size = size; self.weight = weight }
  public var body: some View {
    let all = plane.lines(now)
    if !all.isEmpty {
      ViewThatFits(in: .horizontal) {
        ForEach(Array((all.flatMap { [($0, 1.0), ($0, 0.92)] }).enumerated()), id: \.offset) { _, o in
          Text(o.0).font(.system(size: max(10, size * o.1), weight: weight)).monospacedDigit().fixedSize()
        }
      }
      .accessibilityElement(children: .ignore).accessibilityLabel(all[0])
    }
  }
}

// MARK: - One flight, one answer (N367, 1 Jan 2027)

/// Where a flight is, for every card, box and page on the iPhone and the watch. Nobody works it out for themselves: one said "Lands in",
/// one "Waiting to take off" and one filled its ring, all for the same plane on the ground (BA 447, 1 Jan 2027).
public enum FlightStage: String {
  case before, boarding
  /// past its time and known to be still on the ground
  case waiting
  /// heard to have left
  case air
  /// past its time and nobody has heard anything: the time left under "Due to land 20:40", never "Lands in"
  case due
  /// heard to have left and the landing a minute away, or the plane itself heard in the air within ten minutes at its landing time
  case landingNow
  /// heard to have landed, or its landing time has come and nobody says otherwise (`FlightFacts.assumed`): then no time and no belt
  case landed
  case cancelled, diverted
  /// time to make way for the next flight, the hotel or the trip
  case over
}

/// What is known of a flight. Everything heard carries its moment, so old news never stands as new.
public struct FlightFacts {
  public var depart: Date
  /// nil when nobody knows when it lands
  public var arrive: Date?
  /// a boat, a train or a car: nobody hears those, so they go by the clock alone
  public var isFlight = true
  public var cancelled = false
  public var diverted = false
  /// last known to be on the ground where it leaves from
  public var downAt: Date?
  /// when it took off; when only leaving the gate is known, ten minutes after that (`upAfterGate`)
  public var leftAt: Date?
  public var landedAt: Date?
  /// last heard in the air
  public var planeAt: Date?
  public static let upAfterGate: TimeInterval = 10 * 60

  public init(depart: Date, arrive: Date?, isFlight: Bool = true, cancelled: Bool = false, diverted: Bool = false,
              downAt: Date? = nil, leftAt: Date? = nil, landedAt: Date? = nil, planeAt: Date? = nil) {
    self.depart = depart; self.arrive = arrive; self.isFlight = isFlight; self.cancelled = cancelled; self.diverted = diverted
    self.downAt = downAt; self.leftAt = leftAt; self.landedAt = landedAt; self.planeAt = planeAt
  }

  private static let min: TimeInterval = 60
  /// the same number flies every day: only what was heard since this one left
  private var heardUp: Date? { planeAt.flatMap { $0 >= depart.addingTimeInterval(-15 * Self.min) ? $0 : nil } }
  /// the newest word that it is up, by `now`
  private func up(_ now: Date) -> Date? { [heardUp, leftAt].compactMap { $0 }.filter { $0 <= now }.max() }
  /// until when a word from the ground holds: 30 minutes, or 15 past the leaving time when it is from before that
  private var groundUntil: Date? {
    guard let downAt else { return nil }
    let fresh = downAt.addingTimeInterval(30 * Self.min)
    return downAt < depart ? Swift.min(fresh, depart.addingTimeInterval(15 * Self.min)) : fresh
  }
  /// "Landing now" past the landing time only when the plane itself was heard in the air in the last ten minutes, and for at most five
  /// minutes past the landing time or the last time it was heard
  private var landingUntil: Date? {
    guard let arrive, let heardUp else { return nil }
    return Swift.min(heardUp.addingTimeInterval(10 * Self.min), Swift.max(arrive, heardUp).addingTimeInterval(5 * Self.min))
  }

  /// "Landed" by the clock alone (Oliver, 1 Jan 2027: "if the plane is scheduled to land and we lose internet, then say landed"): say only
  /// that, with no landed time and no belt. Whatever is heard later corrects it
  public func assumed(at now: Date) -> Bool { isFlight && stage(at: now) == .landed && landedAt.map { now < $0 } ?? true }

  /// when it makes way: 60 minutes after a landing that was heard, 30 after one nobody heard
  public var ends: Date {
    let hour = 60 * Self.min
    if let landedAt { return landedAt.addingTimeInterval(hour) }
    if cancelled { return Swift.min(depart.addingTimeInterval(3 * hour), (arrive ?? .distantFuture).addingTimeInterval(hour)) }
    if !isFlight { return arrive.map { $0.addingTimeInterval(hour) } ?? depart.addingTimeInterval(hour) }
    if diverted { return arrive.map { $0.addingTimeInterval(30 * Self.min) } ?? depart.addingTimeInterval(5 * hour) }
    // no landing time at all: five hours after the last word, as a card that says "In the air" for ever is worse than none
    var all = [arrive.map { Swift.max($0, heardUp ?? $0).addingTimeInterval(30 * Self.min) } ?? Swift.max(depart, heardUp ?? depart, leftAt ?? depart).addingTimeInterval(5 * hour)]
    if let g = groundUntil, let downAt, downAt > (up(downAt) ?? .distantPast), downAt > (heardUp ?? .distantPast) { all.append(g) }
    return all.max() ?? depart
  }

  public func stage(at now: Date) -> FlightStage {
    if now >= ends { return .over }
    if cancelled { return .cancelled }
    if diverted { return .diverted }
    if let landedAt, now >= landedAt { return .landed }
    let up = isFlight ? self.up(now) : nil
    if now < depart, up == nil { return now >= depart.addingTimeInterval(-45 * Self.min) ? .boarding : .before }
    if !isFlight { return arrive.map { now >= $0 } == true ? .landed : .air }
    if let downAt, let until = groundUntil, now < until, downAt <= now.addingTimeInterval(5 * Self.min), downAt > (up ?? .distantPast) { return .waiting }
    // its landing time has come: landed, unless the plane itself has just been heard
    if let arrive, now >= arrive {
      if let heardUp, heardUp <= now, let landingUntil, now < landingUntil { return .landingNow }
      return .landed
    }
    // it has left its gate, and nothing is in the air ten minutes after that
    if let leftAt, leftAt > now, leftAt.timeIntervalSince(now) <= 30 * Self.min, up == nil { return .waiting }
    guard up != nil else { return .due }
    return arrive.map { now >= $0.addingTimeInterval(-Self.min) } == true ? .landingNow : .air
  }

  /// every later moment the stage changes by the clock alone: a picture made ahead for each works with no internet
  public func turns(after now: Date) -> [Date] {
    let m = Self.min
    var all = [depart.addingTimeInterval(-45 * m), depart, ends]
    if let arrive { all += [arrive.addingTimeInterval(-m), arrive] }
    all += [leftAt, heardUp, groundUntil, landingUntil, landedAt].compactMap { $0 }
    return Set(all).filter { $0 > now && stage(at: $0) != stage(at: $0.addingTimeInterval(-0.5)) }.sorted()
  }

  /// nothing more to follow: it is down (heard or assumed), or will not go
  func done(at now: Date) -> Bool {
    switch stage(at: now) {
    case .landed, .over: return true
    case .cancelled: return now >= depart
    case .diverted: return landedAt.map { now >= $0 } ?? arrive.map { now >= $0 } ?? false
    default: return false
    }
  }

  /// Which of several to show at `now`. One that has not landed comes first when it is under way or leaves within 12 hours, as in
  /// lib/flightNow.ts, so a connection takes over the moment the first flight is down. A boat or a car waits for the belt: it takes over
  /// 15 minutes before it leaves. Otherwise the one just landed, until it is over, then the next.
  public static func shown(_ all: [FlightFacts], at now: Date) -> Int? {
    let live = all.indices.filter { all[$0].stage(at: now) != .over }
    let ahead = live.filter { !all[$0].done(at: now) }.min { all[$0].depart < all[$1].depart }
    let down = live.filter { all[$0].done(at: now) }.max { (all[$0].landedAt ?? all[$0].arrive ?? all[$0].depart) < (all[$1].landedAt ?? all[$1].arrive ?? all[$1].depart) }
    guard let ahead, let down else { return ahead ?? down }
    let next = all[ahead], wait = next.isFlight || !all[down].isFlight ? 12 * 60 * min : 15 * min
    return next.depart.timeIntervalSince(now) <= wait ? ahead : down
  }
  /// every later moment another one takes over
  public static func changes(_ all: [FlightFacts], after now: Date) -> [Date] {
    let m = min
    let at = Set(all.flatMap { f in f.turns(after: now) + [f.depart.addingTimeInterval(-15 * m), f.depart.addingTimeInterval(-12 * 60 * m)] })
    return at.filter { $0 > now && shown(all, at: $0) != shown(all, at: $0.addingTimeInterval(-0.5)) }.sorted()
  }
}

private func ms(_ v: Double?) -> Date? { v.map { Date(timeIntervalSince1970: $0 / 1000) } }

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
  /// the timetable's landing on the clock there, so the colour in the air can follow how late it lands (an older iPhone app leaves it out)
  public var arrivePlan: String? = nil
  public var delayMinutes: Int? = nil
  /// N254: live data has said how this flight is doing; until then it is "Scheduled", never "On time"
  public var liveKnown: Bool? = nil
  /// N250: where the plane was last heard, its height and speed
  public var plane: PlaneHeard? = nil
  /// N361: past its time, and last known to be still on the ground at this moment (ms)
  @Soft public var downAt: Double? = nil
  /// N367: what was heard of it and when (ms), as in FlightFacts
  @Soft public var leftAt: Double? = nil
  @Soft public var landedAt: Double? = nil
  @Soft public var diverted: Bool? = nil
  /// "MAN": where it is going instead, when that is known
  @Soft public var divertedTo: String? = nil
  /// when these times, gate and belt were heard: older news never replaces newer, whoever wrote it last
  @Soft public var heardAt: Double? = nil
  @Soft public var cancelled: Bool? = nil
  /// where its two airports are, for the watch's own look at the plane when this flight's turn comes
  @Soft public var fromAt: [Double]? = nil
  @Soft public var toAt: [Double]? = nil
  /// N279: the photo of the country this flight lands in (the watch showed the next trip's place, 29 Dec 2026)
  public var regionKey: String? = nil
  /// N354: the photo of the country it leaves from, behind the watch's flight box just after take-off
  public var fromRegionKey: String? = nil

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
    var s = (["boat", "train", "transfer"].contains(mode ?? "") ? "Arrives " : "Lands ") + local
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
  public var isFlight: Bool { mode == nil || mode == "flight" }
  /// "Landed" by the clock alone: no landed time, no belt (FlightFacts.assumed)
  public func assumed(at now: Date) -> Bool { facts?.assumed(at: now) ?? false }
  /// nil while nobody knows when it leaves
  public var facts: FlightFacts? {
    departureDate.map { FlightFacts(depart: $0, arrive: arrivalDate, isFlight: isFlight, cancelled: cancelled == true, diverted: diverted == true,
                                    downAt: ms(downAt), leftAt: ms(leftAt), landedAt: ms(landedAt), planeAt: ms(plane?.at)) }
  }
}

/// 1.3.5 Flight board widget: the next or current flight as the tent board shows it (lib/flightBoardWidget.ts).
/// The app sends the live-adjusted times, gate, delay and belt; the widget works out the stage from the times, so it
/// moves from boarding to in the air to landed with the app closed.
/// Minutes from the timetable's landing to the one expected, the short way round midnight; below 0 when early. The same as LandsLate in
/// the Android code. The app gives the old time only when the landing moved, so with live data and no old time it lands on time
public enum LandsLate {
  static func clock(_ t: String?) -> Int? {
    guard let t else { return nil }
    let c = t.drop(while: { !$0.isNumber }).prefix(5).split(separator: ":").compactMap { Int($0) }
    return c.count == 2 ? c[0] * 60 + c[1] : nil
  }
  public static func by(was: String?, lands: String?, known: Bool, delay: Int?) -> Int {
    guard let new = clock(lands) else { return delay ?? 0 }
    guard let old = clock(was) else { return known ? 0 : delay ?? 0 }
    return ((new - old + 720) % 1440 + 1440) % 1440 - 720
  }
}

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
  /// how late it was to land, for the colour, once the landing time is taken off (`said`)
  var keptLate: Int? = nil
  /// only on a board made from a leg: the timetable's landing, empty when the leg did not say
  public var arrivePlan: String? = nil
  public var departEpochMs: Double
  public var arriveEpochMs: Double
  /// N266: no arrival time was entered (a boat, a car): "On the way", never a countdown to a guess
  public var arriveUnknown: Bool? = nil
  /// N266: home's zone and short name when the landing is on another clock
  public var homeTz: String? = nil
  public var homeName: String? = nil
  public var terminal: String? = nil
  public var gate: String? = nil
  /// the gate it had before this one, while it is a change (the care colours name the old one)
  public var gateWas: String? = nil
  public var seat: String? = nil
  public var arriveTerminal: String? = nil
  public var baggage: String? = nil
  public var delayMinutes: Int? = nil
  /// N254: live data has said how this flight is doing; until then it is "Scheduled", never "On time"
  public var liveKnown: Bool? = nil
  @Soft public var cancelled: Bool? = nil
  public var hotelName: String? = nil
  public var hotelLogoKey: String? = nil
  public var stayOdds: Int? = nil
  public var imageKey: String? = nil
  public var regionKey: String? = nil
  public var demo: Bool? = nil
  /// 1.5.4: minutes to drive to the departure airport from where the phone is
  public var driveMinutes: Int? = nil
  public var deepLink: String? = nil
  /// N250: where the plane was last heard, its height and speed
  public var plane: PlaneHeard? = nil
  /// N361: past its time, and last known to be still on the ground at this moment (ms)
  @Soft public var downAt: Double? = nil
  /// N367: what was heard of it and when (ms), as in FlightFacts
  @Soft public var leftAt: Double? = nil
  @Soft public var landedAt: Double? = nil
  @Soft public var diverted: Bool? = nil
  /// "MAN": where it is going instead, when that is known
  @Soft public var divertedTo: String? = nil
  /// when these times, gate and belt were heard: older news never replaces newer, whoever wrote it last
  @Soft public var heardAt: Double? = nil
  /// N363: the two airports, [latitude, longitude], for the watch's own look at where the plane is
  @Soft public var fromAt: [Double]? = nil
  @Soft public var toAt: [Double]? = nil

  public var facts: FlightFacts {
    FlightFacts(depart: departDate, arrive: arriveUnknown == true ? nil : arriveDate, isFlight: isFlight && demo != true, cancelled: cancelled == true, diverted: diverted == true,
                downAt: ms(downAt), leftAt: ms(leftAt), landedAt: ms(landedAt), planeAt: ms(plane?.at))
  }
  public func moment(at now: Date) -> FlightStage { facts.stage(at: now) }
  /// "Landed" by the clock alone: no landed time, no belt (FlightFacts.assumed)
  public func assumed(at now: Date) -> Bool { facts.assumed(at: now) && !(heardAt == nil && baggage?.isEmpty == false) }
  /// with only what may be said at a moment: a landing nobody heard has no time and no belt
  public func said(at now: Date) -> WidgetFlightBoard {
    // (an iPhone app from before 1.9.4 never says when it heard something, but a belt only comes with a landing it heard)
    guard assumed(at: now) else { return self }
    var b = self; b.keptLate = lateNow(.landed); b.arriveTime = nil; b.arriveWas = nil; b.baggage = nil
    return b
  }

  /// How late it is, for the flight colour only: once it is up how late it LANDS, before that how late it leaves (Oliver's one colour rule
  /// of 11 Dec; FR 9887 on 1 Jan 2027 left on time, landed 19 minutes late and stayed green). `delayMinutes` itself never changes here:
  /// "Running late?" counts with it
  public func lateNow(_ stage: FlightStage) -> Int {
    guard isFlight, [.air, .due, .landingNow, .landed, .over].contains(stage) else { return delayMinutes ?? 0 }
    if let keptLate { return keptLate }
    if arrivePlan == "" { return delayMinutes ?? 0 }
    return LandsLate.by(was: arriveWas ?? arrivePlan, lands: arriveTime, known: liveKnown == true, delay: delayMinutes)
  }

  /// one of your own flights as a board of its own, for when the saved board is about another
  public init(leg l: WidgetFlightSnapshot, depart: Double) {
    let ends = l.route.components(separatedBy: " → ")
    id = l.id; flightCode = l.flightCode; mode = l.isFlight ? nil : l.mode
    fromCode = l.fromCode ?? ends.first ?? ""; toCode = l.toCode ?? ends.last ?? ""
    departEpochMs = depart; arriveEpochMs = l.arrivalEpochMs ?? depart + 3_600_000
    arriveUnknown = l.arrivalEpochMs == nil ? true : nil
    airlineLogoKey = l.airlineLogoKey; toCity = l.arrivePlace
    departTime = l.departTime; arriveTime = l.arriveLocal?.split(separator: " ").first.map(String.init)
    homeTz = l.arriveHome != nil && l.arriveHome != l.arriveLocal ? l.homeTz : nil; homeName = l.homeName
    arrivePlan = l.arrivePlan ?? ""
    terminal = l.terminal; seat = l.seat; delayMinutes = l.delayMinutes; liveKnown = l.liveKnown; cancelled = l.cancelled
    regionKey = l.regionKey; driveMinutes = l.driveMinutes; plane = l.plane; downAt = l.downAt
    leftAt = l.leftAt; landedAt = l.landedAt; diverted = l.diverted; divertedTo = l.divertedTo; heardAt = l.heardAt
    fromAt = l.fromAt; toAt = l.toAt
  }
  init(id: String, flightCode: String, fromCode: String, toCode: String, departEpochMs: Double, arriveEpochMs: Double) {
    self.id = id; self.flightCode = flightCode; self.fromCode = fromCode; self.toCode = toCode
    self.departEpochMs = departEpochMs; self.arriveEpochMs = arriveEpochMs
  }

  /// the same flight as this leg (they come from the same plan, and a delay moves both)
  public func isSame(_ l: WidgetFlightSnapshot) -> Bool {
    let bare = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
    return bare(flightCode) == bare(l.flightCode) && abs(departEpochMs - (l.departureEpochMs ?? 0)) < 12 * 3_600_000
      && (l.fromCode ?? fromCode).uppercased() == fromCode.uppercased()
  }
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
  /// the board keeps the flight for an hour after a landing that was heard (the belt), half an hour after one that was not
  public var expiresDate: Date { facts.ends }
  /// "13:41 UK", worked out from the landing itself, so a push with a new landing time moves it too
  public var landsAtHome: String? {
    guard let id = homeTz, let tz = TimeZone(identifier: id), let name = homeName, arriveUnknown != true else { return nil }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_GB")
    f.dateFormat = "HH:mm"
    f.timeZone = tz
    return "\(f.string(from: arriveDate)) \(name)"
  }

  /// by the clock alone: for a colour or a place on a line. What a flight SAYS comes from `moment(at:)`
  public func stage(at now: Date) -> Stage {
    if now >= arriveDate && arriveUnknown != true { return .landed }
    if now >= departDate { return .air }
    if now >= boardingDate { return .boarding }
    return .before
  }

  /// 0 before take-off, 1 after landing, the share of the flight flown in between
  public func progress(at now: Date) -> Double {
    // half way along when nobody said when it arrives
    if arriveUnknown == true { return now >= departDate ? 0.5 : 0 }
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

/// 1.7.0: which side of the plane to sit on for the next flight (lib/widgetExtras.ts windowSeatFor)
public struct WidgetWindowSeat: Codable, Hashable {
  public struct Sight: Codable, Hashable {
    /// sunset | sunrise | sight, and from 1.7.3 shade (the side out of the sun) | night (dark all the way)
    public let kind: String
    public let name: String
    /// "15:52 HND"
    public let time: String

    public var symbol: String {
      switch kind {
      case "sunset": return "sunset.fill"
      case "sunrise": return "sunrise.fill"
      case "shade": return "sunglasses.fill"
      case "night": return "moon.stars.fill"
      default: return "mountain.2.fill"
      }
    }
  }
  public let flight: String
  public var airlineLogoKey: String? = nil
  public let from: String
  public let to: String
  public var regionKey: String? = nil
  public let side: String
  public let title: String
  public let short: String
  public var seat: String? = nil
  public let see: [Sight]
  public let arrMs: Double
  public var carrier: String? = nil
  public var date: String? = nil

  public var arrive: Date { Date(timeIntervalSince1970: arrMs / 1000) }
  /// dark all the way: either side is fine, so the arrow points both ways
  public var arrow: String { see.first?.kind == "night" ? "arrow.left.and.right" : side == "left" ? "arrow.left" : "arrow.right" }

  public static var sample: WidgetWindowSeat {
    WidgetWindowSeat(flight: "JL 114", airlineLogoKey: "airline_jl", from: "ITM", to: "HND", regionKey: "japan", side: "left",
                     title: "Sit on the left", short: "Left", seat: "Window seats are A.",
                     see: [Sight(kind: "sight", name: "Mount Fuji", time: "15:52 HND")], arrMs: Date().addingTimeInterval(86400 * 3).timeIntervalSince1970 * 1000)
  }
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
  /// 1.6.6 the "map" look: the hotels on a satellite map
  public var pins: [WidgetMapPin]? = nil
  /// 1.4.6: "cards" draws the hotels as big photo cards on every size; "list" (or unset) as rows
  public var rowStyle: String? = nil
  /// 1.8.14: the hotels were picked as number 1, so on the watch the first hotel is the big one
  public var rowsFirst: Bool? = nil
  /// 1.8.18: the hotels were picked after the big one; how many of `tiles` come before them, so the watch keeps the order
  public var rowsAt: Int? = nil

  public static let sample = WidgetCustom(
    id: "sample", name: "Koh Samui", title: "Koh Samui", subtitle: "Four Seasons Resort",
    imageKey: nil, regionKey: "thailand", logoKey: "logo_four_seasons", accent: "coral", look: "photo",
    hero: WidgetCustomTile(label: "Trip starts", value: "in 35 days", symbol: "airplane.departure"),
    tiles: [WidgetCustomTile(label: "StayOdds", value: "87%", symbol: "star.fill"),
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
  /// distances in miles, else kilometres (1.6.6+)
  public var miles: Bool? = nil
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
  /// the side to sit on for the next flight, for the Window seat widget and complication (1.7.0+)
  public var windowSeat: WidgetWindowSeat? = nil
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

  /// The leg to show now, else the first with no time (FlightFacts.shown)
  public var nextLeg: WidgetFlightSnapshot? { nextLeg(at: Date()) }
  /// The same for a later moment, so a picture made ahead moves on to the next flight by itself
  public func nextLeg(at now: Date, flightsOnly: Bool = false) -> WidgetFlightSnapshot? {
    let all = (legs ?? flights ?? []).filter { !flightsOnly || $0.isFlight }, timed = all.filter { $0.departureDate != nil }
    if let i = FlightFacts.shown(timed.map { facts($0) }, at: now) { return timed[i] }
    return all.first { $0.departureDate == nil }
  }
  /// the leg's facts; a landing the leg only guesses at ("≈17:40") comes from the board of the same flight
  private func facts(_ l: WidgetFlightSnapshot) -> FlightFacts {
    var f = l.facts ?? FlightFacts(depart: .distantFuture, arrive: nil)
    if let b = flightBoard, b.isSame(l) {
      if f.arrive == nil { f.arrive = b.facts.arrive }
      if b.demo == true { f.isFlight = false }
    }
    return f
  }
  /// The board to show at a moment: the one the iPhone chose, or one of your own flights when that one is over or another is due
  public func board(at now: Date) -> WidgetFlightBoard? {
    if let b = flightBoard, b.demo == true { return b.moment(at: now) == .over ? nil : b }
    let all = boards
    return FlightFacts.shown(all.map(\.facts), at: now).map { all[$0] }
  }
  /// the board that belongs to a leg
  public func board(for leg: WidgetFlightSnapshot) -> WidgetFlightBoard? {
    if let b = flightBoard, b.isSame(leg) { return b }
    return leg.departureEpochMs.map { WidgetFlightBoard(leg: leg, depart: $0) }
  }
  private var boards: [WidgetFlightBoard] {
    (flightBoard.map { [$0] } ?? []) + (legs ?? flights ?? []).compactMap { l in
      // a boat or a drive is no flight: the Flight board never showed one
      !l.isFlight || flightBoard?.isSame(l) == true ? nil : l.departureEpochMs.map { WidgetFlightBoard(leg: l, depart: $0) }
    }
  }
  /// every later moment the board or the leg shown changes, or says something else
  public func flightTurns(after now: Date) -> [Date] {
    let b = boards.map(\.facts), l = (legs ?? flights ?? []).filter { $0.departureDate != nil }.map { facts($0) }
    return Set((b + l).flatMap { f in f.isFlight ? f.turns(after: now) : [f.depart, f.arrive, f.arrive?.addingTimeInterval(45 * 60)].compactMap { $0 }.filter { $0 > now } } + FlightFacts.changes(b, after: now) + FlightFacts.changes(l, after: now)).sorted()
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
  /// the app has sent its data at least once on this device
  public static var hasSynced: Bool { UserDefaults(suiteName: stayOddsAppGroup)?.string(forKey: stayOddsSnapshotKey) != nil }

  public static func loadIfSynced() -> StayOddsWidgetSnapshot? {
    guard
      let defaults = UserDefaults(suiteName: stayOddsAppGroup),
      let raw = defaults.string(forKey: stayOddsSnapshotKey),
      let data = raw.data(using: .utf8)
    else { return nil }
    // with what the Lock Screen card heard by push (iPhone), or what the watch asked for itself (WatchNews)
    return (try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: data)).map { applyLiveCard(applyFocus($0)) }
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

  /// "≈17:20 +1d" -> 1040
  static func clockMinutes(_ t: String) -> Int? {
    let c = t.drop(while: { !$0.isNumber }).prefix(5).split(separator: ":").compactMap { Int($0) }
    return c.count == 2 ? c[0] * 60 + c[1] : nil
  }
  /// a clock with its day ("23:50 +1d") so many minutes later: "00:10 +2d"
  static func shifted(_ t: String, by min: Int) -> String {
    guard min != 0, let at = clockMinutes(t) else { return t }
    let head = t.prefix(while: { !$0.isNumber }), tail = t.drop(while: { !$0.isNumber }).dropFirst(5).trimmingCharacters(in: .whitespaces)
    let had = tail.hasSuffix("d") ? Int(tail.dropLast()) ?? 0 : 0, v = ((at + min) % 1440 + 1440) % 1440
    let day = had + Int((Double(at + min) / 1440).rounded(.down))
    return "\(head)\(String(format: "%02d:%02d", v / 60, v % 60))\(day == 0 ? "" : day > 0 ? " +\(day)d" : " \(day)d")"
  }

  /// N171 (Oliver 18 Dec, BA612 on messaging Wi-Fi: the phone's widgets kept the timetable). The Lock Screen card keeps
  /// getting the flight's new times through Apple's push service even when the phone has no internet; it saves the
  /// last state it drew (LiveCardStore in StayOddsLiveActivity.swift). The widgets take the new take-off, landing and
  /// delay from it for the same flight when it's newer than the app's own snapshot.
  ///
  /// The saved news ("stayodds_live_card_state", on the watch also "stayodds_live_cards_before" for flights asked about earlier), laid
  /// over the plan. All times in ms since 1970. Times, gate and belt only when they were heard after the plan's own (`heardAt`, else
  /// when the plan was written). The facts of the flight (plane, downAt, leftAt, landedAt, diverted) carry their own time, so they always count.
  public static func applyLiveCard(_ snap: StayOddsWidgetSnapshot) -> StayOddsWidgetSnapshot {
    guard let store = UserDefaults(suiteName: stayOddsAppGroup) else { return snap }
    let before = store.array(forKey: "stayodds_live_cards_before") as? [[String: Any]] ?? []
    let all = before + [store.dictionary(forKey: "stayodds_live_card_state")].compactMap { $0 } + (store.array(forKey: mineKey) as? [[String: Any]] ?? [])
    return inOrder(all).reduce(snap) { lay($1, over: $0) }
  }
  /// oldest first, so the newest word on a time is the one that stands, the airline's or your own
  static func inOrder(_ all: [[String: Any]]) -> [[String: Any]] {
    all.enumerated().sorted { a, b in (a.element["savedAt"] as? Double ?? 0, a.offset) < (b.element["savedAt"] as? Double ?? 0, b.offset) }.map(\.element)
  }

  // ---- your own times, set on the Watch with "Running late?" (only the Watch writes them)
  static let mineKey = "stayodds_watch_manual_cards"
  /// Your own word on a flight, as one more piece of news with its own time. `late`: minutes late in all; before it has left the whole
  /// flight moves, after that the landing. Nil `late` takes it back. `tells` is what the iPhone is asked to do: minutes after the timetable
  static func mine(_ late: Int?, _ leg: WidgetFlightSnapshot, _ board: WidgetFlightBoard?, had: [String: Any]?, news: [String: Any]?, at now: Date) -> (card: [String: Any]?, minutes: Int, departAt: Double)? {
    guard let dep = leg.departureEpochMs else { return nil }
    let t = now.timeIntervalSince1970 * 1000
    var o = had ?? ["id": leg.id, "flightCode": leg.flightCode, "fromCode": leg.fromCode ?? "", "toCode": leg.toCode ?? "", "mine": true,
                    "hadDepart": dep, "hadLate": leg.delayMinutes ?? 0]
    if had == nil { o["hadArrive"] = leg.arrivalEpochMs; o["hadClock"] = leg.departTime }
    o["savedAt"] = t
    guard let late else {
      let first = o["hadDepart"] as? Double ?? dep
      // the airline has spoken since: its times stand by themselves
      if let had, let news, news["yours"] as? Bool != true, news["savedAt"] as? Double ?? 0 > had["savedAt"] as? Double ?? 0 { return (nil, 0, news["departAt"] as? Double ?? first) }
      o["departAt"] = first; o["arriveAt"] = o["hadArrive"]; o["departNew"] = o["hadClock"]; o["delayMinutes"] = o["hadLate"]; o["minutes"] = 0
      return (o, 0, first)
    }
    let by = late - max(leg.delayMinutes ?? 0, board?.delayMinutes ?? 0), move = Double(by) * 60_000
    let whole = [.before, .boarding, .waiting].contains((board?.facts ?? leg.facts)?.stage(at: now) ?? .before)
    o["departAt"] = whole ? dep + move : dep
    o["departNew"] = whole ? leg.departTime.map { shifted($0, by: by) } : leg.departTime
    o["arriveAt"] = leg.arrivalEpochMs.map { $0 + move }; o["delayMinutes"] = late; o["minutes"] = late
    // in the air the iPhone counts from the timetable's landing, which may already have moved without the take-off
    var minutes = late
    if !whole, let was = clockMinutes(board?.arriveWas ?? ""), let is_ = clockMinutes(board?.arriveTime ?? "") { minutes = max(1, ((is_ - was) % 1440 + 2160) % 1440 - 720 + by) }
    else if !whole { minutes = max(1, by) }
    return (o, minutes, o["departAt"] as? Double ?? dep)
  }

  /// the news is about this flight: its route, its number when the news has one, and a take-off within 12 hours
  static func about(_ d: [String: Any], _ from: String?, _ to: String?, _ code: String, _ depart: Double?) -> Bool {
    let bare = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
    guard let from, let to, let depart, d["fromCode"] as? String == from, d["toCode"] as? String == to, let at = d["departAt"] as? Double else { return false }
    if let c = d["flightCode"] as? String, !c.isEmpty, bare(c) != bare(code) { return false }
    return abs(at - depart) < 12 * 3_600_000
  }
  private static func latest(_ a: Double?, _ b: Any?) -> Double? { [a, b as? Double].compactMap { $0 }.max() }

  static func lay(_ d: [String: Any], over snap: StayOddsWidgetSnapshot) -> StayOddsWidgetSnapshot {
    guard let savedAt = d["savedAt"] as? Double, let depAt = d["departAt"] as? Double else { return snap }
    let plane = PlaneHeard.read(d["plane"] as? String), mine = d["mine"] as? Bool == true
    // heard to have landed by somebody else than the times came from: the landing is then
    func landedNow(_ had: Double?, _ arrive: Double?) -> Double? {
      guard had == nil, let l = d["landedAt"] as? Double, let arrive, abs(l - arrive) >= 60_000 else { return nil }
      return l
    }
    func fix(_ legs: [WidgetFlightSnapshot]?) -> [WidgetFlightSnapshot]? {
      legs.map { $0.map { old in
        guard about(d, old.fromCode, old.toCode, old.flightCode, old.departureEpochMs) else { return old }
        var l = old
        if savedAt >= l.heardAt ?? (mine ? 0 : snap.updatedAt) {
          l.departureEpochMs = depAt
          if let a = d["arriveAt"] as? Double {
            // N359: a small move comes with no new clock: the face counted down to 17:08 and said "17:04" (KL 1013, 1 Jan 2027)
            if (d["arriveNew"] as? String ?? "").isEmpty, let was = old.arrivalEpochMs {
              let by = Int(((a - was) / 60_000).rounded())
              l.arriveLocal = old.arriveLocal.map { shifted($0, by: by) }
              l.arriveHome = old.arriveHome.map { shifted($0, by: by) }
            }
            l.arrivalEpochMs = a
          }
          // the clock goes with the moment, also when the news names none: BA 447's leaving time crept on by its 13 minutes at every second
          // look, 19:25 to 20:30, and the plane on the line jumped back each time (1 Jan 2027)
          if let dn = d["departNew"] as? String, !dn.isEmpty { l.departTime = dn }
          else if let was = old.departureEpochMs { l.departTime = old.departTime.map { shifted($0, by: Int(((depAt - was) / 60_000).rounded())) } }
          if let an = d["arriveNew"] as? String, !an.isEmpty, let cur = old.arriveLocal {
            let rest = cur.drop(while: { !$0.isNumber }).dropFirst(5)
            l.arriveLocal = an + rest
            // home's clock moves by the same minutes (27 Dec 2026: it kept the old landing time after a delay)
            if let home = old.arriveHome, let was = clockMinutes(cur), let new = clockMinutes(an) {
              l.arriveHome = shifted(home, by: ((new - was + 2160) % 1440 + 1440) % 1440 - 720)
            }
          }
          if let dm = d["delayMinutes"] as? Int { l.delayMinutes = dm }
          if d["liveKnown"] as? Bool == true { l.liveKnown = true }
          if d["cancelled"] as? Bool == true { l.cancelled = true }
        } else if let a = landedNow(old.landedAt, old.arrivalEpochMs), let was = old.arrivalEpochMs {
          let by = Int(((a - was) / 60_000).rounded())
          l.arriveLocal = old.arriveLocal.map { shifted($0, by: by) }; l.arriveHome = old.arriveHome.map { shifted($0, by: by) }
          l.arrivalEpochMs = a
        }
        if let plane, plane.at > (l.plane?.at ?? 0) { l.plane = plane }
        l.downAt = latest(l.downAt, d["downAt"]); l.leftAt = latest(l.leftAt, d["leftAt"]); l.landedAt = latest(l.landedAt, d["landedAt"])
        if d["diverted"] as? Bool == true { l.diverted = true; l.divertedTo = d["divertedTo"] as? String ?? l.divertedTo }
        return l
      } }
    }
    // N175: the Flight Board widget takes the same delay, new times, gate, terminals and belt as the Next Leg widget
    func board(_ old: WidgetFlightBoard?) -> WidgetFlightBoard? {
      guard let old, old.isFlight, about(d, old.fromCode, old.toCode, old.flightCode, old.departEpochMs) else { return old }
      var b = old
      if savedAt >= b.heardAt ?? (mine ? 0 : snap.updatedAt) {
        if b.departEpochMs != depAt, b.departWas == nil { b.departWas = b.departTime }
        b.departEpochMs = depAt
        if let a = d["arriveAt"] as? Double {
          if b.arriveEpochMs != a, b.arriveWas == nil { b.arriveWas = b.arriveTime }
          if (d["arriveNew"] as? String ?? "").isEmpty { b.arriveTime = b.arriveTime.map { shifted($0, by: Int(((a - b.arriveEpochMs) / 60_000).rounded())) } }
          b.arriveEpochMs = a
        }
        if let dn = d["departNew"] as? String, !dn.isEmpty { b.departTime = dn }
        else { b.departTime = b.departTime.map { shifted($0, by: Int(((depAt - old.departEpochMs) / 60_000).rounded())) } }
        if let an = d["arriveNew"] as? String, !an.isEmpty { b.arriveTime = an }
        if let dm = d["delayMinutes"] as? Int { b.delayMinutes = dm }
        if d["liveKnown"] as? Bool == true { b.liveKnown = true }
        if let g = d["gate"] as? String, !g.isEmpty {
          if let was = b.gate, !was.isEmpty, was != g { b.gateWas = was }
          b.gate = g
        }
        if let t = d["terminal"] as? String { b.terminal = t }
        if let t = d["arriveTerminal"] as? String { b.arriveTerminal = t }
        if let bg = d["baggage"] as? String { b.baggage = bg }
        if d["cancelled"] as? Bool == true { b.cancelled = true }
      } else {
        if let a = landedNow(old.landedAt, old.arriveUnknown == true ? nil : old.arriveEpochMs) {
          b.arriveTime = b.arriveTime.map { shifted($0, by: Int(((a - b.arriveEpochMs) / 60_000).rounded())) }
          b.arriveEpochMs = a
        }
        // what the plan does not have at all is never older news
        if (b.baggage ?? "").isEmpty, let bg = d["baggage"] as? String { b.baggage = bg }
      }
      if let plane, plane.at > (b.plane?.at ?? 0) { b.plane = plane }
      b.downAt = latest(b.downAt, d["downAt"]); b.leftAt = latest(b.leftAt, d["leftAt"]); b.landedAt = latest(b.landedAt, d["landedAt"])
      if d["diverted"] as? Bool == true { b.diverted = true; b.divertedTo = d["divertedTo"] as? String ?? b.divertedTo }
      return b
    }
    var out = snap
    out.legs = fix(snap.legs)
    out.flights = fix(snap.flights)
    out.flightBoard = board(snap.flightBoard)
    if let m = snap.flightBoardByTrip { out.flightBoardByTrip = m.mapValues { board($0) } }
    if let m = snap.legsByTrip { out.legsByTrip = m.mapValues { fix($0) ?? $0 } }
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
        let was = snap.compare
        snap.compare = WidgetCompareSnapshot(a: ha, b: hb)
        // the app works out the airport for the last pair compared; keep it when that is the pair chosen here
        if let was, Set([was.a.id, was.b.id]) == Set([ha.id, hb.id]) { snap.compare?.closest = was.closest }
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
  private static var pale: [String: Bool] = [:]
  /// a white or pale logo (The Ungasan) can't be read on a white plate: it stands on a dark chip, as in the app
  public static func isPaleLogo(_ key: String?, _ img: UIImage) -> Bool {
    guard let key else { return false }
    if let hit = pale[key] { return hit }
    let w = 48, h = 24
    var px = [UInt8](repeating: 0, count: w * h * 4)
    guard let cg = img.cgImage, let c = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
    c.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
    var ink = 0, light = 0.0
    for i in stride(from: 0, to: px.count, by: 4) where px[i + 3] >= 110 {
      ink += 1
      light += (0.299 * Double(px[i]) + 0.587 * Double(px[i + 1]) + 0.114 * Double(px[i + 2])) / Double(px[i + 3])
    }
    // a badge that fills its whole picture brings its own background
    let r = ink > 0 && ink < w * h * 9 / 10 && light / Double(ink) > 0.63
    pale[key] = r
    return r
  }

  // N380: for the little pictures in lists. Each opened the whole 1,200 px photo for a box of 34 points, and all our widgets share
  // about 30 MB (Oliver, 2 Jan 2027: blank widgets). A photo that fills a widget stays as it is: iOS hands the file on unopened,
  // and shrinking it first was measured to use more memory, not less.
  /// the photo big enough to fill a box of this many pixels, and no bigger
  public static func picture(imageKey: String?, regionKey: String?, fallback: String? = nil, filling box: CGSize) -> UIImage? {
    var files: [URL] = []
    if let k = imageKey, !k.isEmpty, let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) {
      files.append(base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(k).jpg"))
    }
    if let r = regionKey, !r.isEmpty {
      let k = r.replacingOccurrences(of: "-", with: "_")
      files += ["region_\(k)", "widget_\(k)"].compactMap { Bundle.main.url(forResource: $0, withExtension: "jpg") }
    }
    if let f = fallback, let u = Bundle.main.url(forResource: f, withExtension: "jpg") { files.append(u) }
    for file in files {
      if let img = open(file, filling: box) { return img }
    }
    return nil
  }
  private static func open(_ file: URL, filling box: CGSize) -> UIImage? {
    guard let src = CGImageSourceCreateWithURL(file as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
          let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
          let w = (p[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue, let h = (p[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue, w > 0, h > 0 else { return nil }
    let k = min(1, max(Double(box.width) / min(w, h), Double(box.height) / min(w, h), 0.01))
    let fit = min(k, max(Double(box.width) / w, Double(box.height) / h)), turned = ((p[kCGImagePropertyOrientation] as? NSNumber)?.intValue ?? 1) > 4
    let o: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
                              kCGImageSourceShouldCacheImmediately: true, kCGImageSourceThumbnailMaxPixelSize: Int((max(w, h) * (turned ? k : fit)).rounded(.up))]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, o as CFDictionary) else { return nil }
    return UIImage(cgImage: cg)
  }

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

// MARK: - Text that is never cut

/// Words that always fit whole (Oliver 24 Dec 2026: "I don't want anything cut off or missing, or anything with ... in it").
/// SwiftUI's own lineLimit ends a long line in "…". This tries the words on one line, then broken between words over the
/// lines allowed, then a little smaller, and only then with fewer words at the end; it picks the first that fits the width.
enum FitWords {
  /// `text` over `n` lines, broken between words so the longest line is as short as it can be; nil when it has too few words
  static func broken(_ text: String, _ n: Int) -> String? {
    if n <= 1 { return text }
    // a dot between two facts is the place to break, and never starts a line: "Jimbaran Bay" over "10 to 13 Jul"
    if n == 2 { let f = text.components(separatedBy: " · "); if f.count == 2 { return f[0] + "\n" + f[1] } }
    let w = text.split(separator: " ").map(String.init)
    guard w.count >= n else { return nil }
    if n == 2 {
      let cuts = (1..<w.count).map { i in (w[..<i].joined(separator: " "), w[i...].joined(separator: " ")) }
      // even lines, leaning to the longer one first so a brand stays together: "Mandarin Oriental / Pudong"
      let cost = { (c: (String, String)) in Double(max(c.0.count, c.1.count)) + (c.0.count < c.1.count ? 2.5 : 0) }
      return cuts.min { cost($0) < cost($1) }.map { $0.0 + "\n" + $0.1 }
    }
    var best: String? = nil, size = Int.max
    for i in 1...(w.count - n + 1) {
      let head = w[..<i].joined(separator: " ")
      guard let rest = broken(w[i...].joined(separator: " "), n - 1) else { continue }
      let longest = ([head] + rest.components(separatedBy: "\n")).map(\.count).max() ?? 0
      if longest < size { size = longest; best = head + "\n" + rest }
    }
    return best
  }

  private static let joiners: Set<String> = ["and", "&", "at", "in", "of", "the", "to", "by", "or", "for", "with", "de", "la", "le", "a", "·", "-", "–", "+", "is", "from", "on", "vs", "los", "las", "san", "santa", "saint", "st.", "koh", "phu", "ras", "abu", "hong", "kuala", "buenos", "cape", "port", "golden", "punta", "costa", "new", "el", "icon", "del", "des", "du", "di", "da", "der", "von", "y", "e"]

  /// a kind of place says nothing alone: never "Château 91%"
  private static let kinds: Set<String> = ["the", "château", "chateau", "hotel", "hôtel", "villa", "villas", "casa", "palazzo", "castello", "schloss", "resort", "grand", "park", "royal", "new", "san", "saint", "st.", "santa", "le", "la", "el", "our", "my", "lands"]

  /// the same words with fewer and fewer at the end, never ending on "and", a comma or a bare number ("Flight in 196")
  static func shorter(_ text: String) -> [String] {
    var w = text.split(separator: " ").map(String.init), out: [String] = []
    let loose = { (x: String) in joiners.contains(x.lowercased()) || Double(x.replacingOccurrences(of: ",", with: "")) != nil }
    while w.count > 1 {
      w.removeLast()
      while w.count > 1, let l = w.last, loose(l) { w.removeLast() }
      let t = w.joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: " ,·-–&"))
      if w.contains(where: { !loose($0) }), t.count >= 3, !(w.count == 1 && kinds.contains(t.lowercased())) { out.append(t) }
    }
    // nothing shorter is left of "Château Lafaurie-Peyraguey" by its words: "Lafaurie-Peyraguey", then "Lafaurie"
    if out.isEmpty, let sp = text.firstIndex(of: " "), kinds.contains(text[..<sp].lowercased()) {
      let rest = String(text[text.index(after: sp)...])
      if rest.count > 4 { out.append(rest); if !rest.contains(" "), let h = rest.firstIndex(of: "-"), rest[..<h].count > 4 { out.append(String(rest[..<h])) } else { out += shorter(rest) } }
    }
    return out
  }

  /// The same thing said shorter, for the small widgets and the watch faces (Oliver 24 Dec: "smartly make rules up, make
  /// names shorter on small widgets and complications"): the chain in one word and the area, "Mandarin Pudong",
  /// "InterCon Phu Quoc", "Iberostar Fuerteventura"; and the usual block labels.
  private static let brief: [(String, String)] = [
    ("Mandarin Oriental", "Mandarin"), ("InterContinental", "InterCon"), ("Waldorf Astoria", "Waldorf"), ("Iberostar Selection", "Iberostar"),
    ("The Ritz-Carlton", "Ritz-Carlton"), ("The St. Regis", "St. Regis"), ("The Luxury Collection", "Luxury Collection"), ("Steigenberger Icon", "Steigenberger"),
    ("Sofitel Legend", "Sofitel"), ("Radisson Collection", "Radisson"), ("Radisson Blu", "Radisson"), ("DoubleTree by Hilton", "DoubleTree"),
    ("Hyatt Regency", "Hyatt"), ("Hyatt Centric", "Hyatt"), ("JW Marriott", "JW"), ("Renaissance", "Renaissance"), ("Six Senses", "Six Senses"),
    ("Closest to the airport", "Nearest airport"), ("Shorter flight from home", "Shorter flight"), ("Shortest flight from home", "Shortest flight"),
    ("StayOdds winner", "Winner"), ("Trip starts", "Starts"), ("Next flight", "Flight"), ("Next check-in", "Check-in"),
    ("Thunderstorms", "Storms"), ("Partly cloudy", "Cloudy"),
  ]
  private static let plainWords: Set<String> = ["resort", "hotel", "hôtel", "resorts", "hotels", "clifftop", "beach", "spa", "residences", "suites", "villas", "lodge", "boutique"]
  static func briefer(_ text: String) -> String? {
    var t = text
    for (long, short) in brief {
      if let at = t.range(of: long, options: .caseInsensitive) {
        t.replaceSubrange(at, with: t[at] == t[at].uppercased() && t[at] != t[at].lowercased() ? short.uppercased() : short)
      }
    }
    // "Vana Belle, a Luxury Collection Resort" is "Vana Belle", never "Vana Belle, a Luxury"
    if let a = t.range(of: ", a ", options: .caseInsensitive), t.distance(from: t.startIndex, to: a.lowerBound) > 3 { t = String(t[..<a.lowerBound]) }
    var w = t.split(separator: " ").map(String.init)
    if w.count > 2, w[0] == "The" { w.removeFirst() }
    while w.count > 2, let l = w.last, plainWords.contains(l.lowercased()) || l == "&" {
      w.removeLast()
      if l.lowercased() == "beach", w.count > 2, w.last?.lowercased() == "long" { w.removeLast() } // "Phu Quoc Long Beach"
    }
    t = w.joined(separator: " ")
    return t == text || t.isEmpty ? nil : t
  }

  /// The curved label round a corner or bezel takes plain words only, so the name is cut to a length that always fits:
  /// the whole name, the short one, or fewer words.
  static func within(_ text: String, _ n: Int) -> String {
    if text.count <= n { return text }
    let b = briefer(text) ?? text
    if b.count <= n { return b }
    // "Château Lafaurie-Peyraguey" → "Lafaurie-Peyraguey" before a kind of place on its own
    if let sp = b.firstIndex(of: " "), kinds.contains(b[..<sp].lowercased()) {
      let rest = String(b[b.index(after: sp)...])
      if rest.count <= n { return rest }
    }
    let all = shorter(b)
    if let fits = all.first(where: { $0.count <= n }) { return fits }
    // "Hotel The Celestine" → "The Celestine"
    if let sp = b.firstIndex(of: " "), kinds.contains(b[..<sp].lowercased()) { return within(String(b[b.index(after: sp)...]), n) }
    return all.last ?? b
  }

  struct Option: Hashable { let text: String; let scale: CGFloat }
  static func options(_ text: String, tail: String, lines: Int, least: CGFloat) -> [Option] {
    var o: [Option] = []
    let mid = (1 + least) / 2, brief = briefer(text)
    func add(_ t: String, _ s: CGFloat) { for n in 1...max(1, lines) { if let b = broken(t, n) { o.append(Option(text: b + tail, scale: s)) } } }
    add(text, 1); add(text, mid)
    if let brief { add(brief, 1); add(brief, mid) }
    add(text, least)
    if let brief { add(brief, least) }
    // a touch smaller before a word goes: the area at the end says the most
    add(brief ?? text, least * 0.92)
    // a long double name breaks after its hyphen: "Château Lafaurie-" over "Peyraguey"
    if lines > 1, let h = (brief ?? text).lastIndex(of: "-") {
      let t = brief ?? text, a = t[...h], b = t[t.index(after: h)...]
      if a.count > 4, b.count > 3 { for s in [1, least, least * 0.92] { o.append(Option(text: a + "\n" + b + tail, scale: s)) } }
    }
    if lines > 1, let t = brief ?? Optional(text), let sp = t.firstIndex(of: " "), kinds.contains(t[..<sp].lowercased()), let h = t.lastIndex(of: "-"), h > sp {
      o.append(Option(text: t[t.index(after: sp)...h] + "\n" + t[t.index(after: h)...] + tail, scale: least))
    }
    for t in shorter(brief ?? text) { if let b = broken(t, min(lines, t.split(separator: " ").count)) { o.append(Option(text: b + tail, scale: least)) } }
    return o
  }
}

struct Fit: View {
  let text: String
  let size: CGFloat
  var weight: Font.Weight = .bold
  var design: Font.Design = .default
  var lines: Int = 1
  /// the smallest it may get, as a share of `size` (never under about 9.5 points)
  var least: CGFloat = 0.8
  /// kept whole after the words, however short they get (" 92%")
  var tail: String = ""
  var align: TextAlignment = .leading
  init(_ text: String, _ size: CGFloat, _ weight: Font.Weight = .bold, design: Font.Design = .default, lines: Int = 1, least: CGFloat = 0.8, tail: String = "", align: TextAlignment = .leading) {
    self.text = text; self.size = size; self.weight = weight; self.design = design; self.lines = lines
    self.least = min(1, max(least, 9.5 / size)); self.tail = tail; self.align = align
  }
  var body: some View {
    let o = FitWords.options(text, tail: tail, lines: lines, least: least)
    ViewThatFits(in: .horizontal) {
      ForEach(Array(o.enumerated()), id: \.offset) { _, c in
        Text(c.text).font(.system(size: size * c.scale, weight: weight, design: design)).multilineTextAlignment(align).lineLimit(nil).fixedSize()
      }
      // one long word: only as much smaller as it needs ("Steigenberger" on the smallest iPhone)
      if let word = o.last(where: { !$0.text.contains("\n") })?.text {
        ForEach([0.92, 0.84, 0.76, 0.68], id: \.self) { k in
          Text(word).font(.system(size: size * least * k, weight: weight, design: design)).fixedSize()
        }
      }
      let last = lines > 1 ? FitWords.broken(FitWords.briefer(text) ?? text, 2).map { $0 + tail } : nil
      Text(last ?? o.filter { !$0.text.contains("\n") }.last?.text ?? text + tail).font(.system(size: size * least, weight: weight, design: design)).multilineTextAlignment(align).lineLimit(last == nil ? 1 : 2).minimumScaleFactor(0.4)
    }
    .accessibilityElement(children: .ignore).accessibilityLabel(Text(text + tail))
  }
}

/// "Lands 15:00 +1d San Miguel de Allende · 09:00 +1d UK": whole, or without the time at home, or without the place
struct LandingFit: View {
  let line: String, size: CGFloat, weight: Font.Weight
  init(_ line: String, _ size: CGFloat, _ weight: Font.Weight) { self.line = line; self.size = size; self.weight = weight }
  var body: some View {
    let here = line.components(separatedBy: " · ").first ?? line
    let time = here.range(of: #"^\D*\d{1,2}[:.]\d{2}( ?[AaPp][Mm])?( [+-]\d+d)?"#, options: .regularExpression).map { String(here[$0]) } ?? here
    ViewThatFits(in: .horizontal) {
      ForEach(Array([(line, 1.0), (line, 0.9), (here, 1), (here, 0.9), (time, 1)].enumerated()), id: \.offset) { _, o in
        Text(o.0).font(.system(size: size * o.1, weight: weight)).fixedSize()
      }
    }
    .accessibilityElement(children: .ignore).accessibilityLabel(Text(line))
  }
}

/// The line above the Lock Screen clock is one short run of text: the words as they are, else with fewer at the end.
struct FitInline: View {
  let head: String, text: String, tail: String, symbol: String?
  /// said when no name fits: "Top pick 91%"
  var plain: String = ""
  init(_ text: String, head: String = "", tail: String = "", symbol: String? = nil, plain: String = "") { self.text = text; self.head = head; self.tail = tail; self.symbol = symbol; self.plain = plain }
  var body: some View {
    let extra = (head + plain + tail).trimmingCharacters(in: CharacterSet(charactersIn: " ·"))
    // one flat list that is never empty (ViewThatFits stops the widget when its last group has nothing in it)
    let names = [text, FitWords.briefer(text)].compactMap { $0 } + FitWords.shorter(FitWords.briefer(text) ?? text).filter { $0.count >= 5 }
    let all = names.map { head + $0 + tail } + (extra.isEmpty ? [] : [extra])
    ViewThatFits(in: .horizontal) {
      ForEach(Array(all.enumerated()), id: \.offset) { _, t in
        if let symbol { Label(t, systemImage: symbol) } else { Text(t) }
      }
    }
  }
}

/// iOS draws a widget's first picture (in the list of widgets, and just after it is added) with grey bars for every word and
/// photo. Ours is the person's own data by then, so it is shown (Oliver, 28 Dec 2026: "the previews aren't necessarily
/// right, or they're missing"). Before the first sync, and whenever the device hides private things, the bars stay.
struct RealInPlaceholder: ViewModifier {
  @Environment(\.redactionReasons) private var why
  func body(content: Content) -> some View {
    if why.contains(.placeholder), !why.contains(.privacy), SnapshotStore.hasSynced { content.unredacted() } else { content }
  }
}
extension View {
  func realInPlaceholder() -> some View { modifier(RealInPlaceholder()) }
}

/// lib/countdown.ts farOff: days up to two calendar months, then whole months, then years (Oliver, 27 Dec 2026: "don't show
/// 194 days. Show it as 2 months or 3 months or 1 year"). Never rounded up.
func farOff(_ days: Int, from now: Date = Date()) -> (n: Int, unit: String) {
  let cal = Calendar(identifier: .gregorian)
  let to = cal.date(byAdding: .day, value: days, to: now) ?? now
  let a = cal.dateComponents([.year, .month, .day], from: now), b = cal.dateComponents([.year, .month, .day], from: to)
  let months = (b.year! - a.year!) * 12 + b.month! - a.month! - (b.day! < a.day! ? 1 : 0)
  if months < 2 { return (days, days == 1 ? "day" : "days") }
  if months == 12 { return (1, "year") }
  return months < 24 ? (months, "months") : (months / 12, "years")
}
/// "45 days", "6 months", "1 year"
func farWords(_ days: Int, from now: Date = Date()) -> String { let f = farOff(days, from: now); return "\(f.n) \(f.unit)" }
/// "45d", "6mo", "1y"
func farShort(_ days: Int, from now: Date = Date()) -> String {
  let f = farOff(days, from: now)
  return "\(f.n)\(f.unit.hasPrefix("day") ? "d" : f.unit == "months" ? "mo" : "y")"
}

#if os(watchOS)
/// N340 (Oliver, 31 Dec 2026: "do them all"): the watch face asks for a flight's news by itself. It used to hear of a new gate
/// or a delay only when the iPhone's app sent it, so an old gate could stay on the face for a while. From 8 hours before
/// take-off to half an hour after landing it reads the answer our server already has (free=1: never a paid look-up), every 15
/// minutes near the flight, and every StayOdds piece on the face shares that one answer.
actor WatchNews {
  static let shared = WatchNews()
  private static let url = "https://yfupehkygkkccybefuam.supabase.co/functions/v1/flight-status"
  /// the app's public key, the same one as in lib/brand.ts
  private static let key = "sb_publishable_uOxstpHWaiYEhRUnmKY4hg_o_30iq0U"
  private var running: Task<Void, Never>?

  /// when to look again; nil while no flight is near
  static func next(_ s: StayOddsWidgetSnapshot?, _ now: Date = Date()) -> Date? {
    guard let b = s?.board(at: now), b.isFlight, b.demo != true, b.departDate.timeIntervalSince(now) < 8 * 3600 else { return nil }
    switch b.moment(at: now) {
    case .over, .cancelled: return nil
    // the belt is often given half an hour after landing; once it is known there is nothing left to ask
    case .landed where !(b.baggage ?? "").isEmpty: return nil
    default: break
    }
    let then = now.addingTimeInterval(b.departDate.timeIntervalSince(now) < 3 * 3600 ? 15 * 60 : 30 * 60), left = b.departDate.addingTimeInterval(justLeft)
    return left > now && left < then ? left : then
  }
  /// one look just after the leaving time: has it gone, or is it still waiting?
  private static let justLeft: TimeInterval = 2 * 60

  /// the newest snapshot, with the server's news on it
  func snapshot() async -> StayOddsWidgetSnapshot? {
    let s = SnapshotStore.loadIfSynced()
    guard Self.next(s) != nil, let b = s?.board(at: Date()) else { return s }
    if let running { await running.value } else {
      let t = Task { await Self.ask(b) }
      running = t
      await t.value
      running = nil
    }
    return SnapshotStore.loadIfSynced()
  }

  private static func clock(_ v: String?) -> Int? {
    guard let v, let r = v.range(of: #"\d{1,2}:\d{2}"#, options: .regularExpression) else { return nil }
    let c = v[r].split(separator: ":").compactMap { Int($0) }
    return c.count == 2 ? c[0] * 60 + c[1] : nil
  }
  private static func text(_ m: Int) -> String { let v = (m % 1440 + 1440) % 1440; return String(format: "%02d:%02d", v / 60, v % 60) }
  /// the short way round the clock from one time to another, in minutes
  private static func move(_ to: Int, _ from: Int) -> Int { ((to - from) % 1440 + 2160) % 1440 - 720 }

  private static func ask(_ b: WidgetFlightBoard) async {
    guard let store = UserDefaults(suiteName: stayOddsAppGroup) else { return }
    let code = b.flightCode.uppercased().filter { !$0.isWhitespace }, now = Date().timeIntervalSince1970
    // one question for all the pieces on the face
    let asked = store.double(forKey: "stayodds_watch_news_at"), left = b.departDate.addingTimeInterval(justLeft).timeIntervalSince1970
    if store.string(forKey: "stayodds_watch_news_for") == b.id, now - asked < 4 * 60, !(asked < left && now >= left) { return }
    // a landing nobody has told us is never worked out from a made-up one
    let arr = b.arriveUnknown == true ? nil : clock(b.arriveTime)
    guard let dep = clock(b.departTime), arr != nil || b.arriveUnknown == true, code.count >= 3 else { return }
    // the timetable's own take-off, and its date where the flight leaves
    let depSched = clock(b.departWas) ?? dep
    let sched = b.departEpochMs / 1000 - Double(move(dep, depSched) * 60)
    var utc = Calendar(identifier: .gregorian); utc.timeZone = TimeZone(identifier: "UTC") ?? .current
    let at = Date(timeIntervalSince1970: sched), hm = utc.dateComponents([.hour, .minute], from: at)
    let zone = move(depSched, (hm.hour ?? 0) * 60 + (hm.minute ?? 0))
    let day = utc.dateComponents([.year, .month, .day], from: at.addingTimeInterval(Double(zone * 60)))
    let iso = ISO8601DateFormatter()
    var c = URLComponents(string: url)
    c?.queryItems = [
      URLQueryItem(name: "free", value: "1"), URLQueryItem(name: "flight", value: code),
      URLQueryItem(name: "date", value: String(format: "%04d-%02d-%02d", day.year ?? 0, day.month ?? 0, day.day ?? 0)),
      URLQueryItem(name: "departUtc", value: iso.string(from: at)),
      URLQueryItem(name: "arriveUtc", value: iso.string(from: b.arriveDate)),
      URLQueryItem(name: "from", value: b.fromCode), URLQueryItem(name: "to", value: b.toCode),
    ]
    // N363: where the plane is, asked for at the same time. It only came by way of the iPhone's app: the watch said "Over the North Sea
    // at 16:25" with the plane on the runway at Heathrow (Oliver's watch, 1 Jan 2027)
    async let heardPlane = plane(b, code)
    guard let u = c?.url else { return }
    var r = URLRequest(url: u, timeoutInterval: 10)
    r.setValue(key, forHTTPHeaderField: "apikey")
    r.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    guard let (data, res) = try? await URLSession.shared.data(for: r), (res as? HTTPURLResponse)?.statusCode == 200,
          let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { keep(await heardPlane, b, store); return }
    let sky = await heardPlane
    store.set(now, forKey: "stayodds_watch_news_at")
    store.set(b.id, forKey: "stayodds_watch_news_for")
    guard j["status"] as? String == "live", let d = j["depart"] as? [String: Any], let a = j["arrive"] as? [String: Any] else { keep(sky, b, store); return }
    // another part of the same flight number is not this flight
    if let f = d["iata"] as? String, f.count == 3, f != b.fromCode { return }
    // sent to another airport: the flight is still this one
    let status = j["flightStatus"] as? String, goes = a["iata"] as? String
    if status != "diverted", let goes, goes.count == 3, goes != b.toCode { keep(sky, b, store); return }
    func str(_ o: [String: Any], _ k: String) -> String? { (o[k] as? String).flatMap { $0.isEmpty ? nil : $0 } }
    func hour(_ o: [String: Any], _ k: String) -> Int? { str(o, k).flatMap { $0.count >= 16 ? clock(String($0.dropFirst(11).prefix(5))) : nil } }
    // when the server heard it: something newer from the iPhone wins. An airport's own board is read as we ask, with no time on it
    let parse = ISO8601DateFormatter(); parse.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let air = j["air"] as? [String: Any]
    let heard = [str(j, "fetchedAt").flatMap { parse.date(from: $0) ?? iso.date(from: $0) }.map { $0.timeIntervalSince1970 * 1000 }, air?["asked"] as? Double, air?["gateAt"] as? Double].compactMap { $0 }.max()
    let boards = (j["airports"] as? [Any])?.isEmpty == false
    guard let heard = boards ? now * 1000 : heard else { keep(sky, b, store); return }
    var o = fresh(b); o["savedAt"] = heard; o["liveKnown"] = true
    if status == "cancelled" {
      o["cancelled"] = true
    } else {
      // the same rules as applyLiveTimes in lib/flightStatus.ts, so the wrist and the phone say the same time
      let real = hour(d, "actual"), plan = hour(d, "scheduled"), said = (d["delay"] as? NSNumber)?.intValue
      let late: Int = { if let real, let plan { let m = move(real, plan); return m >= 5 ? m : 0 }; return (said ?? 0) >= 5 ? said ?? 0 : 0 }()
      let depTo = real ?? (late > 0 ? hour(d, "estimated") ?? plan.map { $0 + late } : plan.flatMap { abs(move($0, depSched)) <= 180 ? $0 : nil })
      // a delay you typed in yourself stays until somebody has really seen the plane leave
      let yours = late == 0 && real == nil && (b.delayMinutes ?? 0) > 0
      if let depTo, !yours { let m = move(depTo, dep); o["departAt"] = b.departEpochMs + Double(m) * 60_000; o["departNew"] = text(depTo) }
      o["delayMinutes"] = yours ? b.delayMinutes ?? 0 : late
      let own = (store.array(forKey: SnapshotStore.mineKey) as? [[String: Any]] ?? []).contains { $0["minutes"] as? Int ?? 0 > 0 && SnapshotStore.about($0, b.fromCode, b.toCode, b.flightCode, b.departEpochMs) }
      if yours { o["yours"] = true }
      // at another airport its landing time is another clock: the planned one stays
      if let arr, status != "diverted" {
        let arrPlan = hour(a, "scheduled") ?? clock(b.arriveWas) ?? arr, est = hour(a, "estimated"), arrSaid = (a["delay"] as? NSNumber)?.intValue
        let quiet = arrSaid == nil && (est == nil || est == hour(a, "scheduled"))
        let arrLate = (arrSaid ?? 0) >= 5 ? arrSaid ?? 0 : quiet && late >= 15 ? late : 0
        var arrTo: Int? = arrLate > 0 || (est != nil && est != arrPlan) ? est ?? arrPlan + arrLate : hour(a, "scheduled").flatMap { abs(move($0, arrPlan)) <= 180 ? $0 : nil }
        if status != "landed", a["by"] as? String != "plane", late >= 15 {
          let least = max(0, late - 20)
          if least > (arrTo.map { move($0, arrPlan) } ?? 0) { arrTo = arrPlan + least }
        }
        // no word on the landing in this answer: one set by you (here, or on the iPhone from the seat screen) stays as it is
        if quiet, !yours, own || (b.arriveWas != nil && late == b.delayMinutes ?? 0) { o["arriveAt"] = b.arriveEpochMs; o["arriveNew"] = text(arr); if own { o["yours"] = true } }
        else if let arrTo, !yours { let m = move(arrTo, arr); o["arriveAt"] = b.arriveEpochMs + Double(m) * 60_000; o["arriveNew"] = text(arrTo) }
      }
      // what was really heard of it, each with its time (N367)
      let goneAt = { (k: String) in hour(d, k).map { b.departEpochMs + Double(move($0, dep)) * 60_000 } }
      switch status {
      // N361: nobody has seen it leave. Said before its time too, so a face made ahead waits from the first minute
      case "scheduled": if str(d, "runway") == nil { o["downAt"] = heard }
      case "active", "landed", "diverted":
        // leaving the gate is not taking off: BA 447 was still on the ground while the app said "Lands in 59 min" (1 Jan 2027)
        o["leftAt"] = goneAt("runway") ?? (goneAt("actual") ?? o["departAt"] as? Double ?? b.departEpochMs) + FlightFacts.upAfterGate * 1000
        if goneAt("runway") != nil { o["tookOff"] = true }
      default: break
      }
      if status == "landed" { o["landedAt"] = min(heard, o["arriveAt"] as? Double ?? (arr == nil ? heard : b.arriveEpochMs)) }
      if status == "diverted" {
        o["diverted"] = true
        if let goes, goes.count == 3, goes != b.toCode { o["divertedTo"] = goes }
      }
    }
    if let g = str(d, "gate") { o["gate"] = g }
    if let t = str(d, "terminal") { o["terminal"] = t }
    if let t = str(a, "terminal") { o["arriveTerminal"] = t }
    if let v = str(a, "baggage") { o["baggage"] = v }
    // heard on the ground where it lands: it is down, whatever the estimate says
    if let down = sky?.landed, o["cancelled"] == nil, let arr { o["arriveAt"] = down; o["arriveNew"] = text(arr + Int(((down - b.arriveEpochMs) / 60_000).rounded())) }
    save(o, sky, b, store)
  }

  private static func fresh(_ b: WidgetFlightBoard) -> [String: Any] {
    ["flightCode": b.flightCode, "fromCode": b.fromCode, "toCode": b.toCode, "departAt": b.departEpochMs]
  }
  /// The news of one flight, on top of what was heard of it before: a fact already heard (its place, that it left, that it landed) is never
  /// lost to an answer without it. The flight before it keeps its own news, so a connection does not wipe out a landing
  private static func save(_ new: [String: Any], _ sky: Sky?, _ b: WidgetFlightBoard, _ store: UserDefaults) {
    let last = store.dictionary(forKey: "stayodds_live_card_state"), before = store.array(forKey: "stayodds_live_cards_before") as? [[String: Any]] ?? []
    let ours = { (d: [String: Any]) in SnapshotStore.about(d, b.fromCode, b.toCode, b.flightCode, b.departEpochMs) }
    let had = last.flatMap { ours($0) ? $0 : nil } ?? before.last(where: ours)
    // an older answer never takes the place of a newer one
    var o = new
    if let had, had["savedAt"] as? Double ?? 0 > new["savedAt"] as? Double ?? 0 {
      o = had
      for k in ["downAt", "leftAt", "landedAt"] { if let v = new[k] as? Double { o[k] = max(v, had[k] as? Double ?? 0) } }
    }
    if let had { for k in ["plane", "downAt", "leftAt", "landedAt", "tookOff"] where o[k] == nil { o[k] = had[k] } }
    if let p = sky?.plane, (PlaneHeard.read(p)?.at ?? 0) >= (PlaneHeard.read(o["plane"] as? String)?.at ?? 0) { o["plane"] = p }
    if let l = sky?.landed { o["landedAt"] = l }
    // heard by a receiver, and not in the air: still at the airport it leaves from. Not for ever, as the last thing heard may be old
    let now = Date().timeIntervalSince1970 * 1000
    if sky?.ground == true, o["tookOff"] == nil, now < b.departEpochMs + 60 * 60_000, PlaneHeard.read(o["plane"] as? String).map({ $0.at < b.departEpochMs - 15 * 60_000 }) ?? true, now < b.arriveEpochMs { o["downAt"] = now }
    if let last, !ours(last) {
      let day = now - 24 * 3_600_000
      store.set(Array((before.filter { !ours($0) } + [last]).filter { ($0["departAt"] as? Double ?? 0) > day }.suffix(3)), forKey: "stayodds_live_cards_before")
    }
    store.set(o, forKey: "stayodds_live_card_state")
  }
  /// what was heard, without the time of asking: the face is drawn again only when this changes
  static func heardNow() -> NSDictionary {
    var d = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: "stayodds_live_card_state") ?? [:]
    d["savedAt"] = nil
    return d as NSDictionary
  }

  private struct Sky { var plane: String?; var landed: Double?; /** heard, and neither up nor at the airport it goes to */ var ground = false }
  /// our own server's free answer (plane-position): the place in words, height and speed. Only while the flight is up, and only when the
  /// iPhone has said where the two airports are
  private static func plane(_ b: WidgetFlightBoard, _ code: String) async -> Sky? {
    let now = Date()
    guard let a = b.fromAt, let z = b.toAt, a.count == 2, z.count == 2, now > b.departDate, now < b.arriveDate.addingTimeInterval(3600), b.landedAt == nil else { return nil }
    var c = URLComponents(string: url.replacingOccurrences(of: "flight-status", with: "plane-position"))
    c?.queryItems = [("brief", "1"), ("flight", code), ("ax", "\(a[0])"), ("ay", "\(a[1])"), ("bx", "\(z[0])"), ("by", "\(z[1])"),
                     ("dep", "\(Int(b.departEpochMs))"), ("arr", "\(Int(b.arriveEpochMs))")].map { URLQueryItem(name: $0.0, value: $0.1) }
    guard let u = c?.url else { return nil }
    var r = URLRequest(url: u, timeoutInterval: 10)
    r.setValue(key, forHTTPHeaderField: "apikey")
    guard let (data, res) = try? await URLSession.shared.data(for: r), (res as? HTTPURLResponse)?.statusCode == 200,
          let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
    let p = (j["plane"] as? [String: Any]).flatMap { try? JSONSerialization.data(withJSONObject: $0) }.flatMap { String(data: $0, encoding: .utf8) }
    let landed = j["landed"] as? Double
    return Sky(plane: p, landed: landed, ground: j["status"] as? String == "live" && p == nil && landed == nil)
  }
  /// what the receivers heard, when there is no news of its times: those, and when they were heard, stay as they are
  private static func keep(_ sky: Sky?, _ b: WidgetFlightBoard, _ store: UserDefaults) {
    guard let sky, sky.plane != nil || sky.landed != nil || sky.ground else { return }
    var o = fresh(b); o["savedAt"] = 0.0
    save(o, sky, b, store)
  }
}
#endif
