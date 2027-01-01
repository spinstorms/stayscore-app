#if canImport(ActivityKit)
import ActivityKit
import SwiftUI

import UIKit
import WidgetKit

// MARK: - Apple's image rule for Live Activities (ActivityKit docs): every image must be no bigger, in pixels, than
// the presentation it's drawn in, or the system can leave it blank or even fail to start the Live Activity.
// Smallest presentation: compact, 52.33 x 36.67 pt (about 157 x 110 px). So logos are cut to 150 px, the island
// ring photo to 72 px, and full photos to 600 px (the Lock Screen card is 371-408 pt wide, 84-160 pt high).
// scripts/verify-next-build.py fails the build if this file draws an image any other way.
func liveFit(_ img: UIImage?, maxPx: CGFloat) -> UIImage? {
  guard let img else { return nil }
  let w = img.size.width * img.scale, h = img.size.height * img.scale
  let side = max(w, h)
  guard side > maxPx else { return img }
  let k = maxPx / side
  return img.preparingThumbnail(of: CGSize(width: max(1, w * k), height: max(1, h * k))) ?? img
}
/// For photos cropped into a circle (scaledToFill): sized by the SHORT side, so the circle is never stretched.
/// Fitting by the long side left a landscape photo 48 px tall in a 56 px ring: the blur Oliver saw (4 Dec).
func liveFill(_ img: UIImage?, minPx: CGFloat) -> UIImage? {
  guard let img else { return nil }
  let w = img.size.width * img.scale, h = img.size.height * img.scale
  let short = min(w, h)
  guard short > minPx else { return img }
  let k = minPx / short
  return img.preparingThumbnail(of: CGSize(width: max(1, w * k), height: max(1, h * k))) ?? img
}
/// A photo that fills a whole card, sharp: cut to the card's own shape first, so it can be as wide as the card in pixels and
/// still never bigger than it (600 px across a 371 pt card was soft without the old blur). Oliver chose the clear photo, 31 Dec 2026.
func liveWide(_ img: UIImage?, aspect: CGFloat, widthPt: CGFloat) -> UIImage? {
  guard let img, let cg = img.cgImage else { return img.flatMap { liveFit($0, maxPx: 600) } }
  let w = CGFloat(cg.width), h = CGFloat(cg.height)
  let cw = min(w, h * aspect), ch = min(h, w / aspect)
  // a little below the middle: the hotel, not the sky
  let box = CGRect(x: (w - cw) / 2, y: (h - ch) * 0.56, width: cw, height: ch).integral
  guard let cut = cg.cropping(to: box) else { return liveFit(img, maxPx: 600) }
  return liveFit(UIImage(cgImage: cut, scale: 1, orientation: img.imageOrientation), maxPx: widthPt * max(1, UITraitCollection.current.displayScale))
}
func liveLogo(_ key: String?) -> UIImage? { liveFit(SharedArtwork.logo(key), maxPx: 150) }
/// For the two wide presentations only (Lock Screen 371 pt, held-open island 360 pt): the logo at full size. At 150 px it was
/// stretched to two and a half times its size, and the Raffles tree went to pieces (Oliver, 28 Dec 2026).
func liveWideLogo(_ key: String?) -> UIImage? { liveFit(SharedArtwork.logo(key), maxPx: 420) }

/// The hotel's own logo in its own colours on a small white plate, as everywhere in the app (white-only logos on navy).
/// Never recoloured: painted white, a fine drawing loses its lines.
@available(iOS 16.2, *)
struct HotelPlate: View {
  let key: String?
  let logo: UIImage
  var height: CGFloat = 22
  var maxWidth: CGFloat = 104
  init(key: String?, logo: UIImage, height: CGFloat = 22, maxWidth: CGFloat = 104) { self.key = key; self.logo = logo; self.height = height; self.maxWidth = maxWidth }
  var body: some View {
    let ratio = logo.size.height > 0 ? logo.size.width / logo.size.height : 3
    // a square or upright logo stands a little taller, or its name could not be read
    let height = ratio < 1.6 ? height * 1.25 : height
    let w = min(maxWidth, height * ratio)
    Image(uiImage: logo).resizable().interpolation(.high).scaledToFit().frame(width: w, height: min(height, w / max(0.2, ratio)))
      .padding(.horizontal, 7).padding(.vertical, 4)
      .background(SharedArtwork.isPaleLogo(key, logo) ? Color(red: 0.09, green: 0.16, blue: 0.24) : Color.white, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
      .fixedSize()
  }
}

/// Hotel check-in / check-out countdowns tick in hours and minutes, no seconds (Oliver 4 Dec: "we can keep that to
/// hrs and mins"). Flights keep Apple's second-by-second timer. A Live Activity can't run its own clock, and every
/// system minute-precision style spells the units out, so: iOS 18+ "2 hours, 29 minutes" (fields: 2) or "2 hours"
/// (fields: 1, for the compact island), updating each minute; older iOS: the system's relative style.
struct StayCountdown: View {
  let goal: Date
  var fields: Int = 2
  var body: some View {
    let end = max(Date().addingTimeInterval(1), goal)
    if #available(iOS 18.0, *) {
      Text(.currentDate, format: .offset(to: end, allowedFields: [.day, .hour, .minute], maxFieldCount: fields, sign: .never))
    } else {
      Text(end, style: .relative)
    }
  }
}

/// A flight countdown: the time left in words inside the last day (N370), whole days before that. The old timer only knew hours, so
/// a flight three weeks away read "in 548:41:45" (Oliver 24 Dec 2026: "It should be showing 22 days").
/// Calendar days, the same as the widgets' "In 22 days".
/// Whole calendar days to a time, at least 1. The Dynamic Island counted 24-hour blocks, so a morning flight said "19
/// days" the evening before the trip card said "20 days" (Oliver 27 Dec 2026, Novi's iPhone 17 Pro Max).
func calendarDaysTo(_ goal: Date, from now: Date = Date()) -> Int {
  let cal = Calendar.current
  return max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: goal)).day ?? 1)
}

/// N370: how long a flight has to go, in words and with no seconds ("8 minutes"), as on the watch (Oliver, 1 Jan 2027: "I thought you were
/// saying minutes and not counting down?"). It goes on by itself with StayOdds closed and no internet. Apple's timer style is the only one that
/// does: the short ones ("1 hr, 14 min") stood still on a real Lock Screen card, and showed dashes for numbers on the always-on screen.
enum LeftWords {
  /// the last minute stays "1 minute": a minute that has begun counts as a whole one, so nothing reads 0 before the time has come
  static func end(_ goal: Date, _ now: Date) -> Date { max(now, goal).addingTimeInterval(59.9) }
  /// "1 hour, 14 minutes", then "59 minutes"
  @available(iOS 18.0, *)
  static func text(_ goal: Date, _ now: Date, _ locale: Locale = .current) -> Text {
    Text(.currentDate, format: .timer(countingDownIn: now..<end(goal, now), showsHours: true, maxFieldCount: 2, maxPrecision: .seconds(60)).locale(locale))
  }
}

/// The time left in full words, on one line as big as fits, or over two at 11 pt where even that is too narrow. Never wider than it says:
/// a text that moves by itself asks for far more room than it draws, and `.fixedSize()` on one drew a black widget.
struct FlightLeft: View {
  let goal: Date
  var now = Date()
  let size: CGFloat
  var weight = Font.Weight.black
  var rounded = true
  /// no wider than this
  var most: CGFloat = 400
  var align = Alignment.leading
  @Environment(\.locale) private var locale
  /// the longest it can still say ("1 hour, 9 minutes" came from "1 hour, 10 minutes")
  @available(iOS 18.0, *)
  private func widest(_ left: TimeInterval, _ size: CGFloat) -> CGFloat {
    let hour = (left / 3600).rounded(.down) * 3600, w: UIFont.Weight = weight == .black ? .black : weight == .heavy ? .heavy : weight == .bold ? .bold : .semibold
    let plain = UIFont.monospacedDigitSystemFont(ofSize: size, weight: w)
    let font = rounded ? plain.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: size) } ?? plain : plain
    let format = Date.ComponentsFormatStyle(style: .wide, locale: locale, fields: left < 3600 ? [.minute] : [.hour, .minute])
    return [left, hour + (left < 600 ? 9 : 58) * 60].map { NSString(string: format.format(now..<now.addingTimeInterval(max(60, $0)))).size(withAttributes: [.font: font]).width }.max()! * 1.03 + 2
  }
  var body: some View {
    if #available(iOS 18.0, *) {
      let left = LeftWords.end(goal, now).timeIntervalSince(now), full = widest(left, size)
      let f = full <= most ? size : max(min(11, size), (size * most / full * 2).rounded(.down) / 2), wide = f == size ? full : widest(left, f)
      LeftWords.text(goal, now, locale)
        .font(.system(size: f, weight: weight, design: rounded ? .rounded : .default)).monospacedDigit()
        .multilineTextAlignment(align == .trailing ? .trailing : align == .center ? .center : .leading)
        .lineLimit(left >= 3600 && f <= 12 ? 2 : 1).minimumScaleFactor(left >= 3600 && f <= 12 ? 0.9 : 0.55)
        .frame(minWidth: 0, idealWidth: wide, maxWidth: wide, alignment: align)
    } else {
      HMTimer(goal: goal, size: min(16, size * 0.9), flight: true)
    }
  }
}

struct FlightCountdown: View {
  let goal: Date
  /// the hotel card's own clock, as it was
  var ticks = false
  var size: CGFloat = 20
  var most: CGFloat = 400
  var align = Alignment.leading
  var body: some View {
    let left = goal.timeIntervalSinceNow
    if left > 24 * 3600 {
      let days = calendarDaysTo(goal)
      Text(farWords(days)).lineLimit(1)
    } else {
      if ticks { Text(timerInterval: Date()...max(Date(), goal), countsDown: true) } else { FlightLeft(goal: goal, size: size, most: most, align: align) }
    }
  }
}

// Apple's limited-width rule (HIG Live Activities): in landscape, on the Duo, or with two Live Activities, the
// compact and minimal views must fit a 28 pt circle. This shows `short` there (iOS 27+, isDynamicIslandLimitedInWidth)
// and `full` everywhere else. That's what cut "1:29:12" to "1:29:..." in the side island.
struct LimitedWidth<Full: View, Short: View>: View {
  let full: Full
  let short: Short
  init(@ViewBuilder full: () -> Full, @ViewBuilder short: () -> Short) { self.full = full(); self.short = short() }
  var body: some View {
    if #available(iOS 27.0, *) { LimitedWidth27(full: full, short: short) } else { full }
  }
}
@available(iOS 27.0, *)
private struct LimitedWidth27<Full: View, Short: View>: View {
  @Environment(\.isDynamicIslandLimitedInWidth) private var limited
  let full: Full
  let short: Short
  var body: some View { if limited { short } else { full } }
}

/// The Duo / limited-width island: the countdown is the big number on top (hours and minutes). Returns its goal.
@available(iOS 16.2, *)
private func duoTimerGoal(_ m: LiveModel) -> Date? {
  guard m.phase != "landed", m.phase != "stay", m.phase != "boarding" else { return nil }
  // Oliver 4 Dec: the hotel check-in island looks like the flight one (time to check-in big on top, flag below),
  // not the check-in clock time, which read like a countdown ("01 45")
  let goal: Date
  if m.hasRoute { goal = m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate) }
  else if !m.isFlight { goal = m.s.targetDate }
  else { return nil }
  let left = goal.timeIntervalSinceNow
  return left > 0 && left < 99 * 3600 ? goal : nil
}

/// Oliver 4 Dec: the countdown, not the arrival time, is the big number on the Duo. One live timer is forced tiny
/// in the ~26 pt slot (it reserves room for its widest value), so the same ticking "89:40" is drawn twice and
/// clipped to the minutes, big, with "MIN" under it (the number still ticks by itself).
@available(iOS 16.2, *)
private struct DuoSplitTimer: View {
  let goal: Date
  // the live timer reads "13:29:40". Measured widths of 13 pt black rounded monospaced digits: digit 9.3,
  // colon 4.27, so ":SS" = 22.9 and ":MM:SS" = 45.7 (shifted ~0.8 pt more on the device so no colon shows). Aligned to its right end and shifted by those, a two-digit
  // window shows the hours, then the minutes, and keeps lining up when the hours drop from 10 to 9.
  private func part(_ range: ClosedRange<Date>, shift: CGFloat, width: CGFloat = 18.6) -> some View {
    Text(timerInterval: range, pauseTime: nil, countsDown: true)
      .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(.white)
      .monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1)
      .frame(width: 110, alignment: .trailing)
      .offset(x: shift)
      .frame(width: width, height: 16, alignment: .trailing).clipped()
  }
  var body: some View {
    let range = Date()...max(Date().addingTimeInterval(1), goal)
    // under 10 hours the hour digit comes from a second timer 10 hours ahead ("11:29:40" for 1:29:40): its last hour
    // digit is the real hour and stays there when the real countdown passes 1 hour ("10:59:59" shows 0h), because
    // the island only redraws on an update and a plain timer would drop its hours and leave a blank
    let under10 = goal.timeIntervalSinceNow < 10 * 3600
    if goal.timeIntervalSinceNow >= 3600 {
      // Oliver 4 Dec: hours too ("13h" over "29m"), never "890 MIN" on a long flight
      VStack(spacing: -1) {
        HStack(alignment: .lastTextBaseline, spacing: 0) {
          // under 10 hours a one-digit window, so "1h" sits centred over "29m" (a countdown never climbs back to 10)
          part(under10 ? Date()...goal.addingTimeInterval(10 * 3600) : range, shift: 46.5, width: under10 ? 9.3 : 18.6)
          Text("h").font(.system(size: 11, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.sand)
            .fixedSize().layoutPriority(1)
        }
        HStack(alignment: .lastTextBaseline, spacing: 0) {
          part(range, shift: 23.6)
          Text("m").font(.system(size: 11, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.sand)
            .fixedSize().layoutPriority(1)
        }
      }
      .frame(width: 30)
    } else {
      // the last hour: the minutes big over "MIN" (the timer reads "29:40", so the minutes lead)
      VStack(spacing: -3) {
        Text(timerInterval: range, pauseTime: nil, countsDown: true, showsHours: false)
          .font(.system(size: 19, weight: .black, design: .rounded)).foregroundStyle(.white)
          .monospacedDigit().multilineTextAlignment(.leading).lineLimit(1)
          .frame(width: 64, alignment: .leading)
          .frame(width: 24, height: 22, alignment: .leading).clipped()
        Text("MIN").font(.system(size: 12, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.sand)
          .lineLimit(1).minimumScaleFactor(0.9)
      }
    }
  }
}

/// The Duo's narrow island (limited width): the clock time alone in the top slot, as big as 30 pt allows.
@available(iOS 16.2, *)
private struct DuoShortClock: View {
  let text: String
  let tint: Color
  var body: some View {
    // "15" over "00": the slot is narrow but tall, so the two halves stand big instead of "15:00" shrunk to fit
    let parts = text.split(separator: ":").map(String.init)
    VStack(spacing: -3) {
      if parts.count == 2 {
        Text(parts[0]); Text(parts[1])
      } else {
        Text(text)
      }
    }
    .font(.system(size: 18, weight: .black, design: .rounded))
    .foregroundStyle(tint)
    .monospacedDigit()
    .lineLimit(1).minimumScaleFactor(0.4)
    .frame(maxWidth: 30)
  }
}

/// The clock time beside the ring in the compact island (when it departs, or lands once airborne): one line, never cut.
@available(iOS 16.2, *)
private struct CompactClock: View {
  let text: String
  let tint: Color
  var body: some View {
    Text(text)
      .font(.system(size: 15, weight: .black, design: .rounded))
      .foregroundStyle(tint)
      .monospacedDigit()
      .lineLimit(1).minimumScaleFactor(0.7)
      .fixedSize()
  }
}

private enum LiveBrand {
  static let espresso = Color(red: 0.078, green: 0.071, blue: 0.063)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  /// blue for rain, gold for sun, plain for cloud and snow (Oliver 28 Dec 2026)
  static func weather(_ symbol: String?) -> Color {
    let s = symbol ?? "cloud.sun.fill"
    if s.contains("rain") || s.contains("drizzle") { return Color(red: 0.455, green: 0.706, blue: 0.847) }
    if s.contains("sun") { return Color(red: 0.976, green: 0.780, blue: 0.310) }
    return Color(red: 0.961, green: 0.949, blue: 0.925)
  }
  static let peach = Color(red: 1.0, green: 0.702, blue: 0.561)
  static let emerald = Color(red: 0.063, green: 0.725, blue: 0.506)
  static let sand = Color(red: 0.788, green: 0.749, blue: 0.702)
  /** departures-board amber (C+) */
  static let amber = Color(red: 1.0, green: 0.769, blue: 0.361)
  static let flapBg = Color(red: 0.082, green: 0.090, blue: 0.106)
  // journey status colours: green on time, amber a little late, red very late (Oliver 9 Dec; blue dropped 11 Dec)
  static let go = Color(red: 0.204, green: 0.780, blue: 0.435)
  static let late = Color(red: 1.0, green: 0.639, blue: 0.102)
  static let bad = Color(red: 1.0, green: 0.318, blue: 0.278)
  /// N254: only the timetable so far, so no flight colour; the darker one goes behind a white plane
  static let plain = Color(red: 0.961, green: 0.949, blue: 0.925)
  static let plainBadge = Color(red: 0.420, green: 0.361, blue: 0.310)
  static let sky = Color(red: 0.424, green: 0.769, blue: 1.0)
  static let card = Color(red: 0.102, green: 0.090, blue: 0.082)
}

@available(iOS 16.2, *)
private struct LiveModel {
  let context: ActivityViewContext<StayOddsTripAttributes>
  var a: StayOddsTripAttributes { context.attributes }
  /// N339: the check-in card becomes the "Night 1 of 3" one when check-in time comes, with StayOdds closed
  var s: StayOddsTripAttributes.ContentState {
    var c = context.state
    if context.attributes.mode == "flight", let k = LiveCardStore.facts(context.attributes.fromCode, context.attributes.toCode, c.departAt) {
      // a push from our server carries only what its row knows: the weather, home's clock and a new destination stay as last heard
      if c.wxTemp == nil, let t = k["wxTemp"] as? String { c.wxTemp = t; c.wxSymbol = k["wxSymbol"] as? String; c.wxWords = k["wxWords"] as? String }
      if c.homeTz == nil, let z = k["homeTz"] as? String { c.homeTz = z; c.homeName = k["homeName"] as? String; c.homeAway = k["homeAway"] as? Bool }
      if c.divertedTo == nil, let d = k["divertedTo"] as? String { c.divertedTo = d; c.divertedCity = k["divertedCity"] as? String }
      if c.leftAt == nil, let d = k["leftAt"] as? Double { c.leftAt = Date(timeIntervalSince1970: d / 1000) }
      if c.landedAt == nil, !LiveCardStore.stillFlying(c), let d = k["landedAt"] as? Double { c.landedAt = Date(timeIntervalSince1970: d / 1000) }
      if c.downAt == nil, let d = k["downAt"] as? Double { c.downAt = Date(timeIntervalSince1970: d / 1000) }
      return c
    }
    guard context.attributes.mode != "flight", c.phase == nil, let out = c.checkOutAt, c.targetDate <= Date() else { return c }
    c.phase = "stay"; c.nightIndex = 1; c.statusLabel = "CHECK-OUT"; c.targetDate = out
    return c
  }
  var isFlight: Bool { a.mode == "flight" }
  /// 1.4.2: the weather where you land / at the hotel today, as an icon and "31°"
  /// (the weather and the miles left are for the airport it was going to)
  var hasWx: Bool { s.wxTemp != nil && !diverted }
  /// N300: "T2" and "Terminal 2" are kept as "2", as every line here says Terminal or T itself ("TT2", Oliver 29 Dec 2026)
  var landTerminal: String? {
    s.arriveTerminal.map { $0.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "^(Terminal\\s*|T)(?=[0-9])", with: "", options: [.regularExpression, .caseInsensitive]) }
  }
  var wxValue: Text {
    Text(Image(systemName: s.wxSymbol ?? "cloud.sun.fill")).foregroundColor(LiveBrand.weather(s.wxSymbol)) + Text(" \(s.wxTemp ?? "")").foregroundColor(.white)
  }
  /// "☀ 31° Sunny", for the line under a big hero value
  var wxLine: Text {
    wxValue.bold() + Text(s.wxWords.map { " \($0)" } ?? "")
  }
  var depart: Date? { s.departAt }
  var arrive: Date? { s.arriveAt ?? (isFlight ? s.targetDate : nil) }
  var hasRoute: Bool { isFlight && a.fromCode != nil && a.toCode != nil }
  /// N367: the moment this drawing is for. Apple may draw the stale card as soon as an update arrives, hours before it is shown, so
  /// then the clock is at least the moment it goes stale: take-off at the soonest (liveStaleDate in the app, stale-date on our server)
  /// (staleAt says when that is; without it the sender is an older one, and it is take-off at the soonest)
  var now: Date {
    guard context.isStale, isFlight, let d = s.departAt else { return Date() }
    if let at = s.staleAt { return max(Date(), at) }
    return max(Date(), min(max(lastWord ?? d, d), (arrive ?? .distantFuture).addingTimeInterval(-60)))
  }
  /// the last update, from our server or from StayOdds itself
  private var lastWord: Date? { [s.pushedAt, s.saidAt].compactMap { $0 }.max() }
  var beforeDeparture: Bool { (depart ?? .distantPast) > now }
  /// the last few minutes before it leaves: the clock time only. The next word may never come, and a timer would stand at 0:00
  var leavesSoon: Bool { depart.map { $0.timeIntervalSince(now) <= 330 } ?? false }
  /// N367: the airport it is really going to, when it was sent somewhere else
  var diverted: Bool { isFlight && !(s.divertedTo ?? "").isEmpty }
  var toCode: String? { diverted ? s.divertedTo : a.toCode }
  var toCity: String? { diverted ? s.divertedCity ?? s.divertedTo : a.toCity }
  /** where the plane sits on the path right now (0…1) */
  var progress: Double {
    guard let d = depart, let r = arrive, r > d else { return beforeDeparture ? 0 : 0.5 }
    return min(1, max(0, now.timeIntervalSince(d) / r.timeIntervalSince(d)))
  }
  // Live Activities don't draw a picture bigger than their frame (build 32's Lock Screen and island were blank with
  // the 1200 px widget photo), so every photo is shrunk to 600 px on its long side first
  /// the hotel card's photo, filling the card or the strip in the held-open island
  func widePhoto(aspect: CGFloat, widthPt: CGFloat) -> UIImage? {
    liveWide(SharedArtwork.picture(imageKey: a.imageKey, regionKey: a.regionKey), aspect: aspect, widthPt: widthPt)
  }
  var photo: UIImage? { liveFit(SharedArtwork.picture(imageKey: a.imageKey, regionKey: a.regionKey), maxPx: 600) }
  /** before, boarding, waiting (still on the ground), air, landed, and "due" for a flight past its time that nobody has heard, or not
      heard lately: FlightFacts, the one rule for the cards, the widgets and the watch. stay, checkin, drive for a hotel's card */
  var phase: String {
    if isCancelled { return "before" }
    if a.mode == "stay" { return "stay" }
    guard isFlight else { return s.phase ?? (a.arrival == "drive" ? "drive" : "checkin") }
    let now = self.now
    // the sample flight plays its stages by the clock and by its buttons
    if isDemo {
      if let p = s.phase, !((p == "boarding" || p == "before") && !beforeDeparture) { return p }
      if !beforeDeparture { return arrive.map { $0 <= now } ?? context.isStale ? "landed" : "air" }
    }
    // N367 (Oliver, 1 Jan 2027: "if the plane is scheduled to land and we lose internet, then say landed"): Apple's one redraw may be
    // looked at for hours, so at the landing time it says so whatever was last heard
    if context.isStale, let land = arrive, now >= land { return "landed" }
    switch facts.stage(at: now) {
    case .before: return s.phase == "boarding" ? "boarding" : "before"
    case .boarding: return "boarding"
    case .landed: return "landed"
    case .over where facts.arrive.map { $0 <= now } ?? (facts.landedAt != nil): return "landed"
    // made stale before the landing (an older server): only words that stay true, "Due to land 20:40"
    case .waiting: return context.isStale ? "due" : "waiting"
    case .air, .landingNow: return context.isStale ? "due" : "air"
    default: return "due"
    }
  }
  private var facts: FlightFacts {
    let d = depart ?? .distantPast
    return FlightFacts(depart: d, arrive: diverted && s.arriveNew == nil ? nil : arrive, downAt: s.downAt, leftAt: s.leftAt ?? (s.phase == "air" ? d : nil),
                       landedAt: s.landedAt ?? (s.phase == "landed" ? min(arrive ?? now, now) : nil), planeAt: [heardPlane.map { Date(timeIntervalSince1970: $0.at / 1000) }, heardAtLanding].compactMap { $0 }.max())
  }
  /// landed by the clock alone: then no landed time and no belt, as if somebody had said so
  var assumed: Bool { phase == "landed" && !isDemo && s.landedAt == nil && s.phase != "landed" }
  /// "20:38", when somebody heard it land
  var landedClock: String { assumed ? "" : arriveClock }
  /// the belt, once it is down by somebody's word
  var belt: String? { assumed ? nil : s.baggage.flatMap { $0.isEmpty ? nil : $0 } }
  /// before it leaves: what the card changes to by itself at take-off, as nobody may be there to draw it again
  var landsAfterLeaving: String? { isFlight && !isCancelled && !isDemo && beforeDeparture && (depart.map { $0.timeIntervalSince(now) < 24 * 3600 } ?? false) && !arriveClock.isEmpty ? arriveClock : nil }
  /// the word it was drawn from counts as now for 15 minutes
  var wordHolds: Date { (lastWord ?? Date()).addingTimeInterval(15 * 60) }
  /// somebody has heard it leave: our server's word, StayOdds's own or the plane itself
  var heardUp: Bool { s.phase == "air" || s.phase == "landed" || s.leftAt != nil || heardPlane.map { $0.at > (depart?.timeIntervalSince1970 ?? 0) * 1000 } ?? false }
  /// our server says "in the air" at the landing time or after it only when it has just heard the plane up there
  private var heardAtLanding: Date? { if s.phase == "air", let p = s.pushedAt, let land = arrive, p >= land.addingTimeInterval(-60) { return p }; return nil }
  private var heardPlane: PlaneHeard? { PlaneHeard.read(s.plane ?? LiveCardStore.kept(a.fromCode, a.toCode, s.departAt)) }
  var isDemo: Bool { s.statusLabel.uppercased() == "DEMO" }
  /// N250: where the plane is, its height and speed, while it is up
  /// (its time goes with it once it is a while ago, so it stays true on a card nobody has updated)
  var plane: PlaneHeard? { phase == "air" ? heardPlane?.current(now) : nil }
  /** N140: an update (push or the app) came in the last 15 minutes, so the plane's place on the bar is right now */
  var fresh: Bool { !context.isStale }

  /// N366: the last minute, or the landing time come with the plane still up by word just in ("0 minutes", AZ 109, 1 Jan 2027)
  var landingNow: Bool { phase == "air" && !(diverted && s.arriveNew == nil) && (arrive.map { $0.timeIntervalSince(now) <= 60 } ?? false) }
  /// N367: a running timer only where the next drawing comes before it can stand at zero
  /// (on a card only due to land too: the redraw comes at the landing time)
  var timerToLanding: Date? { (phase == "air" || (phase == "due" && !context.isStale)) && !landingNow && !(diverted && s.arriveNew == nil) ? arrive : nil }

  // MARK: N84 journey helpers
  var flightNo: String { a.flightCode?.components(separatedBy: " · ").first ?? "" }
  var delay: Int { s.delayMinutes ?? 0 }
  var isCancelled: Bool { isFlight && s.cancelled == true }
  /** late enough to say so (5+ minutes), and still on the ground */
  var isDelayed: Bool { isFlight && delay >= 5 && (phase == "before" || phase == "boarding") }
  /// N254: live data has said how the flight is doing (a new time or a belt also only come from live data)
  var liveKnown: Bool { s.liveKnown == true || delay > 0 || s.departNew != nil || s.arriveNew != nil || s.baggage != nil || isDemo }
  var onlyScheduled: Bool { isFlight && !isCancelled && phase == "before" && !liveKnown }
  /// the round badge behind the white plane
  var badgeColor: Color { onlyScheduled || (phase == "due" && !liveKnown) ? LiveBrand.plainBadge : statusColor }
  var statusColor: Color {
    if !isFlight { return LiveBrand.apricot }
    if isCancelled { return LiveBrand.bad }
    if onlyScheduled || (phase == "due" && !liveKnown) { return LiveBrand.plain }
    if diverted { return LiveBrand.late }
    // one flight colour everywhere (Oliver 11 Dec, lib/flightColors.ts in the app): green on time, amber 15+ min
    // late, red 45+ or cancelled, in the air too (no separate blue: being in the air isn't news, being late is)
    if delay >= 45 { return LiveBrand.bad }
    if delay >= 15 { return LiveBrand.late }
    return LiveBrand.go
  }
  var statusText: String {
    if isCancelled { return "Cancelled" }
    if diverted { return "Diverted" }
    let late = delay >= 5 ? "Delayed \(delay >= 60 ? "\(delay / 60)h \(delay % 60)m" : "\(delay)m")" : nil
    switch phase {
    case "landed": return "Landed"
    case "air": return "In the air"
    case "waiting": return late ?? "On the ground"
    case "due": return late ?? (heardUp ? "Took off" : "Scheduled")
    default:
      if let late { return late }
      return phase == "boarding" ? "Boarding" : liveKnown ? "On time" : "Scheduled"
    }
  }
  /** "15:00 +1d" -> "15:00" and "+1" */
  static func clock(_ t: String?) -> String { (t ?? "").split(separator: " ").first.map(String.init) ?? "" }
  static func dayTag(_ t: String?) -> String? {
    let parts = (t ?? "").split(separator: " ")
    guard parts.count > 1, parts[1].hasPrefix("+") else { return nil }
    return parts[1].replacingOccurrences(of: "d", with: "")
  }
  var departClock: String { LiveModel.clock(a.departTime) }
  /// N94: when it really left / leaves (the new time after a delay), for "left 07:43" (Oliver 11 Dec: said 07:25)
  var leftClock: String { LiveModel.clock(s.departNew ?? a.departTime) }
  /// N94: "At home" only when home's clock differs from the destination's (Reykjavik = UK in winter showed 10:40 twice)
  var homeClockIfDifferent: String? { homeClock.flatMap { $0 == arriveClock ? nil : $0 } }
  /// sent somewhere else with no time for it yet: the old landing time is no longer true
  var arriveClock: String { diverted && s.arriveNew == nil ? "" : LiveModel.clock(s.arriveNew ?? a.arriveTime) }
  /// "20:40 +1"
  var arriveDay: String { arriveClock.isEmpty ? "" : arriveClock + (LiveModel.dayTag(s.arriveNew ?? a.arriveTime).map { " \($0)" } ?? "") }
  /// the gate it had before, while it has a new one
  var gateWas: String? { s.gate.flatMap { $0.isEmpty ? nil : LiveCardStore.gateWas(a.fromCode, a.toCode, s.departAt, now: $0) } }
  var homeClock: String? { diverted && s.arriveNew == nil ? nil : s.homeArrive.map { LiveModel.clock($0) }.flatMap { $0.isEmpty ? nil : $0 } }
  /// 1.5.3: home's clock, live, whenever the flight or the phone is on another clock (Oliver 20 Dec: "the local time of
  /// the origin of the app remains visible at all times ... we want to know what time is back home")
  var homeZone: TimeZone? {
    guard let id = s.homeTz, let tz = TimeZone(identifier: id) else { return nil }
    return s.homeAway == true || tz.secondsFromGMT() != TimeZone.current.secondsFromGMT() ? tz : nil
  }
  var homeName: String { s.homeName ?? "Home" }
}

/// "00:31" at home, ticking by itself on the Lock Screen, island and watch (iOS 18 / watchOS 11 live date text)
@available(iOS 16.2, *)
private struct HomeNow: View {
  let tz: TimeZone
  /// "01:04", 24-hour with a leading zero like every other time in StayOdds ("1:04" from the short time style)
  static func style(_ tz: TimeZone) -> Date.FormatStyle {
    Date.FormatStyle(locale: Locale(identifier: "en_GB"), timeZone: tz).hour(.twoDigits(amPM: .omitted)).minute(.twoDigits)
  }
  var body: some View {
    if #available(iOS 18.0, watchOS 11.0, *) {
      Text(.currentDate, format: HomeNow.style(tz))
        .monospacedDigit()
    } else {
      Text(Date(), format: HomeNow.style(tz))
    }
  }
}

/// Flighty-style route: departure code + time, a curved dotted path with the flown part in coral and the plane on it,
/// arrival code + time. The bar underneath is a system progress view, so it keeps moving on its own between updates.
@available(iOS 16.2, *)
private struct FlightPath: View {
  let progress: Double
  let depart: Date?
  let arrive: Date?
  var height: CGFloat = 34

  var body: some View {
    VStack(spacing: 5) {
      GeometryReader { geo in
        let w = geo.size.width
        let h = geo.size.height
        let start = CGPoint(x: 4, y: h - 4)
        let end = CGPoint(x: w - 4, y: h - 4)
        let ctrl = CGPoint(x: w / 2, y: -h * 0.55)
        let p = progress
        // point and tangent on the quadratic curve
        let pt = CGPoint(
          x: (1 - p) * (1 - p) * start.x + 2 * (1 - p) * p * ctrl.x + p * p * end.x,
          y: (1 - p) * (1 - p) * start.y + 2 * (1 - p) * p * ctrl.y + p * p * end.y
        )
        let dx = 2 * (1 - p) * (ctrl.x - start.x) + 2 * p * (end.x - ctrl.x)
        let dy = 2 * (1 - p) * (ctrl.y - start.y) + 2 * p * (end.y - ctrl.y)
        let angle = Angle(radians: atan2(Double(dy), Double(dx)))
        ZStack {
          Path { path in
            path.move(to: start)
            path.addQuadCurve(to: end, control: ctrl)
          }
          .stroke(Color.white.opacity(0.28), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [2, 5]))
          Path { path in
            path.move(to: start)
            path.addQuadCurve(to: end, control: ctrl)
          }
          .trim(from: 0, to: p)
          .stroke(LinearGradient(colors: [LiveBrand.apricot, LiveBrand.coral], startPoint: .leading, endPoint: .trailing), style: StrokeStyle(lineWidth: 3, lineCap: .round))
          Circle().fill(LiveBrand.apricot).frame(width: 7, height: 7).position(start)
          Circle().stroke(Color.white.opacity(0.7), lineWidth: 2).frame(width: 7, height: 7).position(end)
          ZStack {
            Circle().fill(LiveBrand.coral).frame(width: 22, height: 22)
              .shadow(color: LiveBrand.coral.opacity(0.7), radius: 5)
            Image(systemName: "airplane")
              .font(.system(size: 11, weight: .black))
              .foregroundStyle(.white)
              .rotationEffect(angle)
          }
          .position(pt)
        }
      }
      .frame(height: height)
      if let d = depart, let r = arrive, r > d {
        ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
          .progressViewStyle(.linear)
          .tint(LiveBrand.coral)
          .labelsHidden()
          .frame(height: 3)
          .opacity(0.9)
      }
    }
  }
}

@available(iOS 16.2, *)
private struct CodeBlock: View {
  let code: String
  let time: String?
  let city: String?
  let alignment: HorizontalAlignment
  var big: CGFloat = 26

  var body: some View {
    VStack(alignment: alignment, spacing: 0) {
      Text(code)
        .font(.system(size: big, weight: .black, design: .rounded))
        .foregroundStyle(.white)
        .minimumScaleFactor(0.7)
        .lineLimit(1).minimumScaleFactor(0.7)
      if let time {
        Text(time)
          .font(.system(size: 13, weight: .bold, design: .rounded))
          .foregroundStyle(LiveBrand.peach)
          .monospacedDigit()
      }
      if let city {
        Text(city)
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(LiveBrand.sand)
          .lineLimit(1).minimumScaleFactor(0.7)
      }
    }
  }
}

/// The destination photo behind the Lock Screen card, darkened so the text always reads.
@available(iOS 16.2, *)
private struct PhotoBackdrop: View {
  let image: UIImage?
  /** C+: the whole photo, darkened only at the top and bottom so the text reads */
  var full: Bool = false
  /** the hotel card: the whole photo, clear, darker only where the words stand (Oliver, 31 Dec 2026) */
  var soft: Bool = false
  var body: some View {
    ZStack {
      LiveBrand.card
      if soft, let image {
        Image(uiImage: image)
          .resizable()
          .scaledToFill()
          .accessibilityHidden(true)
        // clear at the top, dark only where the words stand
        LinearGradient(
          stops: [
            .init(color: LiveBrand.card.opacity(0.14), location: 0),
            .init(color: LiveBrand.card.opacity(0.12), location: 0.26),
            .init(color: LiveBrand.card.opacity(0.80), location: 0.70),
            .init(color: LiveBrand.card.opacity(0.92), location: 1),
          ],
          startPoint: .top, endPoint: .bottom
        )
      } else if full, let image {
        // softly blurred so the board and text sit on calm colour, not a busy scene (Oliver 4 Dec)
        Image(uiImage: image)
          .resizable()
          .scaledToFill()
          .blur(radius: 5, opaque: true)
        LinearGradient(
          stops: [
            .init(color: .black.opacity(0.55), location: 0),
            .init(color: .black.opacity(0.08), location: 0.38),
            .init(color: .black.opacity(0.22), location: 0.6),
            .init(color: .black.opacity(0.88), location: 1),
          ],
          startPoint: .top, endPoint: .bottom
        )
      } else if let image {
        Image(uiImage: image)
          .resizable()
          .scaledToFill()
          .blur(radius: 4, opaque: true)
          .opacity(0.8)
        LinearGradient(
          colors: [LiveBrand.espresso.opacity(0.85), LiveBrand.espresso.opacity(0.35), LiveBrand.espresso.opacity(0.8)],
          startPoint: .leading, endPoint: .trailing
        )
      }
    }
  }
}

@available(iOS 16.2, *)
private struct StatusPill: View {
  let text: String
  var color: Color = LiveBrand.coral
  var body: some View {
    Text(text.uppercased())
      .font(.system(size: 11, weight: .black))
      .foregroundStyle(.white)
      .padding(.horizontal, 7).padding(.vertical, 3)
      .background(color, in: Capsule())
      // pills are short words: they keep their size and the text beside them gives way (no "STAYO…" on the Duo's outer screen)
      .fixedSize().layoutPriority(1)
  }
}

// MARK: C+ departures board pieces

/// Split-flap characters: each on a dark tile with the hinge across the middle, glowing amber.
@available(iOS 16.2, *)
private struct FlapText: View {
  let text: String
  var size: CGFloat = 20
  var body: some View {
    HStack(spacing: size * 0.12) {
      ForEach(Array(text.enumerated()), id: \.offset) { _, ch in
        if ch == ":" || ch == " " {
          Text(String(ch))
            .font(.system(size: size * 0.9, weight: .heavy, design: .monospaced))
            .foregroundStyle(LiveBrand.amber)
        } else {
          ZStack {
            RoundedRectangle(cornerRadius: size * 0.2).fill(LiveBrand.flapBg)
            VStack(spacing: 0) {
              Color.white.opacity(0.06)
              Color.black.opacity(0.45)
            }
            .clipShape(RoundedRectangle(cornerRadius: size * 0.2))
            Rectangle().fill(Color.black.opacity(0.75)).frame(height: max(1, size * 0.05))
            Text(String(ch))
              .font(.system(size: size, weight: .heavy, design: .monospaced))
              .foregroundStyle(LiveBrand.amber)
              .shadow(color: LiveBrand.amber.opacity(0.6), radius: size * 0.3)
          }
          .frame(width: size * 0.95, height: size * 1.35)
        }
      }
    }
  }
}

/// The StayOdds key + wordmark.
@available(iOS 16.2, *)
private struct StayOddsMark: View {
  var size: CGFloat = 13
  var body: some View {
    HStack(spacing: 5) {
      if let key = liveFit(SharedArtwork.bundled("stayodds-logo", ext: "png"), maxPx: 120) {
        Image(uiImage: key).resizable().scaledToFit()
          .frame(width: size * 1.6, height: size * 1.6)
          .clipShape(RoundedRectangle(cornerRadius: size * 0.45))
      }
      (Text("StayOdds").foregroundColor(.white) + Text(".").foregroundColor(LiveBrand.apricot))
        .font(.system(size: size, weight: .heavy))
        .shadow(color: .black.opacity(0.5), radius: 4)
    }
  }
}

/// The destination photo in a circle, with a coral ring that fills as the flight goes.
@available(iOS 16.2, *)
// The compact trailing view when the island is limited in width (the Duo's punch-hole island). Oliver 4 Dec: the
// same information as the standard island, never less, so it is the same pieces stacked to fit the tall, narrow
// slot: the clock ("15" over "00") with the live countdown under it ("2" over "hours"), "1h" over "29m" from pushes,
// the last hour's ticking minutes, the night count, "Landed". Never "15:..."
private struct DuoShortTrailing: View {
  let m: LiveModel
  let tint: Color
  var body: some View {
    let goal = max(Date(), m.hasRoute && m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate))
    let fresh = m.s.pushedAt.map { Date().timeIntervalSince($0) < 12 * 60 } ?? false
    Group {
      if duoTimerGoal(m) != nil {
        // the countdown is big on top (DuoSplitTimer). Oliver 4 Dec: here the destination flag alone, big (the
        // airline logo in a ring was too small); the arrival time is in the expanded island
        if let flag = m.a.destFlag, !flag.isEmpty {
          // N55 (Oliver 5 Dec): at 22 pt the flag filled the slot's width right on the pill's round end, so its
          // corners were cut; smaller and lifted off the curve
          Text(flag).font(.system(size: 17)).lineLimit(1).fixedSize().padding(.bottom, 6)
        } else {
          PhotoRing(m: m, size: 26, line: 2.5, showLogo: true, tint: m.statusColor)
        }
      } else if m.phase == "landed" {
        VStack(spacing: 1) {
          Image(systemName: "airplane.arrival").font(.system(size: 13, weight: .black))
          Text("Landed").font(.system(size: 11, weight: .heavy)).lineLimit(1).minimumScaleFactor(0.6)
        }
        .foregroundStyle(LiveBrand.emerald)
      } else if m.phase == "stay", let i = m.s.nightIndex, let n = m.a.nights {
        Text("\(i)/\(n)").font(.system(size: 15, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.apricot)
          .lineLimit(1).minimumScaleFactor(0.6)
      } else if fresh, let h = m.s.hoursLeft, let mins = m.s.minutesLeft {
        // Oliver 4 Dec: big under the clock, from the 5-minute pushes (plain numbers, so no reserved timer
        // width): "1h" over "29m", or "29" over "MIN" in the last hour
        VStack(spacing: -2) {
          Text(h >= 1 ? "\(h)h" : "\(mins)").font(.system(size: 18, weight: .black, design: .rounded)).foregroundStyle(.white)
          Text(h >= 1 ? "\(mins)m" : "MIN").font(.system(size: 13, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.sand)
        }
        .lineLimit(1).minimumScaleFactor(0.6)
      } else if m.hasRoute, goal.timeIntervalSinceNow < 60 * 60 {
        Text(timerInterval: Date()...goal, pauseTime: nil, countsDown: true, showsHours: false)
          .font(.system(size: 13, weight: .black, design: .rounded)).foregroundStyle(tint)
          .multilineTextAlignment(.center)
          .lineLimit(1).minimumScaleFactor(0.3)
      } else {
        // Oliver 4 Dec: the clock time now sits in the top slot (DuoShortClock, where the ring was) and this
        // slot carries the countdown alone. Without fresh pushes (offline in the air, the demo) it's the live
        // timer, as big as it fits: a live timer reserves room for its widest value, so it can't be bigger here
        let left = goal.timeIntervalSinceNow
        if left >= 24 * 3600 {
          // days away (Oliver 14 Dec: "2 days" came out as "2…d" in the 30 pt slot): the number big over "DAYS",
          // like "1h" over "29m". Calendar days, as everywhere else; the app refreshes the island whenever it's opened
          let far = farOff(calendarDaysTo(goal))
          VStack(spacing: -2) {
            if let flag = m.a.destFlag, !flag.isEmpty { Text(flag).font(.system(size: 13)).lineLimit(1).fixedSize().padding(.bottom, 1) }
            Text("\(far.n)").font(.system(size: far.n >= 100 ? 14 : 19, weight: .black, design: .rounded)).foregroundStyle(.white)
              .lineLimit(1).minimumScaleFactor(0.6)
            Text(far.unit == "months" ? "mo" : far.unit.hasPrefix("year") ? "yr" : far.unit).font(.system(size: 11, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.sand)
              .lineLimit(1).minimumScaleFactor(0.8)
          }
        } else {
        VStack(spacing: 2) {
          // the destination flag (Oliver 4 Dec: instead of the photo, which doesn't fit the Duo with the time)
          if let flag = m.a.destFlag, !flag.isEmpty { Text(flag).font(.system(size: 14)).lineLimit(1) }
          Group {
            // minutes and seconds ("89:40"): five characters instead of seven, so it stands bigger
            if m.hasRoute { Text(timerInterval: Date()...goal, pauseTime: nil, countsDown: true, showsHours: false) } else { StayCountdown(goal: goal, fields: 1) }
          }
          .font(.system(size: 17, weight: .black, design: .rounded)).foregroundStyle(.white)
          .multilineTextAlignment(.center)
          .lineLimit(1).minimumScaleFactor(0.3)
        }
        }
      }
    }
    .lineLimit(2).minimumScaleFactor(0.4)
    .monospacedDigit()
    .frame(maxWidth: 30)
  }
}

private struct PhotoRing: View {
  let m: LiveModel
  var size: CGFloat
  var line: CGFloat = 3
  var showLogo = false
  /** N84: the ring takes the journey's status colour (green, amber, red, blue) */
  var tint: Color = LiveBrand.coral
  var body: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.2), lineWidth: line)
      if let d = m.depart, let r = m.arrive, r > d {
        ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
          .progressViewStyle(.circular)
          .tint(tint)
          .frame(width: size, height: size)
      } else {
        Circle().trim(from: 0, to: max(m.progress, m.beforeDeparture ? 1 : 0)).stroke(tint, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
      }
      Group {
        // compact island: the airline's logo on white (then the hotel's), so you see whose flight it is at a glance
        // compact island + minimal (approved 4 Dec): the destination's flag, as text so it's always sharp
        // Oliver 4 Dec: the airline's logo, not the flag, is what you want to see up there; the flag is the fallback
        if showLogo, let logo = liveLogo(m.a.airlineLogoKey) {
          ZStack {
            Color.white
            Image(uiImage: logo).resizable().scaledToFit().padding(size * 0.12)
          }
        } else if showLogo, let flag = m.a.destFlag, !flag.isEmpty {
          ZStack {
            Color.black
            Text(flag).font(.system(size: size * 0.56))
          }
        // a small copy: the island draws in a tight memory budget and left the 640 px photo blank (Oliver 4 Dec)
        } else if let img = liveFill(m.photo, minPx: 150) {
          Image(uiImage: img).resizable().scaledToFill()
        } else {
          LiveBrand.espresso
        }
      }
      .frame(width: size - line * 3, height: size - line * 3)
      .clipShape(Circle())
    }
    .frame(width: size, height: size)
  }
}

/// C+ Lock Screen: the full destination photo, the board on dark glass with amber flaps, logos as white plates.
@available(iOS 16.2, *)
/// A logo with no plate behind it (Apple HIG: "display it without a container"): logos drawn on a see-through
/// background show as a white mark on the photo; logos that are a solid badge (45 airlines) keep their own colours.
private struct BareLogo: View {
  let image: UIImage
  var height: CGFloat
  private var isSolidBadge: Bool {
    guard let cg = image.cgImage, let data = cg.dataProvider?.data, let ptr = CFDataGetBytePtr(data),
          cg.bitsPerPixel >= 32 else { return false }
    // top-left pixel's alpha (RGBA or ARGB): opaque corner = the logo is its own box
    let first = cg.alphaInfo == .premultipliedFirst || cg.alphaInfo == .first || cg.alphaInfo == .noneSkipFirst
    let alpha = first ? ptr[0] : ptr[3]
    return alpha > 200
  }
  var body: some View {
    if isSolidBadge {
      Image(uiImage: image).resizable().scaledToFit().frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: 3))
    } else {
      Image(uiImage: image).renderingMode(.template).resizable().scaledToFit().frame(height: height)
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.4), radius: 2, y: 1) // as in the mock-ups: white mark, soft shadow, no plate
    }
  }
}

@available(iOS 16.2, *)
/// The calm Lock Screen card (Oliver chose it 4 Dec 15:10): one header line, one big route with the landing time
/// on amber flaps, one progress bar with the plane, one line of times. 14 pt margins (HIG), under 160 pt tall.
private struct FlightPhotoLockScreen: View {
  let m: LiveModel
  private var landLocal: String { (m.a.arriveTime ?? "").split(separator: " ").first.map(String.init) ?? "" }
  private var goal: Date { max(Date(), m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate)) }
  private var flightNo: String { m.a.flightCode?.components(separatedBy: " · ").first ?? "" }
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      // 1. header: airline mark + flight number, the small StayOdds key on the right
      HStack(spacing: 7) {
        if let logo = liveLogo(m.a.airlineLogoKey) {
          BareLogo(image: logo, height: 15)
        }
        Text(flightNo).font(.system(size: 13, weight: .bold)).foregroundStyle(.white.opacity(0.85))
        Spacer(minLength: 4)
      }
      // 2. the route, big, with the landing time on flaps
      HStack(alignment: .bottom) {
        HStack(spacing: 7) {
          Text(m.a.fromCode ?? "").font(.system(size: 30, weight: .black))
          Image(systemName: "airplane").font(.system(size: 17, weight: .black)).foregroundStyle(LiveBrand.amber)
          Text(m.a.toCode ?? "").font(.system(size: 30, weight: .black))
        }
        .foregroundStyle(.white)
        .lineLimit(1).minimumScaleFactor(0.8)
        Spacer(minLength: 6)
        if !landLocal.isEmpty {
          VStack(alignment: .trailing, spacing: 2) {
            Text("LANDS").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.75))
            FlapText(text: landLocal, size: 19)
          }
        }
      }
      // 3. one progress bar with the plane riding on it
      PlaneBar(m: m)
      // 4. one line: the live countdown, then home time
      HStack(spacing: 6) {
        Text(m.beforeDeparture ? "Departs in" : "Lands in").font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
        FlightCountdown(goal: goal)
          .font(.system(size: 13, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(m.statusColor)
          .frame(maxWidth: 70, alignment: .leading)
        if let home = m.s.homeArrive {
          Text("· \(home.replacingOccurrences(of: " at home", with: " home"))").font(.system(size: 13, weight: .medium))
            .foregroundStyle(.white.opacity(0.75)).lineLimit(1).minimumScaleFactor(0.7)
        }
        Spacer(minLength: 0)
      }
    }
    .padding(14)
  }
}

@available(iOS 16.2, *)
/// The StayOdds key mark on its own (HIG: a logo mark, not the whole app icon)
private struct StayOddsKey: View {
  var size: CGFloat
  var body: some View {
    if let key = liveFit(SharedArtwork.bundled("stayodds-key", ext: "png"), maxPx: 96) {
      Image(uiImage: key).resizable().scaledToFit().frame(width: size, height: size)
    } else {
      Image(systemName: "key.fill").font(.system(size: size * 0.8, weight: .bold)).foregroundStyle(LiveBrand.coral)
    }
  }
}

@available(iOS 16.2, *)
/// A thin bar that fills from take-off to landing with the plane on its leading edge
private struct PlaneBar: View {
  let m: LiveModel
  var body: some View {
    GeometryReader { g in
      ZStack(alignment: .leading) {
        Capsule().fill(Color.white.opacity(0.28)).frame(height: 4)
        // the plane as its own badge at the end of the flown line, in the flight colour (Oliver 20 Dec)
        Capsule().fill(m.statusColor).frame(width: max(0, min(g.size.width - 20, g.size.width * m.progress - 10) - 3), height: 4)
        ZStack {
          Circle().fill(Color.black).frame(width: 22, height: 22)
          Circle().fill(m.badgeColor).frame(width: 18, height: 18)
          Image(systemName: "airplane").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
        }
        .offset(x: min(g.size.width - 22, max(0, g.size.width * m.progress - 11)))
      }
      .frame(height: 22)
    }
    .frame(height: 22)
  }
}

@available(iOS 16.2, *)
private struct FlightLockScreen: View {
  let m: LiveModel
  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 6) {
        // the airline's and the aircraft maker's own logos instead of a generic plane, when bundled
        if liveLogo(m.a.airlineLogoKey) != nil || liveLogo(m.a.aircraftLogoKey) != nil {
          FlightLogoStrip(airlineKey: m.a.airlineLogoKey, aircraftKey: m.a.aircraftLogoKey, aircraft: nil, height: 15)
        } else {
          Image(systemName: "airplane")
            .font(.system(size: 11, weight: .black))
            .foregroundStyle(LiveBrand.apricot)
        }
        Text([m.a.flightCode, m.a.tripName.replacingOccurrences(of: " · demo", with: "")].compactMap { $0 }.joined(separator: " · ").uppercased())
          .font(.system(size: 11, weight: .heavy))
          .foregroundStyle(LiveBrand.apricot)
          .lineLimit(1).minimumScaleFactor(0.7)
        Spacer(minLength: 4)
        if m.s.hasStarlink { StatusPill(text: "Starlink", color: LiveBrand.emerald) }
        StatusPill(text: m.isDemo ? "Demo" : (m.beforeDeparture ? m.statusText : "In the air"), color: m.isDemo ? LiveBrand.coral : m.beforeDeparture ? m.statusColor : LiveBrand.emerald)
      }
      HStack(alignment: .center, spacing: 10) {
        CodeBlock(code: m.a.fromCode ?? "", time: m.a.departTime, city: m.a.fromCity, alignment: .leading)
        FlightPath(progress: m.progress, depart: m.depart, arrive: m.arrive)
        CodeBlock(code: m.a.toCode ?? "", time: m.a.arriveTime, city: m.a.toCity, alignment: .trailing)
      }
      HStack(alignment: .firstTextBaseline) {
        VStack(alignment: .leading, spacing: 0) {
          Text(m.beforeDeparture ? "DEPARTS IN" : "LANDS IN")
            .font(.system(size: 11, weight: .heavy))
            .foregroundStyle(LiveBrand.sand)
          FlightCountdown(goal: m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate))
            .font(.system(size: 20, weight: .black, design: .rounded))
            .foregroundStyle(m.statusColor)
            .monospacedDigit()
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          if let home = m.s.homeArrive {
            Text(home)
              .font(.system(size: 11, weight: .bold))
              .foregroundStyle(LiveBrand.peach)
              .lineLimit(1).minimumScaleFactor(0.7)
          }
          if let odds = m.s.stayOdds {
            Text(m.a.title.contains("→") ? "Next stay · \(odds)%" : "\(m.a.title) · \(odds)%")
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(.white.opacity(0.8))
              .lineLimit(1).minimumScaleFactor(0.7)
          }
        }
      }
    }
    .padding(14)
  }
}

@available(iOS 16.2, *)
private struct StayLockScreen: View {
  let m: LiveModel
  var body: some View {
    HStack(spacing: 12) {
      ZStack(alignment: .bottomLeading) {
        if let img = m.photo {
          Image(uiImage: img).resizable().scaledToFill()
        } else {
          LiveBrand.coral.opacity(0.3)
        }
        if let odds = m.s.stayOdds {
          Text("\(odds)%")
            .font(.system(size: 18, weight: .black, design: .rounded))
            .foregroundStyle(LiveBrand.apricot)
            .shadow(color: .black.opacity(0.7), radius: 2)
            .padding(6)
        }
      }
      .frame(width: 84, height: 84)
      .clipShape(RoundedRectangle(cornerRadius: 16))
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 5) {
          if m.isFlight, let logo = liveLogo(m.a.airlineLogoKey) {
            BareLogo(image: logo, height: 15)
          } else {
            Image(systemName: m.isFlight ? "airplane" : "car.fill")
              .font(.system(size: 11, weight: .black))
          }
          Text(m.a.tripName.uppercased()).font(.system(size: 11, weight: .heavy)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .foregroundStyle(LiveBrand.apricot)
        LiveTitle(m.a.title, 16)
        Text(m.s.subtitle)
          .font(.system(size: 11.5, weight: .semibold))
          .foregroundStyle(.white.opacity(0.75))
          .lineLimit(1).minimumScaleFactor(0.7)
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(m.s.statusLabel.uppercased())
            .font(.system(size: 11, weight: .heavy))
            .foregroundStyle(LiveBrand.sand)
          FlightCountdown(goal: m.s.targetDate, ticks: true)
            .font(.system(size: 18, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .monospacedDigit()
          if let n = m.a.nights {
            Spacer()
            HStack(spacing: 3) {
              ForEach(0..<min(n, 7), id: \.self) { _ in
                Circle().fill(LiveBrand.apricot).frame(width: 5, height: 5)
              }
            }
          }
        }
      }
      Spacer(minLength: 0)
    }
    .padding(12)
  }
}

@available(iOS 16.2, *)
private struct InfoCell: View {
  let label: String
  let value: String
  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(label).font(.system(size: 11, weight: .heavy)).foregroundStyle(LiveBrand.sand)
      Text(value).font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(.white).minimumScaleFactor(0.6).lineLimit(1)
    }
  }
}

/// Last 45 minutes before take-off (approved 4 Dec, Apple way): the gate is the one big thing; seat, terminal and
/// the countdown on one line beside it. Same header as the calm flight card.
@available(iOS 16.2, *)
private struct BoardingLockScreen: View {
  let m: LiveModel
  private var flightNo: String { m.a.flightCode?.components(separatedBy: " · ").first ?? "" }
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 7) {
        if let logo = liveLogo(m.a.airlineLogoKey) { BareLogo(image: logo, height: 15) }
        Text(flightNo).font(.system(size: 13, weight: .bold)).foregroundStyle(.white.opacity(0.85))
        Text("\(m.a.fromCode ?? "") → \(m.a.toCode ?? "")").font(.system(size: 13, weight: .bold)).foregroundStyle(.white.opacity(0.7))
        Spacer(minLength: 4)
        if m.isDemo { StatusPill(text: "Demo") }
      }
      HStack(alignment: .bottom) {
        VStack(alignment: .leading, spacing: 0) {
          Text("GATE").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.75))
          Text(m.s.gate ?? "—").font(.system(size: 40, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.emerald)
            .lineLimit(1).minimumScaleFactor(0.6)
        }
        Spacer(minLength: 8)
        VStack(alignment: .trailing, spacing: 3) {
          Text([m.a.seat.map { "Seat \($0)" }, m.a.terminal.map { "Terminal \($0)" }].compactMap { $0 }.joined(separator: " · "))
            .font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).lineLimit(1).minimumScaleFactor(0.7)
          HStack(spacing: 5) {
            Text("Departs in").font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
            FlightCountdown(goal: m.depart ?? m.s.targetDate)
              .font(.system(size: 17, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.amber).monospacedDigit()
              .frame(maxWidth: 76, alignment: .trailing)
          }
        }
      }
    }
    .padding(14)
  }
}

/// After landing: "Welcome to Bangkok", the landing time and the hotel, tap for directions.
@available(iOS 16.2, *)
private struct LandedLockScreen: View {
  let m: LiveModel
  var body: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 5) {
          Image(systemName: "airplane.arrival").font(.system(size: 11, weight: .black))
          Text("LANDED · \(m.a.flightCode ?? "")").font(.system(size: 11, weight: .heavy)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .foregroundStyle(LiveBrand.emerald)
        Text("Welcome to \(m.a.toCity ?? m.a.toCode ?? "")")
          .font(.system(size: 22, weight: .black)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
        if let t = m.a.arriveTime {
          Text("Landed \(t) local\(m.s.homeArrive.map { " · \($0)" } ?? "")")
            .font(.system(size: 12, weight: .semibold)).foregroundStyle(LiveBrand.peach).lineLimit(1).minimumScaleFactor(0.7)
        }
        HStack(spacing: 5) {
          Image(systemName: "location.fill").font(.system(size: 11, weight: .bold))
          Text(m.a.title.contains("→") ? "Tap for directions to your hotel" : "\(m.a.title)\(m.s.stayOdds.map { " · \($0)%" } ?? "") · tap for directions")
            .font(.system(size: 11.5, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .foregroundStyle(.white.opacity(0.85))
      }
      Spacer(minLength: 0)
    }
    .padding(14)
  }
}

/// At the hotel: "Night 1 of 3", the score and the countdown to check-out, nights as dots.
@available(iOS 16.2, *)
private struct NightsLockScreen: View {
  let m: LiveModel
  var body: some View {
    let n = max(1, m.a.nights ?? 1)
    let i = min(n, max(1, m.s.nightIndex ?? 1))
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 6) {
        // the hotel's own logo in white on the photo, as in the mock-up (Soneva on the Night 2 of 3 card)
        if let logo = liveWideLogo(m.a.hotelLogoKey) {
          HotelPlate(key: m.a.hotelLogoKey, logo: logo, height: 19, maxWidth: 84)
        } else {
          Image(systemName: "moon.stars.fill").font(.system(size: 11, weight: .black)).foregroundStyle(LiveBrand.apricot)
        }
        // never "GRAND ASI…" (Oliver: no truncation): the trip name goes first when it doesn't fit, then "NIGHT 1 OF 3"
        ViewThatFits(in: .horizontal) {
          Text("NIGHT \(i) OF \(n) · \(m.a.tripName.uppercased())").fixedSize()
          Text("NIGHT \(i) OF \(n)").fixedSize()
          Text("NIGHT \(i)/\(n)").fixedSize()
        }
        .font(.system(size: 11, weight: .heavy)).foregroundStyle(LiveBrand.apricot)
        Spacer()
        if let odds = m.s.stayOdds {
          // narrow Lock Screens (the Duo closed): "94%" alone rather than a cut-off "94% STAYO…"
          ViewThatFits(in: .horizontal) {
            StatusPill(text: "\(odds)% StayOdds")
            StatusPill(text: "\(odds)%")
          }.layoutPriority(1)
        }
      }
      LiveTitle(m.a.title, 20)
      HStack(alignment: .center) {
        HStack(spacing: 5) {
          ForEach(1...min(n, 10), id: \.self) { k in
            Capsule().fill(k <= i ? LiveBrand.coral : Color.white.opacity(0.25)).frame(width: k == i ? 18 : 8, height: 8)
          }
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text(m.s.statusLabel.uppercased()).font(.system(size: 11, weight: .heavy)).foregroundStyle(LiveBrand.sand)
          StayCountdown(goal: m.s.targetDate)
            .font(.system(size: 18, weight: .black, design: .rounded)).foregroundStyle(.white).monospacedDigit()
            .multilineTextAlignment(.trailing)
        }
      }
    }
    .padding(14)
  }
}

/// No flight or drive planned: "Checking in at …" over a big photo of the hotel, its score and the countdown to check-in.
@available(iOS 16.2, *)
private struct CheckInLockScreen: View {
  let m: LiveModel
  var body: some View {
    let n = m.a.nights ?? 0
    VStack(alignment: .leading, spacing: 5) {
      HStack(spacing: 6) {
        if let logo = liveWideLogo(m.a.hotelLogoKey) {
          HotelPlate(key: m.a.hotelLogoKey, logo: logo, height: 19, maxWidth: 84)
        } else {
          Image(systemName: "key.fill").font(.system(size: 11, weight: .black)).foregroundStyle(LiveBrand.apricot)
        }
        ViewThatFits(in: .horizontal) {
          Text("CHECK-IN · \(m.a.tripName.uppercased())").fixedSize()
          Text("CHECK-IN").fixedSize()
        }
        .font(.system(size: 11, weight: .heavy)).foregroundStyle(LiveBrand.apricot)
        Spacer(minLength: 4)
        if let odds = m.s.stayOdds {
          Text("\(odds)%")
            // N56 (Oliver 5 Dec): the score in colour, no box over the photo
            .font(.system(size: 18, weight: .black, design: .rounded))
            .foregroundStyle(LiveBrand.apricot)
            .shadow(color: .black.opacity(0.5), radius: 2)
        }
      }
      Text("Checking in at")
        .font(.system(size: 12, weight: .semibold)).foregroundStyle(LiveBrand.sand)
      LiveTitle(m.a.title, 21)
      HStack(alignment: .firstTextBaseline) {
        Text(m.s.subtitle).font(.system(size: 11.5, weight: .semibold)).foregroundStyle(.white.opacity(0.8)).lineLimit(1).minimumScaleFactor(0.7)
        Spacer()
        StayCountdown(goal: m.s.targetDate)
          .font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.apricot).monospacedDigit()
          .multilineTextAlignment(.trailing) // timer text takes all the width it can; keep the digits on the right
      }
      if n > 0 {
        HStack(spacing: 4) {
          ForEach(0..<min(n, 10), id: \.self) { _ in Circle().fill(Color.white.opacity(0.6)).frame(width: 5, height: 5) }
          Text("\(n) \(n == 1 ? "night" : "nights")").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.75))
        }
      }
    }
    .padding(14)
  }
}

// MARK: N84 journey design (Oliver 9 Dec 2026): one layout from the airport to the hotel
// A coloured edge says the status at a glance (green on time, amber or red when late, blue in the air, apricot at
// the hotel); the one fact you need right now is big (departure time, gate, new time, baggage belt); the rest sits
// in the same tiles along the bottom all the way through. Mock-up: promo-artwork/live-activity-mockups/combined.png

@available(iOS 16.2, *)
private struct JTile<V: View>: View {
  let label: String
  let value: V
  /// where the tile sits in its column: the island lines its outer tiles up under the airports above (Oliver 20 Dec:
  /// "UK now ... surely it should be under the BKK arrival time")
  var align: HorizontalAlignment = .leading
  /// Oliver 10 Dec: the held-open island is the Lock Screen card, so it uses this same tile, a little tighter, on black
  @Environment(\.jIsland) private var island
  init(_ label: String, align: HorizontalAlignment = .leading, @ViewBuilder value: () -> V) { self.label = label; self.align = align; self.value = value() }
  private var frameAlign: Alignment { align == .trailing ? .trailing : align == .center ? .center : .leading }
  var body: some View {
    VStack(alignment: align, spacing: island ? 0 : 1) {
      // plain columns, no line and no boxes, like an airline's own card: no shaded boxes (Oliver 19 Dec, LOT's
      // "DEPARTS 20:15 · TERM A · GATE 15N" looks much better than grey tiles)
      Text(label.uppercased()).font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand)
        .lineLimit(1).minimumScaleFactor(0.8)
      value
        .font(.system(size: island ? 15 : 20, weight: .black, design: .rounded)).monospacedDigit()
        // a live clock or timer reserves room for its widest value, so it is pushed to the tile's edge too, or "02:51"
        // stopped short of the right edge under BKK
        .multilineTextAlignment(align == .trailing ? .trailing : align == .center ? .center : .leading)
        .frame(maxWidth: .infinity, alignment: frameAlign)
        .lineLimit(1).minimumScaleFactor(0.6)
    }
    .frame(maxWidth: .infinity, alignment: frameAlign)
    .padding(.vertical, island ? 1 : 2)
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// true inside the held-open Dynamic Island: the shared journey pieces draw a little smaller there
private struct JIslandKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
  var jIsland: Bool {
    get { self[JIslandKey.self] }
    set { self[JIslandKey.self] = newValue }
  }
}

@available(iOS 16.2, *)
private struct JText: View {
  let text: String
  var tint: Color = .white
  init(_ text: String, tint: Color = .white) { self.text = text; self.tint = tint }
  var body: some View { Text(text).foregroundStyle(tint) }
}

/// A live countdown sized for a tile or a line: it reserves room for its widest value, so it gets a fixed frame.
@available(iOS 16.2, *)
private struct JTimer: View {
  let goal: Date
  let size: CGFloat
  var width: CGFloat = 86
  /// the flight colour: green on time, amber 15+ min late, red 45+ (Oliver 20 Dec: "those colors should be used with the
  /// times, not just white")
  var tint: Color = .white
  var body: some View {
    // a fixed width: Apple's live timer asks for far more room than it draws, so with only a maximum the one-line
    // "to Bangkok 32°  in 2:57:53" never fitted and fell back to two lines (20 Dec)
    FlightCountdown(goal: goal, size: size, most: width)
      .monospacedDigit().foregroundStyle(tint)
  }
}

@available(iOS 16.2, *)
private struct JStatus: View {
  let text: String
  let color: Color
  var body: some View {
    HStack(spacing: 5) {
      Circle().fill(color).frame(width: 7, height: 7)
      Text(text).font(.system(size: 12, weight: .heavy)).foregroundStyle(color).lineLimit(1)
    }
    .padding(.horizontal, 8).padding(.vertical, 4)
    .background(color.opacity(0.17), in: Capsule())
    .fixedSize().layoutPriority(2)
  }
}

/// The airline's own logo, in its colours, in ONE white box of the same size for every airline (Oliver, 29 Dec 2026: "I don't
/// want to open it and have different size logos"): AEROMEXICO took a third of the line and cut "MEX", and JAPAN AIRLINES
/// pushed the whole card off both sides. No logo, or one too long and thin to read in the box: the airline's name.
@available(iOS 16.2, *)
private struct AirlinePlate: View {
  let key: String?
  private static let box = CGSize(width: 56, height: 14)
  private var logo: UIImage? {
    guard let l = liveWideLogo(key), l.size.height > 0 else { return nil }
    return l.size.width / l.size.height > 10 && name != nil ? nil : l
  }
  private var name: String? { key.flatMap { airlineNames[$0.replacingOccurrences(of: "airline_", with: "").uppercased()] } }
  var body: some View {
    if let logo {
      Image(uiImage: logo).resizable().interpolation(.high).scaledToFit().frame(width: Self.box.width, height: Self.box.height)
        .padding(.horizontal, 5).padding(.vertical, 4)
        .background(Color.white, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
        .fixedSize()
    } else if let name {
      Text(name).font(.system(size: 13, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
    } else {
      Image(systemName: "airplane").font(.system(size: 12, weight: .black)).foregroundStyle(LiveBrand.sand)
    }
  }
}

@available(iOS 16.2, *)
private struct JHeader: View {
  let m: LiveModel
  var route = true
  /// flights saved without a logo still name their airline: "AM 8" and "TG917" are AM and TG. Three letters ("DAL12") are
  /// left alone, or the first two could name another airline.
  private var airline: String? {
    if let k = m.a.airlineLogoKey { return k }
    guard let word = m.flightNo.split(separator: " ").first, word.count >= 2, word.dropFirst(2).allSatisfy(\.isNumber) else { return nil }
    return "airline_\(word.prefix(2).lowercased())"
  }
  private func part(_ text: String) -> some View {
    HStack(spacing: 7) { AirlinePlate(key: airline); Text(text).lineLimit(1) }
  }
  /// "AM 8 · LHR → MEX"; where that is too long "AM 8 → MEX", then "AM 8": never cut off with dots
  /// (Oliver, 29 Dec 2026: MEX was cut on a folded Duo). The three wordings always differ: ViewThatFits stops the process
  /// on two alike.
  @ViewBuilder private var line: some View {
    let from = m.a.fromCode ?? "", to = m.toCode ?? "", no = m.flightNo
    if route, !no.isEmpty, !from.isEmpty, !to.isEmpty {
      ViewThatFits(in: .horizontal) {
        part("\(no) · \(from) → \(to)")
        part("\(no) → \(to)")
        part(no)
      }
    } else {
      // N136: no flight number saved -> just the route, never "· KEF → LHR" (Oliver 13 Dec)
      part(route ? [no.isEmpty ? nil : no, "\(from) → \(to)"].compactMap { $0 }.joined(separator: " · ") : no).minimumScaleFactor(0.7)
    }
  }
  var body: some View {
    HStack(spacing: 7) {
      line.font(.system(size: 13, weight: .bold)).foregroundStyle(.white.opacity(0.75)).lineLimit(1).layoutPriority(1)
      Spacer(minLength: 0)
      if m.isDemo {
        Text("DEMO").font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand).fixedSize()
      }
      TurnsAt(goal: m.phase == "boarding" && m.landsAfterLeaving != nil ? m.depart : nil, align: .trailing) { JStatus(text: m.statusText, color: m.statusColor) } after: { JStatus(text: "Scheduled", color: m.statusColor) }
    }
  }
}

/// N367: one thing until `goal` and another from then on, in the same place, with nobody drawing the card again: with no internet and
/// StayOdds closed Apple draws it once more only, and that is for the landing. Apple's own timer bar, which moves by itself, is the mask:
/// it fills (or empties) in the second after `goal`. Its faint track is why there are three. Seen working on iOS 27's Lock Screen and island; before
/// that the first thing simply stays, as it always did.
@available(iOS 16.2, *)
private struct TurnsAt<Before: View, After: View>: View {
  let goal: Date?
  var align: Alignment = .leading
  @ViewBuilder let before: () -> Before
  @ViewBuilder let after: () -> After
  private func step(_ goal: Date, _ first: Bool) -> some View {
    ProgressView(timerInterval: goal...goal.addingTimeInterval(1), countsDown: first) { EmptyView() } currentValueLabel: { EmptyView() }
      .progressViewStyle(.linear).tint(.black).padding(.horizontal, -8).scaleEffect(y: 30)
  }
  var body: some View {
    if #available(iOS 27.0, *), let goal, goal > Date() {
      before().mask { step(goal, true) }.mask { step(goal, true) }.mask { step(goal, true) }
        .overlay(alignment: align) { after().mask { step(goal, false) }.mask { step(goal, false) }.mask { step(goal, false) }.accessibilityHidden(true) }
    } else { before() }
  }
}

/// The big fact: a small label over one big value, a short note or two beside it.
@available(iOS 16.2, *)
private struct JHero<Side: View>: View {
  let label: String
  let value: String
  var tint: Color = .white
  var size: CGFloat = 42
  let side: Side
  init(_ label: String, _ value: String, tint: Color = .white, size: CGFloat = 42, @ViewBuilder side: () -> Side) {
    self.label = label; self.value = value; self.tint = tint; self.size = size; self.side = side()
  }
  @Environment(\.jIsland) private var island
  @Environment(\.jTight) private var tight
  var body: some View {
    HStack(alignment: .bottom, spacing: island ? 10 : 14) {
      VStack(alignment: .leading, spacing: 0) {
        Text(label).font(.system(size: 11, weight: .heavy)).kerning(0.9).foregroundStyle(LiveBrand.sand)
        Text(value).font(.system(size: island ? size * 0.62 : size * [1, 0.86, 0.74, 0.7][tight], weight: .black, design: .rounded)).monospacedDigit()
          .foregroundStyle(tint).lineLimit(1).minimumScaleFactor(0.55)
          .shadow(color: tint == .white ? .clear : tint.opacity(0.35), radius: 8)
      }
      .layoutPriority(1)
      // the facts beside the big value on one line when they fit ("Departs 21:35  in 24:48"), stacked only when they
      // don't (Oliver 20 Dec: "you don't need to have [them] on separate lines ... so much space wasted")
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline, spacing: island ? 7 : 10) { side }.fixedSize()
        VStack(alignment: .leading, spacing: island ? 0 : 2) { side }
      }
        .font(.system(size: island ? 13.5 : 15, weight: .semibold)).foregroundStyle(LiveBrand.sand)
        .lineLimit(1).minimumScaleFactor(0.7)
        .padding(.bottom, island ? 3 : 6)
        // ahead of the spacer, which otherwise took half the room and forced the lines onto two
        .layoutPriority(0.5)
      Spacer(minLength: 0)
    }
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// In the air: the two airports with their times and a line that fills with the flight.
@available(iOS 16.2, *)
private struct JRoute: View {
  let m: LiveModel
  @Environment(\.jIsland) private var island
  @Environment(\.jTight) private var tight
  /// the codes' own size: the line and the plane stand level with them
  private var code: CGFloat { island ? 22 : [30, 27, 24, 22][tight] }
  private func bar(_ fresh: Bool) -> some View {
      GeometryReader { g in
        let p = max(0.04, min(0.96, m.progress))
        ZStack(alignment: .leading) {
          Capsule().fill(Color.white.opacity(0.16)).frame(height: 3)
          // N140 (Oliver 13 Dec: "why can't we put a plane which moves?"): a Live Activity can't move a picture by itself,
          // only Apple's timer bar moves between updates. So: with signal (an update in the last 15 minutes, Supabase
          // pushes every 5) the bar stops at the plane and the plane moves with each push; once updates stop (no Wi-Fi)
          // the card goes stale and Apple's moving bar takes over with no plane left behind.
          let inAir = !m.beforeDeparture && m.depart != nil && m.arrive != nil && m.arrive! > m.depart! && m.arrive! > m.now
          if inAir && !fresh, let d = m.depart, let r = m.arrive {
            ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
              .progressViewStyle(.linear).tint(m.statusColor).frame(height: 3)
          } else {
            // the flown line stops short of the plane's badge, so the plane is an icon at its end, not drawn into it
            // (Oliver 20 Dec: "separate it so it's not part of the line but an icon at the end")
            Capsule().fill(m.statusColor).frame(width: max(0, min(g.size.width - 20, g.size.width * p - 10) - 3), height: 3)
          }
          if !inAir || fresh {
            ZStack {
              Circle().fill(Color.black).frame(width: 22, height: 22)
              Circle().fill(m.badgeColor).frame(width: 18, height: 18)
              Image(systemName: "airplane").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
            }
            .offset(x: min(g.size.width - 22, max(0, g.size.width * p - 11)))
          }
        }
        .frame(height: 22).frame(maxHeight: .infinity, alignment: .center)
      }
  }
  var body: some View {
    // from the top, so the two airport codes are level whatever stands under them (29 Dec 2026: BKK had two lines under
    // it and LHR one, and from the bottom LHR hung lower)
    HStack(alignment: .top, spacing: 10) {
      VStack(alignment: .leading, spacing: island || tight > 0 ? 0 : 2) {
        Text(m.a.fromCode ?? "").font(.system(size: island ? 22 : [30, 27, 24, 22][tight], weight: .black)).foregroundStyle(.white)
        if !m.departClock.isEmpty {
          Text("\(m.beforeDeparture ? "leaves" : m.heardUp || m.isDemo ? "left" : "due") \(m.leftClock)").font(.system(size: island ? 15 : tight > 2 ? 12 : 13, weight: .semibold)).foregroundStyle(LiveBrand.sand).monospacedDigit()
        }
        // the time back home now, live, under the departure (the landing side has home's landing time)
        if !island, let tz = m.homeZone {
          HStack(spacing: 3) {
            Text("\(m.homeName) now").foregroundStyle(LiveBrand.sand)
            HomeNow(tz: tz).foregroundStyle(.white).fontWeight(.bold)
          }
          .font(.system(size: tight > 2 ? 12 : 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
        }
      }
      .layoutPriority(m.homeZone == nil ? 0 : 1)
      // the plane where it is while the word is new, then Apple's own moving bar
      TurnsAt(goal: m.fresh && !m.isDemo && !m.beforeDeparture && m.arrive.map { m.wordHolds < $0 } ?? false ? m.wordHolds : nil) { bar(m.fresh) } after: { bar(false) }
      .frame(height: 22)
      .padding(.top, max(0, (code * 1.193 - 22) / 2))
      VStack(alignment: .trailing, spacing: island || tight > 0 ? 0 : 2) {
        Text(m.toCode ?? "").font(.system(size: island ? 22 : [30, 27, 24, 22][tight], weight: .black)).foregroundStyle(.white)
        if !m.arriveClock.isEmpty {
          // while it is only due, the landing is the big "Due to land" below, and is not said twice
          if m.phase != "due" || m.timerToLanding != nil {
          (Text(m.phase == "due" ? "due " : "lands ").foregroundColor(LiveBrand.sand)
           + Text(m.arriveClock).foregroundColor(m.statusColor).fontWeight(.bold)
           + Text(LiveModel.dayTag(m.s.arriveNew ?? m.a.arriveTime).map { " \($0)" } ?? "").foregroundColor(LiveBrand.sand))
            // in the island the landing is as big as the tiles below, so home's clock is never bigger (Oliver 20 Dec)
            .font(.system(size: island ? 15 : tight > 2 ? 12 : 13, weight: .semibold)).monospacedDigit().lineLimit(1)
          }
          // your home clock right under the landing, always (Oliver 19 Dec: "the local time where you are from showing at
          // all times ... during the flight")
          if !island, let home = m.homeClockIfDifferent {
            (Text(home).foregroundColor(.white).fontWeight(.bold) + Text(" at home").foregroundColor(LiveBrand.sand))
              .font(.system(size: tight > 2 ? 12 : 13, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
          }
        }
      }
      .layoutPriority(m.homeZone == nil ? 0 : 1)
    }
  }
}

/// N250 (Oliver 27 Dec 2026: "the height information and the speed information... if that means adding a line of text, then
/// do that"): "Over Türkiye  ↗ 36,000 ft  560 mph  1,240 mi to go". Each fact whole; the last ones go when there is no room.
@available(iOS 16.2, *)
private struct JPlane: View {
  let p: PlaneHeard
  /// the moment the card is drawn for
  let now: Date
  /// how far is left, unless it is going somewhere else now
  var toGo = true
  var size: CGFloat = 13
  private func line(_ n: Int, _ size: CGFloat) -> some View {
    let old = p.old(now), climb = p.climbM ?? 0
    return HStack(spacing: 0) {
      if let place = p.place(now), n != 2 { Text(place).foregroundStyle(.white).fontWeight(.bold); if n > 0 { Spacer(minLength: 9) } }
      if n > 0, let h = p.height {
        HStack(spacing: 2) {
          if !old, abs(climb) >= 90 { Image(systemName: climb > 0 ? "arrow.up.right" : "arrow.down.right").font(.system(size: size * 0.78, weight: .black)).foregroundStyle(LiveBrand.apricot) }
          Text(h).foregroundStyle(.white)
        }
      }
      if n > 1, let s = p.speed { Spacer(minLength: 9); Text(s).foregroundStyle(.white) }
      if n > 3, !old, toGo, let g = p.toGo { Spacer(minLength: 9); Text(g).foregroundStyle(LiveBrand.sand) }
    }
    .font(.system(size: size, weight: .semibold)).monospacedDigit().lineLimit(1).fixedSize(horizontal: false, vertical: true)
  }
  /// only the lines that say something, each once: ViewThatFits stops on two alike or an empty one
  private var choices: [(n: Int, size: CGFloat)] {
    let old = p.old(now), place = p.place(now) != nil, h = p.height != nil, s = p.speed != nil, g = !old && toGo && p.toGo != nil
    var seen = Set<String>(), out: [(n: Int, size: CGFloat)] = []
    for (n, z) in [(4, size), (4, size - 1), (3, size), (3, size - 1), (1, size)] + (old ? [] : [(2, size)]) + [(0, size - 1)] {
      let has = [place && n != 2, h && n > 0, s && n > 1, g && n > 3]
      if has.contains(true), seen.insert("\(has)\(z)").inserted { out.append((n, z)) }
    }
    return out
  }
  var body: some View {
    // n: 4 everything, 3 without the way to go, 1 place and height, 2 height and speed, 0 the place alone
    let all = choices
    if p.old(now), p.place(now) == nil { PlaneLine(p, now: now, size: size, weight: .semibold).foregroundStyle(.white) }
    else if !all.isEmpty {
      ViewThatFits(in: .horizontal) { ForEach(all.indices, id: \.self) { i in line(all[i].n, all[i].size) } }
        .accessibilityElement(children: .ignore).accessibilityLabel(p.lines(now).first ?? "")
    }
  }
}

/// where the plane is, and from a while after it was heard the same with its time: "Over the North Sea at 19:34"
@available(iOS 16.2, *)
private struct PlaneRow: View {
  let m: LiveModel
  let p: PlaneHeard
  var body: some View {
    let old = Date(timeIntervalSince1970: p.at / 1000 + 20 * 60), later = p.current(old)
    TurnsAt(goal: p.old(m.now) || later == nil ? nil : old) { JPlane(p: p, now: m.now, toGo: !m.diverted) } after: { if let later { JPlane(p: later, now: old, toGo: false) } }
  }
}

/// How much the Lock Screen flight card is squeezed: 0 as drawn, 1 to 3 smaller (see Under160; 3 since N250, for home's clock and the plane's line together).
private struct JTightKey: EnvironmentKey { static let defaultValue = 0 }
private extension EnvironmentValues { var jTight: Int { get { self[JTightKey.self] } set { self[JTightKey.self] = newValue } } }

/// iOS cuts a Lock Screen card off at 160 pt. The flight card passed it with a belt number, or with home's clock under
/// the route, so what is inside always hears "160 at most" and a ViewThatFits picks the first size that is whole.
@available(iOS 16.2, *)
private struct Under160: Layout {
  private func ask(_ p: ProposedViewSize) -> ProposedViewSize { ProposedViewSize(width: p.width, height: min(p.height ?? 160, 160)) }
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { subviews.first?.sizeThatFits(ask(proposal)) ?? .zero }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: min(max(bounds.height, 0), 160)))
  }
}

/// Every flight stage on the Lock Screen: before, boarding, delayed, cancelled, in the air, landed.
@available(iOS 16.2, *)
private struct FlightJourneyLockScreen: View {
  let m: LiveModel
  /// Oliver 10 Dec: the held-open island shows this same card. Its header (airline, route, status) sits beside and
  /// under the camera, so the island draws only the big fact and the tiles from here.
  var island = false
  private var departGoal: Date { m.depart ?? m.s.targetDate }
  /// "in 1:57:53", left out for the last few minutes
  /// (`alone`: nothing else stands beside the big value, and that place may not be empty)
  @ViewBuilder private func inTime(alone: Bool = false) -> some View {
    if m.leavesSoon { if alone { Text("Leaves soon") } } else {
      // from take-off on, the landing stands there (or nothing, when a tile below says it): a timer nobody draws again would stand at
      // 0:00 for the whole flight
      let said = facts.contains { $0.label == "Lands" }
      TurnsAt(goal: m.landsAfterLeaving == nil ? nil : m.depart) {
        HStack(spacing: 4) { Text("in"); JTimer(goal: departGoal, size: island ? 13.5 : 15, width: 150, tint: m.statusColor) }
      } after: { if !said { (Text("lands ") + Text(m.landsAfterLeaving ?? "").foregroundColor(m.statusColor).bold()).lineLimit(1).fixedSize() } }
    }
  }
  var body: some View {
    if island {
      VStack(alignment: .leading, spacing: 3) {
        hero
        tiles
        if let p = m.plane { PlaneRow(m: m, p: p).padding(.top, 1) }
      }
      .environment(\.jIsland, true)
    } else {
      Under160 { ViewThatFits(in: .vertical) { card(0); card(1); card(2); card(3) } }
    }
  }

  private func card(_ tight: Int) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      JHeader(m: m, route: m.phase != "air" && m.phase != "due")
      Spacer(minLength: [6, 4, 2, 1][tight])
      hero
      Spacer(minLength: [8, 5, 4, 2][tight])
      tiles
      if let p = m.plane { PlaneRow(m: m, p: p).padding(.top, [5, 3, 1, 0][tight]) }
    }
    .padding(.horizontal, 15).padding(.vertical, [13, 11, 9, 8][tight])
    .fixedSize(horizontal: false, vertical: true)
    .environment(\.jTight, tight)
  }

  @ViewBuilder private var hero: some View {
    if m.isCancelled {
      JHero("FLIGHT", "Cancelled", tint: LiveBrand.bad, size: 32) {
        Text("Check the airline")
        Text("for a new flight").foregroundStyle(.white)
      }
    } else if m.phase == "air" || m.phase == "due" {
      JRoute(m: m)
    } else if m.phase == "waiting" {
      JHero("WAITING TO TAKE OFF", m.leftClock.isEmpty ? m.toCity ?? m.toCode ?? "" : m.leftClock, tint: m.statusColor) {
        if let city = m.toCity ?? m.toCode { (Text("to ") + Text(city).foregroundColor(.white).bold() + (m.hasWx ? Text(" ") + m.wxValue.bold() : Text(""))) }
      }
    } else if m.phase == "landed" {
      if let belt = m.belt {
        JHero("BAGS", "Belt \(belt)", tint: m.statusColor) {
          if m.landedClock.isEmpty { Text("Landed") } else { (Text("Landed ") + Text(m.landedClock).foregroundColor(m.statusColor).bold()) }
          if let t = m.landTerminal { (Text("Terminal ") + Text(t).foregroundColor(.white).bold()) }
        }
      } else {
        JHero("WELCOME TO", m.toCity ?? m.toCode ?? "", size: 34) {
          if m.landedClock.isEmpty { Text("Landed") } else { (Text("Landed ") + Text(m.landedClock).foregroundColor(m.statusColor).bold()) }
          // home's clock on its own line, not in a grey box with nothing beside it (Oliver 19 Dec, Warsaw: "a lot of
          // empty space... might look better without the grey shaded area")
          if let tz = m.homeZone { HStack(spacing: 3) { Text("\(m.homeName) now"); HomeNow(tz: tz).foregroundStyle(.white).fontWeight(.bold) } }
          else if let home = m.homeClockIfDifferent { (Text("At home ") + Text(home).foregroundColor(.white).bold()) }
          if m.hasWx { m.wxLine }
          else if let t = m.landTerminal { (Text("Terminal ") + Text(t).foregroundColor(.white).bold()) }
        }
      }
    } else if m.isDelayed {
      JHero("NEW TIME", LiveModel.clock(m.s.departNew).isEmpty ? m.departClock : LiveModel.clock(m.s.departNew), tint: m.statusColor) {
        let was = !m.departClock.isEmpty && m.s.departNew != nil
        if was { (Text("was ") + Text(m.departClock).strikethrough()) }
        inTime(alone: !was)
      }
    } else if m.phase == "boarding", let gate = m.s.gate, !gate.isEmpty {
      JHero(m.gateWas.map { "NEW GATE · WAS \($0)" } ?? "GATE", gate, tint: LiveBrand.go) {
        if !m.departClock.isEmpty { (Text("Departs ") + Text(m.departClock).foregroundColor(m.statusColor).bold()) }
        inTime(alone: m.departClock.isEmpty)
      }
    } else {
      JHero(m.phase == "boarding" ? "BOARDING · DEPARTS" : "DEPARTS", m.departClock.isEmpty ? m.toCity ?? m.toCode ?? "" : m.departClock, tint: m.statusColor) {
        if let city = m.a.toCity { (Text("to ") + Text(city).foregroundColor(.white).bold() + (m.hasWx ? Text(" ") + m.wxValue.bold() : Text(""))) }
        inTime(alone: m.a.toCity == nil)
      }
    }
  }

  @ViewBuilder private var tiles: some View {
    HStack(alignment: .top, spacing: 12) {
      if m.phase == "air" || m.phase == "due" {
        if m.landingNow { JTile("Landing") { JText("Now") } }
        else if let goal = m.timerToLanding { JTile(m.phase == "due" ? "Due to land in" : "Lands in") { JTimer(goal: goal, size: island ? 15 : 20, width: 116, tint: m.statusColor).padding(.bottom, -4) }.frame(minWidth: goal.timeIntervalSinceNow > 3540 ? 116 : nil) }
        else if !m.arriveDay.isEmpty { JTile("Due to land") { JText(m.arriveDay, tint: m.statusColor) } }
        else if let to = m.toCity { JTile("Now going to") { Fit(to, island ? 15 : 20, .black, design: .rounded, least: 0.6).foregroundStyle(.white) } }
        if m.hasWx { JTile(m.a.toCity ?? "Weather", align: island ? .center : .leading) { m.wxValue } }
        else if let t = m.landTerminal { JTile("Arrival", align: island ? .center : .leading) { JText("T\(t)") } }
        else if let seat = m.a.seat { JTile("Seat", align: island ? .center : .leading) { JText(seat) } }
        // home's landing time sits under the route on the card (never twice), so the island keeps it as a tile, right
        // under BKK and its landing time
        if island, let tz = m.homeZone { JTile("\(m.homeName) now", align: .trailing) { HomeNow(tz: tz).foregroundStyle(.white) } }
        else if island, let home = m.homeClockIfDifferent { JTile("At home", align: .trailing) { JText(home) } }
        else if let odds = m.s.stayOdds, let hotel = m.a.hotelName { JTile("Then \(odds)%") { Fit(hotel, island ? 15 : 18, .black, design: .rounded, least: 0.6).foregroundStyle(.white) } }
      } else if m.phase == "landed" {
        // in the island the hotel and its score share one tile, so the name keeps the row's size (three tiles squeezed
        // "Capella Bangkok" smaller than the rest, Oliver 20 Dec)
        if island, let hotel = m.a.hotelName {
          JTile("Your hotel") {
            HStack(spacing: 6) {
              Fit(hotel, 15, .black, design: .rounded, least: 0.7).foregroundStyle(.white)
              if let odds = m.s.stayOdds { Text("\(odds)%").foregroundStyle(LiveBrand.apricot).fixedSize() }
            }
          }
        } else {
          if let hotel = m.a.hotelName { JTile("Your hotel") { Fit(hotel, 20, .black, design: .rounded, least: 0.65).foregroundStyle(.white) } }
          if let odds = m.s.stayOdds { JTile("StayOdds") { JText("\(odds)%", tint: LiveBrand.apricot) } }
        }
        // no Belt tile: the big BAGS "Belt 7" already says it (Oliver 20 Dec: never the same thing twice), and the hotel
        // name gets the room
        // with a belt the hero is BAGS, so home's clock stays here; without one it's in the hero's lines
        if m.belt != nil, let tz = m.homeZone { JTile("\(m.homeName) now", align: island ? .trailing : .leading) { HomeNow(tz: tz).foregroundStyle(.white) } }
        else if m.belt != nil, let home = m.homeClockIfDifferent { JTile("At home", align: island ? .trailing : .leading) { JText(home) } }
      } else {
        // the island lines its tiles up with the card above: first on the left, middle centred, last flush right under
        // the status pill (Oliver 20 Dec: "check alignments of all designs")
        let mid: HorizontalAlignment = island ? .center : .leading
        let end: HorizontalAlignment = island ? .trailing : .leading
        // what nobody has said yet is left out (never a dash), and the landing takes the free place
        let all = facts
        ForEach(all.indices, id: \.self) { i in
          JTile(all[i].label, align: i == 0 ? .leading : i == all.count - 1 ? end : mid) { JText(all[i].value, tint: all[i].tint) }
        }
      }
    }
  }
  private var facts: [(label: String, value: String, tint: Color)] {
    var out: [(label: String, value: String, tint: Color)] = []
    func add(_ l: String, _ v: String?, _ tint: Color = .white) { if let v, !v.isEmpty { out.append((l, v, tint)) } }
    add("Terminal", m.a.terminal)
    if m.phase != "boarding" || (m.s.gate ?? "").isEmpty || m.isDelayed || m.isCancelled {
      add(m.gateWas.map { "Gate · was \($0)" } ?? "Gate", m.s.gate, m.gateWas == nil ? .white : LiveBrand.late)
    }
    if !m.isDelayed, m.phase != "waiting" { add("Seat", m.a.seat) }
    if out.count < 3, !m.isCancelled { add(m.phase == "waiting" ? "Due to land" : "Lands", m.arriveDay, m.statusColor) }
    return out
  }
}

/// The one score plate: orange on white, the same as ScorePlate in the app and on the watches.
@available(iOS 16.2, *)
private struct LiveScore: View {
  let odds: Int
  var size: CGFloat = 21
  var body: some View {
    Text("\(odds)%").font(.system(size: size, weight: .black, design: .rounded)).kerning(-0.4)
      .foregroundStyle(Color(red: 0.910, green: 0.314, blue: 0.102)).lineLimit(1)
      .padding(.horizontal, 8).padding(.vertical, 2)
      .background(Color.white.opacity(0.97), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
      .fixedSize().layoutPriority(2)
      .accessibilityLabel("StayOdds \(odds)%")
  }
}

/// The hotel (check-in day and each night), in the app's own look: the whole photo, the logo and the score plate at the
/// top, the name and three facts at the foot (Oliver chose it on 31 Dec 2026: "They're really good").
@available(iOS 16.2, *)
private struct HotelJourneyLockScreen: View {
  let m: LiveModel
  /// the held-open island: the logo and the score plate sit beside the camera there, the photo is a strip under it
  var island = false
  /// check-in and check-out on the hotel's own clock
  private var goalTime: String {
    let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"
    if let z = m.s.stayTz.flatMap({ TimeZone(identifier: $0) }) { f.timeZone = z }
    return f.string(from: m.s.targetDate)
  }
  private var checkIn: String { LiveModel.clock(m.a.arriveTime).isEmpty ? goalTime : LiveModel.clock(m.a.arriveTime) }
  private var stay: Bool { m.phase == "stay" }
  private var nights: Int { max(1, m.a.nights ?? 1) }
  private var night: Int { min(nights, max(1, m.s.nightIndex ?? 1)) }
  private var place: String? {
    let city = m.s.subtitle.split(separator: ",").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
    return city.isEmpty ? nil : city
  }
  private func fact<V: View>(_ label: String, _ align: HorizontalAlignment, @ViewBuilder _ value: () -> V) -> some View {
    VStack(alignment: align, spacing: 0) {
      Text(label).font(.system(size: 12, weight: .bold)).foregroundStyle(Color(red: 0.914, green: 0.886, blue: 0.839)).lineLimit(1).minimumScaleFactor(0.8)
      value().font(.system(size: 18, weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(.white)
        .multilineTextAlignment(align == .trailing ? .trailing : align == .center ? .center : .leading)
        .lineLimit(1).minimumScaleFactor(0.65)
    }
  }
  private var facts: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      if stay {
        fact("Tonight", .leading) { Text("Night \(night) of \(nights)") }.layoutPriority(1)
        Spacer(minLength: 0)
        fact("Check-out", .center) { Text(goalTime) }.layoutPriority(1)
        if m.hasWx {
          Spacer(minLength: 0)
          fact(place ?? "Today", .trailing) { m.wxValue }
        } else if let place {
          Spacer(minLength: 0)
          fact("Where", .trailing) { Text(place) }
        }
      } else {
        fact("Check-in", .leading) { Text(checkIn) }.layoutPriority(1)
        Spacer(minLength: 0)
        fact("In", .center) { StayCountdown(goal: m.s.targetDate) }
        Spacer(minLength: 0)
        fact("Stay", .trailing) { Text("\(nights) \(nights == 1 ? "night" : "nights")") }.layoutPriority(1)
      }
    }
  }
  var body: some View { if island { islandBody } else { lockBody } }

  private var islandBody: some View {
    VStack(alignment: .leading, spacing: 6) {
      ZStack(alignment: .leading) {
        if let img = m.widePhoto(aspect: 6.4, widthPt: 320) {
          Color.clear.overlay { Image(uiImage: img).resizable().scaledToFill() }.clipped()
          LinearGradient(colors: [LiveBrand.card.opacity(0.72), LiveBrand.card.opacity(0.05)], startPoint: .leading, endPoint: .trailing)
        }
        LiveTitle(m.a.title, 19).shadow(color: .black.opacity(0.5), radius: 3).padding(.horizontal, 13)
      }
      .frame(height: 50)
      .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Group {
          if stay { Text("Night \(night) of \(nights)") } else { Text("\(nights) \(nights == 1 ? "night" : "nights")") }
        }
        .font(.system(size: 17, weight: .black, design: .rounded)).foregroundStyle(.white).lineLimit(1).fixedSize()
        Spacer(minLength: 4)
        Text(stay ? "Check-out" : "Check-in").font(.system(size: 13, weight: .bold)).foregroundStyle(LiveBrand.sand).lineLimit(1)
        Text(stay ? goalTime : checkIn).font(.system(size: 17, weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(.white).fixedSize()
      }
      .padding(.horizontal, 4)
    }
  }

  private var lockBody: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top, spacing: 8) {
        if let logo = liveWideLogo(m.a.hotelLogoKey) {
          HotelPlate(key: m.a.hotelLogoKey, logo: logo, height: 23, maxWidth: 124)
        }
        Spacer(minLength: 4)
        if let odds = m.s.stayOdds { LiveScore(odds: odds) }
      }
      Spacer(minLength: 16)
      LiveTitle(m.a.title, 21).shadow(color: .black.opacity(0.5), radius: 4)
      facts.padding(.top, 3)
    }
    .padding(.horizontal, 15).padding(.vertical, 12)
    .frame(minHeight: 152)
  }
}

/// The coloured status edge down the left of the card.
@available(iOS 16.2, *)
private struct JEdge: View {
  let color: Color
  var body: some View {
    Rectangle().fill(color).frame(width: 5)
      .shadow(color: color.opacity(0.6), radius: 6)
      .frame(maxHeight: .infinity)
  }
}


// MARK: N84 island pieces

/// The big fact in the held-open island, by stage: departs in / gate / new time / lands in / belt / cancelled.
@available(iOS 16.2, *)
private struct IslandFact: View {
  let m: LiveModel
  private func fact(_ label: String, _ value: String, _ tint: Color) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(label).font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand)
      Text(value).font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(tint)
        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
  var body: some View {
    if m.isCancelled {
      fact("FLIGHT", "Cancelled", LiveBrand.bad)
    } else if m.phase == "landed" {
      fact(m.s.baggage == nil ? "LANDED" : "BAGS", m.s.baggage.map { "Belt \($0)" } ?? m.arriveClock, m.statusColor)
    } else if m.isDelayed {
      fact("NEW TIME", LiveModel.clock(m.s.departNew ?? m.a.departTime), m.statusColor)
    } else if m.phase == "boarding", let gate = m.s.gate, !gate.isEmpty {
      fact("GATE", gate, LiveBrand.go)
    } else {
      VStack(alignment: .leading, spacing: 0) {
        Text(m.beforeDeparture ? "DEPARTS IN" : "LANDS IN")
          .font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand)
        FlightCountdown(goal: m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate), size: 22, most: 124)
          .font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(m.statusColor)
          .monospacedDigit().lineLimit(1).multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true) // the island squeezes height: never shrink the time
          // a fixed width: a timer asks for its widest possible text, so it would shrink or push everything out
          .frame(width: 124, alignment: .leading)
      }
    }
  }
}

/// N84: one slim chip ("Gate B32"): the held-open island has room for one short line under the big fact, no more
/// N221: a hotel's name is never cut: it shortens to the brand and the area ("Four Seasons Jimbaran"); a route stays whole
@available(iOS 16.2, *)
private struct LiveTitle: View {
  let text: String
  let size: CGFloat
  init(_ text: String, _ size: CGFloat) { self.text = text; self.size = size }
  var body: some View {
    if text.contains("→") {
      Text(text).font(.system(size: size, weight: .black)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.5)
    } else {
      Fit(text, size, .black, least: 0.75).foregroundStyle(.white)
    }
  }
}

@available(iOS 16.2, *)
private struct IslandTile<V: View>: View {
  let label: String
  let value: V
  init(_ label: String, @ViewBuilder value: () -> V) { self.label = label; self.value = value() }
  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      Text(label).font(.system(size: 11, weight: .bold)).foregroundStyle(LiveBrand.sand).lineLimit(1).fixedSize()
      value.font(.system(size: 14, weight: .black, design: .rounded)).monospacedDigit()
        .lineLimit(1).minimumScaleFactor(0.6)
    }
    .padding(.horizontal, 8).frame(height: 22)
    .background(Color.white.opacity(0.1), in: Capsule())
    .fixedSize(horizontal: false, vertical: true)
  }
}

@available(iOS 16.2, *)
private struct IslandTiles: View {
  let m: LiveModel
  var body: some View {
    HStack(spacing: 5) {
      if m.phase == "air" || m.phase == "landed" {
        if m.phase == "landed", let t = m.landTerminal { IslandTile("Terminal") { JText(t) } }
        if let hotel = m.a.hotelName {
          // the hotel you land into and its score in one chip (no hotel logo on flight islands: too busy, Oliver 4 Dec)
          IslandTile("Your hotel") {
            HStack(spacing: 5) {
              Fit(hotel, 14, .black, design: .rounded, least: 0.75).foregroundStyle(.white)
              if let odds = m.s.stayOdds { Text("\(odds)%").foregroundStyle(LiveBrand.apricot).fixedSize() }
            }
          }
        }
      } else if m.isDelayed {
        if !m.departClock.isEmpty, m.s.departNew != nil { IslandTile("Was") { Text(m.departClock).strikethrough().foregroundStyle(LiveBrand.sand) } }
        IslandTile("Gate") { JText(m.s.gate ?? "—") }
        IslandTile("Lands") { JText(m.arriveClock, tint: m.statusColor) }
      } else {
        IslandTile("Terminal") { JText(m.a.terminal ?? "—") }
        if !(m.phase == "boarding" && m.s.gate != nil) { IslandTile("Gate") { JText(m.s.gate ?? "—") } }
        if let seat = m.a.seat { IslandTile("Seat") { JText(seat) } }
        else { IslandTile("Lands") { JText(m.arriveClock) } }
      }
      Spacer(minLength: 0)
    }
  }
}

// MARK: N85 small island (Oliver 9 Dec, true-size mock-up promo-artwork/live-activity-mockups/island-true.png)
// The same island on every phone: the destination flag in a ring of the status colour, then one value in that
// colour. The iPhone puts them side by side, the Duo (limited width) stands them on end. Airline logos are left out
// of the small island and the smallest circle: at 24 pt most of them (British Airways, Air France, Lufthansa) can't
// be read. They stay in the held-open island and on the Lock Screen.

@available(iOS 16.2, *)
private func islandTint(_ m: LiveModel) -> Color { m.isFlight ? m.statusColor : LiveBrand.apricot }

/// The one value: a label and a short text ("Gate" "B32", "Late" "45m", "Belt" "7"), or a countdown goal.
@available(iOS 16.2, *)
private func islandValue(_ m: LiveModel) -> (label: String?, text: String?, goal: Date?) {
  if m.isCancelled { return (nil, "Cancelled", nil) }
  switch m.phase {
  case "landed": return m.belt.map { ("Belt", $0, nil) } ?? (nil, "Landed", nil)
  case "stay":
    if let i = m.s.nightIndex, let n = m.a.nights { return ("Night", "\(i)/\(n)", nil) }
    return (nil, nil, m.s.targetDate)
  default: break
  }
  if m.isDelayed {
    let d = m.delay
    return ("Late", d >= 60 ? "\(d / 60)h\(String(format: "%02d", d % 60))" : "\(d)m", nil)
  }
  if m.phase == "boarding", let gate = m.s.gate, !gate.isEmpty { return ("Gate", gate, nil) }
  if m.phase == "waiting" { return (nil, "Waiting", nil) }
  if m.hasRoute, m.beforeDeparture { return m.leavesSoon && !m.leftClock.isEmpty ? ("Leaves", m.leftClock, nil) : (nil, nil, m.depart ?? m.s.targetDate) }
  if m.landingNow { return ("Landing", "Now", nil) }
  // the landing as it is now: targetDate stays on the timetable when a delay comes by push, and the island was 40 minutes early
  if let goal = m.timerToLanding { return (nil, nil, goal) }
  if m.isFlight { return m.arriveClock.isEmpty ? ("To", m.toCode ?? "", nil) : ("Due", m.arriveClock, nil) }
  return (nil, nil, m.s.targetDate)
}

/// A countdown as "2h 10m" (or "2h" over "10m" on the Duo) that ticks by itself: the island can't run its own
/// clock, so Apple's timer ("2:10:40") is drawn twice and clipped to the hours and the minutes (as N49's
/// DuoSplitTimer, now in the status colour and at any size). Measured at 13 pt: digit 9.3, ":SS" 22.9.
@available(iOS 16.2, *)
private struct HMTimer: View {
  let goal: Date
  var size: CGFloat = 16
  var tint: Color? = nil
  var vertical = false
  /// N370: a flight's: a minute that has begun counts as a whole one, so the last one stays "1 min"
  var flight = false
  /// with nobody drawing it again, "0h 59m" becomes "59 min" by itself (iOS 27)
  var turns = false
  private var k: CGFloat { size / 13 }
  private var ink: AnyShapeStyle { tint.map { AnyShapeStyle($0) } ?? AnyShapeStyle(.foreground) }
  private func part(_ range: ClosedRange<Date>, shift: CGFloat, width: CGFloat, until: Date? = nil) -> some View {
    Text(timerInterval: range, pauseTime: until, countsDown: true)
      .font(.system(size: size, weight: .black, design: .rounded)).foregroundStyle(ink)
      .monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1)
      .frame(width: 110 * k, alignment: .trailing)
      .offset(x: shift * k)
      .frame(width: width * k, height: size * 1.25, alignment: .trailing).clipped()
  }
  private func unit(_ u: String) -> some View {
    Text(u).font(.system(size: flight ? min(size, max(11, size * 0.7)) : size * 0.7, weight: .heavy, design: .rounded)).foregroundStyle(ink.opacity(0.85))
      .fixedSize().layoutPriority(1)
  }
  @ViewBuilder private func minutes(_ range: ClosedRange<Date>) -> some View {
    if vertical { VStack(spacing: -2) { part(range, shift: 23.6, width: 18.6); unit("min") } }
    else { HStack(alignment: .lastTextBaseline, spacing: 3) { part(range, shift: 23.6, width: 18.6); unit("min") } }
  }
  var body: some View {
    let goal = flight ? max(goal, Date()).addingTimeInterval(59) : goal
    let left = goal.timeIntervalSinceNow
    let range = Date()...max(Date().addingTimeInterval(1), goal)
    if left > 24 * 3600 {
      // more than a day out: whole days, there's no ticking needed
      HStack(alignment: .lastTextBaseline, spacing: 0) {
        let far = farOff(calendarDaysTo(goal))
        Text("\(far.n)").font(.system(size: size, weight: .black, design: .rounded)).foregroundStyle(ink)
        unit(far.unit == "months" ? "mo" : far.unit.hasPrefix("year") ? "y" : "d")
      }
    } else if left >= 3600 {
      // under 10 hours a one-digit hour window from a timer 10 hours ahead, so the hour never drops to a blank
      let under10 = left < 10 * 3600
      // N367: it stops at the goal, or the hour went on to "9h 0m" once the time had passed; and a card drawn with 10 hours or more
      // to go takes its two digits from a timer 100 hours ahead, or the hour was blank in the last one
      let ahead = goal.addingTimeInterval((under10 ? 10 : 100) * 3600)
      let hours = HStack(alignment: .lastTextBaseline, spacing: 0) {
        part(Date()...ahead, shift: 46.5, width: under10 ? 9.3 : 18.6, until: goal)
        unit("h")
      }
      let mins = HStack(alignment: .lastTextBaseline, spacing: 0) { part(range, shift: 23.6, width: 18.6); unit("m") }
      let both = Group {
        if vertical {
          VStack(spacing: -2) { hours; mins }
        } else {
          HStack(alignment: .lastTextBaseline, spacing: 3) { hours; mins }
        }
      }
      if flight, turns { TurnsAt(goal: goal.addingTimeInterval(-3600), align: vertical ? .top : .leading) { both } after: { minutes(range) } } else { both }
    } else if flight {
      minutes(range)
    } else {
      HStack(alignment: .lastTextBaseline, spacing: 0) { part(range, shift: 23.6, width: 18.6); unit("m") }
    }
  }
}

/// the small word over a value in the island, the one place text goes under 11 pt
private func islandCap(_ word: String, _ tint: Color) -> some View {
  Text(word).font(.system(size: 9, weight: .heavy, design: .rounded)).foregroundStyle(tint.opacity(0.85))
}

/// The small island's value, side by side (iPhone) or stacked (Duo / limited width).
@available(iOS 16.2, *)
private struct IslandValue: View {
  let m: LiveModel
  var vertical = false
  var body: some View {
    let tint = islandTint(m)
    TurnsAt(goal: m.landsAfterLeaving == nil ? nil : m.depart, align: vertical ? .top : .trailing) { value } after: {
      VStack(spacing: -1) {
        if vertical { islandCap("Due", tint) }
        Text(m.landsAfterLeaving ?? "").font(.system(size: vertical ? 12.5 : 16, weight: .black, design: .rounded)).foregroundStyle(tint)
      }
      .monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
    }
  }
  private var value: some View {
    let v = islandValue(m)
    let tint = islandTint(m)
    let size: CGFloat = vertical ? 12.5 : 16
    return Group {
      if let goal = v.goal {
        HMTimer(goal: goal, size: size, tint: tint, vertical: vertical, flight: m.isFlight, turns: true)
      } else if vertical {
        VStack(spacing: -1) {
          if let l = v.label { islandCap(l, tint) }
          Text(v.text ?? "").font(.system(size: v.label == nil ? 10 : size, weight: .black, design: .rounded)).foregroundStyle(tint)
        }
        .lineLimit(1).minimumScaleFactor(0.5)
        .frame(maxWidth: 30)
      } else {
        HStack(alignment: .lastTextBaseline, spacing: 3) {
          if let l = v.label { Text(l).font(.system(size: 11, weight: .heavy, design: .rounded)).foregroundStyle(tint.opacity(0.85)) }
          Text(v.text ?? "").font(.system(size: v.label == nil ? 14 : size, weight: .black, design: .rounded)).foregroundStyle(tint)
        }
        .lineLimit(1).minimumScaleFactor(0.7).fixedSize()
      }
    }
    .monospacedDigit()
  }
}

/// The destination flag in a ring of the status colour (the hotel's photo when there's no flag, then a plane / key).
@available(iOS 16.2, *)
private struct FlagRing: View {
  let m: LiveModel
  var size: CGFloat = 23
  var body: some View {
    let tint = islandTint(m)
    ZStack {
      Circle().fill(Color(white: 0.11))
      if let flag = m.a.destFlag, !flag.isEmpty {
        Text(flag).font(.system(size: size * 0.6)).fixedSize()
      } else if !m.isFlight, let img = liveFill(m.photo, minPx: 84) {
        Image(uiImage: img).resizable().scaledToFill().frame(width: size, height: size).clipShape(Circle())
      } else if m.isFlight, let logo = liveLogo(m.a.airlineLogoKey) {
        // N89 (Oliver 10 Dec): no flag → the airline's logo on a white disc, so you still see whose flight it is
        Circle().fill(Color.white)
        Image(uiImage: logo).resizable().scaledToFit().frame(width: size * 0.62, height: size * 0.62)
      } else {
        Image(systemName: m.isFlight ? "airplane" : "key.fill").font(.system(size: size * 0.42, weight: .black)).foregroundStyle(tint)
      }
    }
    .frame(width: size, height: size)
    .clipShape(Circle())
    .overlay { FlagRingStroke(m: m, tint: tint, size: size) }
    .padding(1)
  }
}

/// N88 (Oliver 10 Dec): in the air the ring fills like a clock from take-off to landing (a faint track, then the
/// status colour going round). Apple's timer progress view moves on its own, so it keeps filling between updates.
/// Every other stage keeps the full ring in its status colour. Before: the N85 flag ring was always a full circle.
@available(iOS 16.2, *)
private struct FlagRingStroke: View {
  let m: LiveModel
  let tint: Color
  let size: CGFloat
  var body: some View {
    if m.isFlight, m.phase == "air" || m.phase == "due", !m.isCancelled, let d = m.depart, let r = m.arrive, r > d {
      ZStack {
        Circle().stroke(tint.opacity(0.28), lineWidth: 2)
        ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
          .progressViewStyle(.circular)
          .tint(tint)
          .frame(width: size, height: size)
      }
    } else {
      Circle().stroke(tint, lineWidth: 2)
    }
  }
}

/// The airline in the held-open island: the same box as on the Lock Screen card.
@available(iOS 16.2, *)
private struct IslandPlate: View {
  let key: String?
  var body: some View { AirlinePlate(key: key) }
}

// MARK: Widget

@available(iOS 16.2, *)
struct StayOddsTripLiveActivity: Widget {
  var body: some WidgetConfiguration { Self.configuration() }

  static func configuration() -> ActivityConfiguration<StayOddsTripAttributes> {
    ActivityConfiguration(for: StayOddsTripAttributes.self) { context in
      let _ = LiveCardStore.save(context)
      let m = LiveModel(context: context)
      // N84 (Oliver 9 Dec): one journey layout for every flight stage and the hotel; the drive card keeps its own
      let hotel = m.phase == "stay" || m.phase == "checkin"
      LiveFamilySwitch(m: m) {
        if m.hasRoute {
          FlightJourneyLockScreen(m: m)
        } else if hotel {
          HotelJourneyLockScreen(m: m)
        } else {
          StayLockScreen(m: m)
        }
      }
      // Oliver 10 Dec: no coloured edge. The island can't carry one down its full height, so neither does the card;
      // the status colour stays on the pill and the big number
      // (set by LiveFamilySwitch: the watch card has its own colour)
      .activitySystemActionForegroundColor(.white)
      .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      let m = LiveModel(context: context)
      // C+: on the way (before take-off and in the air) the island shows the photo ring, the route and amber flaps
      // N84: every flight stage uses the same island (ring, route, landing time), so it never jumps between layouts
      let cplus = m.hasRoute
      // Oliver 10 Dec: held open, the hotel shows its Lock Screen card too (logo and score beside the camera)
      let hotelCard = !m.hasRoute && !m.isFlight && (m.phase == "stay" || m.phase == "checkin")
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          if cplus {
            // N85: the airline's own logo, readable at this size (capped at 100 pt wide)
            IslandPlate(key: m.a.airlineLogoKey)
              .padding(.leading, 6).padding(.top, 6)
          } else if m.hasRoute {
            CodeBlock(code: m.a.fromCode ?? "", time: m.a.departTime, city: nil, alignment: .leading, big: 22)
              .padding(.leading, 6)
          } else if hotelCard {
            if let logo = liveWideLogo(m.a.hotelLogoKey) {
              HotelPlate(key: m.a.hotelLogoKey, logo: logo, height: 21, maxWidth: 96)
                .padding(.leading, 8).padding(.top, 4)
            } else {
              Image(systemName: m.phase == "stay" ? "moon.stars.fill" : "key.fill").font(.system(size: 15, weight: .black))
                .foregroundStyle(LiveBrand.apricot).padding(.leading, 10).padding(.top, 8)
            }
          } else if let img = m.photo {
            // N55 (Oliver 5 Dec, Duo): the photo sat up in the island's rounded top-left corner, so it is inset
            // from the curve on both sides and its own corners follow the island's
            Image(uiImage: img).resizable().scaledToFill()
              .frame(width: 50, height: 50)
              .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
              .padding(.leading, 8).padding(.top, 10)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if cplus {
            // N85: the status pill, in the status colour (On time, Delayed 45m, In the air, Landed)
            JStatus(text: m.statusText, color: m.statusColor)
              .padding(.trailing, 6).padding(.top, 6)
          } else if m.hasRoute {
            CodeBlock(code: m.a.toCode ?? "", time: m.a.arriveTime, city: nil, alignment: .trailing, big: 22)
              .padding(.trailing, 6)
          } else if hotelCard {
            if let odds = m.s.stayOdds {
              LiveScore(odds: odds, size: 20).padding(.trailing, 8).padding(.top, 5)
            }
          } else if !m.isFlight, let logo = liveWideLogo(m.a.hotelLogoKey) {
            // hotel cards: the brand logo, big, in the space right of the island (Oliver 4 Dec: "the hotel logos
            // could be bigger because there's a lot of wasted space there")
            HotelPlate(key: m.a.hotelLogoKey, logo: logo, height: 30, maxWidth: 100)
              .padding(.trailing, 6).padding(.top, 4)
          } else if m.isFlight, let odds = m.s.stayOdds {
            VStack(alignment: .trailing, spacing: 0) {
              Text("\(odds)%")
                .font(.system(size: 24, weight: .black, design: .rounded))
                .foregroundStyle(LiveBrand.apricot)
              Text("STAYODDS").font(.system(size: 11, weight: .heavy)).foregroundStyle(LiveBrand.sand)
            }
          }
        }
        DynamicIslandExpandedRegion(.center) {
          if cplus {
            // N85: flight and route on one line under the camera. A wide status pill ("Delayed 45m") on the Duo
            // left too little room and the route was cut to "TG917 · DEMO · L…", so it steps down instead: the
            // route always stays whole, DEMO stays whenever it fits, the flight number goes first
            let route = "\(m.a.fromCode ?? "") → \(m.toCode ?? "")"
            let demo = m.isDemo ? " · DEMO" : ""
            // Oliver 20 Dec: the same line at the same size in every stage (it was "TG917 · DEMO · LHR → BKK" landed but
            // "LHR → BKK · DEMO", smaller, when delayed): always flight · route, DEMO last and the first thing dropped
            ViewThatFits(in: .horizontal) {
              Text("\(m.flightNo) · \(route)\(demo)").font(.system(size: 13, weight: .bold)).fixedSize()
              Text("\(m.flightNo) · \(route)").font(.system(size: 13, weight: .bold)).fixedSize()
              Text(route).font(.system(size: 13, weight: .bold)).fixedSize()
              Text(route).font(.system(size: 13, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
            }
            .foregroundStyle(.white.opacity(0.75))
            .frame(maxWidth: .infinity, alignment: .center)
          } else if m.hasRoute {
            Text([m.a.flightCode, m.isDemo ? "DEMO" : nil].compactMap { $0 }.joined(separator: " · "))
              .font(.system(size: 11, weight: .heavy))
              .foregroundStyle(LiveBrand.apricot)
          } else if hotelCard {
            EmptyView()
          } else {
            // hotel cards: the brand logo above the hotel name, as in the mock-ups (Oliver 4 Dec: "the logo in the
            // live activity when expanded")
            VStack(alignment: .leading, spacing: 4) {
              LiveTitle(m.a.title, 16)
              if !m.s.subtitle.isEmpty {
                Text(m.s.subtitle)
                  .font(.system(size: 11, weight: .semibold))
                  .foregroundStyle(LiveBrand.sand)
                  .lineLimit(1).minimumScaleFactor(0.7)
              }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.leading, 6)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          if cplus {
            // Oliver 10 Dec: the held-open island IS the Lock Screen card (same big fact, same three tiles)
            // inset so the end tiles clear the island's rounded corners
            FlightJourneyLockScreen(m: m, island: true)
              .padding(.horizontal, 10)
          } else if hotelCard {
            HotelJourneyLockScreen(m: m, island: true)
              .padding(.horizontal, 10)
          } else {
          VStack(spacing: cplus ? 2 : 6) {
            if m.hasRoute && !cplus {
              FlightPath(progress: m.progress, depart: m.depart, arrive: m.arrive, height: 26)
            }
            if cplus {
              // second row of the two columns: LANDS IN over the live countdown, AT HOME over the time at home,
              // both values the same size and weight, labels the same as the row above
              let parts = (m.s.homeArrive ?? "").split(separator: " ", maxSplits: 1).map(String.init)
              HStack(alignment: .lastTextBaseline) {
                IslandFact(m: m)
                Spacer(minLength: 8)
                if let tz = m.homeZone {
                  // home's clock now, live (1.5.3, Oliver 20 Dec)
                  VStack(alignment: .trailing, spacing: 0) {
                    Text("\(m.homeName.uppercased()) NOW")
                      .font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand)
                    HomeNow(tz: tz).font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.peach).lineLimit(1)
                  }
                } else if let t = parts.first, !t.isEmpty {
                  VStack(alignment: .trailing, spacing: 0) {
                    Text(parts.count > 1 ? parts[1].uppercased() : "AT HOME")
                      .font(.system(size: 11, weight: .heavy)).kerning(0.6).foregroundStyle(LiveBrand.sand)
                    Text(t).font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.peach)
                      .monospacedDigit().lineLimit(1)
                  }
                }
              }
            } else {
            HStack(alignment: .firstTextBaseline) {
              // flights: the countdown and the time at home big (Oliver 4 Dec), the words small beside them
              Text(m.hasRoute ? (m.beforeDeparture ? "Departs in" : "Lands in") : m.s.statusLabel.capitalized)
                .font(.system(size: m.hasRoute ? 13 : 11, weight: .semibold))
                .foregroundStyle(LiveBrand.sand)
                .lineLimit(1).fixedSize()
              Group {
                if m.hasRoute {
                  FlightCountdown(goal: m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate), size: 24, most: 150)
                } else {
                  StayCountdown(goal: m.s.targetDate)
                }
              }
                .font(.system(size: m.hasRoute ? 24 : 15, weight: .black, design: .rounded))
                .foregroundStyle(m.hasRoute ? m.statusColor : .white)
                .monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.7)
              Spacer(minLength: 4)
              if let home = m.s.homeArrive {
                // "09:00 at home": the clock time big, "at home" small
                let parts = home.split(separator: " ", maxSplits: 1).map(String.init)
                (Text(parts.first ?? home).font(.system(size: 22, weight: .black, design: .rounded))
                 + Text(parts.count > 1 ? " \(parts[1])" : "").font(.system(size: 13, weight: .bold)))
                  .foregroundStyle(LiveBrand.peach).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
              } else if m.s.hasStarlink {
                Text("Starlink").font(.system(size: 11, weight: .bold)).foregroundStyle(LiveBrand.emerald)
              } else if !m.hasRoute, let odds = m.s.stayOdds {
                // hotel cards: the score sits on the countdown line, so it never competes with the logo and name
                (Text("\(odds)%").font(.system(size: 18, weight: .black, design: .rounded)).foregroundColor(LiveBrand.apricot)
                 + Text(" STAYODDS").font(.system(size: 11, weight: .heavy)).foregroundColor(LiveBrand.sand))
                  .lineLimit(1).minimumScaleFactor(0.7)
              }
            }
            }
            if cplus {
              // N84: the same tiles as the Lock Screen card, smaller (gate, terminal, seat; the hotel once in the air)
              IslandTiles(m: m).padding(.top, 2)
            }
          }
          .padding(.horizontal, 6)
          .padding(.top, cplus ? 2 : 0)
          }
        }
      } compactLeading: {
        // N85: the flag ring, the same on every phone (top slot on the Duo); the drive card keeps its car
        if m.isFlight || m.phase == "checkin" || m.phase == "stay" {
          FlagRing(m: m, size: 23)
        } else {
          Image(systemName: "car.fill").font(.system(size: 12, weight: .black)).foregroundStyle(LiveBrand.coral)
        }
      } compactTrailing: {
        // N85: one value in the status colour, side by side on the iPhone, stood on end on the Duo
        LimitedWidth {
          IslandValue(m: m)
        } short: {
          IslandValue(m: m, vertical: true)
        }
      } minimal: {
        // N85: two apps share the island: the flag in its status ring
        FlagRing(m: m, size: 21)
      }
      .widgetURL(URL(string: context.attributes.deepLink))
    }
  }
}

/// N96: on iOS 18 the same Live Activity also offers the small family, so the Apple Watch Smart Stack (and CarPlay)
/// get WatchSmallLiveView instead of the island's squashed compact views (Oliver 11 Dec: "time is squashed").
@available(iOS 18.0, *)
struct StayOddsTripLiveActivityWithWatch: Widget {
  var body: some WidgetConfiguration {
    StayOddsTripLiveActivity.configuration().supplementalActivityFamilies([.small])
  }
}

/// N96: picks the Watch layout when the system asks for the small family (Smart Stack, CarPlay), else the full card.
@available(iOS 16.2, *)
private struct LiveFamilySwitch<Full: View>: View {
  let m: LiveModel
  @ViewBuilder let full: () -> Full
  var body: some View {
    if #available(iOS 18.0, *) {
      SmallFamilyReader(m: m, full: full)
    } else {
      full().modifier(LiveGround(m: m))
    }
  }
}

/// the phone card's photo and tint. Kept off the watch card, which would send a second, 600 px photo behind its own
@available(iOS 16.2, *)
private struct LiveGround: ViewModifier {
  let m: LiveModel
  func body(content: Content) -> some View {
    let hotel = m.phase == "stay" || m.phase == "checkin"
    content.background(PhotoBackdrop(image: hotel ? m.widePhoto(aspect: 2.4, widthPt: 360) : !m.isFlight ? m.photo : nil, soft: hotel)).activityBackgroundTint(LiveBrand.espresso)
  }
}

@available(iOS 18.0, *)
private struct SmallFamilyReader<Full: View>: View {
  @Environment(\.activityFamily) private var family
  let m: LiveModel
  @ViewBuilder let full: () -> Full
  var body: some View {
    if family == .small { WatchSmallLiveView(m: m) } else { full().modifier(LiveGround(m: m)) }
  }
}

/// The Watch's Smart Stack card (and CarPlay's small one). Oliver, 30 Dec 2026, option B: the place you fly to behind it, softly
/// blurred, never a black bar; the whole card teal once the gate or the belt is out, the "take care" colour for a changed gate.
/// The rules of 29 Dec stay: the counter and the flight's length always; gate, terminal and seat at the airport; any delay with the
/// new time; where the plane is (ADS-B) while it is up; the belt after landing. No "UK now": the watch shows the time itself and
/// redraws this too seldom (4 minutes behind). Apple gives it 152 x 69.5 pt (40 mm) to 198 x 81.5 pt (Ultra): the first that is whole.
@available(iOS 16.2, *)
private struct WatchSmallLiveView: View {
  let m: LiveModel
  @Environment(\.isLuminanceReduced) private var dim
  var body: some View {
    let look = WatchLook(m, dim: dim)
    ViewThatFits(in: [.horizontal, .vertical]) {
      // by width first (Ultra, 44 to 46 mm, 41 to 42 mm, 40 mm); the last four leave out the second small line
      WatchSmallCard(m: m, look: look, tight: 0, more: true).frame(idealWidth: 194, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 1, more: true).frame(idealWidth: 172, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 2, more: true).frame(idealWidth: 160, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 3, more: true).frame(idealWidth: 100, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 0, more: false).frame(idealWidth: 194, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 1, more: false).frame(idealWidth: 172, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 2, more: false).frame(idealWidth: 160, maxWidth: .infinity)
      WatchSmallCard(m: m, look: look, tight: 3, more: false).frame(idealWidth: 100, maxWidth: .infinity)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .background { WatchGround(look: look, photo: look.colour == nil ? WatchLook.photo(m) : nil, dim: dim) }
    .activityBackgroundTint(look.colour ?? LiveBrand.espresso)
  }
}

/// N358: the time left with the wrist down. Apple hides a timer's seconds then ("8:--"); this says "8 minutes" and still counts.
@available(iOS 16.2, *)
private struct WristDownLeft: View {
  let goal: Date
  var flight = true
  var body: some View {
    let now = Date(), end = max(now.addingTimeInterval(1), goal)
    if #available(iOS 18.0, *) {
      // N370: a flight's minute that has begun counts, so the last one stays "1 minute" and never 0; the hotel's counts as it did
      if flight { LeftWords.text(goal, now) }
      else { Text(.currentDate, format: .timer(countingDownIn: now..<end, showsHours: true, maxFieldCount: 2, maxPrecision: .seconds(60))) }
    } else if flight {
      HMTimer(goal: goal, size: 15, flight: true)
    } else {
      Text(timerInterval: now...end, countsDown: true)
    }
  }
}

/// What the watch card shows and on which colour (lib/palette.ts: travel teal, care)
@available(iOS 16.2, *)
private struct WatchLook {
  static let teal = Color(red: 0.043, green: 0.431, blue: 0.451), care = Color(red: 1.0, green: 0.890, blue: 0.722), careInk = Color(red: 0.353, green: 0.180, blue: 0.020)
  let gate: String?, was: String?, belt: String?
  /// nil = the photo
  let colour: Color?
  let ink: Color
  private static func filled(_ s: String?) -> String? { s.flatMap { $0.isEmpty ? nil : $0 } }
  init(_ m: LiveModel, dim: Bool) {
    let flying = m.isFlight && !m.isCancelled
    gate = flying && (m.beforeDeparture || m.phase == "waiting") ? Self.filled(m.s.gate) : nil
    belt = flying && m.phase == "landed" ? m.belt : nil
    was = gate.flatMap { LiveCardStore.gateWas(m.a.fromCode, m.a.toCode, m.s.departAt, now: $0) }
    // Always On: a pale card would glare, so a changed gate turns to pale words on the dark card
    colour = was != nil ? (dim ? LiveBrand.espresso : Self.care) : gate != nil || belt != nil ? Self.teal : nil
    ink = was != nil ? (dim ? Self.care : Self.careInk) : .white
  }
  private static let kept = NSCache<NSString, UIImage>()
  /// The place, softened here rather than by .blur, so the watch is sent a small finished picture: drawn at 110 px across, then
  /// smoothly up to 288 x 134 px (under Apple's limit, the smallest card is 304 x 139). No photo at all: the dark card.
  /// N362: up in the sky: by the plane's own height when it has just been heard, else until the last stretch before landing
  static func high(_ m: LiveModel) -> Bool {
    guard m.isFlight, !m.isCancelled, m.phase == "air" || m.phase == "due", let d = m.depart, let r = m.arrive, r > d else { return false }
    let now = m.now, span = r.timeIntervalSince(d), left = r.timeIntervalSince(now)
    if let p = m.plane, let alt = p.altM, !p.old(now) { return alt >= 3000 || now.timeIntervalSince(d) < left }
    return left > min(span / 4, max(span / 20, 15 * 60))
  }
  static func photo(_ m: LiveModel) -> UIImage? {
    let sky = high(m)
    let id = "\(m.a.regionKey ?? "")|\(m.a.imageKey ?? "")|\(m.isFlight)|\(sky)" as NSString
    if let hit = kept.object(forKey: id) { return hit }
    // a flight shows the sky while it is up there, as on the watch face, and the country it lands in before and after; a stay its hotel
    let img = m.isFlight ? (sky ? liveFit(SharedArtwork.regionPhoto("sky"), maxPx: 600) : nil) ?? liveFit(SharedArtwork.regionPhoto(m.a.regionKey), maxPx: 600) ?? m.photo : m.photo
    guard let img, img.size.width > 0, img.size.height > 0 else { return nil }
    let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
    func draw(_ i: UIImage, _ w: CGFloat, _ h: CGFloat) -> UIImage {
      UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: f).image { c in
        c.cgContext.interpolationQuality = .high
        let k = max(w / i.size.width, h / i.size.height), iw = i.size.width * k, ih = i.size.height * k
        i.draw(in: CGRect(x: (w - iw) / 2, y: (h - ih) / 2, width: iw, height: ih))
      }
    }
    let out = draw(draw(img, 110, 51), 288, 134)
    kept.setObject(out, forKey: id)
    return out
  }
}

@available(iOS 16.2, *)
private struct WatchGround: View {
  let look: WatchLook
  let photo: UIImage?
  let dim: Bool
  var body: some View {
    ZStack {
      look.colour ?? LiveBrand.espresso
      if let photo {
        Color.clear.overlay(Image(uiImage: photo).resizable().scaledToFill()).clipped()
        LinearGradient(stops: [.init(color: .black.opacity(0.6), location: 0), .init(color: .black.opacity(0.42), location: 0.55), .init(color: .black.opacity(0.66), location: 1)], startPoint: .leading, endPoint: .trailing)
      }
      if dim { Color.black.opacity(0.5) }
    }
  }
}

/// The first of these wordings that is whole at this width, a little smaller before a shorter one. Never empty, never twice the same.
private struct WatchLine: View {
  let words: [String], size: CGFloat, weight: Font.Weight
  /// facts, the most important first: the last ones go when there is no room
  init(facts: [String?], _ size: CGFloat, _ weight: Font.Weight = .bold) {
    let f = facts.compactMap { $0 }.filter { !$0.isEmpty }
    let all = (0..<f.count).reversed().map { f[0...$0].joined(separator: " · ") }
    // "11h 10m" says enough before a fact has to go
    self.init(all.flatMap { [$0, $0.replacingOccurrences(of: " flight", with: "")] } + FitWords.shorter(f.first ?? ""), size, weight)
  }
  init(_ words: [String], _ size: CGFloat, _ weight: Font.Weight = .bold) {
    var seen = Set<String>(); self.words = words.filter { !$0.isEmpty && seen.insert($0).inserted }; self.size = size; self.weight = weight
  }
  var body: some View {
    if let first = words.first {
      ViewThatFits(in: .horizontal) {
        ForEach(Array(words.flatMap { [($0, size), ($0, max(10, size * 0.9))] }.enumerated()), id: \.offset) { _, o in
          Text(o.0).font(.system(size: o.1, weight: weight)).monospacedDigit().lineLimit(1).fixedSize()
        }
      }
      .accessibilityElement(children: .ignore).accessibilityLabel(Text(first))
    }
  }
}

@available(iOS 16.2, *)
private struct WatchSmallCard: View {
  let m: LiveModel
  let look: WatchLook
  /// 0 for the Ultra, 3 for the smallest watch
  let tight: Int
  /// the second small line: status, terminal, flight length, flight number
  let more: Bool

  private static func filled(_ s: String?) -> String? { s.flatMap { $0.isEmpty ? nil : $0 } }
  private var side: CGFloat { [12, 11.5, 11, 11][tight] }
  private var foot: CGFloat { [13, 12.5, 12, 11.5][tight] }
  private var small: CGFloat { [11.5, 11, 11, 10.5][tight] }
  /// "10h 50m"
  private var length: String? {
    guard !m.diverted, let d = m.depart, let r = m.arrive, r > d else { return nil }
    let min = Int(r.timeIntervalSince(d) / 60)
    return (min >= 60 ? "\(min / 60)h \(min % 60)m" : "\(min)m") + " flight"
  }
  private var late: String? { m.isDelayed ? (m.delay >= 60 ? "\(m.delay / 60)h \(m.delay % 60)m late" : "\(m.delay) min late") : nil }
  private var route: String { m.hasRoute ? "\(m.a.fromCode ?? "") to \(m.toCode ?? "")" : (m.a.hotelName ?? m.a.tripName) }
  private func short(_ t: String?) -> String? {
    Self.filled(t).map { $0.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "^(Terminal\\s*|T)(?=[0-9])", with: "", options: [.regularExpression, .caseInsensitive]) }
      .map { $0.first?.isNumber == true || $0.count <= 2 ? "T\($0)" : $0 }
  }
  private var atHome: String? { m.homeClockIfDifferent.map { "\($0) at home" } }
  private var clean: Color { m.delay >= 15 ? m.statusColor : look.ink }

  /// the biggest letters that leave the words beside them whole. A running timer cannot be tried for size, so the letters are measured
  private func size(_ most: CGFloat, _ words: String, beside: [String?]) -> CGFloat {
    func wide(_ t: String, _ size: CGFloat, _ w: UIFont.Weight, round: Bool) -> CGFloat {
      let f = UIFont.monospacedDigitSystemFont(ofSize: size, weight: w)
      return NSString(string: t).size(withAttributes: [.font: round ? f.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: size) } ?? f : f]).width
    }
    let right = beside.map { wide($0 ?? "", side, .bold, round: false) }.max() ?? 0
    let room = [172, 150, 140, 134][tight] - 5 - right
    return min(most, max(14, (20 * room / max(1, wide(words, 20, .black, round: true)) * 0.97).rounded(.down)))
  }
  private func word(_ t: String, _ tint: Color? = nil, beside: [String?] = []) -> some View {
    Text(t).font(.system(size: size([33, 31, 30, 28][tight], t, beside: beside), weight: .black, design: .rounded)).foregroundStyle(tint ?? look.ink).lineLimit(1).minimumScaleFactor(0.45)
  }
  @ViewBuilder private func timer(_ goal: Date, _ tint: Color, beside: [String?]) -> some View {
    let h = goal.timeIntervalSinceNow / 3600
    if h <= 24 {
      // N362: words with the wrist up as well (Oliver, 1 Jan 2027). "1 hour, 20 minutes" stands on two lines
      WristDownLeft(goal: goal, flight: m.isFlight)
        .font(.system(size: h >= 1 ? [15, 14.5, 14, 13][tight] : size([25, 24, 23, 22][tight], "45 minutes", beside: beside), weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(tint)
        .multilineTextAlignment(.leading).lineLimit(h >= 1 ? 2 : 1).minimumScaleFactor(0.5)
    } else {
    FlightCountdown(goal: goal)
      .font(.system(size: size([29, 28, 27, 26][tight], h > 24 ? farWords(calendarDaysTo(goal)) : h >= 10 ? "00:00:00" : h >= 1 ? "0:00:00" : "00:00", beside: beside), weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(tint)
      .multilineTextAlignment(.leading).lineLimit(1).minimumScaleFactor(0.5)
    }
  }
  private func top<B: View, R: View>(_ big: B, @ViewBuilder _ right: () -> R) -> some View {
    HStack(alignment: .center, spacing: 4) {
      big.frame(maxWidth: .infinity, alignment: .leading)
      VStack(alignment: .trailing, spacing: 0) { right() }
        .font(.system(size: side, weight: .bold)).lineLimit(1).fixedSize(horizontal: true, vertical: false).layoutPriority(1)
    }
    .layoutPriority(1) // or the counter is squeezed to a third of the card's height
  }
  /// "Leaves in" over the time left, beside a gate
  @ViewBuilder private func leaves(_ goal: Date) -> some View {
    let left = goal.timeIntervalSinceNow, short = left <= 24 * 3600
    let at = short && (left >= 3600 || m.leavesSoon) ? Self.filled(m.leftClock) : nil // wrist down, over an hour: "Leaves at 15:45"
    VStack(alignment: .trailing, spacing: 0) {
      Text(at == nil ? "Leaves in" : "Leaves at")
      Group { if let at { Text(at) } else if short { WristDownLeft(goal: goal) } else { FlightCountdown(goal: goal) } }
        .font(.system(size: side + 4, weight: .black, design: .rounded)).monospacedDigit()
        .multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.7).frame(width: short ? 74 : 66, alignment: .trailing)
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !m.isFlight { stay }
      else if m.isCancelled { cancelled }
      else if m.phase == "landed" { landed }
      else if m.beforeDeparture { before }
      else if m.phase == "waiting" { waiting }
      else { air }
    }
    .foregroundStyle(look.ink)
    .padding(.horizontal, [11, 11, 10, 9][tight]).padding(.vertical, [4, 3, 3, 3][tight])
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var before: some View {
    let goal = m.depart ?? m.s.targetDate
    let t = short(m.a.terminal), now = late == nil ? nil : Self.filled(m.leftClock).map { "Now \($0)" }
    let said = m.onlyScheduled || late == nil ? m.statusText : nil
    if let g = look.gate {
      top(word(g, beside: ["Leaves in 1"])) { leaves(goal) }
      if let was = look.was {
        WatchLine(facts: ["New gate", "was \(was)", Self.filled(m.a.seat)], foot)
        if more { WatchLine(facts: [late, t, route, length, now], small) }
      } else {
        WatchLine(facts: ["Gate", route, Self.filled(m.a.seat)], foot)
        if more { WatchLine(facts: [late, now, t, length, said], small) }
      }
    } else {
      let at = m.leavesSoon ? Self.filled(m.leftClock) : nil
      top(Group { if let at { word(at, clean, beside: ["Leaves at", late]) } else { timer(goal, clean, beside: ["Leaves in", late]) } }) {
        Text(at == nil ? "Leaves in" : "Leaves at")
        if let late { Text(late).foregroundStyle(clean) } else if let t { Text(t) }
      }
      WatchLine(facts: [route, Self.filled(m.a.seat).map { "Seat \($0)" }], foot)
      if more { WatchLine(facts: [now, late == nil ? nil : t, said, length, m.flightNo], small) }
    }
  }

  @ViewBuilder private var waiting: some View {
    let t = short(m.a.terminal), due = Self.filled(m.arriveClock).map { "Due to land \($0)" }, was = Self.filled(m.leftClock).map { "Due out \($0)" }
    top(word("Waiting", beside: ["to take off"])) { Text("to take off"); if let was { Text(was) } }
    WatchLine(facts: [look.gate.map { "Gate \($0)" }, route, Self.filled(m.a.seat)], foot)
    if more { WatchLine(facts: [due, t, length], small) }
  }

  /// in the air, or due to land with nothing heard: then the landing time stands where the time left would
  @ViewBuilder private var air: some View {
    let now = m.now, heard = m.plane.flatMap { $0.lines(now).isEmpty ? nil : $0 }, lands = Self.filled(m.arriveClock)
    // N362: as the flight box on the watch face: the time left in words, whole and on a line of its own, under "Lands in"
    let at = [lands, m.hasRoute ? m.toCode : nil].compactMap { $0 }.joined(separator: " ")
    let both = [at, atHome].compactMap { $0 }.joined(separator: " · ")
    if !m.landingNow, m.timerToLanding == nil {
      let label = lands == nil ? "Now going to" : "Due to land"
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 4) { Text(label); Spacer(minLength: 4); if let atHome { Text(atHome) } }
        Text([lands == nil ? "Going to" : "Due", atHome].compactMap { $0 }.joined(separator: " · ")).minimumScaleFactor(0.75)
      }.font(.system(size: side, weight: .bold)).lineLimit(1)
    } else {
    ViewThatFits(in: .horizontal) { // the landing on the home clock never goes
      let due = m.phase == "due"
      if !m.landingNow { HStack(spacing: 4) { Text(due ? "Due to land" : "Lands in"); Spacer(minLength: 4); Text(both) } }
      Text("\(due ? "Due" : "Lands") \(both)")
      if m.hasRoute { Text("\(due ? "Due" : "Lands") \([lands, atHome].compactMap { $0 }.joined(separator: " · "))").minimumScaleFactor(0.75) }
    }.font(.system(size: side, weight: .bold)).lineLimit(1)
    }
    Group {
      if m.landingNow { Text("Landing now") }
      else if let goal = m.timerToLanding { if goal.timeIntervalSince(now) <= 24 * 3600 { WristDownLeft(goal: goal) } else { FlightCountdown(goal: goal) } }
      else { Text(lands == nil ? m.toCity ?? m.toCode ?? "" : [m.arriveDay, m.toCode].compactMap { $0 }.joined(separator: " ")) }
    }
      .font(.system(size: [23, 21, 20, 19][tight], weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(m.statusColor)
      .multilineTextAlignment(.leading).lineLimit(1).minimumScaleFactor(0.5).frame(maxWidth: .infinity, alignment: .leading).padding(.top, -1)
    bar.padding(.vertical, 1)
    if let heard { WatchLine(heard.faceLines(now), tight == 3 ? 10.8 : foot) } else { WatchLine(facts: [route, length], foot) }
    if more, heard != nil { WatchLine(facts: [route, length, m.flightNo], small) }
  }
  /// with word in the last 15 minutes, the plane on its line; without, Apple's own bar, which moves by itself
  @ViewBuilder private var bar: some View {
    if m.fresh {
      GeometryReader { g in
        let x = min(g.size.width - 6, max(6, g.size.width * m.progress))
        Capsule().fill(Color.white.opacity(0.4)).frame(height: 4).position(x: g.size.width / 2, y: g.size.height / 2)
        Capsule().fill(m.statusColor).frame(width: x, height: 4).position(x: x / 2, y: g.size.height / 2)
        Image(systemName: "airplane").font(.system(size: 11, weight: .black)).foregroundStyle(.white).position(x: x, y: g.size.height / 2)
      }
      .frame(height: 9)
    } else if let d = m.depart, let r = m.arrive, r > d {
      ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
        .progressViewStyle(.linear).tint(m.statusColor).frame(height: 9)
    }
  }

  @ViewBuilder private var landed: some View {
    let at = Self.filled(m.landedClock), t = short(m.landTerminal), hotel = Self.filled(m.a.hotelName)
    if let belt = look.belt {
      top(word(belt, beside: ["Landed"])) {
        Text("Landed")
        if let at { Text(at).font(.system(size: side + 4, weight: .black, design: .rounded)) }
      }
      WatchLine(["Bags"].flatMap { b in hotel.map { h in ([h] + FitWords.shorter(h)).map { "\(b) · \($0)" } + [b] } ?? ["\(b) · \(route)", b] }, foot)
      if more { WatchLine(facts: [t, hotel == nil ? nil : route, atHome], small) }
    } else {
      let city = m.diverted ? m.toCode : nil
      top(word("Landed", m.statusColor, beside: [at ?? city, atHome])) {
        if let at { Text(at) } else if let city { Text(city) }
        if let atHome { Text(atHome) }
      }
      WatchLine(facts: [hotel ?? route], foot)
      if more { WatchLine(facts: [t, m.s.stayOdds.map { "\($0)% StayOdds" }, hotel == nil ? nil : route], small) }
    }
  }

  @ViewBuilder private var cancelled: some View {
    word("Cancelled", LiveBrand.bad)
    WatchLine(facts: [route, m.flightNo], foot)
    WatchLine(["Check the airline app"], small)
  }

  @ViewBuilder private var stay: some View {
    let what = m.phase == "stay" ? "Check-out in" : "Check-in in"
    top(timer(m.s.targetDate, look.ink, beside: [what])) {
      Text(what)
      if let odds = m.s.stayOdds {
        Text("\(odds)%").font(.system(size: side + 1, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.coral)
          .padding(.horizontal, 5).padding(.vertical, 1).background(Capsule().fill(.white))
      }
    }
    WatchLine(facts: [m.a.hotelName ?? m.a.tripName], foot)
    if more { WatchLine(facts: [m.s.nightIndex.flatMap { i in m.a.nights.map { "Night \(i) of \($0)" } }, m.a.tripName == m.a.hotelName ? nil : m.a.tripName], small) }
  }
}

#endif


/// N171: the flight card's latest pushed times, saved for the Home Screen widgets (SnapshotStore.applyLiveCard), so they
/// follow a delay on plane messaging Wi-Fi like the card does. Saved when the card is drawn; a new state reloads the
/// widgets once.
@available(iOS 16.2, *)
enum LiveCardStore {
  /// a push that knows nothing about the plane replaces the whole state: what was last heard of this flight stays, with its
  /// time (Oliver 27 Dec: "make sure that the last data is saved")
  static func kept(_ from: String?, _ to: String?, _ dep: Date?) -> String? {
    guard let from, let to, let dep, let d = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: "stayodds_live_card_state"),
          d["fromCode"] as? String == from, d["toCode"] as? String == to, let p = d["plane"] as? String,
          let heard = PlaneHeard.read(p), heard.at > dep.timeIntervalSince1970 * 1000 - 15 * 60_000 else { return nil }
    return p
  }
  private static func sameFlight(_ d: [String: Any], _ from: String, _ to: String, _ dep: Date) -> Bool {
    d["fromCode"] as? String == from && d["toCode"] as? String == to && abs((d["departAt"] as? Double ?? 0) - dep.timeIntervalSince1970 * 1000) < 12 * 3_600_000
  }
  /// everything last saved about this flight, whoever said it
  static func facts(_ from: String?, _ to: String?, _ dep: Date?) -> [String: Any]? {
    guard let from, let to, let dep, var d = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: "stayodds_live_card_state"), sameFlight(d, from, to, dep) else { return nil }
    // N370: the same route twice in a day: a take-off or landing well before this one leaves was the earlier flight's
    for k in ["leftAt", "landedAt"] { if let t = d[k] as? Double, t < dep.timeIntervalSince1970 * 1000 - 3_600_000 { d[k] = nil } }
    return d
  }
  /// the gate this flight had before the one it has now
  static func gateWas(_ from: String?, _ to: String?, _ dep: Date?, now gate: String) -> String? {
    guard let from, let to, let dep, let d = UserDefaults(suiteName: stayOddsAppGroup)?.dictionary(forKey: "stayodds_live_card_state"),
          sameFlight(d, from, to, dep), d["gateLast"] as? String == gate, let b = d["gateBefore"] as? String, b != gate else { return nil }
    return b
  }
  /// the newest word is that it is up, or that it lands later: a landing heard before that no longer counts
  static func stillFlying(_ st: StayOddsTripAttributes.ContentState) -> Bool {
    st.landedAt == nil && st.phase != "landed" && (st.phase == "air" || (st.arriveAt ?? .distantPast) > Date())
  }
  @discardableResult
  static func save(_ context: ActivityViewContext<StayOddsTripAttributes>) -> Bool {
    let st = context.state
    guard let dep = st.departAt, let from = context.attributes.fromCode, let to = context.attributes.toCode,
          let defaults = UserDefaults(suiteName: stayOddsAppGroup) else { return false }
    var o: [String: Any] = ["fromCode": from, "toCode": to, "departAt": dep.timeIntervalSince1970 * 1000]
    if let a = st.arriveAt { o["arriveAt"] = a.timeIntervalSince1970 * 1000 }
    if let v = st.delayMinutes { o["delayMinutes"] = v }
    if let v = st.departNew { o["departNew"] = v }
    if let v = st.arriveNew { o["arriveNew"] = v }
    // N175: the gate, terminals, belt and cancellation too, so the Flight Board widget matches the Lock Screen
    if let v = st.gate, !v.isEmpty { o["gate"] = v }
    if let v = context.attributes.terminal, !v.isEmpty { o["terminal"] = v }
    if let v = st.arriveTerminal, !v.isEmpty { o["arriveTerminal"] = v }
    if let v = st.baggage, !v.isEmpty { o["baggage"] = v }
    if st.cancelled == true { o["cancelled"] = true }
    if st.liveKnown == true { o["liveKnown"] = true }
    // N367: kept from one push to the next, as our server's pushes don't carry them all
    let was = facts(from, to, dep)
    for (k, v) in [("wxTemp", st.wxTemp), ("wxSymbol", st.wxSymbol), ("wxWords", st.wxWords), ("homeTz", st.homeTz), ("homeName", st.homeName), ("divertedTo", st.divertedTo), ("divertedCity", st.divertedCity)] {
      if let x = v ?? was?[k] as? String, !x.isEmpty { o[k] = x }
    }
    if let v = st.homeAway ?? was?["homeAway"] as? Bool { o["homeAway"] = v }
    // our server says only that it has left or landed, not when
    let left = st.leftAt ?? (st.phase == "air" && was?["leftAt"] == nil ? dep : nil), down = st.landedAt ?? (st.phase == "landed" && was?["landedAt"] == nil ? st.arriveAt : nil)
    let flying = stillFlying(st)
    for (k, v) in [("downAt", st.downAt), ("leftAt", left), ("landedAt", down)] {
      if let x = v.map({ $0.timeIntervalSince1970 * 1000 }) ?? (k == "landedAt" && flying ? nil : was?[k] as? Double) { o[k] = x }
    }
    if o["divertedTo"] != nil { o["diverted"] = true }
    // a changed gate, for the watch card's "New gate · was B42" (the pushes only carry the gate as it is now)
    if let prev = defaults.dictionary(forKey: "stayodds_live_card_state"), sameFlight(prev, from, to, dep) {
      let now = st.gate.flatMap { $0.isEmpty ? nil : $0 }, last = prev["gateLast"] as? String
      if let now, let last, now != last { o["gateBefore"] = last } else if let b = prev["gateBefore"] { o["gateBefore"] = b }
      if let g = now ?? last { o["gateLast"] = g }
    } else if let g = st.gate, !g.isEmpty { o["gateLast"] = g }
    let sig = "\(from)\(to)\(o["departAt"] ?? "")\(o["arriveAt"] ?? "")\(st.delayMinutes ?? 0)\(st.departNew ?? "")\(st.arriveNew ?? "")\(st.gate ?? "")\(context.attributes.terminal ?? "")\(st.arriveTerminal ?? "")\(st.baggage ?? "")\(st.cancelled == true)\(st.liveKnown == true)\(st.phase ?? "")\(o["leftAt"] == nil)\(o["landedAt"] == nil)\(o["divertedTo"] ?? "")\(o["downAt"] == nil)"
    if let v = st.plane ?? kept(from, to, dep) { o["plane"] = v }
    // when the news was heard, never when the card was drawn: an old gate would win over a newer one in the widgets
    o["savedAt"] = [st.pushedAt, st.heardAt].compactMap { $0 }.max().map { $0.timeIntervalSince1970 * 1000 } ?? was?["savedAt"] as? Double ?? Date().timeIntervalSince1970 * 1000
    if defaults.string(forKey: "stayodds_live_card_sig") == sig {
      // N250: only the plane moved on: kept for the widgets each time, but they redraw for it every 20 minutes at most, as
      // iOS allows a widget only so many redraws a day and a new gate or delay must never be the one it refuses
      let had = defaults.dictionary(forKey: "stayodds_live_card_state")
      if had?["downAt"] as? Double != o["downAt"] as? Double { defaults.set(o, forKey: "stayodds_live_card_state") }
      guard let v = st.plane, v != had?["plane"] as? String else { return false }
      defaults.set(o, forKey: "stayodds_live_card_state")
      let now = Date().timeIntervalSince1970
      guard now - defaults.double(forKey: "stayodds_live_card_plane_at") > 20 * 60 else { return false }
      defaults.set(now, forKey: "stayodds_live_card_plane_at")
      WidgetCenter.shared.reloadAllTimelines()
      return true
    }
    defaults.set(o, forKey: "stayodds_live_card_state")
    defaults.set(sig, forKey: "stayodds_live_card_sig")
    WidgetCenter.shared.reloadAllTimelines()
    return true
  }
}

/// Airline names for the Lock Screen flight card when there is no logo, or one too long and thin to read (Oliver, 29 Dec 2026:
/// "we can have it without a logo, as long as it says the airline name"). The same list as NAMES in lib/flightAirlines.ts.
let airlineNames: [String: String] = [
  "2D": "Eastern Airlines", "3U": "Sichuan Airlines", "4Y": "Discover Airlines", "4Z": "Airlink", "5J": "Cebu Pacific",
  "6E": "IndiGo", "6H": "Israir", "7C": "Jeju Air", "7G": "StarFlyer", "8B": "TransNusa",
  "9C": "Spring Airlines", "A3": "Aegean Airlines", "A9": "Georgian Airways", "AA": "American Airlines", "AC": "Air Canada",
  "AD": "Azul", "AF": "Air France", "AH": "Air Algerie", "AI": "Air India", "AK": "AirAsia",
  "AM": "Aeromexico", "AR": "Aerolineas Argentinas", "AS": "Alaska Airlines", "AT": "Royal Air Maroc", "AV": "Avianca",
  "AY": "Finnair", "AZ": "ITA Airways", "B2": "Belavia", "B6": "JetBlue", "BA": "British Airways",
  "BC": "Skymark", "BF": "French Bee", "BG": "Biman Bangladesh", "BI": "Royal Brunei", "BR": "EVA Air",
  "BS": "US-Bangla", "BT": "airBaltic", "BW": "Caribbean Airlines", "BX": "Air Busan", "BY": "TUI Airways",
  "CA": "Air China", "CI": "China Airlines", "CM": "Copa Airlines", "CU": "Cubana", "CX": "Cathay Pacific",
  "CY": "Cyprus Airways", "CZ": "China Southern", "D7": "AirAsia X", "D8": "Norwegian", "DD": "Nok Air",
  "DE": "Condor", "DL": "Delta Air Lines", "DM": "Arajet", "DP": "Pobeda", "DT": "TAAG Angola",
  "DV": "SCAT Airlines", "DY": "Norwegian", "EI": "Aer Lingus", "EK": "Emirates", "EN": "Air Dolomiti",
  "ET": "Ethiopian Airlines", "EW": "Eurowings", "EY": "Etihad Airways", "F3": "flyadeal", "F8": "Flair Airlines",
  "F9": "Frontier Airlines", "FA": "FlySafair", "FB": "Bulgaria Air", "FD": "Thai AirAsia", "FI": "Icelandair",
  "FJ": "Fiji Airways", "FM": "Shanghai Airlines", "FO": "Flybondi", "FR": "Ryanair", "FS": "FlyArystan",
  "FY": "Firefly", "FZ": "flydubai", "G3": "GOL", "G4": "Allegiant Air", "G9": "Air Arabia",
  "GA": "Garuda Indonesia", "GF": "Gulf Air", "GK": "Jetstar Japan", "GL": "Air Greenland", "GQ": "Sky Express",
  "GR": "Aurigny", "GS": "Tianjin Airlines", "H2": "Sky Airline", "H4": "HiSky", "HA": "Hawaiian Airlines",
  "HD": "Air Do", "HM": "Air Seychelles", "HO": "Juneyao Air", "HU": "Hainan Airlines", "HV": "Transavia",
  "HX": "Hong Kong Airlines", "HY": "Uzbekistan Airways", "I2": "Iberia Express", "IB": "Iberia", "ID": "Batik Air",
  "IE": "Solomon Airlines", "IP": "Pelita Air", "IR": "Iran Air", "IT": "Tigerair Taiwan", "IU": "Super Air Jet",
  "IX": "Air India Express", "IZ": "Arkia", "J2": "Azerbaijan Airlines", "J9": "Jazeera Airways", "JA": "JetSmart",
  "JD": "Capital Airlines", "JL": "Japan Airlines", "JQ": "Jetstar", "JT": "Lion Air", "JU": "Air Serbia",
  "JX": "Starlux", "K6": "Air Cambodia", "KB": "Drukair", "KC": "Air Astana", "KE": "Korean Air",
  "KL": "KLM", "KM": "KM Malta Airlines", "KQ": "Kenya Airways", "KU": "Kuwait Airways", "KX": "Cayman Airways",
  "LA": "LATAM", "LG": "Luxair", "LH": "Lufthansa", "LJ": "Jin Air", "LM": "Loganair",
  "LO": "LOT Polish Airlines", "LS": "Jet2", "LX": "Swiss", "LY": "El Al", "MD": "Madagascar Airlines",
  "ME": "Middle East Airlines", "MF": "Xiamen Airlines", "MH": "Malaysia Airlines", "MK": "Air Mauritius", "MM": "Peach",
  "MS": "Egyptair", "MU": "China Eastern", "MX": "Breeze Airways", "NF": "Air Vanuatu", "NH": "ANA",
  "NK": "Spirit Airlines", "NO": "Neos", "NT": "Binter Canarias", "NX": "Air Macau", "NZ": "Air New Zealand",
  "OA": "Olympic Air", "OB": "Boliviana de Aviacion", "OD": "Batik Air Malaysia", "OG": "Play", "OK": "Czech Airlines",
  "OM": "MIAT Mongolian Airlines", "OO": "SkyWest", "OS": "Austrian Airlines", "OU": "Croatia Airlines", "OV": "SalamAir",
  "OZ": "Asiana Airlines", "P4": "Air Peace", "PA": "Airblue", "PC": "Pegasus", "PD": "Porter Airlines",
  "PG": "Bangkok Airways", "PK": "PIA", "PR": "Philippine Airlines", "PS": "Ukraine International Airlines", "PX": "Air Niugini",
  "Q2": "Maldivian", "QF": "Qantas", "QG": "Citilink", "QH": "Bamboo Airways", "QN": "Skytrans",
  "QP": "Akasa Air", "QR": "Qatar Airways", "QS": "Smartwings", "QV": "Lao Airlines", "QX": "Horizon Air",
  "QZ": "Indonesia AirAsia", "RA": "Nepal Airlines", "RC": "Atlantic Airways", "RJ": "Royal Jordanian", "RO": "TAROM",
  "RS": "Air Seoul", "RX": "Riyadh Air", "S4": "Azores Airlines", "S7": "S7 Airlines", "SA": "South African Airways",
  "SB": "Aircalin", "SC": "Shandong Airlines", "SG": "SpiceJet", "SI": "Blue Islands", "SK": "SAS",
  "SL": "Thai Lion Air", "SM": "Air Cairo", "SN": "Brussels Airlines", "SQ": "Singapore Airlines", "SS": "Corsair",
  "SU": "Aeroflot", "SV": "Saudia", "SY": "Sun Country Airlines", "SZ": "Somon Air", "T3": "Eastern Airways",
  "T5": "Turkmenistan Airlines", "TC": "Air Tanzania", "TG": "Thai Airways", "TK": "Turkish Airlines", "TL": "Airnorth",
  "TM": "LAM Mozambique", "TN": "Air Tahiti Nui", "TO": "Transavia France", "TP": "TAP Air Portugal", "TR": "Scoot",
  "TS": "Air Transat", "TU": "Tunisair", "TW": "T'way Air", "TX": "Air Caraibes", "U2": "easyJet",
  "U6": "Ural Airlines", "UA": "United Airlines", "UL": "SriLankan Airlines", "UO": "HK Express", "UP": "Bahamasair",
  "UU": "Air Austral", "UX": "Air Europa", "V7": "Volotea", "VA": "Virgin Australia", "VB": "Viva",
  "VF": "AJet", "VJ": "VietJet", "VN": "Vietnam Airlines", "VR": "Cabo Verde Airlines", "VS": "Virgin Atlantic",
  "VT": "Air Tahiti", "VY": "Vueling", "VZ": "Thai Vietjet", "W5": "Mahan Air", "W6": "Wizz Air",
  "WB": "RwandAir", "WF": "Wideroe", "WK": "Edelweiss", "WM": "Winair", "WN": "Southwest Airlines",
  "WS": "WestJet", "WX": "CityJet", "WY": "Oman Air", "X3": "TUIfly", "XJ": "Thai AirAsia X",
  "XK": "Air Corsica", "XP": "Avelo Airlines", "XQ": "SunExpress", "XY": "flynas", "Y4": "Volaris",
  "YP": "Air Premia", "Z2": "Philippines AirAsia", "ZE": "Eastar Jet", "ZG": "Zipair", "ZH": "Shenzhen Airlines",
  "ZL": "Rex",
]
