import AppIntents
import MapKit
import SwiftUI
import UIKit
import WidgetKit

// MARK: - Brand Palette & Bundled Artwork Loader
private enum Brand {
  static let espresso = Color(red: 0.114, green: 0.098, blue: 0.086)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  /// good news, a price that dropped (Oliver 28 Dec 2026: green is good news, orange is ours); goodText on dark photos
  static let good = Color(red: 0.059, green: 0.478, blue: 0.361)
  static let goodText = Color(red: 0.306, green: 0.796, blue: 0.627)
  static let sand = Color(red: 0.980, green: 0.965, blue: 0.941)
  static let amber = Color(red: 1.0, green: 0.769, blue: 0.361) // #FFC45C, the flap amber in the mock-ups
}

private func loadBundleUIImage(_ name: String, ext: String) -> UIImage? {
  guard let path = Bundle.main.path(forResource: name, ofType: ext) else { return nil }
  return UIImage(contentsOfFile: path)
}

private struct StayOddsLogoMark: View {
  var light: Bool = true
  var height: CGFloat = 14
  // no logo in widgets (Oliver 4 Dec 15:48): the design itself says StayOdds
  var body: some View { EmptyView() }
}

/// A black top-to-bottom shade drawn as an image. In tinted (accented) rendering, which StandBy uses, iOS repaints
/// every shape and colour layer in the tint colour, so a black LinearGradient became a white wash over the photo;
/// images marked full colour keep their colours, so this stays dark exactly like it is on the normal Home Screen.
private struct ShadeImage: View {
  /// (location 0...1, black opacity)
  let stops: [(Double, Double)]

  var body: some View {
    Image(uiImage: ShadeImage.render(stops))
      .resizable()
      .keepColoursWhenTinted()
      .accessibilityHidden(true)
  }

  private static var cache: [String: UIImage] = [:]

  static func render(_ stops: [(Double, Double)]) -> UIImage {
    let key = stops.map { "\($0.0):\($0.1)" }.joined(separator: ",")
    if let hit = cache[key] { return hit }
    let size = CGSize(width: 4, height: 256)
    let fmt = UIGraphicsImageRendererFormat.default()
    fmt.scale = 1
    fmt.opaque = false
    let img = UIGraphicsImageRenderer(size: size, format: fmt).image { ctx in
      let colors = stops.map { UIColor.black.withAlphaComponent($0.1).cgColor } as CFArray
      let locs = stops.map { CGFloat($0.0) }
      if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: locs) {
        ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: size.height), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
      }
    }
    cache[key] = img
    return img
  }
}

/// A plain background that never turns white. In tinted rendering (StandBy, tinted Home Screens) iOS repaints every colour
/// layer in the tint, so a plain dark or cream widget became solid white with white words on it: nothing to see (Oliver,
/// 30 Dec 2026, StandBy). There the ground is a dark picture that keeps its colours; at night there is none at all.
private struct PlainGround<S: ShapeStyle>: View {
  @Environment(\.widgetRenderingMode) private var mode
  let style: S
  init(_ style: S) { self.style = style }

  var body: some View {
    if mode == .vibrant {
      Color.clear
    } else if mode == .accented {
      Image(uiImage: PlainGroundImage.dark).resizable().keepColoursWhenTinted().accessibilityHidden(true)
    } else {
      Rectangle().fill(style)
    }
  }
}

private enum PlainGroundImage {
  static let dark: UIImage = {
    let fmt = UIGraphicsImageRendererFormat.default()
    fmt.scale = 1
    fmt.opaque = true
    return UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4), format: fmt).image { ctx in
      UIColor(Brand.espresso).setFill()
      ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
    }
  }()
}

private struct ResortArtworkBackdrop: View {
  @Environment(\.widgetRenderingMode) private var mode
  let imageName: String
  var topOpacity: Double = 0.38
  var bottomOpacity: Double = 0.84

  var body: some View {
    // StandBy at night (and other vibrant places) turns every dark shade into light: the photo's black fade showed
    // as a white wash over the bottom of the widget (Oliver 16 Dec). There, draw no backdrop at all.
    if mode == .vibrant { Color.clear } else { backdrop }
  }

  private var backdrop: some View {
    ZStack {
      PlainGround(Brand.espresso)
      if let uiImg = loadBundleUIImage(imageName, ext: "jpg") {
        Image(uiImage: uiImg)
          .resizable()
          .keepColoursWhenTinted()
          .aspectRatio(contentMode: .fill)
      }
      // drawn as a picture, so tinted mode (StandBy, tinted Home Screens) keeps it dark like the photo instead of
      // repainting it white (Oliver 16 Dec, StandBy screenshot)
      ShadeImage(stops: [(0, topOpacity), (0.5, 0.42), (1, bottomOpacity)])
    }
    .accessibilityHidden(true) // decorative: VoiceOver reads the widget's words, not "image"
  }
}

/// Hotel photo (saved by the app), else the destination's picture (Bali hotels show Bali), else the default artwork.
private struct PhotoBackdrop: View {
  let imageKey: String?
  let regionKey: String?
  // no stand-in beach: hotel photo, then its own country or region photo, else the plain brand colour (Oliver 4 Dec)
  var fallback: String? = nil
  var topOpacity: Double = 0.30
  var bottomOpacity: Double = 0.86
  /// how dark the clear middle is: a little more where words cross it (the flight board)
  var middleOpacity: Double = 0.12
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    // StandBy at night (and other vibrant places) turns every dark shade into light: the photo's black fade showed
    // as a white wash over the bottom of the widget (Oliver 16 Dec). There, draw no backdrop at all.
    if mode == .vibrant { Color.clear } else { backdrop }
  }

  private var backdrop: some View {
    ZStack {
      PlainGround(Brand.espresso)
      if let img = SharedArtwork.picture(imageKey: imageKey, regionKey: regionKey, fallback: fallback) {
        // Color.clear takes the space it is given; the photo fills it and is clipped, so a photo's own size
        // can never stretch the widget's layout
        Color.clear
          .overlay(
            Image(uiImage: img)
              .resizable()
              .keepColoursWhenTinted()
              .aspectRatio(contentMode: .fill)
          )
          .clipped()
        // a soft blur fading in over the lower half, where the text sits, so it reads without any panel behind it;
        // the top of the photo stays sharp (Oliver 4 Dec)
        Color.clear
          .overlay(
            Image(uiImage: img)
              .resizable()
              .keepColoursWhenTinted()
              .aspectRatio(contentMode: .fill)
              .blur(radius: 5, opaque: true)
          )
          .clipped()
          .mask(LinearGradient(stops: [.init(color: .clear, location: 0.38), .init(color: .black, location: 0.72)], startPoint: .top, endPoint: .bottom))
      }
      // as in the mock-ups: shade at the top and bottom where the text sits, the photo left clear through the middle
      // drawn as a picture, so tinted mode (StandBy, tinted Home Screens) keeps it dark like the photo instead of
      // repainting it as a white wash (Oliver 16 Dec, StandBy screenshot of Head-to-Head)
      ShadeImage(stops: [(0, topOpacity), (0.42, middleOpacity), (1, bottomOpacity)])
    }
    .accessibilityHidden(true) // decorative photo: VoiceOver reads the hotel name and score instead
  }
}

/// The hotel brand's own logo, straight on the photo (HIG: no container); on a light widget it keeps its colours.
private struct BrandLogoChip: View {
  let logoKey: String?
  var height: CGFloat = 20
  var onPhoto: Bool = true
  var maxWidthFactor: CGFloat = 6

  var body: some View {
    if let img = SharedArtwork.logo(logoKey) {
      BareMark(image: img, height: height, onPhoto: onPhoto, maxWidthFactor: maxWidthFactor)
    }
  }
}

/// N125: the brand's logo in its own colours on a small white plate (the app's BrandPlate), for busy photos where a
/// thin white mark disappears (QA 12 Dec 2026: Baros and Capella almost invisible on the large Watchlist). Tinted and
/// Clear Home Screens keep the bare mark, since the system turns a plate into a solid block there.
private struct LogoPlate: View {
  @Environment(\.widgetRenderingMode) private var mode
  let logoKey: String?
  var height: CGFloat = 16
  /// how many times wider than tall it may be
  var widest: CGFloat = 4.5

  var body: some View {
    if let img = SharedArtwork.logo(logoKey) {
      if mode != .fullColor || BareMark.isSolidBadge(img) {
        BareMark(image: img, height: height, onPhoto: true)
      } else {
        BareMark(image: img, height: height, onPhoto: false, maxWidthFactor: widest)
          .padding(.horizontal, height * 0.4)
          .padding(.vertical, height * 0.22)
          .background(RoundedRectangle(cornerRadius: height * 0.4, style: .continuous).fill(Color.white.opacity(0.96)))
          // one picture, so the shadow under the widget's words falls round the plate, not inside it on the logo
          .compositingGroup()
          .inkShadow(.black.opacity(0.25), radius: 2, y: 1)
      }
    }
  }
}

private func pct(_ v: Int?) -> String { v.map { "\($0)%" } ?? "—" }

/// Time to go, worded to fit (Oliver 4 Dec): three flaps of days ("218") read badly and pushed the label to
/// "DAY S...", so past 99 days it counts months ("7" "MONTHS TO GO"), then days once it's under 100.
/// N79: flight widgets said "7 months, 2 weeks" (the system's long relative text). Now "In 7 months" / "In 40 days",
/// with the live relative time only on the day itself, like the trip widget.
/// N129 (QA 12 Dec): one wording with the app (lib/countdown.ts): calendar days to the flight's own day, whole days
/// under a year, and saying what it counts to: "Flight in 209 days" (it said "In 7 months" beside the app's 209 days).
private struct LegWhen: View {
  let to: Date, now: Date
  /// N135: "Tomorrow" / "In 3 days" where the widget already says it's a flight (the medium flight board's centre)
  var bare: Bool = false
  /// N370: a flight's last day in words and with no seconds; a boat, a train or a car keeps the system's own
  var flight = true
  var weight = Font.Weight.heavy
  var align = Alignment.leading
  var body: some View {
    let cal = Calendar.current
    let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: to)).day ?? 0
    // N367: in the last week the hours too, "2d 10h" (the widgets have an entry ready for each next hour)
    let hours = Int((to.timeIntervalSince(now) / 3600).rounded(.down))
    if hours >= 24, hours < 7 * 24 { Text("\(bare ? "" : "Flight in ")\(hours / 24)d\(hours % 24 == 0 ? "" : " \(hours % 24)h")") }
    else if days >= 2 && bare { Text("In \(farWords(days, from: now))") }
    else if days >= 2 { Text("Flight in \(farWords(days, from: now))") }
    else if days == 1 { Text(bare ? "Tomorrow" : "Flight tomorrow") }
    else if flight { FlightLeft(goal: to, now: now, size: 11, weight: weight, rounded: false, align: align) }
    else { Text(to, style: .relative) }
  }
}

/// The moments to draw a flight again with no internet: each change of stage, and every hour while "2d 10h" stands there.
private func flightMoments(_ snap: StayOddsWidgetSnapshot?, _ depart: Date?, from now: Date) -> [Date] {
  var out = [now] + (snap?.flightTurns(after: now) ?? []).filter { $0.timeIntervalSince(now) < 36 * 3600 }
  if let d = depart {
    let left = d.timeIntervalSince(now)
    if left > 24 * 3600, left < 8 * 24 * 3600 {
      // a whole hour away from the leaving time, so the number is right the moment it changes
      let first = now.addingTimeInterval(left.truncatingRemainder(dividingBy: 3600) + 1)
      for i in 0..<12 { let t = first.addingTimeInterval(Double(i) * 3600); if d.timeIntervalSince(t) > 23 * 3600 { out.append(t) } }
    } else if left > 24 * 3600 { out.append(Calendar.current.startOfDay(for: now.addingTimeInterval(86400))) }
  }
  return Array(Set(out)).sorted()
}

/// A leg in a few words, from the one rule (FlightFacts): for the Lock Screen and the lines in the trip widgets.
private extension WidgetFlightSnapshot {
  func stage(_ now: Date) -> FlightStage { facts?.stage(at: now) ?? .before }
  /// "20:40", when somebody entered it
  var landsAt: String? { arriveLocal?.split(separator: " ").first.map(String.init) }
  /// where it is really going
  var goesTo: String { divertedTo ?? toCode ?? route.components(separatedBy: " → ").last ?? route }
  /// nil before it leaves
  func under(_ now: Date) -> String? {
    switch stage(now) {
    case .before, .boarding, .over: return nil
    case .waiting: return "Waiting to take off"
    case .air: return !isFlight ? "On the way" : landsAt.map { "Lands \($0)" } ?? "In the air"
    case .due: return landsAt.map { "Due to land \($0)" } ?? "Scheduled"
    case .landingNow: return "Landing now"
    case .landed: return "\(isFlight ? "Landed" : "Arrived")\(assumed(at: now) ? "" : landsAt.map { " \($0)" } ?? "")"
    case .cancelled: return "Cancelled"
    case .diverted: return divertedTo.map { "Diverted to \($0)" } ?? "Diverted"
    }
  }
  /// the line under it: the landing, and home's clock. Once it is under way the landing time is said beside it already
  func landing(_ now: Date) -> String? {
    switch stage(now) {
    case .before, .boarding, .over: return landingLine
    case .waiting: return landingLine.map { $0.hasPrefix("Lands ") ? "Due to land " + $0.dropFirst(6) : $0 }
    case .cancelled, .diverted: return nil
    default:
      guard let home = arriveHome, let name = homeName, home != arriveLocal else { return nil }
      return [arrivePlace, "\(home) \(name)"].compactMap { $0 }.joined(separator: " · ")
    }
  }
  /// one line for above the clock; the times are the airport's own, never the phone's
  func inline(_ now: Date) -> String {
    switch stage(now) {
    case .before, .boarding, .over: return [flightCode, departTime].compactMap { $0 }.joined(separator: " · ")
    case .waiting: return "\(flightCode) waiting to leave"
    case .due: return landsAt.map { "\(flightCode) due \($0)" } ?? "\(flightCode) · \(route)"
    case .diverted: return divertedTo.map { "\(flightCode) now to \($0)" } ?? "\(flightCode) diverted"
    default: return "\(flightCode) \((under(now) ?? "").lowercased())"
    }
  }
}

private struct ToGo {
  let value: String, unit: String, short: String, days: Int
  init(days: Int) {
    self.days = days
    let f = farOff(days)
    value = "\(f.n)"; unit = f.unit.uppercased(); short = farShort(days)
  }
  var label: String { "\(unit) TO GO" }
  var phrase: String { unit == "MONTHS" ? "In \(value) months" : "In \(value) \(unit.lowercased())" }
  /// N129: the trip's own wording, like Home's trip card: "Trip starts in 210 days"
  var tripPhrase: String {
    if days <= 0 { return "Trip starts today" }
    if days == 1 { return "Trip starts tomorrow" }
    return "Trip starts in \(farWords(days))"
  }
}

// MARK: - Tinted and Clear Home Screens (iOS 18+): the system turns every shape and picture into a single
// tint, so coloured pills became blank white blocks and logos white squares. Pictures keep their own colours,
// and filled pills become outlined ones, so text stays readable in every Home Screen style.
extension Image {
  @ViewBuilder func keepColoursWhenTinted() -> some View {
    if #available(iOS 18.0, *) {
      self.widgetAccentedRenderingMode(.fullColor)
    } else {
      self
    }
  }
}

/// Shadows and dark plates only in full colour: StandBy and tinted Home Screens repaint black as white, so a shadow became a
/// white glow round the words and a dark plate a pale block under white text (Oliver, 30 Dec 2026, StandBy).
private struct InkShadow: ViewModifier {
  @Environment(\.widgetRenderingMode) private var mode
  let color: Color, radius: CGFloat, x: CGFloat, y: CGFloat
  func body(content: Content) -> some View {
    content.shadow(color: mode == .fullColor ? color : .clear, radius: mode == .fullColor ? radius : 0, x: x, y: y)
  }
}
private struct DarkPlate<S: Shape>: ViewModifier {
  @Environment(\.widgetRenderingMode) private var mode
  let shape: S, opacity: Double
  func body(content: Content) -> some View {
    content.background(shape.fill(mode == .fullColor ? Color.black.opacity(opacity) : Color.white.opacity(opacity > 0 ? 0.12 : 0)))
  }
}
private extension View {
  func inkShadow(_ color: Color, radius: CGFloat, x: CGFloat = 0, y: CGFloat = 0) -> some View {
    modifier(InkShadow(color: color, radius: radius, x: x, y: y))
  }
  func darkPlate<S: Shape>(_ shape: S, _ opacity: Double) -> some View { modifier(DarkPlate(shape: shape, opacity: opacity)) }
}

enum FillShape { case capsule, circle, rounded(CGFloat) }

struct AccentSafeFill: ViewModifier {
  @Environment(\.widgetRenderingMode) private var mode
  let color: Color
  let shape: FillShape

  func body(content: Content) -> some View {
    if mode == .fullColor {
      switch shape {
      case .capsule: content.background(color, in: Capsule())
      case .circle: content.background(color, in: Circle())
      case .rounded(let r): content.background(color, in: RoundedRectangle(cornerRadius: r))
      }
    } else {
      switch shape {
      case .capsule: content.overlay(Capsule().stroke(Color.white.opacity(0.7), lineWidth: 1))
      case .circle: content.overlay(Circle().stroke(Color.white.opacity(0.7), lineWidth: 1))
      case .rounded(let r): content.overlay(RoundedRectangle(cornerRadius: r).stroke(Color.white.opacity(0.7), lineWidth: 1))
      }
    }
  }
}



// MARK: - C+ style (4 Dec 2026): destination photo, departures-board amber split-flaps for TIMES only (scores stay in
// bold StayOdds type), dark glass panels, StayOdds key + wordmark, white logo plates.
private enum CPlus {
  static let amber = Color(red: 1.0, green: 0.769, blue: 0.361)
  static let flapBg = Color(red: 0.082, green: 0.090, blue: 0.106)
}

/// Split-flap characters (times, days to go, minutes): dark tile, hinge line, amber glow. Tinted Home Screens get plain amber text.
private struct WFlap: View {
  @Environment(\.widgetRenderingMode) private var mode
  let text: String
  var size: CGFloat = 18
  var body: some View {
    if mode != .fullColor {
      Text(text).font(.system(size: size * 1.1, weight: .heavy, design: .monospaced))
    } else {
      HStack(spacing: size * 0.12) {
        ForEach(Array(text.enumerated()), id: \.offset) { _, ch in
          if ch == ":" || ch == " " || ch == "." {
            Text(String(ch)).font(.system(size: size * 0.9, weight: .heavy, design: .monospaced)).foregroundStyle(CPlus.amber)
          } else {
            ZStack {
              RoundedRectangle(cornerRadius: size * 0.2).fill(CPlus.flapBg)
              VStack(spacing: 0) { Color.white.opacity(0.06); Color.black.opacity(0.45) }
                .clipShape(RoundedRectangle(cornerRadius: size * 0.2))
              Rectangle().fill(Color.black.opacity(0.75)).frame(height: max(1, size * 0.05))
              Text(String(ch)).font(.system(size: size, weight: .heavy, design: .monospaced))
                .foregroundStyle(CPlus.amber)
                .shadow(color: CPlus.amber.opacity(0.55), radius: size * 0.28)
            }
            .frame(width: size * 0.95, height: size * 1.35)
          }
        }
      }
      .accessibilityLabel(text)
    }
  }
}

/// No mark at all (Oliver 4 Dec 15:48, "neat and tidy"): HIG says a widget seldom needs its logo, and the photos,
/// amber flaps and orange scores already say StayOdds. Kept as a type so the layouts stay unchanged.
private struct CPlusMark: View {
  var size: CGFloat = 12
  var wordmark: Bool = true
  var body: some View { EmptyView() }
}

private struct StayOddsKeyMark: View {
  var size: CGFloat = 16
  var body: some View {
    if let key = loadBundleUIImage("stayodds-key", ext: "png") {
      Image(uiImage: key).resizable().keepColoursWhenTinted().scaledToFit()
        .frame(width: size, height: size)
        .inkShadow(.black.opacity(0.35), radius: 2)
        .accessibilityLabel("StayOdds")
    } else {
      Image(systemName: "key.fill").font(.system(size: size * 0.8, weight: .bold)).foregroundStyle(Brand.coral)
    }
  }
}

private extension View {
  /// Was a dark glass panel behind each block (C+). The "Apple way" mock-ups put text straight on the photo, which
  /// reads cleaner (Oliver 4 Dec), so now it's only a soft shadow under the text for legibility; the backdrop's own
  /// gradient does the rest.
  func cplusPanel(_ radius: CGFloat = 12) -> some View {
    self.inkShadow(.black.opacity(0.55), radius: 3, y: 1)
  }

  /// CarPlay (and other places that remove widget backgrounds) still get the destination photo, drawn as content.
  func photoWhenBackgroundRemoved(imageKey: String?, regionKey: String?, fallback: String? = nil,
                                  top: Double = 0.35, bottom: Double = 0.85, enabled: Bool = true) -> some View {
    modifier(PhotoWhenBackgroundRemoved(imageKey: imageKey, regionKey: regionKey, fallback: fallback, top: top, bottom: bottom, enabled: enabled))
  }
}

private struct PhotoWhenBackgroundRemoved: ViewModifier {
  @Environment(\.showsWidgetContainerBackground) private var shows
  @Environment(\.widgetRenderingMode) private var mode
  let imageKey: String?
  let regionKey: String?
  let fallback: String?
  let top: Double
  let bottom: Double
  let enabled: Bool
  func body(content: Content) -> some View {
    if enabled && !shows && mode == .fullColor {
      content.background(
        PhotoBackdrop(imageKey: imageKey, regionKey: regionKey, fallback: fallback, topOpacity: top, bottomOpacity: bottom)
          .clipShape(ContainerRelativeShape())
      )
    } else {
      content
    }
  }
}

private func legLine(_ leg: WidgetFlightSnapshot) -> String {
  [leg.flightCode == leg.modeLabel ? nil : leg.flightCode, leg.route].compactMap { $0 }.joined(separator: " · ")
}

// MARK: - 1. Trip Countdown & Itinerary Widget (Smart Stack High Priority when <= 7 days)
struct TripCountdownEntry: TimelineEntry {
  let date: Date
  let trip: WidgetTripSnapshot?
  let relevance: TimelineEntryRelevance?
  var nextLeg: WidgetFlightSnapshot? = nil
  /// which of the user's trips is showing (flip with the ‹ › buttons) and how many there are
  var index: Int = 0
  var total: Int = 1
  /// N135: with no trip yet, the top of the shortlist (else the best nearby hotel) fills the widget with its photo
  var idea: WidgetHotelSnapshot? = nil
  var photoKey: String? { trip?.imageKey ?? (trip == nil ? idea?.imageKey : nil) }
  var photoRegion: String? { trip?.regionKey ?? (trip == nil ? idea?.regionKey : nil) }
}

/// The trip the Trip widget shows: the one picked with ‹ ›, else the next upcoming trip.
func tripCountdownEntry(_ snap: StayOddsWidgetSnapshot, at now: Date = Date()) -> TripCountdownEntry {
  let all = snap.allTrips
  let saved = UserDefaults(suiteName: "group.com.stayodds.app")?.integer(forKey: "stayodds_widget_trip_idx") ?? 0
  // N149: a widget set to one trip (Edit Widget) shows that trip, with no ‹ › flipper
  if SnapshotStore.scope.tripId != nil, let trip = snap.upcomingTrip {
    let rel = TimelineEntryRelevance(score: trip.isUrgent ? 100 : 25)
    return TripCountdownEntry(date: now, trip: trip, relevance: rel, nextLeg: snap.nextLeg(at: now), index: 0, total: 1, idea: nil)
  }
  let idx = all.isEmpty ? 0 : ((saved % all.count) + all.count) % all.count
  let trip = all.isEmpty ? snap.upcomingTrip : all[idx]
  let rel: TimelineEntryRelevance? = (trip?.isUrgent == true) ? TimelineEntryRelevance(score: 100) : TimelineEntryRelevance(score: 25)
  // the next leg belongs to the upcoming trip only
  let leg = (trip?.id == snap.upcomingTrip?.id) ? snap.nextLeg(at: now) : nil
  let idea = trip == nil ? (snap.shortlist.first ?? snap.nearby?.first) : nil
  return TripCountdownEntry(date: now, trip: trip, relevance: rel, nextLeg: leg, index: idx, total: max(all.count, 1), idea: idea)
}

@available(iOS 17.0, *)
struct CycleTripIntent: AppIntent {
  static var title: LocalizedStringResource = "Show Another Trip"
  static var description = IntentDescription("Flip between your StayOdds trips on the Home Screen.")

  @Parameter(title: "Step")
  var step: Int

  init() { self.step = 1 }
  init(step: Int) { self.step = step }

  func perform() async throws -> some IntentResult {
    let count = SnapshotStore.load().allTrips.count
    guard count > 1 else { return .result() }
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    let current = defaults?.integer(forKey: "stayodds_widget_trip_idx") ?? 0
    defaults?.set(((current + step) % count + count) % count, forKey: "stayodds_widget_trip_idx")
    WidgetCenter.shared.reloadTimelines(ofKind: "TripCountdownWidget")
    return .result()
  }
}

/// "‹ 2/3 ›" for flipping trips; hidden when there is only one trip.
struct TripFlipper: View {
  let index: Int
  let total: Int
  /// N135: tighter for the small widget, so the arrows and "1/2" fit whole beside "1 STOP"
  var compact: Bool = false
  var body: some View {
    if total > 1 {
      HStack(spacing: compact ? 2 : 4) {
        Button(intent: CycleTripIntent(step: -1)) {
          Image(systemName: "chevron.left").font(.system(size: 11, weight: .black))
        }.buttonStyle(.plain)
        Text("\(index + 1)/\(total)").font(.system(size: 11, weight: .heavy, design: .rounded))
        Button(intent: CycleTripIntent(step: 1)) {
          Image(systemName: "chevron.right").font(.system(size: 11, weight: .black))
        }.buttonStyle(.plain)
      }
      .foregroundStyle(.white)
      .padding(.horizontal, compact ? 5 : 7).padding(.vertical, 3)
      .darkPlate(Capsule(), 0.45)
    }
  }
}

/// N135: the Trip widget with no trip was "Plan Your Trip" on a plain dark box. Now the top of the shortlist sits on its
/// own photo: its brand logo (or name) and score, under a small "FROM YOUR SHORTLIST" line, as a nudge to plan around it.
struct TripIdeaPanel: View {
  let hotel: WidgetHotelSnapshot
  var compact: Bool
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(compact ? "SHORTLIST" : "FROM YOUR SHORTLIST")
        .font(.system(size: 11, weight: .heavy)).foregroundStyle(CPlus.amber).lineLimit(1).fixedSize()
      HStack(spacing: 6) {
        if let img = SharedArtwork.logo(hotel.logoKey) {
          BareMark(image: img, height: compact ? 15 : 18, maxWidthFactor: compact ? 4.5 : 6)
        }
        if !compact || SharedArtwork.logo(hotel.logoKey) == nil {
          Fit(hotel.name, compact ? 12 : 13, .bold, lines: compact ? 2 : 1).foregroundStyle(.white)
        }
        Spacer(minLength: 0)
        if let odds = hotel.stayOdds {
          Text("\(odds)%").font(.system(size: compact ? 18 : 16, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
            .inkShadow(.black.opacity(0.5), radius: 2).fixedSize()
        }
      }
      if !compact {
        Fit([hotel.location, hotel.country].filter { !$0.isEmpty }.joined(separator: ", "), 11, .semibold).foregroundStyle(.white.opacity(0.8))
      }
    }
    .padding(.horizontal, compact ? 0 : 8).padding(.vertical, compact ? 0 : 6)
    .modifier(IdeaPanelBack(on: !compact))
  }
}

private struct IdeaPanelBack: ViewModifier {
  let on: Bool
  func body(content: Content) -> some View {
    if on { content.cplusPanel(10) } else { content }
  }
}

struct TripCountdownProvider: TimelineProvider {
  func placeholder(in context: Context) -> TripCountdownEntry {
    TripCountdownEntry(date: Date(), trip: StayOddsWidgetSnapshot.placeholder.upcomingTrip, relevance: TimelineEntryRelevance(score: 100))
  }

  func getSnapshot(in context: Context, completion: @escaping (TripCountdownEntry) -> Void) {
    completion(tripCountdownEntry(SnapshotStore.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TripCountdownEntry>) -> Void) {
    let snap = SnapshotStore.load(), now = Date()
    // N367: ready for take-off, landing and the next flight: the time left went past zero and counted up again
    let moments = SnapshotStore.hasSynced ? flightMoments(snap, snap.nextLeg(at: now)?.departureDate, from: now) : [now]
    let entries = moments.map { tripCountdownEntry(snap, at: $0) }
    completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(3 * 3600))))
  }
}

/// The trip countdown's number with no plate behind it (Oliver 4 Dec): big white digits straight on the photo with a soft
/// shadow, so the hotel shows through. The departures-board flaps stay on the flight widgets, where they mean "flight".
struct BareCount: View {
  let text: String
  var size: CGFloat
  var body: some View {
    Text(text)
      .font(.system(size: size, weight: .black, design: .rounded))
      .foregroundStyle(.white)
      .monospacedDigit()
      .inkShadow(.black.opacity(0.55), radius: 3, y: 1)
      .lineLimit(1).fixedSize()
  }
}

struct TripCountdownWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: TripCountdownEntry

  /// no trip and no saved hotel to suggest: a photo and what to do, never a bare dark box
  private var nothing: Bool { entry.trip == nil && entry.idea == nil && entry.photoKey == nil && entry.photoRegion == nil }

  private func mediumTrip(_ n: Int, flight: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: n < 3 ? 3 : 6) {
          HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 3) {
              CPlusMark(size: 11)
              Fit(entry.trip?.name ?? "Plan Your Trip", 17, .black, lines: 2, least: 0.7)
                .foregroundStyle(.white)
                .inkShadow(.black.opacity(0.4), radius: 2, y: 1)
            }
            Spacer()
            TripFlipper(index: entry.index, total: entry.total)
            if let days = entry.trip?.daysUntil, days > 0 {
              VStack(alignment: .trailing, spacing: n < 3 ? 1 : 3) {
                BareCount(text: ToGo(days: days).value, size: n < 3 ? 24 : 32)
                ViewThatFits(in: .horizontal) {
                  Text(ToGo(days: days).label)
                  Text(ToGo(days: days).unit)
                }
                .font(.system(size: 11, weight: .heavy)).foregroundStyle(CPlus.amber).lineLimit(1).minimumScaleFactor(0.7)
              }
            }
          }
          Spacer(minLength: 2)
          if let stops = entry.trip?.stops.prefix(n), !stops.isEmpty {
            VStack(spacing: 4) {
              ForEach(Array(stops.enumerated()), id: \.element.id) { idx, stop in
                HStack(spacing: 6) {
                  Text("\(idx + 1)").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.espresso)
                    .frame(width: 15, height: 15).modifier(AccentSafeFill(color: Brand.apricot, shape: .circle))
                  Fit(stop.name, 12, .bold, least: 0.7).foregroundStyle(.white).frame(maxWidth: .infinity, alignment: .leading)
                  LogoPlate(logoKey: stop.logoKey, height: 10, widest: 4).fixedSize()
                  if let odds = stop.stayOdds {
                    Text("\(odds)%").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.apricot)
                  }
                }
              }
              // N135: with one or two stops the panel had room to spare: the next flight goes under them
              if flight, stops.count <= 2, let leg = entry.nextLeg, let d = leg.departureDate, d > entry.date || leg.under(entry.date) != nil {
                HStack(spacing: 6) {
                  if SharedArtwork.logo(leg.airlineLogoKey) != nil {
                    FlightLogoStrip(airlineKey: leg.airlineLogoKey, aircraftKey: nil, aircraft: nil, height: 13)
                  } else {
                    Image(systemName: leg.symbolName).font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.apricot)
                  }
                  ViewThatFits(in: .horizontal) {
                    Text(legLine(leg)).fixedSize()
                    Text(leg.route).fixedSize()
                  }
                  .font(.system(size: 12, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                  Spacer(minLength: 4)
                  Group { if let said = leg.under(entry.date) { Text(said) } else { LegWhen(to: d, now: entry.date, bare: true, flight: leg.isFlight, align: .trailing) } }
                    .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
                    .lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 96, alignment: .trailing)
                }
              }
            }
            .padding(.horizontal, 8).padding(.vertical, n < 3 ? 4 : 6)
            .cplusPanel(10)
          }
          if entry.trip == nil, let idea = entry.idea { TripIdeaPanel(hotel: idea, compact: false) }
        }
  }

  private func largeTrip(_ n: Int, top: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
          HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 3) {
              CPlusMark(size: 11)
              Fit(entry.trip?.name ?? "Plan Your Trip", 19, .black, lines: 2, least: 0.7).foregroundStyle(.white)
              HStack(spacing: 8) {
                if let start = entry.trip?.startLabel {
                  Text(start).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).fixedSize()
                }
                TripFlipper(index: entry.index, total: entry.total)
              }
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
              if let score = entry.trip?.tripScore {
                Text("\(score)%").font(.system(size: 26, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
                Text("TRIP SCORE").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.85))
              }
              if let days = entry.trip?.daysUntil, days > 0 {
                HStack(spacing: 5) {
                  BareCount(text: ToGo(days: days).value, size: 22)
                  Text(ToGo(days: days).unit).font(.system(size: 11, weight: .heavy)).foregroundStyle(CPlus.amber)
                }
              }
            }
          }
          Spacer(minLength: 2)
          // N135: no empty panel when there are no stops
          if !(entry.trip?.stops ?? []).isEmpty {
          VStack(spacing: 5) {
            ForEach(Array((entry.trip?.stops ?? []).prefix(n).enumerated()), id: \.element.id) { idx, stop in
              HStack(spacing: 7) {
                Text("\(idx + 1)").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.espresso)
                  .frame(width: 16, height: 16).modifier(AccentSafeFill(color: Brand.apricot, shape: .circle))
                VStack(alignment: .leading, spacing: 0) {
                  // never "The St. Regis Bali Re…" (Oliver: no truncation): one line if it fits, otherwise two smaller lines
                  Fit(stop.name, 12.5, .bold, lines: 2, least: 0.85).foregroundStyle(.white)
                  // N135: "Wed 10 Dec · 3n · R…" beside a wide logo: the place drops out before anything is cut
                  ViewThatFits(in: .horizontal) {
                    Text([stop.checkInLabel, "\(stop.nights)n", stop.location].compactMap { $0 }.joined(separator: " · ")).fixedSize()
                    Text([stop.checkInLabel, "\(stop.nights)n"].compactMap { $0 }.joined(separator: " · ")).fixedSize()
                    Text("\(stop.nights)n").fixedSize()
                  }
                  .font(.system(size: 11, weight: .medium)).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
                }
                Spacer()
                // N135: a wordmark (EDITION) no wider than 4x its height, so the name and dates keep their room
                LogoPlate(logoKey: stop.logoKey, height: 14, widest: 4)
                Text(pct(stop.stayOdds)).font(.system(size: 12, weight: .black)).foregroundStyle(Brand.apricot)
              }
            }
          }
          .padding(8)
          .cplusPanel(12)
          }
          if let leg = entry.nextLeg {
            VStack(alignment: .leading, spacing: 2) {
              HStack(spacing: 6) {
                if SharedArtwork.logo(leg.airlineLogoKey) != nil {
                  FlightLogoStrip(airlineKey: leg.airlineLogoKey, aircraftKey: nil, aircraft: nil, height: 14)
                } else {
                  Image(systemName: leg.symbolName).font(.system(size: 12, weight: .bold)).foregroundStyle(Brand.apricot)
                }
                // reworded to fit, never "...": "NEXT · TG917 · LHR → BKK", then without "NEXT", then just the route
                ViewThatFits(in: .horizontal) {
                  // (never two alike: ViewThatFits stops on them)
                  if leg.under(entry.date) == nil { Text("NEXT · \(legLine(leg))") }
                  if legLine(leg) != leg.route { Text(legLine(leg)) }
                  Text(leg.route)
                }
                .font(.system(size: 11, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                Spacer(minLength: 4)
                if let said = leg.under(entry.date) {
                  // the whole line, or its short form where a small phone would cut it
                  let brief = said.replacingOccurrences(of: "Due to land", with: "Due").replacingOccurrences(of: "Waiting to take off", with: "Not left yet")
                  if brief != said {
                    ViewThatFits(in: .horizontal) { Text(said).fixedSize(); Text(brief).lineLimit(1) }
                      .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
                  } else {
                    Text(said).font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot).lineLimit(1).minimumScaleFactor(0.7)
                  }
                } else if let d = leg.departureDate, d > entry.date {
                  // "in 7mo" / "in 40d" rather than the system's long "7 mths, 5 days"; a live timer on the day itself
                  // N90: never .fixedSize() on the live relative text. On the day of the flight (under 24 h) that
                  // combination blanked the whole large widget (white in the gallery, black on the Home Screen).
                  let cal = Calendar.current
                  let days = max(1, cal.dateComponents([.day], from: cal.startOfDay(for: entry.date), to: cal.startOfDay(for: d)).day ?? 1)
                  if d.timeIntervalSince(entry.date) >= 24 * 3600, d.timeIntervalSince(entry.date) < 7 * 24 * 3600 {
                    LegWhen(to: d, now: entry.date, bare: true)
                      .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot).lineLimit(1)
                  } else if d.timeIntervalSince(entry.date) >= 24 * 3600 {
                    Text("in \(ToGo(days: days).short)")
                      .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot).lineLimit(1).fixedSize()
                  } else if leg.isFlight {
                    FlightLeft(goal: d, now: entry.date, size: 11, weight: .heavy, rounded: false, align: .trailing).foregroundStyle(Brand.apricot)
                  } else {
                    Text(d, style: .relative)
                      .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
                      .multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.7)
                      .frame(maxWidth: 96, alignment: .trailing)
                  }
                } else if let when = leg.dateLabel {
                  Text(when).font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.85))
                }
              }
              if let landing = leg.landing(entry.date) {
                LandingFit(landing, 11, .bold).foregroundStyle(Brand.apricot)
              }
            }
            .padding(.horizontal, 8).padding(.vertical, 6)
            .cplusPanel(10)
          }
          if top, let top = entry.trip?.topRated {
            HStack(spacing: 6) {
              ViewThatFits(in: .horizontal) {
                Text("TOP-RATED IN \(top.country.uppercased())").fixedSize()
                Text("TOP-RATED").fixedSize()
              }
              .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
              // the full hotel name over two lines rather than "Siri Sala Private Thai…"
              Fit(top.name, 11, .bold, lines: 2).foregroundStyle(.white)
              Spacer()
              Text(pct(top.stayOdds)).font(.system(size: 11, weight: .black)).foregroundStyle(.white)
            }
            .padding(.horizontal, 8).padding(.vertical, 6)
            .cplusPanel(10)
          }
          if entry.trip == nil, let idea = entry.idea { TripIdeaPanel(hotel: idea, compact: false) }
        }
  }

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: 1) {
            Text(entry.trip?.daysUntil.map { $0 > 0 ? ToGo(days: $0).short : "Now" } ?? "\(entry.trip?.stopCount ?? 0)")
              .font(.system(size: 16, weight: .black, design: .rounded))
            Text(entry.trip?.daysUntil != nil ? "TRIP" : "STOPS")
              .font(.system(size: 11, weight: .bold))
          }
        }
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 2) {
          Text("STAYODDS TRIP").font(.system(size: 11, weight: .heavy)).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading)
          Fit(entry.trip?.name ?? "Plan a Trip", 13, .bold, least: 0.7)
          if let days = entry.trip?.daysUntil, days > 0 {
            Text("\(ToGo(days: days).tripPhrase) · \(entry.trip?.stopsText ?? "0 stops")").font(.system(size: 11)).lineLimit(1).minimumScaleFactor(0.8)
          } else {
            Text(entry.trip?.leavesToday == true ? entry.trip!.whenText : entry.trip?.stopCount == 1 ? "1 luxury stop" : "\(entry.trip?.stopCount ?? 0) luxury stops").font(.system(size: 11))
          }
        }
      case _ where nothing && !Extras.isAccessory(family):
        ExtrasEmpty(family: family, symbol: "suitcase.fill", title: "Your next trip", line: "Plan a trip in StayOdds.", short: "Plan a trip")
          .containerBackground(for: .widget) { PhotoBackdrop(imageKey: nil, regionKey: "thailand", topOpacity: 0.45, bottomOpacity: 0.9) }
      case .systemMedium:
        // three stops when they fit whole, two on the smallest iPhones
        ViewThatFits(in: .vertical) { mediumTrip(3); mediumTrip(2); mediumTrip(2, flight: false); mediumTrip(1, flight: false) }
        .padding(14)
        .photoWhenBackgroundRemoved(imageKey: entry.photoKey, regionKey: entry.photoRegion)
        .containerBackground(for: .widget) {
          PhotoBackdrop(imageKey: entry.photoKey, regionKey: entry.photoRegion, topOpacity: 0.42, bottomOpacity: 0.86)
        }
      case .systemLarge:
        // everything when it fits; then without the top-rated line, then fewer stops: whole rows go, nothing is cut
        ViewThatFits(in: .vertical) { largeTrip(4, top: true); largeTrip(4, top: false); largeTrip(3, top: false); largeTrip(2, top: false) }
        .padding(14)
        .photoWhenBackgroundRemoved(imageKey: entry.photoKey, regionKey: entry.photoRegion)
        .containerBackground(for: .widget) {
          PhotoBackdrop(imageKey: entry.photoKey, regionKey: entry.photoRegion, topOpacity: 0.40, bottomOpacity: 0.80)
        }
      case .accessoryInline:
        if let leg = entry.nextLeg, let d = leg.departureDate, d > entry.date || leg.under(entry.date) != nil {
          Label(leg.under(entry.date) == nil ? [leg.flightCode == leg.modeLabel ? nil : leg.modeLabel, leg.inline(entry.date).replacingOccurrences(of: " · ", with: " ")].compactMap { $0 }.joined(separator: " ") : leg.inline(entry.date), systemImage: leg.symbolName)
        } else if let days = entry.trip?.daysUntil, days > 0 {
          FitInline(entry.trip?.name ?? "StayOdds trip", head: "\(ToGo(days: days).short) · ", symbol: "airplane")
        } else {
          FitInline(entry.trip?.name ?? "StayOdds", symbol: "suitcase")
        }
      default: // systemSmall (also StandBy and CarPlay)
        // "7 MONTHS TO GO" / "12 DAYS TO GO" read as one line on a departures board: the flaps, then the words stacked
        // beside them, so nothing is ever cut to "..." (Oliver 4 Dec); trip arrows alone on the top row
        VStack(alignment: .leading, spacing: 6) {
          // N135: "1 ST..." beside a squashed "‹ ›" with no count (Oliver's Duo, 12 Dec). The label never shrinks; the
          // arrows only show when they fit whole beside it, otherwise the label has the row to itself.
          let n = entry.trip?.stopCount ?? 0
          let label = Text(entry.trip?.leavesToday == true ? "TODAY" : n == 1 ? "1 STOP" : "\(n) STOPS").font(.system(size: 12, weight: .heavy)).foregroundStyle(CPlus.amber)
            .lineLimit(1).fixedSize()
          // the trip has started: no "0 days to go", its hotel instead (Oliver's phone, 28 Dec 2026)
          let showLabel = (entry.trip?.daysUntil ?? 0) <= 0 && entry.trip != nil
          ViewThatFits(in: .horizontal) {
            HStack(spacing: 4) {
              if showLabel { label }
              Spacer(minLength: 4)
              TripFlipper(index: entry.index, total: entry.total, compact: true).fixedSize()
            }
            HStack(spacing: 4) {
              if showLabel { label }
              Spacer(minLength: 0)
            }
          }
          Spacer(minLength: 0)
          if let days = entry.trip?.daysUntil, days > 0 {
            // The words never get cut to "TO..." (Oliver's iPhone, 5 Dec): try the big count first, then a smaller
            // count, then the words on their own line under the count.
            let words = VStack(alignment: .leading, spacing: 0) {
              Text(ToGo(days: days).unit)
              Text("TO GO")
            }
            .font(.system(size: 12, weight: .heavy)).foregroundStyle(CPlus.amber).lineLimit(1).fixedSize()
            ViewThatFits(in: .horizontal) {
              HStack(alignment: .center, spacing: 6) { BareCount(text: ToGo(days: days).value, size: 38); words }
              HStack(alignment: .center, spacing: 5) { BareCount(text: ToGo(days: days).value, size: 30); words }
              VStack(alignment: .leading, spacing: 0) {
                BareCount(text: ToGo(days: days).value, size: 34)
                Fit(ToGo(days: days).label, 12, .heavy, least: 0.85).foregroundStyle(CPlus.amber)
              }
            }
          }
          // N135: on the trip itself (no countdown) the middle was empty: the stop's brand logo and its score
          if (entry.trip?.daysUntil ?? 0) <= 0, let stop = entry.trip?.stops.first {
            HStack(spacing: 6) {
              if let img = SharedArtwork.logo(stop.logoKey) {
                // at most 4.5x as wide as tall, so a wordmark (EDITION) and the score always fit the small width
                BareMark(image: img, height: 16, maxWidthFactor: 4.5)
              } else {
                Fit(stop.name, 12, .bold, lines: 2).foregroundStyle(.white)
              }
              if let odds = stop.stayOdds {
                Text("\(odds)%").font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
                  .inkShadow(.black.opacity(0.5), radius: 2).fixedSize()
              }
            }
          }
          if entry.trip == nil, let idea = entry.idea { TripIdeaPanel(hotel: idea, compact: true) }
          Fit(entry.trip?.name ?? "Plan a Trip", 15, .black, lines: 2, least: 0.7)
            .foregroundStyle(.white)
            .inkShadow(.black.opacity(0.45), radius: 2, y: 1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .photoWhenBackgroundRemoved(imageKey: entry.photoKey, regionKey: entry.photoRegion)
        .containerBackground(for: .widget) {
          PhotoBackdrop(imageKey: entry.photoKey, regionKey: entry.photoRegion, topOpacity: 0.35, bottomOpacity: 0.85)
        }
      }
    }
    .widgetURL(URL(string: entry.trip?.deepLink ?? "stayodds://trips"))
  }
}

struct TripCountdownWidget: Widget {
  let kind = "TripCountdownWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: TripChoiceIntent.self, provider: ScopedProvider<TripCountdownProvider, TripChoiceIntent>(base: TripCountdownProvider())) { entry in
      TripCountdownWidgetView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Trip Countdown")
    .description("See your next trip: days to go, each stop's score, the next flight or transfer, and the top hotel there.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    // the padding inside is the margin: with the system's as well, names had 81 points of a 141 point widget
    .contentMarginsDisabled()
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
  }
}

// MARK: - 2. Pinned Hotel Scorecard Widget (AppIntent Configurable)
@available(iOS 17.0, *)
struct HotelAppEntity: AppEntity {
  let id: String
  let name: String
  let location: String
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Shortlisted Hotel"
  static var defaultQuery = HotelEntityQuery()
  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(location)")
  }
}

@available(iOS 17.0, *)
struct HotelEntityQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [HotelAppEntity] {
    SnapshotStore.load().shortlist
      .filter { identifiers.contains($0.id) }
      .map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
  func suggestedEntities() async throws -> [HotelAppEntity] {
    SnapshotStore.load().shortlist.map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
  /// A newly added Hotel Score widget takes the newest pinned hotel that no other Hotel Score widget shows yet,
  /// so adding 5 widgets gives 5 different pinned hotels without editing each one.
  func defaultResult() async -> HotelAppEntity? {
    let snap = SnapshotStore.load()
    let list = snap.shortlist
    var used = Set<String>()
    // iOS 18+: skip hotels other Hotel Score widgets already show. Older iOS: the newest pinned hotel.
    if #available(iOS 18.0, *) {
      if let configs = try? await WidgetCenter.shared.currentConfigurations() {
        for c in configs where c.kind == "PinnedHotelWidget" {
          if let intent: SelectHotelIntent = c.widgetConfigurationIntent(of: SelectHotelIntent.self), let id = intent.hotel?.id {
            used.insert(id)
          }
        }
      }
    }
    let pinned = snap.pinnedIds ?? []
    let pick = pinned.first(where: { id in !used.contains(id) && list.contains(where: { $0.id == id }) })
      .flatMap { id in list.first(where: { $0.id == id }) }
      ?? list.first(where: { !used.contains($0.id) })
      ?? list.first
    return pick.map { HotelAppEntity(id: $0.id, name: $0.name, location: $0.country) }
  }
}

@available(iOS 17.0, *)
enum WidgetLook: String, AppEnum {
  case photo, light, dark, minimal
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
  static var caseDisplayRepresentations: [WidgetLook: DisplayRepresentation] = [
    .photo: "Photo",
    .light: "Light",
    .dark: "Dark",
    .minimal: "Minimal",
  ]
}

@available(iOS 17.0, *)
struct SelectHotelIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Pinned Hotel"
  static var description = IntentDescription("Choose a shortlisted hotel and a style for this widget.")
  @Parameter(title: "Hotel")
  var hotel: HotelAppEntity?
  @Parameter(title: "Style", default: .photo)
  var style: WidgetLook
}

@available(iOS 17.0, *)
struct CycleShortlistIntent: AppIntent {
  static var title: LocalizedStringResource = "Cycle Shortlisted Resort"
  static var description = IntentDescription("Step forward or backward through your shortlisted resorts right on the Home Screen.")

  @Parameter(title: "Step")
  var step: Int
  /// which widget: the hotel chosen in Edit Widget ("_auto" when none), so each widget steps on its own
  @Parameter(title: "Widget")
  var widgetKey: String
  /// the hotel the widget shows now, so the step starts from what the user sees
  @Parameter(title: "Showing")
  var showing: String

  init() {
    self.step = 1
    self.widgetKey = PinnedCycle.auto
    self.showing = ""
  }

  init(step: Int, widgetKey: String, showing: String) {
    self.step = step
    self.widgetKey = widgetKey
    self.showing = showing
  }

  func perform() async throws -> some IntentResult {
    let list = SnapshotStore.load().shortlist
    guard !list.isEmpty else { return .result() }
    let current = list.firstIndex(where: { $0.id == showing }) ?? 0
    let next = (current + step + list.count * 10) % list.count
    PinnedCycle.set(list[next].id, for: widgetKey)
    WidgetCenter.shared.reloadTimelines(ofKind: "PinnedHotelWidget")
    return .result()
  }
}

/// Where each Hotel Score widget has been stepped to with its arrows (the hotel chosen in Edit Widget is only
/// where it starts; it used to win every time, so the arrows did nothing on a widget with a chosen hotel).
enum PinnedCycle {
  static let auto = "_auto"
  private static let key = "stayodds_widget_cycle_v2"
  private static var defaults: UserDefaults? { UserDefaults(suiteName: "group.com.stayodds.app") }
  static func get(_ widgetKey: String) -> String? {
    (defaults?.dictionary(forKey: key) as? [String: String])?[widgetKey]
  }
  static func set(_ hotelId: String, for widgetKey: String) {
    var map = (defaults?.dictionary(forKey: key) as? [String: String]) ?? [:]
    map[widgetKey] = hotelId
    defaults?.set(map, forKey: key)
  }
}

@available(iOS 17.0, *)
struct PinnedHotelEntry: TimelineEntry {
  let date: Date
  let hotel: WidgetHotelSnapshot?
  let index: Int
  let total: Int
  var style: WidgetLook = .photo
  var widgetKey: String = PinnedCycle.auto
}

@available(iOS 17.0, *)
struct PinnedHotelProvider: AppIntentTimelineProvider {
  private func resolveHotel(for configuration: SelectHotelIntent) -> (WidgetHotelSnapshot?, Int, Int) {
    let list = SnapshotStore.load().shortlist
    guard !list.isEmpty else { return (nil, 0, 0) }
    // stepped with the arrows: that hotel, while it is still in the list
    if let id = PinnedCycle.get(widgetKey(configuration)), let idx = list.firstIndex(where: { $0.id == id }) {
      return (list[idx], idx, list.count)
    }
    if let sel = configuration.hotel, let idx = list.firstIndex(where: { $0.id == sel.id }) {
      return (list[idx], idx, list.count)
    }
    let defaults = UserDefaults(suiteName: "group.com.stayodds.app")
    let stored = defaults?.integer(forKey: "stayodds_widget_shortlist_idx") ?? 0
    let safeIdx = ((stored % list.count) + list.count) % list.count
    return (list[safeIdx], safeIdx, list.count)
  }
  private func widgetKey(_ configuration: SelectHotelIntent) -> String {
    configuration.hotel?.id ?? PinnedCycle.auto
  }

  func placeholder(in context: Context) -> PinnedHotelEntry {
    guard SnapshotStore.hasSynced else { return PinnedHotelEntry(date: Date(), hotel: StayOddsWidgetSnapshot.placeholder.shortlist.first, index: 0, total: 3) }
    let (match, idx, total) = resolveHotel(for: SelectHotelIntent())
    return PinnedHotelEntry(date: Date(), hotel: match, index: idx, total: total)
  }
  func snapshot(for configuration: SelectHotelIntent, in context: Context) async -> PinnedHotelEntry {
    let (match, idx, total) = resolveHotel(for: configuration)
    return PinnedHotelEntry(date: Date(), hotel: match, index: idx, total: total, style: configuration.style, widgetKey: widgetKey(configuration))
  }
  func timeline(for configuration: SelectHotelIntent, in context: Context) async -> Timeline<PinnedHotelEntry> {
    let (match, idx, total) = resolveHotel(for: configuration)
    let entry = PinnedHotelEntry(date: Date(), hotel: match, index: idx, total: total, style: configuration.style, widgetKey: widgetKey(configuration))
    let next = Calendar.current.date(byAdding: .hour, value: 4, to: Date()) ?? Date().addingTimeInterval(14400)
    return Timeline(entries: [entry], policy: .after(next))
  }
}

@available(iOS 17.0, *)
struct PinnedHotelWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: PinnedHotelEntry

  /// N60 (Oliver 5 Dec): one reason line instead of a breakdown. The most telling fact only, else nothing:
  /// your own stay first, then an award, then the critics' score. Never repeats the big guest number, never shows a dash.
  private func reason(_ h: WidgetHotelSnapshot) -> (icon: String, text: String)? {
    if let ours = h.ourStay, !ours.isEmpty { return ("star.fill", "We stayed · \(ours)") }
    if let award = h.awardLabel, !award.isEmpty { return ("rosette", award) }
    if let c = h.criticScore { return ("text.quote", "Critics \(c)%") }
    return nil
  }

  @ViewBuilder private func reasonLine(_ h: WidgetHotelSnapshot) -> some View {
    if let r = reason(h) {
      HStack(spacing: 6) {
        Image(systemName: r.icon)
          .font(.system(size: 12, weight: .bold))
          .foregroundStyle(onPhoto ? Brand.apricot : Brand.coral)
        Fit(r.text, 13, .bold, lines: 2)
          .foregroundStyle(ink)
      }
      .inkShadow(.black.opacity(onPhoto ? 0.5 : 0), radius: 2)
      // N61: breathing room under the name (Oliver 5 Dec: it sat too close)
      .padding(.top, 8)
    }
  }

  // StandBy and tinted Home Screens put every style on a dark ground, so the words are always light there
  @Environment(\.widgetRenderingMode) private var renderingMode
  private var onPhoto: Bool { entry.style == .photo || entry.style == .dark || renderingMode != .fullColor }
  private var ink: Color { onPhoto ? .white : Brand.espresso }
  private var sub: Color { onPhoto ? .white.opacity(0.8) : Brand.espresso.opacity(0.62) }

  var body: some View {
    let h = entry.hotel ?? StayOddsWidgetSnapshot.placeholder.shortlist.first!
    VStack(alignment: .leading, spacing: family == .systemMedium ? 5 : 8) {
      HStack(spacing: 6) {
        if entry.style == .minimal {
          Text("STAYODDS").font(.system(size: 11, weight: .black)).foregroundStyle(Brand.coral)
        } else if SharedArtwork.logo(h.logoKey) != nil {
          // N78 (Oliver 9 Dec: no hotel logos on his widget): the hotel's own or brand logo top left, so it shows
          // when the arrows are there too (they used to take its place); the StayOdds mark only when there is none
          if onPhoto { LogoPlate(logoKey: h.logoKey, height: family == .systemSmall ? 14 : 16) } else { BrandLogoChip(logoKey: h.logoKey, height: family == .systemSmall ? 18 : 20, onPhoto: false) }
        } else {
          StayOddsLogoMark(light: onPhoto, height: 12)
        }
        Spacer()
        if entry.total > 1 && family != .systemSmall {
          HStack(spacing: 4) {
            Button(intent: CycleShortlistIntent(step: -1, widgetKey: entry.widgetKey, showing: h.id)) {
              Image(systemName: "chevron.left")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(ink)
                .frame(width: 30, height: 30)
                .background(renderingMode != .fullColor ? Color.white.opacity(0.12) : onPhoto ? Color.black.opacity(0.45) : Brand.espresso.opacity(0.08), in: Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Previous hotel")
            Text("\(entry.index + 1)/\(entry.total)")
              .font(.system(size: 11, weight: .bold, design: .rounded))
              .foregroundStyle(sub)
            Button(intent: CycleShortlistIntent(step: 1, widgetKey: entry.widgetKey, showing: h.id)) {
              Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(ink)
                .frame(width: 30, height: 30)
                .background(renderingMode != .fullColor ? Color.white.opacity(0.12) : onPhoto ? Color.black.opacity(0.45) : Brand.espresso.opacity(0.08), in: Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Next hotel")
          }
        }
      }
      Spacer(minLength: 0)
      if family == .systemSmall {
        VStack(alignment: .leading, spacing: 3) {
          Text(pct(h.stayOdds))
            // N56 (Oliver 5 Dec): the score in colour, no box over the photo
            .font(.system(size: 34, weight: .black, design: .rounded))
            .foregroundStyle(onPhoto ? Brand.apricot : Brand.coral)
            .inkShadow(.black.opacity(onPhoto ? 0.5 : 0), radius: 2)
            .fixedSize()
          // two lines, never "Maison Mystiqu…" (Oliver 5 Dec)
          Fit(h.name, 13.5, .black, lines: 2, least: 0.7)
            .foregroundStyle(ink)
          // city, country ("Bangkok, Thailand"), or the city alone where both don't fit on the line
          Fit([h.location, h.country].filter { !$0.isEmpty }.joined(separator: ", "), 11, .semibold, least: 0.9).foregroundStyle(sub)
        }
      } else {
        // N62 (Oliver 5 Dec): the score sat on the name's baseline and looked out of line. Now it's centred on the
        // name + place block, sized to span both lines.
        HStack(alignment: .center, spacing: 10) {
          Text(pct(h.stayOdds))
            .font(.system(size: 34, weight: .black, design: .rounded))
            .foregroundStyle(onPhoto ? Brand.apricot : Brand.coral)
            .inkShadow(.black.opacity(onPhoto ? 0.5 : 0), radius: 2)
            .fixedSize()
          VStack(alignment: .leading, spacing: 3) {
            Fit(h.name, 14, .black, lines: 2, least: 0.7).foregroundStyle(ink)
            Fit([h.location, h.country].filter { !$0.isEmpty }.joined(separator: ", "), 11, .semibold, lines: 2, least: 0.7).foregroundStyle(sub)
          }
        }
        reasonLine(h)
        if family == .systemLarge {
          HStack(spacing: 6) {
            Spacer()
            if let gap = h.gapLabel {
              Text(gap).font(.system(size: 11, weight: .bold)).foregroundStyle(ink)
                .padding(.horizontal, 8).padding(.vertical, 3)
                .background(renderingMode != .fullColor ? Color.white.opacity(0.12) : onPhoto ? Color.black.opacity(0.5) : Brand.espresso.opacity(0.08), in: Capsule())
            }
          }
        }
      }
    }
    .padding(family == .systemMedium ? 12 : 14)
    .photoWhenBackgroundRemoved(imageKey: h.imageKey, regionKey: h.regionKey, enabled: entry.style == .photo)
    .containerBackground(for: .widget) {
      switch entry.style {
      case .photo:
        PhotoBackdrop(imageKey: h.imageKey, regionKey: h.regionKey ?? (h.imageKey == nil && h.country == "Thailand" ? "thailand" : nil), topOpacity: 0.34, bottomOpacity: 0.86)
      case .dark:
        PlainGround(Brand.espresso)
      case .light:
        PlainGround(Brand.sand)
      case .minimal:
        PlainGround(Color.white)
      }
    }
    .widgetURL(URL(string: h.deepLink))
  }
}

@available(iOS 17.0, *)
struct PinnedHotelWidget: Widget {
  let kind = "PinnedHotelWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: SelectHotelIntent.self, provider: PinnedHotelProvider()) { entry in
      PinnedHotelWidgetView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Hotel Score")
    .description("See a hotel's StayOdds score and why: guests, critics and our own stay. Choose Photo, Light, Dark or Minimal.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    // the padding inside is the margin: with the system's as well, names had 81 points of a 141 point widget
    .contentMarginsDisabled()
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
  }
}

// MARK: - 3. Shortlist Watchlist Widget
struct ShortlistEntry: TimelineEntry {
  let date: Date
  let hotels: [WidgetHotelSnapshot]
}

struct ShortlistProvider: TimelineProvider {
  func placeholder(in context: Context) -> ShortlistEntry {
    ShortlistEntry(date: Date(), hotels: StayOddsWidgetSnapshot.placeholder.shortlist)
  }
  func getSnapshot(in context: Context, completion: @escaping (ShortlistEntry) -> Void) {
    completion(ShortlistEntry(date: Date(), hotels: SnapshotStore.load().shortlist))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<ShortlistEntry>) -> Void) {
    let entry = ShortlistEntry(date: Date(), hotels: SnapshotStore.load().shortlist)
    let next = Calendar.current.date(byAdding: .hour, value: 4, to: Date()) ?? Date().addingTimeInterval(14400)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct ShortlistWatchlistView: View {
  @Environment(\.widgetFamily) var family
  let entry: ShortlistEntry

  /// N125: the photo behind the list is the second hotel's: the first is the Hotel Score widget's hotel, so both
  /// widgets showed the same Pendry photo side by side (QA 12 Dec 2026)
  private var backdrop: WidgetHotelSnapshot? {
    entry.hotels.dropFirst().first(where: { $0.imageKey != nil }) ?? entry.hotels.first
  }

  var body: some View {
    if entry.hotels.isEmpty {
      ExtrasEmpty(family: family, symbol: "heart.fill", title: family == .accessoryRectangular ? "Watchlist" : "Save hotels to compare",
                  line: family == .systemSmall ? "Tap the heart on a hotel in StayOdds." : "Tap the heart on a hotel in StayOdds and it shows here.", short: "Tap the heart on a hotel in StayOdds")
        .containerBackground(for: .widget) {
          if family == .accessoryRectangular { Color.clear } else { PhotoBackdrop(imageKey: nil, regionKey: "bali", topOpacity: 0.5, bottomOpacity: 0.9) }
        }
        .widgetURL(URL(string: "stayodds://compare"))
    } else if family == .accessoryRectangular {
      VStack(alignment: .leading, spacing: 1) {
        Text("STAYODDS WATCHLIST").font(.system(size: 11, weight: .heavy))
        ForEach(Array(entry.hotels.prefix(2))) { h in
          Fit(h.name, 12, .bold, tail: " \(pct(h.stayOdds))").frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      .containerBackground(for: .widget) { Color.clear }
      .widgetURL(URL(string: "stayodds://compare"))
    } else if family == .systemSmall {
      smallBody
    } else if family == .systemMedium {
      tilesBody
    } else {
      fullBody
    }
  }

  /// Medium, as in the "StayOdds widgets, Apple way" mock-up (Oliver 4 Dec): one full-bleed destination photo,
  /// "YOUR SHORTLIST" in amber, and three columns laid straight on it: brand logo in white, name, StayOdds % in amber.
  /// (Was three separate photo tiles on a black ground, which didn't match the design.)
  private var tilesBody: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("YOUR SHORTLIST").font(.system(size: 12, weight: .heavy)).foregroundStyle(Brand.amber)
      // N135: the logos sat right under the heading (St. Regis touched it)
      Spacer(minLength: 8)
      HStack(alignment: .bottom, spacing: 8) {
        ForEach(Array(entry.hotels.prefix(3))) { h in
          VStack(alignment: .leading, spacing: 3) {
            LogoPlate(logoKey: h.logoKey, height: 13)
            // two lines in its column rather than "Capella Bang…" (Oliver: no truncation)
            Fit(h.name, 12, .heavy, lines: 2).foregroundStyle(.white)
            Text(h.stayOdds.map { "\($0)%" } ?? "—")
              .font(.system(size: 18, weight: .black, design: .rounded))
              .foregroundStyle(Brand.amber)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .padding(16)
    .photoWhenBackgroundRemoved(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey, topOpacity: 0.35, bottomOpacity: 0.85)
    }
    .widgetURL(URL(string: "stayodds://compare"))
  }

  /// Small (Home Screen, StandBy, CarPlay): the top three saved hotels and their scores.
  private var smallBody: some View {
    VStack(alignment: .leading, spacing: 5) {
      HStack(spacing: 5) {
        StayOddsLogoMark(light: true, height: 10)
        Text("WATCHLIST").font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
      }
      Spacer(minLength: 0)
      ForEach(Array(entry.hotels.prefix(3))) { h in
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          // full names over up to two lines, never "Capella Bang…" (Oliver: no truncation)
          Fit(h.name, 11, .bold, lines: 2, least: 0.88).foregroundStyle(.white)
          Spacer(minLength: 2)
          Text(h.stayOdds.map { "\($0)%" } ?? "—")
            .font(.system(size: 11, weight: .black, design: .rounded))
            .foregroundStyle(Brand.apricot)
        }
      }
    }
    .padding(12)
    .photoWhenBackgroundRemoved(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey, topOpacity: 0.5, bottomOpacity: 0.9)
    }
    .widgetURL(URL(string: "stayodds://compare"))
  }

  /// as many whole rows as the height takes
  @ViewBuilder private var fullBody: some View {
    if family == .systemLarge { ViewThatFits(in: .vertical) { fullBody(5); fullBody(4); fullBody(3) } } else { fullBody(3) }
  }

  private func fullBody(_ limit: Int) -> some View {
    let large = family == .systemLarge
    return VStack(alignment: .leading, spacing: 8) {
      HStack {
        HStack(spacing: 6) {
          StayOddsLogoMark(light: true, height: 12)
          Text("WATCHLIST").font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
        }
        Spacer()
        Text("Compare →").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
      }
      // N125 (large): the five rows share the whole height (the bottom third was empty), each on a soft dark band so
      // the names read on any photo, with the brand logo on a white plate (QA 12 Dec 2026)
      VStack(spacing: large ? 7 : 6) {
        ForEach(Array(entry.hotels.prefix(limit))) { h in
          HStack {
            VStack(alignment: .leading, spacing: 1) {
              // one line if it fits, else two smaller lines, never "The St. Regis…"
              ViewThatFits(in: .horizontal) {
                Text(h.name).font(.system(size: large ? 14 : 12.5, weight: .bold)).lineLimit(1).fixedSize()
                Fit(h.name, large ? 12.5 : 11, .bold, lines: large ? 2 : 3, least: 0.85)
              }
              .foregroundStyle(.white)
              Fit(h.country, large ? 12 : 11, .medium, least: 0.7).foregroundStyle(.white.opacity(0.8))
            }
            .layoutPriority(1)
            Spacer(minLength: 4)
            if large { LogoPlate(logoKey: h.logoKey, height: 17) } else { BrandLogoChip(logoKey: h.logoKey, height: 16) }
            // N135: a long name ("The St. Regis Bali Resort") ran to three lines and out of its band beside the gap
            // label; the label only shows when the name fits on one line next to it
            if let gap = h.gapLabel, large, h.name.count <= 20 {
              Text(gap).font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.85))
                .lineLimit(1).fixedSize()
            }
            Text(h.stayOdds.map { "\($0)%" } ?? "—")
              // N56 (Oliver 5 Dec): the number in colour, no box over the photo, like the other widgets
              .font(.system(size: large ? 19 : 16, weight: .black, design: .rounded))
              .foregroundStyle(Brand.apricot)
              .inkShadow(.black.opacity(0.5), radius: 2)
              .lineLimit(1).fixedSize()
          }
          .padding(.horizontal, 8).padding(.vertical, 4)
          .frame(maxHeight: large ? .infinity : nil)
          .darkPlate(RoundedRectangle(cornerRadius: 12, style: .continuous), large ? 0.32 : 0)
          .cplusPanel(10)
        }
      }
      .frame(maxHeight: large ? .infinity : nil, alignment: .top)
      if !large { Spacer(minLength: 0) }
    }
    .padding(14)
    .photoWhenBackgroundRemoved(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: backdrop?.imageKey, regionKey: backdrop?.regionKey, topOpacity: 0.48, bottomOpacity: 0.88)
    }
    .widgetURL(URL(string: "stayodds://compare"))
  }
}

struct ShortlistWatchlistWidget: Widget {
  let kind = "ShortlistWatchlistWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: HotelsFromIntent.self, provider: ScopedProvider<ShortlistProvider, HotelsFromIntent>(base: ShortlistProvider())) { entry in
      ShortlistWatchlistView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Shortlist Watchlist")
    .description("Compare your top saved resorts side by side.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    // the padding inside is the margin: with the system's as well, names had 81 points of a 141 point widget
    .contentMarginsDisabled()
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
  }
}

// MARK: - 4. Latest Filmed Review Widget
struct LatestFilmEntry: TimelineEntry {
  let date: Date
  let film: WidgetFilmSnapshot?
}

struct LatestFilmProvider: TimelineProvider {
  func placeholder(in context: Context) -> LatestFilmEntry {
    LatestFilmEntry(date: Date(), film: StayOddsWidgetSnapshot.placeholder.latestFilm)
  }
  func getSnapshot(in context: Context, completion: @escaping (LatestFilmEntry) -> Void) {
    completion(LatestFilmEntry(date: Date(), film: SnapshotStore.load().latestFilm))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<LatestFilmEntry>) -> Void) {
    let entry = LatestFilmEntry(date: Date(), film: SnapshotStore.load().latestFilm)
    let next = Calendar.current.date(byAdding: .hour, value: 6, to: Date()) ?? Date().addingTimeInterval(21600)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct LatestFilmedView: View {
  let entry: LatestFilmEntry
  private func filmTitle(_ t: String, size: CGFloat) -> some View {
    Text(t)
      .font(.system(size: size, weight: .black))
      .foregroundStyle(.white)
      .inkShadow(.black.opacity(0.55), radius: 2, y: 1)
      .fixedSize(horizontal: false, vertical: true)
  }
  var body: some View {
    let f = entry.film ?? StayOddsWidgetSnapshot.placeholder.latestFilm!
    VStack(alignment: .leading, spacing: 6) {
      HStack {
        StayOddsLogoMark(light: true, height: 12)
        Spacer()
        if let odds = f.stayOdds {
          Text("\(odds)%").font(.system(size: 16, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
            .inkShadow(.black.opacity(0.5), radius: 2)
        }
      }
      Spacer(minLength: 0)
      // N125: white on a coral pill, so it reads on a white building as well as a dark one (QA 12 Dec 2026)
      Text("NEW FILM").font(.system(size: 11, weight: .heavy)).tracking(0.4).foregroundStyle(.white)
        .padding(.horizontal, 6).padding(.vertical, 2)
        .modifier(AccentSafeFill(color: Brand.coral, shape: .capsule))
      // never "Is This Bingin's…": the whole title if it fits, else the part before " | ", else before the colon; and a
      // title's own dots become a comma ("Luxury Marriott... Worth £300?")
      let full = f.title.replacingOccurrences(of: "…", with: "...").replacingOccurrences(of: "... ", with: ", ").replacingOccurrences(of: "...", with: "")
      let part = full.components(separatedBy: " | ").first ?? full
      let short = part.components(separatedBy: ": ").first ?? part
      ViewThatFits(in: .vertical) {
        filmTitle(full, size: 14)
        filmTitle(part, size: 14)
        filmTitle(part, size: 12)
        filmTitle(short, size: 14)
        filmTitle(short, size: 12)
        filmTitle(FitWords.shorter(short).first { $0.count <= 34 } ?? short, size: 12)
      }
      HStack(spacing: 4) {
        Image(systemName: "play.circle.fill").font(.system(size: 12)).foregroundStyle(Brand.coral)
        ViewThatFits(in: .horizontal) {
          Text("Watch on StayOdds").fixedSize()
          Text("Watch the film").fixedSize()
          Text("Watch").fixedSize()
        }
        .font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.92))
      }
    }
    .padding(14)
    .photoWhenBackgroundRemoved(imageKey: f.hotelId.map { "h_" + $0.replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "_", options: .regularExpression) }, regionKey: nil)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: f.hotelId.map { "h_" + $0.replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "_", options: .regularExpression) }, regionKey: nil, topOpacity: 0.48, bottomOpacity: 0.92)
    }
    .widgetURL(URL(string: f.deepLink))
  }
}

struct LatestFilmedWidget: Widget {
  let kind = "LatestFilmedWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: RealFirst(base: LatestFilmProvider())) { entry in
      LatestFilmedView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Latest Filmed Review")
    .description("Watch the newest Uncharted Itinerary hotel review.")
    .supportedFamilies([.systemSmall, .systemMedium])
    // the padding inside is the margin: with the system's as well, names had 81 points of a 141 point widget
    .contentMarginsDisabled()
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
  }
}

// MARK: - 5. Head-to-Head (the two hotels last compared)
struct HeadToHeadEntry: TimelineEntry {
  let date: Date
  let pair: WidgetCompareSnapshot?
}

struct HeadToHeadProvider: TimelineProvider {
  func placeholder(in context: Context) -> HeadToHeadEntry {
    let list = StayOddsWidgetSnapshot.placeholder.shortlist
    return HeadToHeadEntry(date: Date(), pair: WidgetCompareSnapshot(a: list[0], b: list[2]))
  }
  func getSnapshot(in context: Context, completion: @escaping (HeadToHeadEntry) -> Void) {
    completion(HeadToHeadEntry(date: Date(), pair: SnapshotStore.loadIfSynced()?.compare ?? placeholder(in: context).pair))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<HeadToHeadEntry>) -> Void) {
    let entry = HeadToHeadEntry(date: Date(), pair: SnapshotStore.loadIfSynced()?.compare)
    completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(4 * 3600))))
  }
}

struct HeadToHeadView: View {
  @Environment(\.widgetFamily) var family
  let entry: HeadToHeadEntry

  var body: some View {
    if family == .accessoryRectangular, let pair = entry.pair {
      let aWins = (pair.a.stayOdds ?? 0) >= (pair.b.stayOdds ?? 0)
      VStack(alignment: .leading, spacing: 1) {
        Text("HEAD-TO-HEAD").font(.system(size: 11, weight: .heavy))
        Fit(pair.a.name, 12, .bold, tail: " \(pct(pair.a.stayOdds))\(aWins ? " ✓" : "")").frame(maxWidth: .infinity, alignment: .leading)
        Fit(pair.b.name, 12, .bold, tail: " \(pct(pair.b.stayOdds))\(aWins ? "" : " ✓")").frame(maxWidth: .infinity, alignment: .leading)
      }
      .containerBackground(for: .widget) { Color.clear }
      .widgetURL(URL(string: "stayodds://compare"))
    } else if family == .accessoryRectangular {
      ExtrasEmpty(family: family, symbol: "scalemass.fill", title: "Head-to-head", line: "", short: "Compare two hotels in StayOdds")
        .containerBackground(for: .widget) { Color.clear }
        .widgetURL(URL(string: "stayodds://compare"))
    } else if family == .systemSmall, let pair = entry.pair {
      smallBody(pair)
    } else {
      fullBody
    }
  }

  /// Small (Home Screen, StandBy, CarPlay): the winner's photo, both scores, and by how much.
  private func smallBody(_ pair: WidgetCompareSnapshot) -> some View {
    let aWins = (pair.a.stayOdds ?? 0) >= (pair.b.stayOdds ?? 0)
    let win = aWins ? pair.a : pair.b
    let lose = aWins ? pair.b : pair.a
    let lead = abs((pair.a.stayOdds ?? 0) - (pair.b.stayOdds ?? 0))
    return VStack(alignment: .leading, spacing: 3) {
      HStack(spacing: 5) {
        StayOddsLogoMark(light: true, height: 10)
        Text("HEAD-TO-HEAD").font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
      }
      Spacer(minLength: 0)
      Text(pct(win.stayOdds)).font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
      Fit(win.name, 11.5, .black, lines: 2).foregroundStyle(.white)
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        Text("VS").font(.system(size: 11, weight: .black)).foregroundStyle(.white.opacity(0.75))
        // name and score in full over two lines, never "The St. Regis Bali Resort…" with the score lost
        Fit(lose.name, 11, .bold, lines: 2, least: 0.88, tail: " \(pct(lose.stayOdds))").foregroundStyle(.white.opacity(0.85))
      }
      if lead > 0 {
        Text("+\(lead) pts ahead").font(.system(size: 12, weight: .black)).foregroundStyle(Brand.apricot)
          .inkShadow(.black.opacity(0.5), radius: 2)
      }
    }
    .padding(12)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .photoWhenBackgroundRemoved(imageKey: win.imageKey, regionKey: win.regionKey)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: win.imageKey, regionKey: win.regionKey, topOpacity: 0.3, bottomOpacity: 0.9)
    }
    .widgetURL(URL(string: "stayodds://compare"))
  }

  @ViewBuilder private var fullBody: some View {
    if let pair = entry.pair {
      let aWins = (pair.a.stayOdds ?? 0) >= (pair.b.stayOdds ?? 0)
      let lead = abs((pair.a.stayOdds ?? 0) - (pair.b.stayOdds ?? 0))
      HStack(spacing: 0) {
        side(pair.a, winner: aWins, lead: lead)
        side(pair.b, winner: !aWins, lead: lead)
      }
      .overlay(
        Text("VS")
          .font(.system(size: 12, weight: .black))
          .foregroundStyle(.white)
          .frame(width: 34, height: 34)
          .background { PlainGround(Brand.espresso).clipShape(Circle()) }
          .overlay(Circle().stroke(Color.white.opacity(0.6), lineWidth: 1))
          // above the middle: on the smallest iPhones it sat on the second hotel's score
          .offset(y: -16)
      )
      .containerBackground(for: .widget) { PlainGround(Brand.espresso) }
      .widgetURL(URL(string: "stayodds://compare"))
    } else {
      ExtrasEmpty(family: family, symbol: "scalemass.fill", title: "Which hotel wins?", line: "Compare two hotels in StayOdds.", short: "Compare two hotels")
        .containerBackground(for: .widget) { PhotoBackdrop(imageKey: nil, regionKey: "maldives", topOpacity: 0.5, bottomOpacity: 0.92) }
      .widgetURL(URL(string: "stayodds://compare"))
    }
  }

  private func side(_ h: WidgetHotelSnapshot, winner: Bool, lead: Int) -> some View {
    // the comparison map falls back to this on its big sizes when there is no map yet
    let k: CGFloat = family == .systemLarge ? 1.45 : family == .systemExtraLarge ? 1.9 : 1
    // The photo sits behind the text and is clipped to this half, so a wide photo can no longer push the
    // hotel's name and score off the edge.
    return VStack(alignment: .leading, spacing: 3) {
      LogoPlate(logoKey: h.logoKey, height: 14 * k)
      Spacer(minLength: 0)
      Text(pct(h.stayOdds))
        .font(.system(size: 26 * k, weight: .black, design: .rounded))
        .foregroundStyle(winner ? Brand.apricot : .white)
        .minimumScaleFactor(0.7)
      Fit(h.name, 12 * k, .black, lines: 2)
        .foregroundStyle(.white)
        .multilineTextAlignment(.leading)
      if winner && lead > 0 {
        Text("+\(lead) pts ahead").font(.system(size: 12 * k, weight: .black)).foregroundStyle(Brand.apricot)
          .inkShadow(.black.opacity(0.5), radius: 2)
      }
    }
    .padding(12 * k)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
    .background {
      PhotoBackdrop(imageKey: h.imageKey, regionKey: h.regionKey, topOpacity: 0.25, bottomOpacity: 0.85)
    }
    .clipped()
    .accessibilityElement(children: .combine)
  }
}

struct HeadToHeadWidget: Widget {
  let kind = "HeadToHeadWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: CompareWidgetIntent.self, provider: ScopedProvider<HeadToHeadProvider, CompareWidgetIntent>(base: HeadToHeadProvider())) { entry in
      HeadToHeadView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Head-to-Head")
    .description("See the two hotels you last compared and which one scores higher.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - N215 Comparison map (Oliver 24 Dec 2026: "Could we make a widget out of this as well?")
//
// The Compare page's satellite map on the Home Screen: both hotels' logos and scores where they really are, how far
// apart they are and which is closest to the airport. Apple's map is drawn once by MKMapSnapshotter in the timeline,
// kept in the app group, and never zooms or moves. My Widget uses the same map for its "map" look.

struct WidgetMapPicture {
  let image: UIImage
  /// where each pin's hotel is on the picture, in points, in the order of the pins
  let points: [CGPoint]
}

private enum MapPlate {
  static func isPale(_ key: String?, _ img: UIImage) -> Bool { SharedArtwork.isPaleLogo(key, img) }
  static func logoHeight(_ small: Bool) -> CGFloat { small ? 11 : 15 }
  static func logoWidth(_ img: UIImage, small: Bool) -> CGFloat {
    let a = img.size.height > 0 ? img.size.width / img.size.height : 3
    return min(logoHeight(small) * a, small ? 58 : 84)
  }
  /// a name with no logo runs to two lines where it is too long for one: its plate is taller, so the words never touch the
  /// edge (Oliver's CarPlay, 29 Dec 2026: "The Library Samui")
  static func height(_ p: WidgetMapPin, small: Bool) -> CGFloat {
    let one: CGFloat = small ? 23 : 30
    guard SharedArtwork.logo(p.logoKey) == nil else { return one }
    let wide = (p.name as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: small ? 11 : 12.5, weight: .black)]).width
    return wide > (small ? 64 : 94) ? (small ? 35 : 41) : one
  }
  /// the plate as MapPlateView lays it out, so the map can keep two of them apart
  static func size(_ p: WidgetMapPin, small: Bool) -> CGSize {
    let score: CGFloat = p.score == nil ? 0 : (small ? 29 : 39)
    let mark = SharedArtwork.logo(p.logoKey).map { logoWidth($0, small: small) + (isPale(p.logoKey, $0) ? 7 : 0) } ?? min(small ? 66 : 96, CGFloat(p.name.count) * (small ? 5.6 : 6.8))
    return CGSize(width: mark + score + (small ? 12 : 16) + (score > 0 ? 4 : 0), height: height(p, small: small))
  }
  static let tip: CGFloat = 5

  /// a plate that would cover another stands higher on a stem; the southern hotel keeps its place
  static func lifts(_ pins: [WidgetMapPin], at pts: [CGPoint], small: Bool) -> [CGFloat] {
    var out = [CGFloat](repeating: 0, count: pins.count)
    var set: [(p: CGPoint, s: CGSize, l: CGFloat)] = []
    for i in pins.indices.sorted(by: { pts[$0].y > pts[$1].y }) {
      let s = size(pins[i], small: small)
      var l: CGFloat = 0
      for o in set.sorted(by: { $0.p.y - $0.l > $1.p.y - $1.l }) {
        let top = o.p.y - o.l - o.s.height - tip
        if abs(o.p.x - pts[i].x) < (o.s.width + s.width) / 2 + 5, pts[i].y - l > top - 4, pts[i].y - l - s.height - tip < o.p.y - o.l + 4 {
          l = pts[i].y - (top - 4)
        }
      }
      out[i] = l
      set.append((pts[i], s, l))
    }
    return out
  }
}

enum WidgetMapMaker {
  private struct Saved: Codable { let x: [Double]; let y: [Double] }

  private static func folder() -> URL? {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) else { return nil }
    let d = base.appendingPathComponent("widget-maps", isDirectory: true)
    try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    return d
  }

  /// the part of the world that fits every hotel with room for its whole plate, clear of the edges
  static func rect(_ pins: [WidgetMapPin], size: CGSize, small: Bool) -> MKMapRect {
    let world = MKMapSize.world.width
    var pts = pins.map { MKMapPoint(CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lng)) }
    // hotels either side of the date line: go the short way round
    if let lo = pts.map(\.x).min(), let hi = pts.map(\.x).max(), hi - lo > world / 2 { pts = pts.map { $0.x < world / 2 ? MKMapPoint(x: $0.x + world, y: $0.y) : $0 } }
    let sizes = pins.map { MapPlate.size($0, small: small) }
    let side = max(14, (sizes.map(\.width).max() ?? 60) / 2 + 5)
    let minX = pts.map(\.x).min()!, maxX = pts.map(\.x).max()!, minY = pts.map(\.y).min()!, maxY = pts.map(\.y).max()!
    // never closer than about 1.6 m a point: a street or two around the hotel
    let perMetre = MKMapPointsPerMeterAtLatitude(pins[0].lat)
    func fit(_ up: CGFloat) -> (k: Double, r: MKMapRect) {
      let top = Double((sizes.map(\.height).max() ?? 30) + MapPlate.tip + 6 + up), foot = 18.0
      let w = max(20, Double(size.width - side * 2)), h = max(16, Double(size.height) - top - foot)
      let k = min(max((maxX - minX) / w, (maxY - minY) / h, 1.6 * perMetre), world / Double(max(size.width, size.height)))
      let cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
      // the middle of the free part of the picture sits over the middle of the hotels
      let y0 = cy - k * (top + h / 2)
      return (k, MKMapRect(x: cx - k * Double(size.width) / 2, y: y0, width: k * Double(size.width), height: k * Double(size.height)))
    }
    let first = fit(0)
    let on = pts.map { CGPoint(x: ($0.x - first.r.minX) / first.k, y: ($0.y - first.r.minY) / first.k) }
    let up = MapPlate.lifts(pins, at: on, small: small).max() ?? 0
    return up > 0 ? fit(min(up, size.height * 0.3)).r : first.r
  }

  static func picture(_ pins: [WidgetMapPin], size: CGSize, small: Bool) async -> WidgetMapPicture? {
    guard !pins.isEmpty, size.width > 40, size.height > 40 else { return nil }
    let key = "v2_\(Int(size.width))x\(Int(size.height))_" + pins.map { "\($0.id)_\(Int($0.lat * 10000))_\(Int($0.lng * 10000))" }.joined(separator: "_")
    var hash: UInt64 = 5381
    for b in key.utf8 { hash = hash &* 33 &+ UInt64(b) }
    let file = folder()?.appendingPathComponent("m\(hash).jpg"), side = folder()?.appendingPathComponent("m\(hash).json")
    if let file, let side, let d = try? Data(contentsOf: file), let raw = UIImage(data: d), let cg = raw.cgImage, let j = try? Data(contentsOf: side),
       let p = try? JSONDecoder().decode(Saved.self, from: j), p.x.count == pins.count, p.y.count == pins.count {
      // a saved picture comes back at one dot a point: give it its size again, or every pin lands in the wrong place
      let img = UIImage(cgImage: cg, scale: CGFloat(cg.width) / size.width, orientation: .up)
      return WidgetMapPicture(image: img, points: zip(p.x, p.y).map { CGPoint(x: $0, y: $1) })
    }
    let o = MKMapSnapshotter.Options()
    o.size = size
    o.mapRect = rect(pins, size: size, small: small)
    let c = MKHybridMapConfiguration(elevationStyle: .flat)
    c.pointOfInterestFilter = .excludingAll // the two hotels are the only things marked
    o.preferredConfiguration = c
    o.traitCollection = UITraitCollection(displayScale: size.width > 400 ? 2 : 3)
    guard let snap = try? await MKMapSnapshotter(options: o).start() else { return nil }
    let pts = pins.map { snap.point(for: CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lng)) }
    if let file, let side, let jpg = snap.image.jpegData(compressionQuality: 0.88), let j = try? JSONEncoder().encode(Saved(x: pts.map { Double($0.x) }, y: pts.map { Double($0.y) })) {
      // a handful of maps at most: the oldest go first
      if let dir = folder(), let all = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]), all.count > 40 {
        func when(_ u: URL) -> Date { (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
        for u in all.sorted(by: { when($0) < when($1) }).prefix(all.count - 30) { try? FileManager.default.removeItem(at: u) }
      }
      try? jpg.write(to: file)
      try? j.write(to: side)
    }
    return WidgetMapPicture(image: snap.image, points: pts)
  }
}

/// A hotel's logo and score on a white plate whose tip is on the hotel
private struct MapPlateView: View {
  let pin: WidgetMapPin
  let best: Bool
  let small: Bool
  let lift: CGFloat
  @Environment(\.widgetRenderingMode) private var mode

  private var plate: some View {
    let tinted = mode != .fullColor
    return HStack(spacing: 4) {
      if tinted, let img = SharedArtwork.logo(pin.logoKey) {
        // white on the dark plate: the logo's own black ink would vanish there
        BareMark(image: img, height: MapPlate.logoHeight(small), onPhoto: true, maxWidthFactor: 4)
      } else if let img = SharedArtwork.logo(pin.logoKey) {
        Image(uiImage: img).resizable().interpolation(.high).keepColoursWhenTinted().scaledToFit()
          .frame(width: MapPlate.logoWidth(img, small: small), height: MapPlate.logoHeight(small))
          .padding(.horizontal, MapPlate.isPale(pin.logoKey, img) ? 3.5 : 0)
          .padding(.vertical, 2)
          .background {
            if !tinted, MapPlate.isPale(pin.logoKey, img) { RoundedRectangle(cornerRadius: 4, style: .continuous).fill(Brand.espresso) }
          }
      } else {
        Fit(pin.name, small ? 11 : 12.5, .black, lines: 2, least: 0.7).foregroundStyle(tinted ? .white : .black).frame(maxWidth: small ? 66 : 96)
      }
      if let v = pin.score {
        Text("\(v)%").font(.system(size: small ? 12.5 : 16.5, weight: .black, design: .rounded))
          .foregroundStyle(tinted ? .white : best ? Brand.coral : Color(red: 0.42, green: 0.36, blue: 0.31)).fixedSize()
      }
    }
    .padding(.horizontal, small ? 6 : 8)
    .frame(height: MapPlate.height(pin, small: small))
    .background { PlainGround(Color.white).clipShape(RoundedRectangle(cornerRadius: small ? 7 : 9, style: .continuous)) }
  }

  var body: some View {
    VStack(spacing: 0) {
      plate
      PlainGround(Color.white).clipShape(MapTip()).frame(width: 10, height: MapPlate.tip)
      if lift > 0 { Capsule().fill(.white).frame(width: 2.5, height: lift + 2).padding(.top, -2) }
    }
    .inkShadow(.black.opacity(0.35), radius: 2.5, y: 1)
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(pin.score.map { "\(pin.name), \($0) percent" } ?? pin.name)
  }
}

private struct MapTip: Shape {
  func path(in r: CGRect) -> Path {
    Path { p in p.move(to: CGPoint(x: r.minX, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.minY)); p.addLine(to: CGPoint(x: r.midX, y: r.maxY)); p.closeSubpath() }
  }
}

/// The satellite picture with every hotel's plate standing on it
private struct WidgetMapView: View {
  let map: WidgetMapPicture
  let pins: [WidgetMapPin]
  let small: Bool

  var body: some View {
    let lifts = MapPlate.lifts(pins, at: map.points, small: small)
    let top = pins.compactMap(\.score).max()
    GeometryReader { g in
      // the picture was made for this size; if the system gives a slightly different one, the plates follow it
      let s = max(g.size.width / max(map.image.size.width, 1), g.size.height / max(map.image.size.height, 1))
      let dx = (g.size.width - map.image.size.width * s) / 2, dy = (g.size.height - map.image.size.height * s) / 2
      ZStack(alignment: .topLeading) {
        Image(uiImage: map.image).resizable().keepColoursWhenTinted()
          .frame(width: map.image.size.width * s, height: map.image.size.height * s).offset(x: dx, y: dy)
        ForEach(Array(pins.enumerated()).sorted { map.points[$0.offset].y < map.points[$1.offset].y }, id: \.element.id) { i, p in
          let h = MapPlate.height(p, small: small) + MapPlate.tip + lifts[i]
          MapPlateView(pin: p, best: p.score == top, small: small, lift: lifts[i])
            .position(x: dx + map.points[i].x * s, y: dy + map.points[i].y * s - h / 2)
        }
      }
      .frame(width: g.size.width, height: g.size.height, alignment: .topLeading)
      .clipped()
    }
  }
}

/// How tall the dark panel under the map is; the map picture is made for what is left
private enum MapPanel {
  static func height(_ f: WidgetFamily, total: CGFloat) -> CGFloat {
    switch f {
    case .systemSmall: return 60
    case .systemMedium: return 54
    case .systemLarge: return 92
    default: return 100
    }
  }
  static func mapSize(_ f: WidgetFamily, _ display: CGSize) -> CGSize { CGSize(width: display.width, height: display.height - height(f, total: display.height)) }
}

struct CompareMapEntry: TimelineEntry {
  let date: Date
  let pair: WidgetCompareSnapshot?
  var map: WidgetMapPicture? = nil
  var miles = false
  var pins: [WidgetMapPin] = []
}

@available(iOS 17.0, *)
struct CompareMapProvider: AppIntentTimelineProvider {
  /// the widget gallery, before the app has any comparison of your own
  private static let sample = WidgetCompareSnapshot(
    a: WidgetHotelSnapshot(id: "bulgari-resort-bali", name: "Bulgari Resort Bali", location: "Uluwatu", country: "Indonesia", stayOdds: 93, guestScore: nil, criticScore: nil, gapDelta: nil, gapLabel: nil, awardLabel: nil, deepLink: "stayodds://compare", regionKey: "bali", logoKey: "logo_bulgari_hotels", lat: -8.8428662, lng: 115.1219814),
    b: WidgetHotelSnapshot(id: "the-ungasan-bali", name: "The Ungasan", location: "Uluwatu", country: "Indonesia", stayOdds: 91, guestScore: nil, criticScore: nil, gapDelta: nil, gapLabel: nil, awardLabel: nil, deepLink: "stayodds://compare", regionKey: "bali", logoKey: "logo_h_the_ungasan_bali", lat: -8.8462653, lng: 115.1495677))

  private func entry(_ c: CompareWidgetIntent, _ context: Context) async -> CompareMapEntry {
    let snap = SnapshotStore.$scope.withValue(c.widgetScope) { SnapshotStore.loadIfSynced() }
    let pair = snap?.compare ?? (context.isPreview ? Self.sample : nil)
    let pins = pair?.pins ?? []
    let map = pins.isEmpty || Extras.isAccessory(context.family) ? nil
      : await WidgetMapMaker.picture(pins, size: MapPanel.mapSize(context.family, context.displaySize), small: context.family == .systemSmall)
    return CompareMapEntry(date: Date(), pair: pair, map: map, miles: snap?.miles ?? (Locale.current.measurementSystem != .metric), pins: pins)
  }
  func placeholder(in context: Context) -> CompareMapEntry { CompareMapEntry(date: Date(), pair: SnapshotStore.loadIfSynced()?.compare ?? Self.sample) }
  func snapshot(for configuration: CompareWidgetIntent, in context: Context) async -> CompareMapEntry { await entry(configuration, context) }
  func timeline(for configuration: CompareWidgetIntent, in context: Context) async -> Timeline<CompareMapEntry> {
    let e = await entry(configuration, context)
    // no picture yet (offline): try again in a quarter of an hour, else twice a day is plenty, the map doesn't change
    return Timeline(entries: [e], policy: .after(Date().addingTimeInterval(e.map == nil && !e.pins.isEmpty ? 900 : 12 * 3600)))
  }
}

struct CompareMapView: View {
  @Environment(\.widgetFamily) var family
  let entry: CompareMapEntry

  var body: some View {
    if let map = entry.map, let pair = entry.pair {
      GeometryReader { g in
        VStack(spacing: 0) {
          WidgetMapView(map: map, pins: entry.pins, small: family == .systemSmall)
            .frame(height: g.size.height - MapPanel.height(family, total: g.size.height))
          panel(pair).frame(height: MapPanel.height(family, total: g.size.height))
        }
      }
      .containerBackground(for: .widget) { PlainGround(Brand.espresso) }
      .widgetURL(URL(string: "stayodds://compare"))
    } else {
      // no map yet (offline, or a hotel without a position): the two photos, as Head-to-Head draws them
      HeadToHeadView(entry: HeadToHeadEntry(date: entry.date, pair: entry.pair))
    }
  }

  private func short(_ id: String) -> String { entry.pins.first { $0.id == id }?.name ?? "" }

  @ViewBuilder private func panel(_ pair: WidgetCompareSnapshot) -> some View {
    let far = pair.apart(miles: entry.miles) ?? ""
    switch family {
    case .systemSmall:
      VStack(alignment: .leading, spacing: 1) {
        Text("\(far) apart").font(.system(size: 15, weight: .black, design: .rounded)).foregroundStyle(.white)
        if let c = pair.closest {
          Text(c.label.lowercased().hasPrefix("short") ? "Shorter flight:" : "Nearer the airport:").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.75)).fixedSize()
          Fit(short(c.id), 12, .black, least: 0.85).foregroundStyle(Brand.apricot)
        } else if let w = lead(pair) {
          Text("Leads by \(w.by.replacingOccurrences(of: " ahead", with: "")):").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.75)).fixedSize()
          Fit(w.name, 12, .black, least: 0.85).foregroundStyle(Brand.apricot)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(.horizontal, 13)
    case .systemMedium:
      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 0) {
          Text(far).font(.system(size: 19, weight: .black, design: .rounded)).foregroundStyle(.white)
          Text("apart").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.7))
        }
        .fixedSize()
        if let c = pair.closest {
          Rectangle().fill(.white.opacity(0.18)).frame(width: 1, height: 26)
          VStack(alignment: .leading, spacing: 1) {
            Fit(short(c.id), 14, .black, least: 0.75).foregroundStyle(.white)
            Fit("\(c.label), \(c.detail)", 11.5, .bold, least: 0.75).foregroundStyle(Brand.apricot)
          }
        } else if let w = lead(pair) {
          Rectangle().fill(.white.opacity(0.18)).frame(width: 1, height: 26)
          VStack(alignment: .leading, spacing: 1) {
            Fit(w.name, 14, .black, least: 0.75).foregroundStyle(.white)
            Fit("StayOdds winner, \(w.by)", 11.5, .bold, least: 0.75).foregroundStyle(Brand.apricot)
          }
        }
        Spacer(minLength: 0)
      }
      .frame(maxHeight: .infinity).padding(.horizontal, 16)
    default:
      HStack(alignment: .center, spacing: 14) {
        // only as wide as the number, so both hotel names get the room to show whole
        block("arrow.left.arrow.right", "Apart", far, nil).fixedSize(horizontal: true, vertical: false)
        if let c = pair.closest { block("airplane", c.label, short(c.id), c.detail) }
        winner(pair)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(.horizontal, family == .systemExtraLarge ? 22 : 16)
    }
  }

  /// the higher score, for a pair chosen on the widget itself (the app works out the airport only for the last pair)
  private func lead(_ pair: WidgetCompareSnapshot) -> (name: String, by: String)? {
    let a = pair.a.stayOdds ?? 0, b = pair.b.stayOdds ?? 0
    guard a != b else { return nil }
    return (short(a > b ? pair.a.id : pair.b.id), "\(abs(a - b)) \(abs(a - b) == 1 ? "point" : "points") ahead")
  }

  @ViewBuilder private func winner(_ pair: WidgetCompareSnapshot) -> some View {
    let a = pair.a.stayOdds ?? 0, b = pair.b.stayOdds ?? 0
    if a != b { block("star.fill", "StayOdds winner", short(a > b ? pair.a.id : pair.b.id), "+\(abs(a - b)) \(abs(a - b) == 1 ? "point" : "points")") }
    else if a > 0 { block("star.fill", "StayOdds", "Both \(a)%", "Level") }
  }

  private func block(_ symbol: String, _ label: String, _ value: String, _ detail: String?) -> some View {
    let k: CGFloat = family == .systemExtraLarge ? 1.32 : 1
    return VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        Image(systemName: symbol).font(.system(size: 11 * k, weight: .bold)).foregroundStyle(Brand.apricot)
        Fit(label, 11.5 * k, .bold, least: 0.85).foregroundStyle(.white.opacity(0.75))
      }
      Fit(value, 16 * k, .black, lines: k > 1 ? 1 : 2, least: 0.7).foregroundStyle(.white)
      if let detail { Fit(detail, 12.5 * k, .heavy).foregroundStyle(Brand.apricot) }
    }
    .frame(maxWidth: .infinity, alignment: .topLeading)
  }
}

@available(iOS 17.0, *)
struct CompareMapWidget: Widget {
  let kind = "CompareMapWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: CompareWidgetIntent.self, provider: CompareMapProvider()) { entry in
      CompareMapView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Comparison map")
    .description("See two hotels on a satellite map: where each one is, how far apart, and which is closest to the airport.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - 6. Next Leg (flight, seaplane, boat, train or drive you entered)
struct NextLegEntry: TimelineEntry {
  let date: Date
  let leg: WidgetFlightSnapshot?
  let tripName: String?
  /** the trip's destination photo, behind the departures board (C+) */
  var imageKey: String? = nil
  var regionKey: String? = nil
  /// N266 (Oliver 28 Dec: "exactly the same information"): on the Home Screen this widget is the Flight board, whatever
  /// the journey: a plane, boat, train or car on the line
  var board: WidgetFlightBoard? = nil
}

struct NextLegProvider: TimelineProvider {
  func placeholder(in context: Context) -> NextLegEntry {
    NextLegEntry(date: Date(), leg: StayOddsWidgetSnapshot.placeholderFlight, tripName: "Grand Asia & Maldives", regionKey: "thailand", board: .sampleUp)
  }
  /// the board, unless a journey with no time of its own comes first
  private func board(_ snap: StayOddsWidgetSnapshot?, at now: Date) -> WidgetFlightBoard? {
    guard let b = snap?.board(at: now) else { return nil }
    if let l = snap?.nextLeg(at: now), l.departTime == nil, let d = l.departureDate, d < b.departDate { return nil }
    return b
  }
  func getSnapshot(in context: Context, completion: @escaping (NextLegEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    // the gallery (and a phone with no flight yet) shows the full sample board on the Bangkok photo, never a bare route
    let b = board(snap, at: Date())
    if b != nil || snap?.nextLeg?.departTime != nil || snap?.nextLeg?.departureDate != nil {
      completion(NextLegEntry(date: Date(), leg: snap?.nextLeg, tripName: snap?.upcomingTrip?.name,
                              imageKey: snap?.upcomingTrip?.imageKey, regionKey: snap?.upcomingTrip?.regionKey, board: b))
    } else {
      completion(placeholder(in: context))
    }
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<NextLegEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced(), now = Date()
    // N367: the same steps as the Flight board, each with the flight that is next by then, so with no internet it still goes from
    // take-off to landing and on to the next one
    let line = FlightBoardProvider.steps(snap, from: now, moving: !Extras.isAccessory(context.family))
    let entries = line.dates.map {
      NextLegEntry(date: $0, leg: snap?.nextLeg(at: $0), tripName: snap?.upcomingTrip?.name,
                   imageKey: snap?.upcomingTrip?.imageKey, regionKey: snap?.upcomingTrip?.regionKey, board: board(snap, at: $0))
    }
    completion(Timeline(entries: entries, policy: .after(line.after)))
  }
}

struct NextLegView: View {
  @Environment(\.widgetFamily) var family
  let entry: NextLegEntry

  var body: some View {
    if let b = entry.board, family == .systemSmall || family == .systemMedium {
      FlightBoardView(entry: FlightBoardEntry(date: entry.date, board: b))
    } else {
      legBody
    }
  }

  private var legBody: some View {
    Group {
      if let leg = entry.leg {
        switch family {
        case .accessoryCircular:
          ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
              let stage = leg.stage(entry.date), up = [.air, .due, .landingNow, .landed, .diverted].contains(stage)
              Image(systemName: stage == .cancelled ? "xmark" : up && leg.isFlight ? "airplane.arrival" : leg.symbolName).font(.system(size: 13, weight: .bold))
              Text(stage == .landed ? (leg.isFlight ? "Landed" : "Arrived") : stage == .diverted ? leg.goesTo : (up ? leg.landsAt : stage == .cancelled ? nil : leg.departTime) ?? leg.flightCode)
                .font(.system(size: 11, weight: .black, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            }
          }
        case .accessoryInline:
          Label(leg.departureDate == nil ? "\(leg.flightCode) · \(leg.route)" : leg.inline(entry.date), systemImage: leg.symbolName)
        case .accessoryRectangular:
          VStack(alignment: .leading, spacing: 1) {
            Label(leg.modeLabel.uppercased(), systemImage: leg.symbolName).font(.system(size: 11, weight: .heavy))
            Fit(legLine(leg), 13, .bold, least: 0.7)
            if let said = leg.under(entry.date) {
              Text(said).font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            } else if let d = leg.departureDate, d > entry.date {
              LegWhen(to: d, now: entry.date, flight: leg.isFlight, weight: .semibold).font(.system(size: 11, weight: .semibold))
            } else {
              Text([leg.dateLabel, leg.departTime].compactMap { $0 }.joined(separator: " · ")).font(.system(size: 11))
            }
          }
        default:
          // C+: the destination photo with the departures board; the departure time on amber split-flaps
          VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
              CPlusMark(size: 10, wordmark: family != .systemSmall)
              Spacer(minLength: 2)
              if SharedArtwork.logo(leg.airlineLogoKey) != nil || SharedArtwork.logo(leg.aircraftLogoKey) != nil {
                FlightLogoStrip(airlineKey: leg.airlineLogoKey, aircraftKey: family == .systemSmall ? nil : leg.aircraftLogoKey,
                                aircraft: family == .systemSmall ? nil : leg.aircraft, height: 14)
              } else {
                Image(systemName: leg.symbolName).font(.system(size: 14, weight: .bold)).foregroundStyle(CPlus.amber)
              }
            }
            Spacer(minLength: 0)
            HStack(alignment: .center, spacing: 8) {
              VStack(alignment: .leading, spacing: 1) {
                Fit([leg.flightCode == leg.modeLabel ? leg.modeLabel : leg.flightCode, leg.dateLabel].compactMap { $0 }.joined(separator: " · ").uppercased(), 11, .heavy, least: 0.7).foregroundStyle(CPlus.amber)
                Fit(leg.route, family == .systemSmall ? 17 : 22, .black, least: 0.7).foregroundStyle(.white)
                if family != .systemSmall, let landing = leg.landingLine {
                  LandingFit(landing, 11, .semibold).foregroundStyle(.white.opacity(0.85))
                }
              }
              if family != .systemSmall, let t = leg.departTime {
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 3) {
                  Text("DEPARTS").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.75))
                  WFlap(text: t, size: 17)
                }
              }
            }
            .padding(family == .systemSmall ? 0 : 9)
            .modifier(CPlusPanelIf(on: family != .systemSmall))
            if family == .systemSmall {
              if let t = leg.departTime { WFlap(text: t, size: 18) }
              if let d = leg.departureDate, d > entry.date {
                LegWhen(to: d, now: entry.date, flight: leg.isFlight, weight: .semibold).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.9)).lineLimit(1).minimumScaleFactor(0.7)
              }
            } else {
              HStack(spacing: 8) {
                if let seat = leg.seat { Text("Seat \(seat)").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.85)) }
                if let term = leg.terminal { Text("T\(term)").font(.system(size: 11, weight: .bold)).foregroundStyle(.white.opacity(0.85)) }
                Spacer()
                if let d = leg.departureDate, d > entry.date {
                  LegWhen(to: d, now: entry.date, flight: leg.isFlight, align: .trailing).font(.system(size: 11, weight: .heavy)).foregroundStyle(CPlus.amber).multilineTextAlignment(.trailing)
                }
              }
            }
          }
          .padding(14)
          .photoWhenBackgroundRemoved(imageKey: entry.imageKey, regionKey: entry.regionKey)
        }
      } else {
        switch family {
        case .accessoryCircular:
          ZStack { AccessoryWidgetBackground(); Image(systemName: "airplane") }
        case .accessoryInline:
          Text("Add a flight in StayOdds")
        case .accessoryRectangular:
          VStack(alignment: .leading) {
            Text("STAYODDS").font(.system(size: 11, weight: .heavy))
            Fit("Add flights or transfers to your trip", 12, .semibold, lines: 2, least: 0.7)
          }
        default:
          ExtrasEmpty(family: family, symbol: "airplane", title: "Your next journey", line: "Add a flight, boat or transfer to a trip.", short: "Add a flight to a trip")
        }
      }
    }
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: entry.imageKey, regionKey: entry.regionKey ?? (entry.imageKey == nil ? "iceland" : nil), topOpacity: 0.5, bottomOpacity: 0.9)
    }
    .widgetURL(URL(string: "stayodds://trips"))
  }
}

private struct CPlusPanelIf: ViewModifier {
  let on: Bool
  func body(content: Content) -> some View {
    if on { content.cplusPanel(12) } else { content }
  }
}

struct NextLegWidget: Widget {
  let kind = "NextLegWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: TripChoiceIntent.self, provider: ScopedProvider<NextLegProvider, TripChoiceIntent>(base: NextLegProvider())) { entry in
      NextLegView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Next Flight or Transfer")
    .description("Count down to your next flight, seaplane, boat, train or drive.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - 7. Top Pick score for the Lock Screen and StandBy
struct TopPickEntry: TimelineEntry {
  let date: Date
  let hotel: WidgetHotelSnapshot?
  /// the other saved hotels, best first (medium and large)
  var more: [WidgetHotelSnapshot] = []
}

/// The layouts a large widget tries in turn: up to five more hotels, and a bigger first one when there are only a few
private struct LargeStep {
  let rows: Int, big: Bool
  static func all(_ others: Int) -> [LargeStep] {
    (0...max(0, min(5, others))).reversed().flatMap { n in n <= 2 ? [LargeStep(rows: n, big: true), LargeStep(rows: n, big: false)] : [LargeStep(rows: n, big: false)] }
  }
}

/// A hotel on one line of a large widget: its score, name, a small fact and logo on a soft dark band, as the Watchlist has
/// them, and driving directions when there are any. The hotel and the arrow are two links side by side.
private struct HotelLine: View {
  let name: String
  let detail: String?
  let score: Int?
  let logoKey: String?
  let link: String
  var directions: URL? = nil

  private func words(whole: Bool, two: String? = nil) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let two { Text(two).font(.system(size: 12, weight: .bold)).multilineTextAlignment(.leading).foregroundStyle(.white).fixedSize() }
      else if whole { Text(name).font(.system(size: 14, weight: .bold)).foregroundStyle(.white).fixedSize() }
      // "and Spa" as "& Spa": said shorter it is "Bardessono Hotel", never "Bardessono Hotel and"
      else { Fit(name.replacingOccurrences(of: " and Spa", with: " & Spa"), 14, .bold, least: 0.8).foregroundStyle(.white) }
      if let detail, !detail.isEmpty { Fit(detail, two == nil ? 12 : 11, .medium, least: 0.92).foregroundStyle(.white.opacity(0.8)) }
    }
  }

  var body: some View {
    HStack(spacing: 8) {
      Link(destination: URL(string: link) ?? URL(string: "stayodds://")!) {
        HStack(spacing: 8) {
          Text(pct(score)).font(.system(size: 18, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
            .lineLimit(1).minimumScaleFactor(0.7).frame(width: 46, alignment: .leading)
          // the logo always shows (Oliver, 28 Dec 2026: "logos weren't showing because the name was too long"): the name on one line
          // beside it, else on two lines, else said shorter
          let two = FitWords.broken(name, 2)
          ViewThatFits(in: .horizontal) {
            if let k = logoKey, SharedArtwork.logo(k) != nil {
              HStack(spacing: 8) { words(whole: true); Spacer(minLength: 0); LogoPlate(logoKey: k, height: 19) }
              HStack(spacing: 8) { words(whole: true); Spacer(minLength: 0); LogoPlate(logoKey: k, height: 15) }
              HStack(spacing: 8) { words(whole: true, two: two); Spacer(minLength: 0); LogoPlate(logoKey: k, height: 19) }
              HStack(spacing: 8) { words(whole: true, two: two); Spacer(minLength: 0); LogoPlate(logoKey: k, height: 15) }
              HStack(spacing: 8) { words(whole: false).frame(maxWidth: .infinity, alignment: .leading); LogoPlate(logoKey: k, height: 15).fixedSize() }
            } else {
              words(whole: false)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .contentShape(Rectangle())
      }
      .accessibilityLabel(score.map { "\(name), \($0) percent" } ?? name)
      if let directions {
        Link(destination: directions) {
          Image(systemName: "arrow.triangle.turn.up.right.circle.fill").font(.system(size: 24)).symbolRenderingMode(.palette).foregroundStyle(.white, Brand.coral).frame(width: 30, height: 30)
        }
        .accessibilityLabel("Directions to \(name)")
      }
    }
    .padding(.horizontal, 9).padding(.vertical, 3)
    .frame(minHeight: 36, maxHeight: 48)
    .darkPlate(RoundedRectangle(cornerRadius: 12, style: .continuous), 0.32)
  }
}

struct TopPickProvider: TimelineProvider {
  private func best(_ snap: StayOddsWidgetSnapshot?) -> WidgetHotelSnapshot? {
    snap?.shortlist.max(by: { ($0.stayOdds ?? 0) < ($1.stayOdds ?? 0) })
  }
  static func others(_ snap: StayOddsWidgetSnapshot?) -> [WidgetHotelSnapshot] {
    guard let snap, let top = TopPickProvider().best(snap) else { return [] }
    return snap.shortlist.filter { $0.id != top.id && $0.stayOdds != nil }.sorted { ($0.stayOdds ?? 0) > ($1.stayOdds ?? 0) }
  }
  func placeholder(in context: Context) -> TopPickEntry {
    TopPickEntry(date: Date(), hotel: StayOddsWidgetSnapshot.placeholder.shortlist.first, more: Self.others(.placeholder))
  }
  func getSnapshot(in context: Context, completion: @escaping (TopPickEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced(), top = best(snap)
    completion(top == nil ? placeholder(in: context) : TopPickEntry(date: Date(), hotel: top, more: Self.others(snap)))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<TopPickEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    let entry = TopPickEntry(date: Date(), hotel: best(snap), more: Self.others(snap))
    completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(6 * 3600))))
  }
}

struct TopPickView: View {
  @Environment(\.widgetFamily) var family
  let entry: TopPickEntry

  var body: some View {
    let h = entry.hotel
    Group {
      switch family {
      case .accessoryCircular:
        Gauge(value: Double(h?.stayOdds ?? 0), in: 0...100) {
          Text("SO")
        } currentValueLabel: {
          Text(h?.stayOdds.map { "\($0)" } ?? "—").font(.system(size: 15, weight: .black, design: .rounded))
        }
        .gaugeStyle(.accessoryCircularCapacity)
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Text("STAYODDS · TOP PICK").font(.system(size: 11, weight: .heavy)).frame(maxWidth: .infinity, alignment: .leading)
          Fit(h?.name ?? "Shortlist a hotel", 13, .bold, least: 0.7)
          Text([h?.stayOdds.map { "\($0)%" }, h?.guestScore.map { "Guests \($0)" }].compactMap { $0 }.joined(separator: " · "))
            .font(.system(size: 11, weight: .semibold))
        }
      case .accessoryInline:
        FitInline(h?.name ?? "StayOdds top pick", tail: h?.stayOdds.map { " \($0)%" } ?? "", plain: "Top pick")
      case _ where h == nil:
        ExtrasEmpty(family: family, symbol: "heart.fill", title: "Your top pick", line: "Tap the heart on a hotel in StayOdds.", short: "Tap the heart on a hotel")
      case .systemMedium:
        if let h { medium(h) }
      case .systemLarge:
        if let h { large(h) }
      default:
        // StandBy and the Home Screen: the score, big
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 4) {
            Text("TOP PICK").font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot).fixedSize()
            Spacer(minLength: 0)
            LogoPlate(logoKey: h?.logoKey, height: 13, widest: 3.6)
          }
          Spacer()
          Text(pct(h?.stayOdds)).font(.system(size: 44, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
            .minimumScaleFactor(0.6)
          // StandBy and CarPlay scale this small widget up: Apple asks for big, glanceable text there
          Fit(h?.name ?? "Shortlist a hotel", 16, .black, lines: 2, least: 0.75).foregroundStyle(.white)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
      }
    }
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        Color.clear
      } else {
        PhotoBackdrop(imageKey: h?.imageKey, regionKey: h == nil ? "bali" : h?.regionKey, topOpacity: 0.45, bottomOpacity: 0.9)
      }
    }
    .widgetURL(URL(string: h?.deepLink ?? "stayodds://explore"))
  }

  private func place(_ h: WidgetHotelSnapshot) -> String { h.location.isEmpty || h.location == h.country ? h.country : h.country.isEmpty ? h.location : "\(h.location), \(h.country)" }

  /// the best one on its photo, the next two or three beside it
  private func medium(_ h: WidgetHotelSnapshot) -> some View {
    GeometryReader { g in medium(h, side: g.size.width * 0.52) }
      .padding(14)
      .cplusPanel()
  }

  private func medium(_ h: WidgetHotelSnapshot, side: CGFloat) -> some View {
    HStack(spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 4) {
          Text("TOP PICK").font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot).fixedSize()
          Spacer(minLength: 0)
          LogoPlate(logoKey: h.logoKey, height: 13, widest: 3.6)
        }
        Spacer(minLength: 0)
        Text(pct(h.stayOdds)).font(.system(size: 46, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot).lineLimit(1).minimumScaleFactor(0.6)
        Fit(h.name, 17, .black, lines: 2, least: 0.75).foregroundStyle(.white)
        if entry.more.isEmpty { Fit(place(h), 12, .semibold).foregroundStyle(.white.opacity(0.85)) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if !entry.more.isEmpty {
        ViewThatFits(in: .vertical) { also(3); also(2); also(1) }
          .frame(width: side)
          .frame(maxHeight: .infinity)
          .darkPlate(RoundedRectangle(cornerRadius: 14, style: .continuous), 0.36)
      }
    }
  }

  private func also(_ n: Int) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("ALSO SAVED").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.8))
      ForEach(entry.more.prefix(n)) { h in
        Link(destination: URL(string: h.deepLink) ?? URL(string: "stayodds://")!) {
          HStack(spacing: 6) {
            // the name whole, on one line or two (a logo beside it only fitted now and then, too small to read: large has them)
            ViewThatFits(in: .horizontal) {
              Text(h.name).font(.system(size: 13, weight: .bold)).fixedSize()
              Fit(h.name, 12, .bold, lines: 2, least: 0.92)
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(pct(h.stayOdds)).font(.system(size: 17, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot).fixedSize()
          }
          .contentShape(Rectangle())
        }
        .accessibilityLabel("\(h.name), \(h.stayOdds ?? 0) percent")
        .frame(minHeight: 30, maxHeight: .infinity)
      }
    }
    .padding(.horizontal, 10).padding(.vertical, 8)
  }

  /// the best one big on its photo, then as many of the others as fit whole
  private func large(_ h: WidgetHotelSnapshot) -> some View {
    ViewThatFits(in: .vertical) {
      ForEach(Array(LargeStep.all(entry.more.count).enumerated()), id: \.offset) { _, x in large(h, x.rows, big: x.big) }
    }
      .padding(14)
      .cplusPanel()
  }

  private func large(_ h: WidgetHotelSnapshot, _ n: Int, big: Bool) -> some View {
    VStack(alignment: .leading, spacing: 5) {
      Text("TOP PICK").font(.system(size: 12, weight: .heavy)).foregroundStyle(Brand.apricot)
      Spacer(minLength: 0)
      VStack(alignment: .leading, spacing: 0) {
        Text(pct(h.stayOdds)).font(.system(size: big ? 72 : 48, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
        Fit(h.name, big ? 26 : 22, .black, lines: big ? 2 : 1, least: 0.7).foregroundStyle(.white)
        Fit(place(h), 13, .semibold).foregroundStyle(.white.opacity(0.85))
      }
      if n > 0 {
        Text("ALSO SAVED").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.85)).padding(.top, 2)
        ForEach(entry.more.prefix(n)) { o in
          HotelLine(name: o.name, detail: o.location.isEmpty ? o.country : o.location, score: o.stayOdds, logoKey: o.logoKey, link: o.deepLink)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay(alignment: .topTrailing) { LogoPlate(logoKey: h.logoKey, height: 22) }
  }
}

struct TopPickWidget: Widget {
  let kind = "TopPickWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: HotelsFromIntent.self, provider: ScopedProvider<TopPickProvider, HotelsFromIntent>(base: TopPickProvider())) { entry in
      TopPickView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Top Pick Score")
    .description("See your highest-scoring saved hotel, with your next best beside it in the bigger sizes.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - 9. Best odds near you (Home Screen, Lock Screen, StandBy and CarPlay)
struct NearMeHotel {
  let id: String
  let name: String
  let place: String
  let score: Int
  let km: Double
  var lat: Double? = nil
  var lng: Double? = nil
  var logoKey: String? = nil
}

/// Apple Maps driving directions (opens on the phone, or in CarPlay when connected). Free: a maps link.
func stayOddsDirectionsURL(lat: Double?, lng: Double?, name: String) -> URL? {
  guard let lat = lat, let lng = lng else { return nil }
  let q = name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
  return URL(string: "maps://?daddr=\(lat),\(lng)&dirflg=d&q=\(q)")
}

/// Hotel coordinates from the catalog the app saves into the App Group (id → name, lat, lng).
func stayOddsCatalogCoords(_ id: String) -> (name: String, lat: Double, lng: Double)? {
  struct Row: Decodable { let id: String; let n: String; let a: Double?; let o: Double? }
  let base = id.components(separatedBy: "~r").first ?? id
  guard let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup),
        let data = try? Data(contentsOf: dir.appendingPathComponent("hotel-catalog.json")),
        let rows = try? JSONDecoder().decode([Row].self, from: data),
        let r = rows.first(where: { $0.id == base }), let a = r.a, let o = r.o else { return nil }
  return (r.n, a, o)
}

struct NearMeEntry: TimelineEntry {
  let date: Date
  let hotels: [NearMeHotel]
  let hasLocation: Bool
  /** gallery sample only: a destination photo behind the neutral rows (the sample hotels have no photo) */
  var sampleRegion: String? = nil
  /** distances in miles, as the app decided for this phone */
  var miles = SnapshotStore.loadIfSynced()?.miles ?? (Locale.current.measurementSystem != .metric)
}

private struct NearMeCatalogRow: Decodable {
  let id: String
  let n: String
  /// the name as widgets write it (lib/widgetName.ts), only where it differs
  let w: String?
  let l: String?
  let c: String?
  let s: Int?
  let a: Double?
  let o: Double?
}

struct NearMeProvider: TimelineProvider {
  /// Ranks the catalog around the last position the app saved: the best scores within the first radius that has a
  /// few hotels, nearest first when scores tie.
  static func load() -> NearMeEntry {
    let defaults = UserDefaults(suiteName: stayOddsAppGroup)
    guard let lat = defaults?.object(forKey: "stayodds_last_lat") as? Double,
          let lng = defaults?.object(forKey: "stayodds_last_lng") as? Double else {
      return fromSnapshot()
    }
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup),
          let data = try? Data(contentsOf: base.appendingPathComponent("hotel-catalog.json")),
          let rows = try? JSONDecoder().decode([NearMeCatalogRow].self, from: data) else {
      return fromSnapshot()
    }
    let all: [NearMeHotel] = rows.compactMap { r in
      guard let s = r.s, let a = r.a, let o = r.o else { return nil }
      let km = distanceKm(lat, lng, a, o)
      let place = [r.l, r.c].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
      return NearMeHotel(id: r.id, name: r.w ?? r.n, place: place, score: s, km: km, lat: a, lng: o)
    }
    for radius in [25.0, 60.0, 150.0, 300.0, 500.0] {
      let inRange = all.filter { $0.km <= radius }
      if inRange.count >= 3 || (radius == 500 && !inRange.isEmpty) {
        let top = inRange.sorted { $0.score != $1.score ? $0.score > $1.score : $0.km < $1.km }
        return NearMeEntry(date: Date(), hotels: Array(top.prefix(6)), hasLocation: true)
      }
    }
    let nearest = all.sorted { $0.km < $1.km }
    return NearMeEntry(date: Date(), hotels: Array(nearest.prefix(6)), hasLocation: true)
  }

  private static func fromSnapshot() -> NearMeEntry {
    let list = SnapshotStore.loadIfSynced()?.nearby ?? []
    let hotels = list.compactMap { h -> NearMeHotel? in
      guard let s = h.stayOdds else { return nil }
      return NearMeHotel(id: h.id, name: h.name, place: h.location, score: s, km: -1, lat: h.lat, lng: h.lng, logoKey: h.logoKey)
    }
    if hotels.isEmpty, let shortlist = shortlistFallback() { return shortlist }
    return NearMeEntry(date: Date(), hotels: Array(hotels.prefix(6)), hasLocation: !hotels.isEmpty)
  }

  /// N135: with no location the widget never pretends hotels are near the user ("Top hotel near you" samples). It
  /// shows the best of the user's shortlist (else the top-rated hotel of their trip) with an honest "turn on location"
  /// line; hasLocation stays false so the view labels it as the shortlist.
  static func shortlistFallback() -> NearMeEntry? {
    guard let snap = SnapshotStore.loadIfSynced() else { return nil }
    var picks = snap.shortlist.filter { $0.stayOdds != nil }.sorted { ($0.stayOdds ?? 0) > ($1.stayOdds ?? 0) }
    if picks.isEmpty, let top = snap.upcomingTrip?.topRated, top.stayOdds != nil { picks = [top] }
    guard !picks.isEmpty else { return nil }
    let hotels = picks.prefix(6).map { h in
      NearMeHotel(id: h.id, name: h.name, place: [h.location, h.country].filter { !$0.isEmpty }.joined(separator: ", "),
                  score: h.stayOdds ?? 0, km: -1, logoKey: h.logoKey)
    }
    return NearMeEntry(date: Date(), hotels: Array(hotels), hasLocation: false)
  }

  private static func distanceKm(_ la1: Double, _ lo1: Double, _ la2: Double, _ lo2: Double) -> Double {
    let r = 6371.0
    let dLat = (la2 - la1) * .pi / 180
    let dLng = (lo2 - lo1) * .pi / 180
    let h = sin(dLat / 2) * sin(dLat / 2) + cos(la1 * .pi / 180) * cos(la2 * .pi / 180) * sin(dLng / 2) * sin(dLng / 2)
    return 2 * r * asin(min(1, sqrt(h)))
  }

  func placeholder(in context: Context) -> NearMeEntry {
    if let real = NearMeProvider.shortlistFallback() { return real }
    // N135: no sample hotels pretending to be near the user: the real shortlist when there is one, else just the
    // "open StayOdds" line on a destination photo
    return NearMeEntry(date: Date(), hotels: [], hasLocation: false, sampleRegion: "maldives")
  }

  func getSnapshot(in context: Context, completion: @escaping (NearMeEntry) -> Void) {
    let entry = NearMeProvider.load()
    completion(entry.hotels.isEmpty && context.isPreview ? placeholder(in: context) : entry)
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<NearMeEntry>) -> Void) {
    completion(Timeline(entries: [NearMeProvider.load()], policy: .after(Date().addingTimeInterval(2 * 3600))))
  }
}

/// in the phone's own unit, as the app's formatDistance (lib/nearby.ts) and the Compare map say it
private func farLabel(_ km: Double, miles: Bool) -> String? {
  if km < 0 { return nil }
  if miles {
    let mi = km / 1.609344
    return mi < 10 ? String(format: "%.1f mi", max(0.1, mi)) : "\(Int(mi.rounded())) mi"
  }
  if km < 1 { return "\(max(100, Int((km * 10).rounded()) * 100)) m" }
  if km < 10 { return String(format: "%.1f km", km) }
  return "\(Int(km.rounded())) km"
}

struct NearMeView: View {
  @Environment(\.widgetFamily) var family
  let entry: NearMeEntry

  private func list(_ n: Int) -> some View {
        VStack(alignment: .leading, spacing: 6) {
          HStack(spacing: 5) {
            Image(systemName: entry.hasLocation || entry.hotels.isEmpty ? "location.fill" : "heart.fill")
              .font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.apricot)
            Text(entry.hasLocation || entry.hotels.isEmpty ? "BEST ODDS NEAR YOU" : "FROM YOUR SHORTLIST")
              .font(.system(size: 11, weight: .heavy)).foregroundStyle(Brand.apricot)
          }
          if entry.hotels.isEmpty {
            Spacer()
            Text("Open StayOdds and tap \"Best odds near you\" to see top hotels around you.")
              .font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
            Spacer()
          } else {
            ForEach(entry.hotels.prefix(n), id: \.id) { h in
              // N64 (Oliver 5 Dec): the directions button sat on top of the name. It now has its own place at the
              // end of the row, so the name stops before it (two links side by side, never one inside the other).
              HStack(spacing: 8) {
                Link(destination: URL(string: "stayodds://hotel/\(h.id)")!) {
                  HStack(spacing: 10) {
                    Text("\(h.score)%")
                      .font(.system(size: 20, weight: .black, design: .rounded))
                      .foregroundStyle(Brand.apricot)
                      .lineLimit(1).minimumScaleFactor(0.7) // "100%" broke before its %
                      .frame(width: 58, alignment: .leading)
                    // never under 11 pt: long names wrap to a second line, and a long place drops its country
                    VStack(alignment: .leading, spacing: 0) {
                      Fit(h.name, 13, .bold, lines: 2, least: 0.85).foregroundStyle(.white)
                      ViewThatFits(in: .horizontal) {
                        Text([farLabel(h.km, miles: entry.miles), h.place].compactMap { $0 }.joined(separator: " · ")).lineLimit(1)
                        Text([farLabel(h.km, miles: entry.miles), h.place.components(separatedBy: ", ").first].compactMap { $0 }.joined(separator: " · ")).lineLimit(1)
                        Text(farLabel(h.km, miles: entry.miles) ?? h.place).lineLimit(1)
                      }
                      .font(.system(size: 11)).foregroundStyle(.white.opacity(0.75))
                    }
                    Spacer(minLength: 0)
                  }
                  .contentShape(Rectangle())
                }
                .accessibilityLabel("\(h.name), \(h.score) percent")
                if let u = stayOddsDirectionsURL(lat: h.lat, lng: h.lng, name: h.name) {
                  Link(destination: u) {
                    Image(systemName: "arrow.triangle.turn.up.right.circle.fill")
                      .font(.system(size: 24)).symbolRenderingMode(.palette).foregroundStyle(.white, Brand.coral)
                      .frame(width: 30, height: 30)
                  }
                  .accessibilityLabel("Directions to \(h.name)")
                }
              }
              // medium: the rows share the height, so the widget is filled instead of leaving its lower half empty
              .frame(maxHeight: family == .systemMedium ? .infinity : nil)
            }
            Spacer(minLength: 0)
            if !entry.hasLocation {
              Fit("Turn on location for hotels near you", 12, .semibold, least: 0.92).foregroundStyle(.white.opacity(0.8))
            }
          }
        }
        .padding(14)
  }

  private func fact(_ h: NearMeHotel) -> String {
    [farLabel(h.km, miles: entry.miles), h.place.components(separatedBy: ", ").first].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
  }

  /// the best one big on its photo with its directions, then as many of the others as fit whole
  @ViewBuilder private func large(_ n: Int, big: Bool) -> some View {
    if let h = entry.hotels.first {
      VStack(alignment: .leading, spacing: 5) {
        HStack(spacing: 5) {
          Image(systemName: entry.hasLocation ? "location.fill" : "heart.fill").font(.system(size: 12, weight: .bold))
          Text(entry.hasLocation ? "BEST ODDS NEAR YOU" : "FROM YOUR SHORTLIST").font(.system(size: 12, weight: .heavy))
        }
        .foregroundStyle(Brand.apricot)
        Spacer(minLength: 0)
        HStack(alignment: .bottom, spacing: 8) {
          VStack(alignment: .leading, spacing: 0) {
            Text("\(h.score)%").font(.system(size: big ? 72 : 48, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
            Fit(h.name, big ? 26 : 22, .black, lines: big ? 2 : 1, least: 0.7).foregroundStyle(.white)
            Fit(fact(h), 13, .semibold).foregroundStyle(.white.opacity(0.85))
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          if let u = stayOddsDirectionsURL(lat: h.lat, lng: h.lng, name: h.name) {
            Link(destination: u) {
              Image(systemName: "arrow.triangle.turn.up.right.circle.fill").font(.system(size: 40)).symbolRenderingMode(.palette).foregroundStyle(.white, Brand.coral).frame(width: 46, height: 46)
            }
            .accessibilityLabel("Directions to \(h.name)")
          }
        }
        .padding(.bottom, 4)
        ForEach(entry.hotels.dropFirst().prefix(n), id: \.id) { o in
          HotelLine(name: o.name, detail: fact(o), score: o.score, logoKey: o.logoKey, link: "stayodds://hotel/\(o.id)", directions: stayOddsDirectionsURL(lat: o.lat, lng: o.lng, name: o.name))
        }
        if !entry.hasLocation { Fit("Turn on location for hotels near you", 12, .semibold).foregroundStyle(.white.opacity(0.85)) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .topTrailing) { LogoPlate(logoKey: h.logoKey, height: 22) }
    }
  }

  var body: some View {
    let top = entry.hotels.first
    Group {
      switch family {
      case .accessoryCircular:
        Gauge(value: Double(top?.score ?? 0), in: 0...100) {
          Image(systemName: "location.fill")
        } currentValueLabel: {
          Text(top.map { "\($0.score)" } ?? "—").font(.system(size: 15, weight: .black, design: .rounded))
        }
        .gaugeStyle(.accessoryCircularCapacity)
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Label("BEST NEAR YOU", systemImage: "location.fill").font(.system(size: 11, weight: .heavy)).frame(maxWidth: .infinity, alignment: .leading)
          Fit(top?.name ?? "Open StayOdds", 13, .bold, least: 0.7)
          Text([top.map { "\($0.score)%" }, top.flatMap { farLabel($0.km, miles: entry.miles) }].compactMap { $0 }.joined(separator: " · "))
            .font(.system(size: 11, weight: .semibold))
        }
      case .accessoryInline:
        FitInline(top?.name ?? "Best near you", head: top.map { "\($0.score)% " } ?? "", symbol: "location.fill")
      case _ where top == nil:
        ExtrasEmpty(family: family, symbol: "location.fill", title: "Best odds near you", line: "Open StayOdds to find top hotels near you.", short: "Open StayOdds")
      case .systemLarge:
        ViewThatFits(in: .vertical) {
          ForEach(Array(LargeStep.all(entry.hotels.count - 1).enumerated()), id: \.offset) { _, x in large(x.rows, big: x.big) }
        }
          .padding(14)
          .cplusPanel()
      case .systemMedium:
        // three hotels when all three fit whole, else two
        ViewThatFits(in: .vertical) { list(3); list(2) }
      default:
        // systemSmall: Home Screen, StandBy and CarPlay
        VStack(alignment: .leading, spacing: 2) {
          let shortlist = !entry.hasLocation && top != nil
          HStack(spacing: 4) {
            Image(systemName: shortlist ? "heart.fill" : "location.fill").font(.system(size: 11, weight: .bold))
            Text(shortlist ? "SAVED" : "NEAR YOU").font(.system(size: 11, weight: .heavy)).lineLimit(1).fixedSize()
            Spacer(minLength: 2)
            LogoPlate(logoKey: top?.logoKey, height: 12, widest: 3)
          }
          .foregroundStyle(Brand.apricot)
          Spacer()
          Text(top.map { "\($0.score)%" } ?? "—")
            .font(.system(size: 40, weight: .black, design: .rounded))
            .foregroundStyle(Brand.apricot)
            .minimumScaleFactor(0.6)
          if let top {
            Fit(top.name, 16, .black, lines: 2, least: 0.75).foregroundStyle(.white)
          } else {
            Fit("Open StayOdds to find top hotels near you", 14, .black, lines: 3, least: 0.8).foregroundStyle(.white)
          }
          if let km = top.flatMap({ farLabel($0.km, miles: entry.miles) }) {
            Text(km).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.8))
          } else if shortlist {
            Fit("Turn on location for hotels near you", 12, .semibold, lines: 2, least: 0.92)
              .foregroundStyle(.white.opacity(0.8))
          }
        }
        .padding(14)
      }
    }
    .containerBackground(for: .widget) {
      if family == .systemSmall || family == .systemMedium || family == .systemLarge {
        PhotoBackdrop(imageKey: top.map { "h_\($0.id)" }, regionKey: entry.sampleRegion ?? (top == nil ? "maldives" : nil), topOpacity: 0.5, bottomOpacity: 0.92,
                      middleOpacity: top == nil ? 0.12 : family == .systemMedium ? 0.5 : 0.28)
      } else {
        Color.clear
      }
    }
    .widgetURL(
      family == .systemSmall
        ? (top.flatMap { stayOddsDirectionsURL(lat: $0.lat, lng: $0.lng, name: $0.name) } ?? URL(string: top.map { "stayodds://hotel/\($0.id)" } ?? "stayodds://explore"))
        : URL(string: top.map { "stayodds://hotel/\($0.id)" } ?? "stayodds://explore")
    )
  }
}

struct NearMeWidget: Widget {
  let kind = "NearMeWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: RealFirst(base: NearMeProvider())) { entry in
      NearMeView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Best odds near you")
    .description("Find the highest-scoring hotels near you, with directions. Works in StandBy and CarPlay.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - 8. Control Centre buttons (iOS 18)
@available(iOS 18.0, *)
struct StayOddsTripControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.stayodds.app.control.trip") {
      ControlWidgetButton(action: OpenURLIntent(URL(string: "stayodds://trips")!)) {
        Label("Next trip", systemImage: "suitcase.rolling")
      }
    }
    .displayName("StayOdds trip")
    .description("Open your next StayOdds trip.")
  }
}

@available(iOS 18.0, *)
struct StayOddsCompareControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.stayodds.app.control.compare") {
      ControlWidgetButton(action: OpenURLIntent(URL(string: "stayodds://compare")!)) {
        Label("Compare hotels", systemImage: "arrow.left.arrow.right")
      }
    }
    .displayName("StayOdds compare")
    .description("Open Head-to-Head compare.")
  }
}

// MARK: - 9. Drive to your hotel (CarPlay, StandBy, Home Screen)
struct DriveHotelEntry: TimelineEntry {
  let date: Date
  let tripName: String?
  let stop: WidgetTripStop?
  let lat: Double?
  let lng: Double?
}

struct DriveHotelProvider: TimelineProvider {
  static func load() -> DriveHotelEntry {
    let trip = SnapshotStore.loadIfSynced()?.upcomingTrip
    let stop = trip?.stops.first
    let c = stop.flatMap { stayOddsCatalogCoords($0.id) }
    return DriveHotelEntry(date: Date(), tripName: trip?.name, stop: stop, lat: c?.lat, lng: c?.lng)
  }
  func placeholder(in context: Context) -> DriveHotelEntry {
    DriveHotelEntry(date: Date(), tripName: "Your trip", stop: nil, lat: nil, lng: nil)
  }
  func getSnapshot(in context: Context, completion: @escaping (DriveHotelEntry) -> Void) { completion(Self.load()) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<DriveHotelEntry>) -> Void) {
    completion(Timeline(entries: [Self.load()], policy: .after(Date().addingTimeInterval(3600))))
  }
}

struct DriveHotelView: View {
  @Environment(\.widgetFamily) var family
  let entry: DriveHotelEntry

  var body: some View {
    let s = entry.stop
    Group {
      if let s, family == .systemMedium { medium(s) }
      else if s == nil { ExtrasEmpty(family: family, symbol: "car.fill", title: "Drive to your hotel", line: "Add a trip in StayOdds.", short: "Add a trip in StayOdds") }
      else { small }
    }
    .photoWhenBackgroundRemoved(imageKey: s?.imageKey, regionKey: s?.regionKey)
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: s?.imageKey, regionKey: s == nil ? "thailand" : s?.regionKey, topOpacity: 0.45, bottomOpacity: 0.9, middleOpacity: s == nil ? 0.12 : 0.3)
    }
    .widgetURL(
      s.flatMap { stayOddsDirectionsURL(lat: entry.lat, lng: entry.lng, name: $0.name) } ?? URL(string: "stayodds://my-trips")
    )
  }

  /// the hotel big on its photo, when you get there, and a button that says what a tap does
  private func medium(_ s: WidgetTripStop) -> some View {
    let nights = s.nights > 0 ? "\(s.nights) \(s.nights == 1 ? "night" : "nights")" : nil
    // whole, or without "Check in", or just the day: never tiny
    let when = [[s.checkInLabel.map { "Check in \($0)" }, nights], [s.checkInLabel, nights], [s.checkInLabel ?? nights]].map { $0.compactMap { $0 }.joined(separator: " · ") }
    return VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .top, spacing: 8) {
        if SharedArtwork.logo(s.logoKey) != nil { LogoPlate(logoKey: s.logoKey, height: 19) }
        Spacer(minLength: 4)
        if let t = entry.tripName, !t.isEmpty { Fit(t, 13, .heavy, lines: 2, align: .trailing).foregroundStyle(.white) }
      }
      Spacer(minLength: 0)
      if let odds = s.stayOdds {
        Text("\(odds)%").font(.system(size: 42, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot).lineLimit(1).minimumScaleFactor(0.6)
      }
      HStack(alignment: .bottom, spacing: 10) {
        VStack(alignment: .leading, spacing: 1) {
          Fit(s.name, 18, .black, lines: 2, least: 0.75).foregroundStyle(.white)
          if !when[0].isEmpty {
            ViewThatFits(in: .horizontal) { ForEach(Array(when.enumerated()), id: \.offset) { _, t in Text(t).font(.system(size: 12, weight: .semibold)).fixedSize() } }
              .foregroundStyle(.white.opacity(0.88))
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        HStack(spacing: 6) {
          Image(systemName: entry.lat == nil ? "suitcase.fill" : "car.fill").font(.system(size: 13, weight: .bold))
          Text(entry.lat == nil ? "Open trip" : "Drive there").font(.system(size: 14, weight: .heavy))
        }
        .foregroundStyle(.white).fixedSize()
        .padding(.horizontal, 13).padding(.vertical, 9)
        .modifier(AccentSafeFill(color: Brand.coral, shape: .capsule))
      }
    }
    .padding(14)
    .cplusPanel()
  }

  private var small: some View {
    let s = entry.stop
    return VStack(alignment: .leading, spacing: 2) {
      // N135: the hotel's brand logo heads the card (like the other widgets); "YOUR HOTEL" only when there's no logo
      HStack(spacing: 5) {
        Image(systemName: "car.fill").font(.system(size: 11, weight: .bold))
        if SharedArtwork.logo(s?.logoKey) != nil {
          LogoPlate(logoKey: s?.logoKey, height: 13)
        } else {
          Text("YOUR HOTEL").font(.system(size: 11, weight: .heavy))
        }
      }
      .foregroundStyle(Brand.apricot)
      Spacer()
      if let odds = s?.stayOdds {
        Text("\(odds)%").font(.system(size: 40, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
          .minimumScaleFactor(0.6)
      }
      Fit(s?.name ?? "Add a trip in StayOdds", 16, .black, lines: 2, least: 0.75).foregroundStyle(.white)
      HStack(spacing: 4) {
        Image(systemName: "arrow.triangle.turn.up.right.diamond.fill").font(.system(size: 11))
        Text(s == nil ? "Plan a trip" : (entry.lat == nil ? "Open trip" : "Drive there")).font(.system(size: 11, weight: .heavy))
      }
      .foregroundStyle(.white.opacity(0.9))
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(14)
  }
}

struct DriveHotelWidget: Widget {
  let kind = "DriveHotelWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: DriveHotelIntent.self, provider: ScopedProvider<DriveHotelProvider, DriveHotelIntent>(base: DriveHotelProvider())) { entry in
      DriveHotelView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Drive to your hotel")
    .description("See your trip's hotel and its StayOdds score, with directions. Made for CarPlay and StandBy.")
    .supportedFamilies([.systemSmall, .systemMedium])
    // CarPlay and StandBy strip widget backgrounds unless told not to: keep the hotel artwork
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - 10. Flight board (1.3.5): the next or current flight like the tent board, Home Screen small and medium
struct FlightBoardEntry: TimelineEntry {
  let date: Date
  let board: WidgetFlightBoard?
  /// the gallery and a phone that has never synced show the sample board, never an empty one
  var sample: Bool = false
  /// the last flight is over: the place it took you to
  var been: WidgetFlightBoard? = nil
}

extension WidgetFlightBoard {
  /// the gallery's sample flight: an hour into it, and heard to have left
  static var sampleUp: WidgetFlightBoard { var b = sample; b.leftAt = b.departEpochMs; return b }
}

struct FlightBoardProvider: TimelineProvider {
  func placeholder(in context: Context) -> FlightBoardEntry {
    FlightBoardEntry(date: Date(), board: .sampleUp, sample: true)
  }

  func getSnapshot(in context: Context, completion: @escaping (FlightBoardEntry) -> Void) {
    if let b = SnapshotStore.loadIfSynced()?.board(at: Date()) {
      completion(FlightBoardEntry(date: Date(), board: b))
    } else {
      completion(placeholder(in: context))
    }
  }

  /// Entries at boarding, take-off and landing, and every few minutes in the air so the plane moves along the line
  /// with the app closed (the countdown and the bar under it run by themselves between entries).
  func getTimeline(in context: Context, completion: @escaping (Timeline<FlightBoardEntry>) -> Void) {
    let now = Date()
    let synced = SnapshotStore.loadIfSynced()
    guard let synced else {
      completion(Timeline(entries: [placeholder(in: context)], policy: .after(now.addingTimeInterval(3 * 3600))))
      return
    }
    let line = Self.steps(synced, from: now)
    // once the last flight is over, its hotel: never "Add a flight" to somebody who has just landed
    let been = synced.flightBoard.flatMap { $0.demo != true && $0.hotelName != nil && $0.cancelled != true && now.timeIntervalSince($0.arriveDate) < 24 * 3600 ? $0 : nil }
    completion(Timeline(entries: line.dates.map { at in synced.board(at: at).map { FlightBoardEntry(date: at, board: $0) } ?? FlightBoardEntry(date: at, board: nil, been: been) }, policy: .after(line.after)))
  }

  /// when to draw the board again (each with the flight that is on by then), and when to ask for a new one
  static func steps(_ snap: StayOddsWidgetSnapshot?, from now: Date, moving: Bool = true) -> (dates: [Date], after: Date) {
    let b = snap?.board(at: now)
    var dates = flightMoments(snap, b?.departDate ?? snap?.nextLeg(at: now)?.departureDate, from: now)
    if let b, b.cancelled != true {
      // the sample flight goes by the clock
      if b.demo == true { dates += [b.boardingDate, b.departDate, b.arriveDate, b.expiresDate].filter { $0 > now } }
      if moving, now < b.arriveDate, b.departDate.timeIntervalSince(now) < 24 * 3600 {
        // N380: at most 30 steps across the flight, never closer than 10 minutes: 90 whole pictures for each size was too much at once
        let step = max(600, b.arriveDate.timeIntervalSince(b.departDate) / 30)
        var t = max(now, b.departDate).addingTimeInterval(step)
        while t < b.arriveDate && dates.count < 50 { dates.append(t); t = t.addingTimeInterval(step) }
      }
    }
    dates = Array(Set(dates)).sorted()
    let after = now.addingTimeInterval((b.map { $0.departDate.timeIntervalSince(now) < 24 * 3600 } ?? false) ? 3 * 3600 : 6 * 3600)
    return (dates, after)
  }
}

/// One flight colour everywhere (lib/flightColors.ts): green on time, amber 15+ min late, red 45+ or cancelled.
private enum BoardInk {
  static let onTime = Color(red: 0.204, green: 0.780, blue: 0.435)
  static let late = Color(red: 1.0, green: 0.639, blue: 0.102)
  static let bad = Color(red: 1.0, green: 0.318, blue: 0.278)
  static let sub = Color(red: 0.788, green: 0.749, blue: 0.702) // #C9BFB3

  /// only the timetable so far: no flight colour (N254)
  static let plain = Color(red: 0.961, green: 0.949, blue: 0.925)
  static let plainTrack = Color(red: 0.541, green: 0.498, blue: 0.459)

  static func status(_ b: WidgetFlightBoard, _ stage: FlightStage) -> Color {
    if stage == .cancelled { return bad }
    if stage == .diverted { return late }
    if b.onlyScheduled(stage) { return plain }
    let d = b.lateNow(stage)
    return d >= 45 ? bad : d >= 15 ? late : onTime
  }
}

private extension WidgetFlightBoard {
  /// what the board is saying at a moment: the one rule (FlightFacts); the sample flight plays its stages by the clock
  func says(_ now: Date) -> FlightStage {
    if demo == true {
      switch stage(at: now) {
      case .before: return .before
      case .boarding: return .boarding
      case .air: return .air
      case .landed: return .landed
      }
    }
    let m = moment(at: now)
    return m == .over ? (cancelled == true ? .cancelled : .landed) : m
  }
  /// somebody has heard it leave
  var heardUp: Bool { leftAt != nil || plane != nil }
  /// somebody said it is down: by the clock alone there is no belt and no "On time"
  var heardDown: Bool { landedAt != nil || demo == true || !isFlight }
  /// where it is really going
  var goesTo: String { diverted == true ? divertedTo ?? toCode : toCode }

  /// N254: before take-off with nothing from live data yet: "Scheduled", in no flight colour (Oliver: no guesses ever)
  func onlyScheduled(_ stage: FlightStage) -> Bool { (stage == .before || stage == .due) && !(isFlight && liveKnown == true) && (delayMinutes ?? 0) < 5 }

  /// after it is heard to have landed: how late it landed, never "On time" because it left on time
  var onTimeText: String { let m = lateNow(.landed); return m >= 5 ? "Delayed \(m)m" : "On time" }

  /// "Scheduled", "On time", "Delayed 25m", "Boarding · Gate B32", "In the air", "Landed · Belt 7"
  func statusText(_ stage: FlightStage) -> String {
    let late = delayMinutes.flatMap { $0 >= 5 ? "Delayed \($0)m" : nil }
    switch stage {
    case .cancelled: return "Cancelled"
    case .diverted: return "Diverted"
    case .waiting: return late ?? "On the ground"
    case .due: return late ?? (heardUp ? "Took off" : "Scheduled")
    case .before:
      // a boat, train or car has no live data at all, so it never claims "On time"
      return late ?? (isFlight && liveKnown == true ? "On time" : "Scheduled")
    case .boarding:
      if !isFlight { return mode == "train" ? "Leaving soon" : "Boarding soon" }
      if let g = gate, !g.isEmpty { return "Boarding · Gate \(g)" }
      return "Boarding soon"
    case .air, .landingNow:
      // the big word already says it is on the way
      if arriveUnknown == true, let t = departTime { return "Left \(t)" }
      switch mode ?? "flight" {
      case "boat": return "At sea"
      case "train", "transfer": return "On the way"
      default: return "In the air"
      }
    case .landed, .over:
      if !isFlight { return "Arrived" }
      if heardDown, let belt = baggage, !belt.isEmpty { return "Landed · Belt \(belt)" }
      return "Landed"
    }
  }

  /// the facts under the line, by stage (the status already says boarding gate, delay and belt)
  /// (what nobody has said yet is left out)
  func facts(_ stage: FlightStage) -> [(String, String)] {
    var out: [(String, String)] = []
    // a boat, train or car has no gate or belt: its seat when booked, else nothing (the hotel fills the row)
    if !isFlight {
      if let s = seat, !s.isEmpty { out.append(("SEAT", s)) }
      return out
    }
    switch stage {
    case .cancelled: break
    case .before, .boarding, .waiting:
      if let t = terminal, !t.isEmpty { out.append(("TERMINAL", t.replacingOccurrences(of: "Terminal ", with: ""))) }
      // N135: boarding with a gate: the status pill already says "Boarding · Gate D4"
      if stage != .boarding, let g = gate, !g.isEmpty { out.append(("GATE", g)) }
      if let s = seat, !s.isEmpty { out.append(("SEAT", s)) }
    case .air, .due, .landingNow, .diverted:
      // N135: no "LANDS 16:35" here: the landing time is already under the arrival code
      // N250: how high and how fast, once it was heard; the seat was for finding it
      if let s = seat, !s.isEmpty, plane == nil { out.append(("SEAT", s)) }
      if stage != .diverted, let t = arriveTerminal, !t.isEmpty { out.append(("ARRIVES", t.replacingOccurrences(of: "Terminal ", with: "T"))) }
    case .landed, .over:
      if heardDown, let belt = baggage, !belt.isEmpty { out.append(("BELT", belt)) }
      // N135: "Terminal 5" ran to "Termin…" after the TERMINAL label
      // the app now sends "T5" (13 Dec): after the TERMINAL label show just "5"
      if let t = arriveTerminal, !t.isEmpty {
        let bare = t.replacingOccurrences(of: "Terminal ", with: "")
        out.append(("TERMINAL", bare.hasPrefix("T") && bare.count <= 3 ? String(bare.dropFirst()) : bare))
      }
    }
    return out
  }
}

/// The flight line as a gentle arc between the two airports: flown part in the status colour, the rest faint, the
/// plane on it pointing along the arc (the tent board's profile curve).
/// N135: `inset` keeps the ends (and the plane sitting on them) inside the frame; the small widget's plane at the
/// start of the line hung 7 pt below the frame onto "Flight tomorrow" (Oliver's Duo, 12 Dec).
private struct BoardArc: Shape {
  var inset: CGFloat = 3
  func path(in rect: CGRect) -> Path {
    var p = Path()
    if inset <= 3 {
      p.move(to: CGPoint(x: rect.minX + 4, y: rect.maxY - 3))
      p.addQuadCurve(to: CGPoint(x: rect.maxX - 4, y: rect.maxY - 3), control: CGPoint(x: rect.midX, y: rect.minY - rect.height * 0.55))
    } else {
      // ends `inset` up from the bottom, the top of the curve `inset` down from the top: the whole plane stays inside
      let end = rect.maxY - inset
      p.move(to: CGPoint(x: rect.minX + inset, y: end))
      p.addQuadCurve(to: CGPoint(x: rect.maxX - inset, y: end), control: CGPoint(x: rect.midX, y: 2 * (rect.minY + inset) - end))
    }
    return p
  }
}

private struct BoardTrack: View {
  let progress: Double
  let landed: Bool
  let color: Color
  /// the white plane disc; > 0 also keeps the line's ends and top that far inside the frame (small widget)
  var symbol: String = "airplane"
  var plane: CGFloat = 20
  var contained: Bool = false
  var body: some View {
    GeometryReader { geo in
      let rect = CGRect(origin: .zero, size: geo.size)
      let t = min(0.995, max(0.005, progress))
      let arc = BoardArc(inset: contained ? plane / 2 : 3)
      let endInset: CGFloat = contained ? plane / 2 : 4
      let endY = rect.maxY - (contained ? plane / 2 : 3)
      let path = arc.path(in: rect)
      let at = path.trimmedPath(from: 0, to: t).currentPoint ?? CGPoint(x: rect.minX, y: rect.maxY)
      let back = path.trimmedPath(from: 0, to: max(0, t - 0.02)).currentPoint ?? at
      let angle = atan2(at.y - back.y, at.x - back.x)
      let glyph = plane * (symbol == "airplane" ? 0.55 : 0.5)
      ZStack(alignment: .topLeading) {
        arc.stroke(Color.white.opacity(0.28), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, dash: [1, 5]))
        arc.trim(from: 0, to: landed ? 1 : t).stroke(color, style: StrokeStyle(lineWidth: 3, lineCap: .round))
        Circle().fill(color).frame(width: 7, height: 7).position(x: rect.minX + endInset, y: endY)
        Circle().fill(landed ? color : Color.white.opacity(0.5)).frame(width: 7, height: 7).position(x: rect.maxX - endInset, y: endY)
        if !landed {
          ZStack {
            Circle().fill(.white).frame(width: plane, height: plane).inkShadow(.black.opacity(0.4), radius: 2)
            // a plane points along the arc; a boat, train or car stays upright
            Image(systemName: symbol).font(.system(size: glyph, weight: .black)).foregroundStyle(color)
              .rotationEffect(.radians(symbol == "airplane" ? angle : 0))
          }
          .position(at)
        }
      }
    }
    .accessibilityHidden(true)
  }
}

/// The hotel brand's logo and its StayOdds %, or the hotel's name when no logo is bundled.
private struct BoardHotel: View {
  let b: WidgetFlightBoard
  var logoHeight: CGFloat = 16
  var body: some View {
    if b.hotelName != nil || b.hotelLogoKey != nil {
      HStack(spacing: 6) {
        if let img = SharedArtwork.logo(b.hotelLogoKey) {
          BareMark(image: img, height: logoHeight, maxWidthFactor: 4.5)
        } else if let n = b.hotelName {
          Fit(n, 12, .heavy, least: 0.75).foregroundStyle(.white)
        }
        if let s = b.stayOdds {
          Text("\(s)%").font(.system(size: logoHeight * 0.95, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel([b.hotelName, b.stayOdds.map { "StayOdds \($0) percent" }].compactMap { $0 }.joined(separator: ", "))
    }
  }
}

/// The big number: time to take-off (a live timer on the day, "In 3 days" before), time to landing, or Landed.
private struct BoardHero: View {
  let b: WidgetFlightBoard
  let stage: FlightStage
  let now: Date
  let size: CGFloat
  var bare: Bool = false
  var alignment: TextAlignment = .leading
  var body: some View {
    Group {
      switch stage {
      case .landed, .over: Text(b.isFlight ? "Landed" : "Arrived")
      case .cancelled: Text("Cancelled")
      case .diverted: Text("Diverted")
      case .waiting: Text("Waiting")
      case .landingNow: Text("Landing now")
      // N367: nobody has heard it leave, or not lately: the time left to the landing it is due at
      case .due:
        if b.arriveUnknown == true { Text("To \(b.toCity ?? b.toCode)") }
        else { left(b.arriveDate) }
      case .air:
        if b.arriveUnknown == true { Text(b.mode == "boat" ? "At sea" : "On the way") }
        else { left(b.arriveDate) }
      case .before, .boarding:
        if b.departDate.timeIntervalSince(now) > 24 * 3600 {
          // the small one said "Flight in 196 da…": without the word when both don't fit
          ViewThatFits(in: .horizontal) {
            LegWhen(to: b.departDate, now: now, bare: bare).fixedSize()
            LegWhen(to: b.departDate, now: now, bare: true).fixedSize()
            LegWhen(to: b.departDate, now: now, bare: true)
          }
        } else {
          left(b.departDate)
        }
      }
    }
    .font(.system(size: size, weight: .heavy, design: .rounded)).monospacedDigit()
    // N135: a live timer takes the whole width and sat left, against "KEF"; centred like the words under it
    .multilineTextAlignment(alignment)
    // the countdown is in the flight's own colour, as on Android (Oliver, 20 Dec); words and days stay white
    .foregroundStyle(ticking ? BoardInk.status(b, stage) : .white).lineLimit(1).minimumScaleFactor(0.55)
    .inkShadow(.black.opacity(0.5), radius: 3, y: 1)
  }
  /// N370: a flight in words, without seconds; a boat, a train or a car as it was
  @ViewBuilder private func left(_ goal: Date) -> some View {
    if b.isFlight { FlightWords(to: goal, now: now, size: size, weight: .heavy, align: alignment == .center ? .center : .leading) }
    else { Text(timerInterval: now...max(now, goal), countsDown: true) }
  }
  private var ticking: Bool {
    switch stage {
    case .cancelled, .diverted: return true
    case .air, .due: return b.arriveUnknown != true
    case .before, .boarding: return b.departDate.timeIntervalSince(now) <= 24 * 3600
    default: return false
    }
  }
}

private struct BoardCode: View {
  let code: String
  let time: String?
  let was: String?
  let size: CGFloat
  var alignment: HorizontalAlignment = .leading
  /// what stands in for a time nobody entered
  var blank: String = " "
  /// the flight's own colour, the same as the line and the countdown
  var ink: Color = BoardInk.plain
  var body: some View {
    VStack(alignment: alignment, spacing: 0) {
      // a place name ("KOH CHANG") for a boat or car shrinks further than an airport code
      Fit(code, code.count > 4 ? size * 0.7 : size, .black, least: 0.5).foregroundStyle(.white)
      HStack(spacing: 4) {
        if let w = was, !w.isEmpty {
          Text(w).font(.system(size: 11, weight: .bold)).strikethrough().foregroundStyle(BoardInk.sub)
        }
        Text(time ?? blank).font(.system(size: max(13, size * 0.52), weight: .bold, design: .rounded)).monospacedDigit()
          .foregroundStyle(ink)
      }
      .lineLimit(1).minimumScaleFactor(0.7)
      .inkShadow(.black.opacity(0.5), radius: 3, y: 1)
    }
  }
}

struct FlightBoardView: View {
  @Environment(\.widgetFamily) var family
  let entry: FlightBoardEntry

  var body: some View {
    Group {
      if let b = entry.board {
        let stage = b.says(entry.date)
        if family == .systemSmall { small(b, stage) } else { medium(b, stage) }
      } else if let b = entry.been {
        VStack(alignment: .leading, spacing: 4) {
          Text(b.cancelled == true || b.diverted == true ? "YOUR HOTEL IN" : "YOU’RE IN").font(.system(size: 11, weight: .heavy)).foregroundStyle(BoardInk.sub)
          Fit(b.toCity ?? b.toCode, family == .systemSmall ? 24 : 30, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
          Spacer(minLength: 0)
          BoardHotel(b: b, logoHeight: 18)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(14)
      } else {
        VStack(alignment: .leading, spacing: 6) {
          Image(systemName: "airplane.departure").font(.system(size: 22, weight: .bold)).foregroundStyle(Brand.apricot)
          Spacer(minLength: 0)
          Fit("Your flight board", 17, .black, lines: 2).foregroundStyle(.white)
          Fit("Add a flight to a trip in StayOdds and it shows here, live.", 12, .semibold, lines: 3).foregroundStyle(.white.opacity(0.85))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
      }
    }
    .containerBackground(for: .widget) {
      PhotoBackdrop(imageKey: (entry.board ?? entry.been)?.imageKey, regionKey: (entry.board ?? entry.been)?.regionKey ?? "iceland", topOpacity: 0.46, bottomOpacity: 0.86, middleOpacity: 0.36)
    }
    .widgetURL(URL(string: (entry.board ?? entry.been)?.deepLink ?? "stayodds://my-trips"))
  }

  /// airline logo (or the plane), flight number and the status pill in the flight colour
  /// N250: where the plane is takes the bottom row in the air
  private func heard(_ b: WidgetFlightBoard, _ stage: FlightStage) -> PlaneHeard? {
    [.air, .landingNow, .diverted].contains(stage) && b.isFlight ? b.plane?.current(entry.date) : nil
  }

  private func header(_ b: WidgetFlightBoard, _ stage: FlightStage, compact: Bool) -> some View {
    let ink = BoardInk.status(b, stage)
    return HStack(spacing: 6) {
      if let img = SharedArtwork.logo(b.airlineLogoKey) {
        BareMark(image: img, height: compact ? 15 : 17, maxWidthFactor: compact ? 3.2 : 4.5)
      } else {
        Image(systemName: b.symbolName).font(.system(size: 13, weight: .black)).foregroundStyle(ink)
      }
      Text(b.flightCode).font(.system(size: compact ? 13 : 15, weight: .black)).foregroundStyle(.white).lineLimit(1).fixedSize()
      // the big word says it is cancelled or diverted
      if !compact, stage != .cancelled, stage != .diverted {
        HStack(spacing: 5) {
          Circle().fill(ink).frame(width: 7, height: 7)
          // N135: after landing the big word says Landed and the belt has its own tile, so the pill says how on time
          // (nothing from live data: just Landed, no guess at how on time)
          let pill = stage == .landed && b.isFlight && b.heardDown && (b.liveKnown == true || (b.delayMinutes ?? 0) >= 5) ? b.onTimeText : b.statusText(stage)
          // a small phone has no room for "Boarding · Gate B42" and lost the number: there it is just the gate
          if b.demo != true, stage == .boarding, b.isFlight, let g = b.gate, !g.isEmpty {
            ViewThatFits(in: .horizontal) {
              Text(pill).font(.system(size: 12, weight: .heavy)).fixedSize()
              Text(pill).font(.system(size: 11, weight: .heavy)).fixedSize()
              Text("Gate \(g)").font(.system(size: 12, weight: .heavy)).lineLimit(1)
            }
            .foregroundStyle(.white)
          } else {
            Fit(b.demo == true ? "Demo · \(pill)" : pill, 12, .heavy, least: 0.75).foregroundStyle(.white)
          }
        }
        .padding(.horizontal, 8).padding(.vertical, 3)
        .darkPlate(Capsule(), 0.45)
        .overlay(Capsule().stroke(ink.opacity(0.7), lineWidth: 1))
      }
      Spacer(minLength: 4)
      // N250: the hotel moves up here while the bottom row says where the plane is; its logo goes first, then the whole of it
      if !compact, heard(b, stage) != nil {
        ViewThatFits(in: .horizontal) {
          BoardHotel(b: b, logoHeight: 15).fixedSize()
          if let s = b.stayOdds { Text("\(s)%").font(.system(size: 14, weight: .black, design: .rounded)).foregroundStyle(Brand.apricot).fixedSize() }
          Color.clear.frame(width: 0, height: 0)
        }
        .layoutPriority(-1)
      }
    }
  }

  /// what stands under the big word on the small one, never the same word again
  private func smallLine(_ b: WidgetFlightBoard, _ stage: FlightStage) -> String {
    let place = b.toCity ?? b.toCode
    switch stage {
    case .cancelled: return "Check the airline app"
    case .diverted: return b.divertedTo.map { "Now going to \($0)" } ?? "Check the airline app"
    case .waiting: return "to take off"
    case .landingNow: return "in \(place)"
    case .due where b.arriveUnknown != true: return b.arriveTime.map { "Due to land \($0)" } ?? "Due to land"
    case .landed where b.isFlight, .over where b.isFlight:
      let facts = [b.baggage.flatMap { $0.isEmpty || !b.heardDown ? nil : "Belt \($0)" }, b.arriveTerminal.flatMap { $0.isEmpty ? nil : $0.replacingOccurrences(of: "Terminal ", with: "T") }].compactMap { $0 }
      return facts.isEmpty ? "in \(place)" : facts.joined(separator: " · ")
    default: return b.statusText(stage)
    }
  }

  private func heroCaption(_ b: WidgetFlightBoard, _ stage: FlightStage) -> String {
    switch stage {
    // N135: the day ("Sat 13 Dec") rather than "leaves 17:55", which repeated the time already under KEF
    case .before, .boarding: return b.departDate.timeIntervalSince(entry.date) > 24 * 3600 ? b.departDate.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated)) : (b.isFlight ? "to take-off" : "to departure")
    case .cancelled: return "Check the airline app"
    case .waiting: return "to take off"
    case .diverted: return b.divertedTo.map { "now going to \($0)" } ?? "check the airline app"
    case .due where b.arriveUnknown != true: return b.arriveTime.map { "due to land \($0)" } ?? "due to land"
    case .air, .due, .landingNow:
      // N250: the terminal it lands at, while the bottom row says where the plane is
      let t = heard(b, stage) == nil ? nil : b.arriveTerminal.flatMap { $0.isEmpty ? nil : $0.replacingOccurrences(of: "Terminal ", with: "T") }
      return "to \(b.toCity ?? b.toCode)\(t.map { " \($0)" } ?? "")"
    case .landed, .over: return "in \(b.toCity ?? b.toCode)"
    }
  }

  private func factsRow(_ facts: [(String, String)], _ b: WidgetFlightBoard, _ size: CGFloat) -> some View {
    // from edge to edge: the first fact under where it leaves, the last under where it lands or the hotel (N347, Oliver 31 Dec 2026)
    HStack(spacing: 0) {
      ForEach(Array(facts.enumerated()), id: \.offset) { i, f in
        if i > 0 { Spacer(minLength: 10) }
        HStack(spacing: 5) {
          if !f.0.isEmpty { Text(f.0).font(.system(size: 11, weight: .heavy)).foregroundStyle(BoardInk.sub) }
          Text(f.1).font(.system(size: size, weight: .black, design: .rounded))
            .foregroundStyle(f.0 == "BELT" ? Brand.apricot : .white)
        }
        .fixedSize()
      }
      if facts.count < 2 || b.hotelName != nil || b.hotelLogoKey != nil { Spacer(minLength: facts.isEmpty ? 0 : 10) }
      // N135: the bar beside the facts ran into the hotel logo, and the arc above already shows the flight's progress
      BoardHotel(b: b, logoHeight: size).fixedSize()
    }
  }

  private func medium(_ b: WidgetFlightBoard, _ stage: FlightStage) -> some View {
    let ink = BoardInk.status(b, stage)
    return VStack(alignment: .leading, spacing: 0) {
      // N135: the status pill was cut to "• …" beside a wide hotel logo (EDITION); the hotel now sits at the end of
      // the facts row at the bottom, so the top row is the airline, flight number and status in full
      header(b, stage, compact: false)
      Spacer(minLength: 4)
      HStack(alignment: .bottom, spacing: 6) {
        BoardCode(code: b.fromCode, time: b.departTime, was: b.departWas, size: 26, ink: ink)
        VStack(spacing: 0) {
          BoardHero(b: b, stage: stage, now: entry.date, size: 30, bare: true, alignment: .center)
          // where it lands, with the time that is at home when it is on another clock
          let line = heroCaption(b, stage)
          Group {
            if [.air, .due, .landingNow, .landed].contains(stage), let home = b.landsAtHome {
              ViewThatFits(in: .horizontal) {
                Text("\(line) · \(home)").font(.system(size: 12, weight: .semibold)).fixedSize()
                Text("\(line) · \(home)").font(.system(size: 11, weight: .semibold)).fixedSize()
                Fit(line, 12, .semibold)
              }
            } else {
              Fit(line, 12, .semibold)
            }
          }
          .foregroundStyle(.white.opacity(0.9))
          .inkShadow(.black.opacity(0.6), radius: 3, y: 1)
        }
        .frame(maxWidth: .infinity)
        BoardCode(code: b.goesTo, time: stage == .diverted ? nil : b.arriveTime, was: stage == .diverted ? nil : b.arriveWas, size: 26, alignment: .trailing, blank: " ", ink: ink)
      }
      BoardTrack(progress: stage == .cancelled || stage == .waiting ? 0 : b.progress(at: entry.date), landed: stage == .landed, color: b.onlyScheduled(stage) ? BoardInk.plainTrack : ink, symbol: b.symbolName, plane: 18, contained: true)
        // the plane inside its own strip: half way it sat on "to Fuerteventura"
        .frame(height: 25)
        .padding(.top, 1)
      Spacer(minLength: 4)
      // every fact whole, or a shorter label ("T 4 North"), or one fact fewer: never "TERMI… 4 N…"
      // N250: in the air the row says where the plane is, how high and how fast
      let plane = heard(b, stage)
      let all = plane == nil ? b.facts(stage) : []
      let short = all.map { f in (f.0 == "TERMINAL" ? (f.1.first?.isNumber == true && f.1.count <= 2 ? "" : "TERM") : f.0, f.0 == "TERMINAL" && f.1.first?.isNumber == true && f.1.count <= 2 ? "T" + f.1 : f.1) }
      if let plane {
        HStack(spacing: 10) {
          PlaneLine(plane, now: entry.date, size: 14, weight: .heavy).foregroundStyle(.white)
          Spacer(minLength: 0)
        }
      } else {
      ViewThatFits(in: .horizontal) {
        factsRow(all, b, 15); factsRow(short, b, 15); factsRow(short, b, 13)
        factsRow(Array(short.dropFirst(short.count > 2 ? 1 : 0)), b, 14)
        factsRow(Array(short.suffix(1)), b, 14)
        factsRow([], b, 14)
      }
      }
    }
    .padding(.horizontal, 15)
    .padding(.vertical, 13)
    .photoWhenBackgroundRemoved(imageKey: b.imageKey, regionKey: b.regionKey, top: 0.62, bottom: 0.94)
  }

  private func small(_ b: WidgetFlightBoard, _ stage: FlightStage) -> some View {
    let ink = BoardInk.status(b, stage)
    return VStack(alignment: .leading, spacing: 0) {
      header(b, stage, compact: true)
      Spacer(minLength: 2)
      HStack(alignment: .firstTextBaseline, spacing: 0) {
        Text(b.fromCode).font(.system(size: b.fromCode.count > 4 ? 15 : 22, weight: .black)).foregroundStyle(.white)
        Spacer(minLength: 2)
        Text(b.goesTo).font(.system(size: b.goesTo.count > 4 ? 15 : 22, weight: .black)).foregroundStyle(.white)
      }
      .lineLimit(1).minimumScaleFactor(0.5)
      // N135: the whole line and plane inside their own 22 pt, clear of the codes above and the countdown below
      BoardTrack(progress: stage == .cancelled || stage == .waiting ? 0 : b.progress(at: entry.date), landed: stage == .landed, color: b.onlyScheduled(stage) ? BoardInk.plainTrack : ink, symbol: b.symbolName, plane: 16, contained: true)
        .frame(height: 22)
        .padding(.top, 1)
      BoardHero(b: b, stage: stage, now: entry.date, size: 23)
        .padding(.top, 4)
      HStack(spacing: 5) {
        Circle().fill(ink).frame(width: 7, height: 7)
        // N135: under the big "Landed", the line gives the belt and terminal rather than "Landed" again
        if stage != .diverted, let p = heard(b, stage) {
          PlaneLine(p, now: entry.date, size: 12, weight: .heavy).foregroundStyle(.white.opacity(0.92))
        } else {
        Fit(smallLine(b, stage), 12, .heavy, least: 0.7).foregroundStyle(.white.opacity(0.92))
        }
      }
      Spacer(minLength: 2)
      BoardHotel(b: b, logoHeight: 14)
    }
    .padding(13)
    .photoWhenBackgroundRemoved(imageKey: b.imageKey, regionKey: b.regionKey, top: 0.62, bottom: 0.94)
  }
}

struct FlightBoardWidget: Widget {
  let kind = "FlightBoardWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: TripChoiceIntent.self, provider: ScopedProvider<FlightBoardProvider, TripChoiceIntent>(base: FlightBoardProvider())) { entry in
      FlightBoardView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Flight Board")
    .description("Follow your next flight, seaplane, boat or train like a departures board: times, gate, delays, the journey on its way, your bags and your hotel's score.")
    .supportedFamilies([.systemSmall, .systemMedium])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - Trip weather (1.4.2): the next trip's weather, stop by stop, on the hotel's own photo (Oliver 14 Dec)

struct TripWeatherEntry: TimelineEntry {
  let date: Date
  let wx: WidgetTripWeather?
}

struct TripWeatherProvider: TimelineProvider {
  func placeholder(in context: Context) -> TripWeatherEntry { TripWeatherEntry(date: Date(), wx: .sample) }
  func getSnapshot(in context: Context, completion: @escaping (TripWeatherEntry) -> Void) {
    completion(TripWeatherEntry(date: Date(), wx: SnapshotStore.loadIfSynced()?.tripWeather ?? (context.isPreview ? .sample : nil)))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<TripWeatherEntry>) -> Void) {
    let now = Date()
    let wx = SnapshotStore.loadIfSynced()?.tripWeather
    // a fresh entry at each midnight so "today" moves on with the app closed; the app sends new forecasts as it runs
    let cal = Calendar.current
    var entries = [TripWeatherEntry(date: now, wx: wx)]
    var d = cal.startOfDay(for: now)
    for _ in 0..<2 { // N380: asked again every 6 hours, so two midnights are plenty
      d = cal.date(byAdding: .day, value: 1, to: d) ?? d.addingTimeInterval(86400)
      entries.append(TripWeatherEntry(date: d.addingTimeInterval(60), wx: wx))
    }
    completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(6 * 3600))))
  }
}

private struct WxSymbol: View {
  let code: Int
  var size: CGFloat = 18
  var body: some View {
    Image(systemName: WxLook.symbol(code)).symbolRenderingMode(.multicolor).font(.system(size: size, weight: .semibold))
  }
}

struct TripWeatherView: View {
  @Environment(\.widgetFamily) var family
  let entry: TripWeatherEntry

  var body: some View {
    let wx = entry.wx
    let stop = wx?.current(entry.date)
    Group {
      if let wx, let stop {
        switch family {
        case .accessoryRectangular: lockRect(wx, stop)
        case .accessoryInline: lockInline(wx, stop)
        case .accessoryCircular: lockCircle(wx, stop)
        case .systemLarge: large(wx, stop)
        case .systemMedium: medium(wx, stop)
        default: small(wx, stop)
        }
      } else {
        empty
      }
    }
    .containerBackground(for: .widget) {
      if family == .accessoryRectangular || family == .accessoryInline || family == .accessoryCircular {
        AccessoryWidgetBackground()
      } else {
        PhotoBackdrop(imageKey: stop?.imageKey, regionKey: stop == nil ? "maldives" : stop?.regionKey, topOpacity: 0.42, bottomOpacity: 0.9)
      }
    }
    .widgetURL(URL(string: wx?.deepLink ?? "stayodds://trip-weather"))
  }

  private var empty: some View {
    ExtrasEmpty(family: family, symbol: "cloud.sun.fill", title: "Trip weather", line: "Add a hotel with dates to a trip.", short: "Add a hotel with dates to a trip", inline: "Trip weather")
  }

  private func headline(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> (WidgetWeatherDay?, String) {
    let d = wx.daysAhead(s, entry.date).first
    return (d, d.map { WxLook.words($0.code) } ?? "")
  }

  /// the hotel: its logo on a white plate when we have one, else its name
  @ViewBuilder private func hotelMark(_ s: WidgetWeatherStop, height: CGFloat) -> some View {
    if SharedArtwork.logo(s.logoKey) != nil {
      LogoPlate(logoKey: s.logoKey, height: height * 0.9, widest: 4.2)
    } else if let h = s.hotel {
      HStack(spacing: 4) {
        Image(systemName: "bed.double.fill").font(.system(size: height * 0.7, weight: .bold)).foregroundStyle(Brand.apricot)
        Fit(h, height * 0.8, .bold, least: 0.7).foregroundStyle(.white.opacity(0.92))
      }
    }
  }

  private func small(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    // N221: on the smallest iPhones the hotel's logo, then the high and low go, so nothing runs to the edge
    ViewThatFits(in: .vertical) { small(wx, s, logo: true, range: true); small(wx, s, logo: false, range: true); small(wx, s, logo: false, range: false) }
  }

  private func small(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop, logo: Bool, range: Bool) -> some View {
    let (d, words) = headline(wx, s)
    return VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .top) {
        Fit(s.place, 17, .black, lines: 2, least: 0.6).foregroundStyle(.white)
        Spacer(minLength: 2)
        if let d { WxSymbol(code: d.code, size: 20) }
      }
      if logo { hotelMark(s, height: 14) }
      Spacer(minLength: 0)
      if let d {
        Fit(wx.temp(d.hi), 34, .light, design: .rounded, least: 0.7).foregroundStyle(.white)
        Fit(words, 13, .bold).foregroundStyle(.white)
        if range { Text("H:\(wx.temp(d.hi))  L:\(wx.temp(d.lo))").font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.85)) }
      }
    }
    .padding(14)
  }

  /// the days still to come at this stop, or the next five
  private func dayStrip(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop, count: Int, big: Bool) -> some View {
    let days = Array(wx.daysAhead(s, entry.date).prefix(count))
    return HStack(spacing: 0) {
      ForEach(days, id: \.date) { d in
        VStack(spacing: big ? 5 : 3) {
          Text(WxLook.dayLetter(d.date)).font(.system(size: 12, weight: .heavy)).foregroundStyle(.white.opacity(0.85))
          WxSymbol(code: d.code, size: big ? 20 : 17).frame(height: big ? 24 : 20)
          Text(d.rain >= 30 ? "\(d.rain / 10 * 10)%" : " ").font(.system(size: 11, weight: .heavy)).foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
          Text(wx.temp(d.hi)).font(.system(size: big ? 16 : 15, weight: .black)).foregroundStyle(.white)
          Text(wx.temp(d.lo)).font(.system(size: 12, weight: .bold)).foregroundStyle(.white.opacity(0.7))
        }
        .frame(maxWidth: .infinity)
      }
    }
  }

  private func medium(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    let (d, words) = headline(wx, s)
    return HStack(alignment: .center, spacing: 10) {
      ViewThatFits(in: .vertical) {
        ForEach([true, false], id: \.self) { logo in
          VStack(alignment: .leading, spacing: 2) {
            Fit(s.place, 17, .black, lines: 2, least: 0.75).foregroundStyle(.white)
            if logo { hotelMark(s, height: 13) }
            Spacer(minLength: 0)
            if let d {
              Fit(wx.temp(d.hi), logo ? 40 : 34, .light, design: .rounded).foregroundStyle(.white)
              Fit(words, 12.5, .bold).foregroundStyle(.white)
            }
            Fit(s.dates, 11, .semibold, least: 0.7).foregroundStyle(.white.opacity(0.8))
          }
        }
      }
      .frame(width: 118, alignment: .leading)
      dayStrip(wx, s, count: 5, big: false)
        .padding(.vertical, 8)
        .darkPlate(RoundedRectangle(cornerRadius: 16, style: .continuous), 0.28)
    }
    .padding(14)
  }

  /// as many of the trip's other stops as fit whole
  private func large(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    ViewThatFits(in: .vertical) { large(wx, s, 3); large(wx, s, 2); large(wx, s, 1); large(wx, s, 0) }
  }

  private func large(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop, _ n: Int) -> some View {
    let (d, words) = headline(wx, s)
    return VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 2) {
          Fit(wx.tripName.uppercased(), 11, .heavy).foregroundStyle(Brand.apricot)
          Fit(s.place, 22, .black, least: 0.7).foregroundStyle(.white)
          hotelMark(s, height: 15)
          Text(s.dates).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.8))
        }
        Spacer(minLength: 6)
        if let d {
          VStack(alignment: .trailing, spacing: 0) {
            Text(wx.temp(d.hi)).font(.system(size: 46, weight: .light, design: .rounded)).foregroundStyle(.white)
            Text(words).font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
            if let sea = s.sea {
              Label("Sea \(wx.temp(sea))", systemImage: "water.waves").font(.system(size: 12, weight: .bold)).foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
            }
          }
        }
      }
      dayStrip(wx, s, count: 6, big: true)
        .padding(.vertical, 8)
        .darkPlate(RoundedRectangle(cornerRadius: 18, style: .continuous), 0.3)
      // the rest of the trip, a line each
      let rest = wx.stops.filter { $0.id != s.id && $0.checkOut > s.checkIn }.prefix(n)
      if !rest.isEmpty {
        VStack(spacing: 0) {
          ForEach(Array(rest), id: \.id) { o in
            let od = o.days.first
            HStack(spacing: 8) {
              VStack(alignment: .leading, spacing: 0) {
                Fit(o.place, 14, .black).foregroundStyle(.white)
                Fit(o.dates, 11, .semibold).foregroundStyle(.white.opacity(0.75))
              }
              Spacer(minLength: 4)
              if let od {
                WxSymbol(code: od.code, size: 16)
                Text("\(wx.temp(o.days.map { $0.hi }.max() ?? od.hi)) / \(wx.temp(o.days.map { $0.lo }.min() ?? od.lo))")
                  .font(.system(size: 13, weight: .heavy)).foregroundStyle(.white).frame(minWidth: 70, alignment: .trailing)
              }
            }
            .padding(.vertical, 4)
          }
        }
      }
      Spacer(minLength: 0)
    }
    .padding(16)
  }

  private func lockRect(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    let (d, words) = headline(wx, s)
    return VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 4) {
        Image(systemName: d.map { WxLook.symbol($0.code) } ?? "cloud.sun.fill")
        Fit(s.place, 14, .black)
        Spacer(minLength: 2)
        if let d { Text(wx.temp(d.hi)).font(.system(size: 15, weight: .black, design: .rounded)) }
      }
      Fit(words, 12, .semibold)
      if let d { Fit("H:\(wx.temp(d.hi)) L:\(wx.temp(d.lo))\(d.rain >= 30 ? " · \(d.rain / 10 * 10)% rain" : "")", 12, .semibold).foregroundStyle(.secondary) }
    }
  }

  private func lockInline(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    let (d, _) = headline(wx, s)
    return FitInline(s.place, tail: d.map { " " + wx.temp($0.hi) } ?? "", symbol: d.map { WxLook.symbol($0.code) } ?? "cloud.sun.fill")
  }

  private func lockCircle(_ wx: WidgetTripWeather, _ s: WidgetWeatherStop) -> some View {
    let (d, _) = headline(wx, s)
    return VStack(spacing: 1) {
      Image(systemName: d.map { WxLook.symbol($0.code) } ?? "cloud.sun.fill").font(.system(size: 14, weight: .semibold))
      Text(d.map { wx.temp($0.hi) } ?? "–").font(.system(size: 17, weight: .black, design: .rounded))
    }
  }
}

struct TripWeatherWidget: Widget {
  let kind = "TripWeatherWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: TripChoiceIntent.self, provider: ScopedProvider<TripWeatherProvider, TripChoiceIntent>(base: TripWeatherProvider())) { entry in
      TripWeatherView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Trip Weather")
    .description("See the weather at each hotel on your next trip, day by day, on the hotel's own photo.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - Passport, Price watch and Packing (1.4.2, Oliver 14 Dec: "everything should have a widget and a complication")

private enum Extras {
  static func number(_ v: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.locale = Locale(identifier: "en_GB")
    f.maximumFractionDigits = 0
    return f.string(from: NSNumber(value: v)) ?? "\(v)"
  }
  static func money(_ symbol: String, _ v: Int) -> String { symbol + number(v) }

  /// "2027-01-20" as that day at local midnight
  static func day(_ iso: String) -> Date? {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = .current
    f.dateFormat = "yyyy-MM-dd"
    return f.date(from: iso)
  }

  /// "20 to 24 Jan", or "30 Jan to 2 Feb" across a month
  static func range(_ a: String, _ b: String) -> String {
    guard let d1 = day(a), let d2 = day(b) else { return "" }
    let cal = Calendar.current
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_GB")
    f.dateFormat = "d MMM"
    let end = f.string(from: d2)
    if cal.component(.month, from: d1) == cal.component(.month, from: d2) && cal.component(.year, from: d1) == cal.component(.year, from: d2) {
      return "\(cal.component(.day, from: d1)) to \(end)"
    }
    return "\(f.string(from: d1)) to \(end)"
  }

  static func nights(_ a: String, _ b: String) -> Int {
    guard let d1 = day(a), let d2 = day(b) else { return 0 }
    return max(0, Calendar.current.dateComponents([.day], from: d1, to: d2).day ?? 0)
  }

  /// "1.7 times round the world", "Once round the world", "40% of the way round the world"
  static func laps(_ l: Double) -> String {
    let r = (l * 10).rounded() / 10
    if r < 0.95 { return "\(max(1, Int((l * 100).rounded())))% of the way round the world" }
    if r < 1.05 { return "Once round the world" }
    if r == r.rounded() { return "\(Int(r)) times round the world" }
    return String(format: "%.1f times round the world", r)
  }

  /// the hotel's name before any comma ("The Sira, Lombok" → "The Sira")
  static func shortName(_ n: String) -> String {
    n.split(separator: ",").first.map { String($0).trimmingCharacters(in: .whitespaces) } ?? n
  }

  static func isAccessory(_ f: WidgetFamily) -> Bool {
    f == .accessoryRectangular || f == .accessoryInline || f == .accessoryCircular
  }

  /// The destination photo for the last place flown to (bundled region_<key>.jpg), so the Passport widget sits on a
  /// real picture of where the year took you.
  static let airportRegion: [String: String] = [
    "LHR": "united_kingdom", "LGW": "united_kingdom", "LCY": "united_kingdom", "STN": "united_kingdom", "MAN": "united_kingdom",
    "EDI": "united_kingdom", "GLA": "united_kingdom", "BHX": "united_kingdom", "BRS": "united_kingdom", "LTN": "united_kingdom",
    "DUB": "ireland", "SNN": "ireland", "CDG": "france", "ORY": "france", "NCE": "france", "LYS": "france",
    "AMS": "netherlands", "BRU": "belgium", "FRA": "germany", "MUC": "germany", "BER": "germany", "ZRH": "switzerland",
    "GVA": "switzerland", "VIE": "austria", "FCO": "italy", "MXP": "italy", "LIN": "italy", "VCE": "italy", "NAP": "italy",
    "MAD": "spain", "BCN": "spain", "PMI": "spain", "AGP": "spain", "IBZ": "spain", "LIS": "portugal", "OPO": "portugal",
    "FAO": "portugal", "ATH": "greece", "JTR": "greece", "JMK": "greece", "HER": "greece", "CPH": "denmark", "ARN": "sweden",
    "OSL": "norway", "KEF": "iceland", "PRG": "czech_republic", "BUD": "hungary", "WAW": "poland", "KRK": "poland",
    "DBV": "croatia", "SPU": "croatia", "TIV": "montenegro", "IST": "turkey", "SAW": "turkey", "AYT": "turkey",
    "DXB": "united_arab_emirates", "AUH": "united_arab_emirates", "DOH": "qatar", "RUH": "saudi_arabia", "JED": "saudi_arabia",
    "CAI": "egypt", "RAK": "morocco", "CMN": "morocco", "NBO": "kenya", "JRO": "tanzania", "ZNZ": "tanzania", "KGL": "rwanda",
    "JNB": "south_africa", "CPT": "south_africa", "MUB": "botswana", "MRU": "mauritius", "SEZ": "seychelles", "MLE": "maldives",
    "CMB": "sri_lanka", "DEL": "india", "BOM": "india", "GOI": "india", "PBH": "bhutan", "BKK": "thailand", "DMK": "thailand",
    "HKT": "thailand", "USM": "thailand", "CNX": "thailand", "KBV": "thailand", "SIN": "singapore", "KUL": "malaysia",
    "LGK": "malaysia", "DPS": "indonesia", "CGK": "indonesia", "LOP": "indonesia", "MNL": "philippines", "CEB": "philippines",
    "SGN": "vietnam", "HAN": "vietnam", "DAD": "vietnam", "REP": "cambodia", "PNH": "cambodia", "HKG": "hong_kong",
    "MFM": "macau", "TPE": "taiwan", "PEK": "china", "PVG": "china", "ICN": "south_korea", "HND": "japan", "NRT": "japan",
    "KIX": "japan", "SYD": "australia", "MEL": "australia", "BNE": "australia", "PER": "australia", "AKL": "new_zealand",
    "ZQN": "new_zealand", "PPT": "french_polynesia", "BOB": "french_polynesia", "JFK": "united_states", "EWR": "united_states",
    "LAX": "united_states", "SFO": "united_states", "MIA": "united_states", "ORD": "united_states", "BOS": "united_states",
    "HNL": "united_states", "LAS": "united_states", "YYZ": "canada", "YVR": "canada", "YUL": "canada", "MEX": "mexico",
    "CUN": "mexico", "SJD": "mexico", "SJO": "costa_rica", "LIR": "costa_rica", "PUJ": "dominican_republic",
    "MBJ": "jamaica", "KIN": "jamaica", "BGI": "caribbean", "ANU": "caribbean", "UVF": "caribbean", "GCM": "caribbean",
    "NAS": "caribbean", "GRU": "brazil", "GIG": "brazil", "EZE": "argentina", "SCL": "chile", "LIM": "peru", "CUZ": "peru",
    "BOG": "colombia", "CTG": "colombia", "MVD": "uruguay",
  ]
}

/// A hotel's photo, place and logo for a widget that only knows its id: from the hotels the app already sent (shortlist,
/// near you, trips, trip weather), else the app group photo and bundled hotel logo saved under the id.
private struct HotelLook: Hashable {
  var imageKey: String?
  var regionKey: String?
  var logoKey: String?
  var deepLink: String

  static func find(_ id: String, in snap: StayOddsWidgetSnapshot?) -> HotelLook {
    let safe = String(id.map { $0.isLetter || $0.isNumber || $0 == "_" || $0 == "-" ? $0 : "_" }.prefix(70))
    var look = HotelLook(imageKey: "h_\(safe)", regionKey: nil, logoKey: "logo_h_\(id.replacingOccurrences(of: "-", with: "_"))",
                         deepLink: "stayodds://hotel/\(id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id)")
    guard let snap else { return look }
    let hotels = snap.shortlist + (snap.nearby ?? []) + snap.allTrips.compactMap { $0.topRated }
    if let h = hotels.first(where: { $0.id == id }) {
      look.imageKey = h.imageKey ?? look.imageKey
      look.regionKey = h.regionKey
      if h.logoKey != nil { look.logoKey = h.logoKey }
      look.deepLink = h.deepLink
    } else if let s = snap.allTrips.flatMap({ $0.stops }).first(where: { $0.id == id }) {
      look.imageKey = s.imageKey ?? look.imageKey
      look.regionKey = s.regionKey
      if s.logoKey != nil { look.logoKey = s.logoKey }
    } else if let s = snap.tripWeather?.stops.first(where: { $0.id == id }) {
      look.imageKey = s.imageKey ?? look.imageKey
      look.regionKey = s.regionKey
      if s.logoKey != nil { look.logoKey = s.logoKey }
    }
    return look
  }
}

/// No data yet: what it will show, and the one thing to do in the app to fill it.
private struct ExtrasEmpty: View {
  let family: WidgetFamily
  let symbol: String
  let title: String
  let line: String
  let short: String
  /// the few words beside the clock on the Lock Screen
  var inline: String? = nil

  var body: some View {
    switch family {
    case .accessoryInline:
      FitInline(inline ?? short, symbol: symbol)
    case .accessoryCircular:
      Image(systemName: symbol).font(.system(size: 22, weight: .semibold))
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 5) {
          Image(systemName: symbol).font(.system(size: 13, weight: .black))
          Fit(title, 14, .black, least: 0.75)
        }
        // the short line: the long one stopped half way through a sentence here
        Fit(short, 12, .semibold, lines: 2, least: 0.85)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    default:
      // the long line, else the short one, else a smaller picture: nothing pushed against the edge on the smallest iPhone
      ViewThatFits(in: .vertical) { home(line, 24); home(short, 24); home(short, 18) }
    }
  }

  private func home(_ words: String, _ icon: CGFloat) -> some View {
    let big = family == .systemLarge || family == .systemExtraLarge
    return VStack(alignment: .leading, spacing: 6) {
      Image(systemName: symbol).font(.system(size: big ? 40 : icon, weight: .bold)).foregroundStyle(Brand.apricot)
      Spacer(minLength: 0)
      Fit(title, big ? 28 : 17, .black, lines: 2).foregroundStyle(.white)
      Fit(words, big ? 16 : 12, .semibold, lines: 3).foregroundStyle(.white.opacity(0.85))
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(big ? 20 : 14)
    .cplusPanel()
  }
}

// MARK: Passport: your year in the air

struct PassportEntry: TimelineEntry {
  let date: Date
  let passport: WidgetPassport?
  /// the picture behind it: the last place flown to, else the next trip's
  var imageKey: String? = nil
  var regionKey: String? = nil
}

struct PassportProvider: TimelineProvider {
  static func entry(_ p: WidgetPassport?, _ snap: StayOddsWidgetSnapshot?) -> PassportEntry {
    let home = p?.route.first
    let away = p?.route.reversed().first(where: { $0 != home && Extras.airportRegion[$0] != nil })
    if let a = away, let r = Extras.airportRegion[a] { return PassportEntry(date: Date(), passport: p, regionKey: r) }
    let t = snap?.upcomingTrip
    return PassportEntry(date: Date(), passport: p, imageKey: t?.imageKey, regionKey: t?.regionKey ?? "iceland")
  }
  func placeholder(in context: Context) -> PassportEntry { Self.entry(.sample, nil) }
  func getSnapshot(in context: Context, completion: @escaping (PassportEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(Self.entry(snap?.passport ?? (context.isPreview ? .sample : nil), snap))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<PassportEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(Timeline(entries: [Self.entry(snap?.passport, snap)], policy: .after(Date().addingTimeInterval(6 * 3600))))
  }
}

/// The route as passport stamps: LHR ✈ BKK ✈ DPS, as many as fit (always from the first airport, in order).
private struct StampStrip: View {
  let route: [String]
  var size: CGFloat = 13

  var body: some View {
    ViewThatFits(in: .horizontal) {
      ForEach(Array(candidates.enumerated()), id: \.offset) { _, codes in row(codes) }
    }
  }

  private var candidates: [[String]] {
    guard route.count > 2 else { return [route] }
    return (2...route.count).reversed().map { Array(route.prefix($0)) }
  }

  private func row(_ codes: [String]) -> some View {
    HStack(spacing: size * 0.32) {
      ForEach(Array(codes.enumerated()), id: \.offset) { i, code in
        if i > 0 {
          Image(systemName: "airplane").font(.system(size: max(11, size * 0.8), weight: .bold)).foregroundStyle(.white.opacity(0.85))
        }
        Text(code)
          .font(.system(size: size, weight: .black, design: .monospaced))
          .foregroundStyle(Brand.apricot)
          .padding(.horizontal, size * 0.36).padding(.vertical, size * 0.16)
          .overlay(RoundedRectangle(cornerRadius: size * 0.3, style: .continuous).stroke(Brand.apricot, lineWidth: 1.5))
          .rotationEffect(.degrees(i % 2 == 0 ? -4 : 3))
          .fixedSize()
      }
    }
    .inkShadow(.black.opacity(0.5), radius: 2, y: 1)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Route: " + codes.joined(separator: ", "))
  }
}

private struct PassportStat: View {
  let value: String
  let label: String
  var big: Bool = false
  var alignment: HorizontalAlignment = .leading
  var body: some View {
    VStack(alignment: alignment, spacing: 0) {
      Text(value).font(.system(size: big ? 24 : 18, weight: .black, design: .rounded)).foregroundStyle(.white).monospacedDigit()
      Text(label).font(.system(size: 11, weight: .heavy)).foregroundStyle(.white.opacity(0.75))
    }
    .lineLimit(1).minimumScaleFactor(0.7)
  }
}

struct PassportView: View {
  @Environment(\.widgetFamily) var family
  let entry: PassportEntry

  var body: some View {
    Group {
      if let p = entry.passport {
        switch family {
        case .accessoryRectangular: lockRect(p)
        case .accessoryInline: FitInline("\(Extras.laps(p.laps)) in \(String(p.year))", symbol: "airplane")
        case .accessoryCircular: lockCircle(p)
        case .systemLarge: large(p)
        case .systemMedium: medium(p)
        default: small(p)
        }
      } else {
        ExtrasEmpty(family: family, symbol: "globe.europe.africa.fill", title: "Your year in the air",
                    line: "Add your flights to see your year.", short: "Add your flights to see your year", inline: "Add your flights")
      }
    }
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        AccessoryWidgetBackground()
      } else {
        PhotoBackdrop(imageKey: entry.imageKey, regionKey: entry.regionKey, topOpacity: 0.5, bottomOpacity: 0.9)
      }
    }
    .widgetURL(URL(string: "stayodds://flights?tab=passport"))
  }

  private func header(_ p: WidgetPassport, long: Bool) -> some View {
    Fit(long ? "YOUR \(String(p.year)) IN THE AIR" : "\(String(p.year)) IN THE AIR", long ? 12 : 11, .heavy).foregroundStyle(Brand.apricot)
  }

  private func small(_ p: WidgetPassport) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      header(p, long: false)
      Spacer(minLength: 0)
      Fit(Extras.number(p.miles), 34, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
        .monospacedDigit()
      Fit("miles, \(p.flights) \(p.flights == 1 ? "flight" : "flights")", 12, .heavy).foregroundStyle(.white.opacity(0.85))
      Fit(Extras.laps(p.laps), 13, .bold, lines: 2).foregroundStyle(.white)
      Spacer(minLength: 4)
      StampStrip(route: p.route, size: 12)
    }
    .padding(14)
    .cplusPanel()
  }

  private func medium(_ p: WidgetPassport) -> some View {
    ViewThatFits(in: .vertical) { medium(p, 38, gap: 5); medium(p, 32, gap: 3, two: true) }
  }

  private func medium(_ p: WidgetPassport, _ number: CGFloat, gap: CGFloat, two: Bool = false) -> some View {
    VStack(alignment: .leading, spacing: gap) {
      HStack(alignment: .top, spacing: 10) {
        VStack(alignment: .leading, spacing: 1) {
          header(p, long: true)
          Fit(Extras.number(p.miles), number, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
            .monospacedDigit()
          Fit("miles · \(Extras.laps(p.laps))", 13, .bold, lines: 2).foregroundStyle(.white.opacity(0.92))
        }
        Spacer(minLength: 4)
        VStack(alignment: .trailing, spacing: gap) {
          PassportStat(value: "\(p.flights)", label: p.flights == 1 ? "FLIGHT" : "FLIGHTS", alignment: .trailing)
          PassportStat(value: "\(p.hours)", label: "HOURS", alignment: .trailing)
          if !two { PassportStat(value: "\(p.airports)", label: "AIRPORTS", alignment: .trailing) }
        }
      }
      Spacer(minLength: 0)
      StampStrip(route: p.route, size: 14)
    }
    .padding(14)
    .cplusPanel()
  }

  private func large(_ p: WidgetPassport) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      header(p, long: true)
      VStack(alignment: .leading, spacing: 0) {
        Fit(Extras.number(p.miles), 56, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
          .monospacedDigit()
        Text("miles").font(.system(size: 15, weight: .heavy)).foregroundStyle(.white.opacity(0.85))
      }
      Label(Extras.laps(p.laps), systemImage: "globe.europe.africa.fill")
        .font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
      Spacer(minLength: 0)
      HStack(spacing: 0) {
        PassportStat(value: "\(p.flights)", label: p.flights == 1 ? "FLIGHT" : "FLIGHTS", big: true)
        Spacer(minLength: 8)
        PassportStat(value: "\(p.flown)", label: "FLOWN", big: true)
        Spacer(minLength: 8)
        PassportStat(value: "\(p.hours)", label: "HOURS", big: true)
        Spacer(minLength: 8)
        PassportStat(value: "\(p.airports)", label: "AIRPORTS", big: true, alignment: .trailing)
      }
      .padding(.horizontal, 14).padding(.vertical, 12)
      .darkPlate(RoundedRectangle(cornerRadius: 18, style: .continuous), 0.3)
      StampStrip(route: p.route, size: 17)
        .padding(.top, 4)
    }
    .padding(16)
    .cplusPanel()
  }

  private func lockRect(_ p: WidgetPassport) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Label("\(String(p.year)) in the air", systemImage: "airplane").font(.system(size: 14, weight: .black)).lineLimit(1)
      Fit("\(Extras.number(p.miles)) miles · \(p.flights) \(p.flights == 1 ? "flight" : "flights")", 12, .semibold)
      Fit(Extras.laps(p.laps), 12, .semibold).foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func lockCircle(_ p: WidgetPassport) -> some View {
    Gauge(value: Double(min(p.flown, p.flights)), in: 0...Double(max(p.flights, 1))) {
      Image(systemName: "airplane")
    } currentValueLabel: {
      Text("\(p.flown)").font(.system(size: 17, weight: .black, design: .rounded))
    }
    .gaugeStyle(.accessoryCircular)
    .accessibilityLabel("\(p.flown) of \(p.flights) flights flown in \(String(p.year))")
  }
}

struct PassportWidget: Widget {
  let kind = "PassportWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: RealFirst(base: PassportProvider())) { entry in
      PassportView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Passport")
    .description("See your year in the air: flights, miles, hours, airports and how many times round the world.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: Window seat: which side of the plane to sit on, and what goes past (1.7.0)

struct WindowSeatEntry: TimelineEntry {
  let date: Date
  let seat: WidgetWindowSeat?
  /// N367: that flight is over or cancelled and another is saved: StayOdds works out its side when it is opened
  var another = false

  static func at(_ now: Date, _ snap: StayOddsWidgetSnapshot?) -> WindowSeatEntry {
    guard let w = snap?.windowSeat else { return WindowSeatEntry(date: now, seat: nil) }
    let leg = Self.leg(w, snap)
    if leg?.cancelled != true, lands(w, snap) > now { return WindowSeatEntry(date: now, seat: w) }
    let more = (snap?.legs ?? []).contains { $0.isFlight && $0.cancelled != true && $0.id != leg?.id && ($0.departureDate ?? .distantPast) > now }
    return WindowSeatEntry(date: now, seat: nil, another: more)
  }
  /// the landing as it is now, when the flight is in the plan
  static func lands(_ w: WidgetWindowSeat, _ snap: StayOddsWidgetSnapshot?) -> Date { leg(w, snap)?.arrivalDate ?? w.arrive }
  private static func leg(_ w: WidgetWindowSeat, _ snap: StayOddsWidgetSnapshot?) -> WidgetFlightSnapshot? {
    let bare = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
    return snap?.legs?.first { bare($0.flightCode) == bare(w.flight) && $0.fromCode == w.from && abs(($0.arrivalEpochMs ?? 0) - w.arrMs) < 12 * 3_600_000 }
  }
}

struct WindowSeatProvider: TimelineProvider {
  func placeholder(in context: Context) -> WindowSeatEntry { WindowSeatEntry(date: Date(), seat: .sample) }
  func getSnapshot(in context: Context, completion: @escaping (WindowSeatEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(snap?.windowSeat == nil && context.isPreview ? WindowSeatEntry(date: Date(), seat: .sample) : .at(Date(), snap))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<WindowSeatEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced(), now = Date()
    // gone once that flight has landed
    var entries = [WindowSeatEntry.at(now, snap)]
    if let w = entries[0].seat { entries.append(.at(WindowSeatEntry.lands(w, snap), snap)) }
    completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(6 * 3600))))
  }
}

struct WindowSeatView: View {
  @Environment(\.widgetFamily) var family
  let entry: WindowSeatEntry

  var body: some View {
    Group {
      if let w = entry.seat, let first = w.see.first {
        switch family {
        case .accessoryRectangular: lockRect(w, first)
        case .accessoryInline:
          ViewThatFits(in: .horizontal) {
            Label("\(w.short): \(first.name)", systemImage: symbol(first))
            Label(w.title, systemImage: symbol(first))
            Label(w.short, systemImage: symbol(first))
          }
        case .accessoryCircular: lockCircle(w, first)
        case .systemMedium: medium(w, first)
        default: small(w, first)
        }
      } else {
        ExtrasEmpty(family: family, symbol: "airplane", title: Extras.isAccessory(family) ? "Window seat" : "The best window seat",
                    line: entry.another ? "Open StayOdds to see the side for your next flight." : "Add a flight to see which side to sit on.",
                    short: entry.another ? "Open StayOdds for your next flight" : "Add a flight to see which side", inline: entry.another ? "Your next flight" : "Add a flight")
      }
    }
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        AccessoryWidgetBackground()
      } else {
        PhotoBackdrop(imageKey: nil, regionKey: entry.seat?.regionKey ?? "iceland", topOpacity: 0.5, bottomOpacity: 0.88)
      }
    }
    .widgetURL(link)
  }

  private var link: URL? {
    var c = URLComponents(string: "stayodds://flights")
    if let w = entry.seat, let f = w.carrier, let d = w.date, !f.isEmpty, !d.isEmpty { c?.queryItems = [.init(name: "carrier", value: f), .init(name: "date", value: d)] }
    return c?.url
  }

  private func symbol(_ s: WidgetWindowSeat.Sight) -> String {
    s.symbol
  }

  /// the photo is the view: the little picture says what kind, then the flight and its airline
  private func small(_ w: WidgetWindowSeat, _ first: WidgetWindowSeat.Sight) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      ViewThatFits(in: .horizontal) {
        top(w, first, w.flight, 13, logo: 14)
        top(w, first, w.flight, 13, logo: 12)
        top(w, nil, w.flight, 13, logo: 14)
        top(w, nil, w.flight, 13, logo: 12)
        top(w, nil, w.flight, 12, logo: 10)
        top(w, first, w.flight, 13, logo: nil)
      }
      Spacer(minLength: 2)
      // the side alone ("Rechts") where the sentence has no room
      ViewThatFits(in: .vertical) { smallWords(w.title, first, 21); smallWords(w.title, first, 18); smallWords(w.title, first, 15); smallWords(w.short, first, 18) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(14)
    .cplusPanel()
  }

  private func smallWords(_ words: String, _ first: WidgetWindowSeat.Sight, _ title: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Fit(words, title, .black, lines: 2, least: 0.8).foregroundStyle(.white)
      Fit(first.name, 15, .heavy, least: 0.75).foregroundStyle(Brand.apricot)
      if !first.time.isEmpty { Fit(first.time, 12, .bold, lines: 2).foregroundStyle(.white.opacity(0.9)) }
    }
  }

  private func top(_ w: WidgetWindowSeat, _ first: WidgetWindowSeat.Sight?, _ words: String, _ size: CGFloat, logo: CGFloat?) -> some View {
    HStack(spacing: 6) {
      if let first { Image(systemName: symbol(first)).font(.system(size: size + 1, weight: .bold)).foregroundStyle(Brand.apricot).accessibilityHidden(true) }
      Text(words).font(.system(size: size, weight: .heavy)).foregroundStyle(.white).fixedSize()
      Spacer(minLength: 4)
      if let logo { LogoPlate(logoKey: w.airlineLogoKey, height: logo).fixedSize() }
    }
  }

  private func medium(_ w: WidgetWindowSeat, _ first: WidgetWindowSeat.Sight) -> some View {
    let route = "\(w.from) → \(w.to)"
    return VStack(alignment: .leading, spacing: 3) {
      ViewThatFits(in: .horizontal) {
        top(w, first, "\(w.flight)  \(route)", 15, logo: 17)
        top(w, first, "\(w.flight)  \(route)", 14, logo: 14)
        top(w, nil, "\(w.flight)  \(route)", 13, logo: 12)
        top(w, first, "\(w.flight)  \(route)", 13, logo: nil)
      }
      Spacer(minLength: 0)
      // everything whole first, in smaller words if need be, then one sight fewer
      ViewThatFits(in: .vertical) {
        // one flat list: a list inside a list gives two choices the same id, and that stops the widget
        ForEach(0..<(min(3, w.see.count) * 2), id: \.self) { i in
          VStack(alignment: .leading, spacing: 3) {
            Fit(w.title, i % 2 == 0 ? 25 : 20, .black, least: 0.75).foregroundStyle(.white)
            rows(Array(w.see.prefix(min(3, w.see.count) - i / 2)))
          }
        }
      }
      if let s = w.seat { Fit(s, 12, .bold, lines: 2).foregroundStyle(.white.opacity(0.9)) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(14)
    .cplusPanel()
  }

  /// whole names only: smaller, then without the time; a second sight too long even for that is left out
  private func rows(_ list: [WidgetWindowSeat.Sight]) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      ForEach(Array(list.enumerated()), id: \.offset) { i, x in
        ViewThatFits(in: .horizontal) {
          row(x, 15, time: true)
          row(x, 13, time: true)
          row(x, 11.5, time: true)
          row(x, 12.5, time: false)
          if i == 0 { Fit(x.name, 13, .heavy, least: 0.75).foregroundStyle(Brand.apricot) } else { Color.clear.frame(width: 0, height: 0) }
        }
      }
    }
  }

  private func row(_ x: WidgetWindowSeat.Sight, _ size: CGFloat, time: Bool) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Text(x.name).font(.system(size: size, weight: .heavy)).foregroundStyle(Brand.apricot).fixedSize()
      if time, !x.time.isEmpty { Text(x.time).font(.system(size: min(13, size), weight: .bold)).foregroundStyle(.white.opacity(0.9)).fixedSize() }
    }
  }

  private func lockRect(_ w: WidgetWindowSeat, _ first: WidgetWindowSeat.Sight) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 5) {
        Image(systemName: symbol(first)).font(.system(size: 13, weight: .black))
        Fit(w.title, 14, .black, least: 0.75)
      }
      Fit(first.name, 13, .semibold, least: 0.8)
      Fit(first.time.isEmpty ? w.flight : first.time, 12, .semibold).foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func lockCircle(_ w: WidgetWindowSeat, _ first: WidgetWindowSeat.Sight) -> some View {
    VStack(spacing: 1) {
      Image(systemName: symbol(first)).font(.system(size: 18, weight: .bold))
      // an arrow says it in every language
      Image(systemName: w.arrow).font(.system(size: 16, weight: .black))
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(w.title), \(first.name)")
  }
}

struct WindowSeatWidget: Widget {
  let kind = "WindowSeatWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: RealFirst(base: WindowSeatProvider())) { entry in
      WindowSeatView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Window seat")
    .description("See which side of the plane to sit on for the sunset and the sights on your next flight.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: Price watch: the watched or booked stay's price now

struct PriceWatchEntry: TimelineEntry {
  let date: Date
  let watch: WidgetPriceWatch?
  fileprivate var look: HotelLook? = nil
  /// with nothing watched: a hotel from the shortlist behind the empty state
  var emptyImageKey: String? = nil
  var emptyRegionKey: String? = nil
}

struct PriceWatchProvider: TimelineProvider {
  static func entry(_ w: WidgetPriceWatch?, _ snap: StayOddsWidgetSnapshot?) -> PriceWatchEntry {
    let first = snap?.shortlist.first
    return PriceWatchEntry(date: Date(), watch: w, look: w.map { HotelLook.find($0.hotelId, in: snap) },
                           emptyImageKey: first?.imageKey, emptyRegionKey: first?.regionKey ?? "maldives")
  }
  func placeholder(in context: Context) -> PriceWatchEntry { Self.entry(.sample, nil) }
  func getSnapshot(in context: Context, completion: @escaping (PriceWatchEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(Self.entry(snap?.priceWatch ?? (context.isPreview ? .sample : nil), snap))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<PriceWatchEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(Timeline(entries: [Self.entry(snap?.priceWatch, snap)], policy: .after(Date().addingTimeInterval(6 * 3600))))
  }
}

struct PriceWatchView: View {
  @Environment(\.widgetFamily) var family
  let entry: PriceWatchEntry

  var body: some View {
    Group {
      if let w = entry.watch {
        switch family {
        case .accessoryRectangular: lockRect(w)
        case .accessoryInline: FitInline(Extras.shortName(w.hotelName), head: "\(Extras.money(w.symbol, w.total)) · ", symbol: diff(w) > 0 ? "arrow.down.circle.fill" : "tag.fill")
        case .systemMedium: medium(w)
        default: small(w)
        }
      } else {
        ExtrasEmpty(family: family, symbol: "tag.fill", title: "Price watch",
                    line: "Watch a hotel's price in StayOdds.", short: "Watch a hotel's price in StayOdds", inline: "Watch a hotel's price")
      }
    }
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        AccessoryWidgetBackground()
      } else if entry.watch != nil {
        PhotoBackdrop(imageKey: entry.look?.imageKey, regionKey: entry.look?.regionKey, topOpacity: 0.4, bottomOpacity: 0.9)
      } else {
        PhotoBackdrop(imageKey: entry.emptyImageKey, regionKey: entry.emptyRegionKey, topOpacity: 0.5, bottomOpacity: 0.92)
      }
    }
    .widgetURL(URL(string: entry.look?.deepLink ?? "stayodds://watch"))
  }

  /// what it costs less (or more) than at the start, or than you paid
  private func diff(_ w: WidgetPriceWatch) -> Int { w.startTotal - w.total }

  private func savedLine(_ w: WidgetPriceWatch) -> String {
    if w.isSuggestion { return "Your next stay's price today. Tap to watch it" }
    let d = diff(w)
    let than = w.booked == true ? "you paid" : "when you started watching"
    if d > 0 { return "\(Extras.money(w.symbol, d)) less than \(than)" }
    if d < 0 { return "\(Extras.money(w.symbol, -d)) more than \(than)" }
    return w.booked == true ? "The same as you paid" : "No change since you started watching"
  }

  private func shortSaved(_ w: WidgetPriceWatch) -> String {
    if w.isSuggestion { return "Tap to watch" }
    let d = diff(w)
    if d > 0 { return w.booked == true ? "\(Extras.money(w.symbol, d)) less than you paid" : "\(Extras.money(w.symbol, d)) down since you started" }
    if d < 0 { return w.booked == true ? "\(Extras.money(w.symbol, -d)) more than you paid" : "\(Extras.money(w.symbol, -d)) up since you started" }
    return "No change yet"
  }

  private func newLow(_ w: WidgetPriceWatch) -> Bool { (w.dropFrom ?? 0) > w.total }

  @ViewBuilder private func badge(_ w: WidgetPriceWatch) -> some View {
    if w.isSuggestion {
      Text("NEXT STAY").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white)
        .padding(.horizontal, 7).padding(.vertical, 3)
        .darkPlate(Capsule(), 0.45)
    } else if newLow(w) {
      Text("NEW LOW").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white)
        .padding(.horizontal, 7).padding(.vertical, 3)
        .modifier(AccentSafeFill(color: Brand.good, shape: .capsule))
    } else if w.booked == true {
      Text("BOOKED").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white)
        .padding(.horizontal, 7).padding(.vertical, 3)
        .darkPlate(Capsule(), 0.45)
    }
  }

  /// the hotel's logo on its white plate, else its name
  @ViewBuilder private func mark(_ w: WidgetPriceWatch, height: CGFloat, nameSize: CGFloat) -> some View {
    if SharedArtwork.logo(entry.look?.logoKey) != nil {
      LogoPlate(logoKey: entry.look?.logoKey, height: height)
    } else {
      Fit(Extras.shortName(w.hotelName), nameSize, .black, lines: 2, least: 0.75).foregroundStyle(.white)
    }
  }

  private func savedColour(_ w: WidgetPriceWatch) -> Color { !w.isSuggestion && diff(w) > 0 ? Brand.goodText : .white.opacity(0.85) }

  private func small(_ w: WidgetPriceWatch) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      if SharedArtwork.logo(entry.look?.logoKey) != nil {
        // the logo and the badge side by side where both fit whole, else the logo alone
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .top, spacing: 4) { mark(w, height: 17, nameSize: 15); Spacer(minLength: 2); badge(w).fixedSize() }
          mark(w, height: 17, nameSize: 15)
        }
      } else {
        // a name takes the whole width: beside the badge it was cut to "Mandari n Orie…"
        mark(w, height: 17, nameSize: 14)
      }
      Spacer(minLength: 0)
      Fit(Extras.money(w.symbol, w.total), 30, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
        .monospacedDigit()
      Fit(savedLine(w), 12, .heavy, lines: 2).foregroundStyle(savedColour(w))
      Fit(Extras.range(w.checkIn, w.checkOut), 12, .semibold).foregroundStyle(.white.opacity(0.85))
        .padding(.top, 2)
    }
    .padding(14)
    .cplusPanel()
  }

  private func medium(_ w: WidgetPriceWatch) -> some View {
    let n = Extras.nights(w.checkIn, w.checkOut)
    return VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top, spacing: 6) {
        if SharedArtwork.logo(entry.look?.logoKey) != nil { LogoPlate(logoKey: entry.look?.logoKey, height: 19) }
        Spacer(minLength: 4)
        badge(w)
      }
      Spacer(minLength: 4)
      HStack(alignment: .bottom, spacing: 10) {
        VStack(alignment: .leading, spacing: 2) {
          Fit(w.hotelName, 16, .black, lines: 2, least: 0.75).foregroundStyle(.white)
          Fit(n > 0 ? "\(Extras.range(w.checkIn, w.checkOut)) · \(n) \(n == 1 ? "night" : "nights")" : Extras.range(w.checkIn, w.checkOut), 12, .semibold).foregroundStyle(.white.opacity(0.85))
        }
        Spacer(minLength: 4)
        VStack(alignment: .trailing, spacing: 1) {
          Fit(Extras.money(w.symbol, w.total), 34, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
            .monospacedDigit()
          Fit(savedLine(w), 12, .heavy, lines: 2, align: .trailing).foregroundStyle(savedColour(w))
        }
        .frame(maxWidth: 160, alignment: .trailing)
      }
    }
    .padding(14)
    .cplusPanel()
  }

  private func lockRect(_ w: WidgetPriceWatch) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 4) {
        Image(systemName: diff(w) > 0 ? "arrow.down.circle.fill" : "tag.fill")
        Fit(Extras.shortName(w.hotelName), 14, .black)
      }
      Fit("\(Extras.money(w.symbol, w.total)) · \(Extras.range(w.checkIn, w.checkOut))", 13, .heavy, design: .rounded)
      Fit(shortSaved(w), 12, .semibold).foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct PriceWatchWidget: Widget {
  let kind = "PriceWatchWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: WatchedStayIntent.self, provider: ScopedProvider<PriceWatchProvider, WatchedStayIntent>(base: PriceWatchProvider())) { entry in
      PriceWatchView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Price Watch")
    .description("Track the price of a hotel you're watching or have booked, and see how much it has dropped.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: Packing: how much is packed for the trip starting soon

struct PackingEntry: TimelineEntry {
  let date: Date
  let packing: WidgetPacking?
  var imageKey: String? = nil
  var regionKey: String? = nil
  var logoKey: String? = nil
  var deepLink: String = "stayodds://trips"

  /// days to the trip from this entry's day (so it counts down with the app closed)
  var days: Int {
    guard let p = packing else { return 0 }
    guard let start = Extras.day(p.start) else { return p.inDays }
    let cal = Calendar.current
    return cal.dateComponents([.day], from: cal.startOfDay(for: date), to: start).day ?? p.inDays
  }
}

struct PackingProvider: TimelineProvider {
  static func entry(_ p: WidgetPacking?, _ snap: StayOddsWidgetSnapshot?, at date: Date = Date()) -> PackingEntry {
    let trip = p.flatMap { p in snap?.allTrips.first(where: { $0.id == p.tripId }) }
    let stop = trip?.stops.first
    return PackingEntry(date: date, packing: p,
                        imageKey: trip?.imageKey ?? stop?.imageKey ?? (p == nil ? snap?.upcomingTrip?.imageKey : nil),
                        regionKey: trip?.regionKey ?? stop?.regionKey ?? (p == nil ? snap?.upcomingTrip?.regionKey : nil) ?? "bali",
                        logoKey: stop?.logoKey,
                        deepLink: trip?.deepLink ?? "stayodds://trips")
  }
  func placeholder(in context: Context) -> PackingEntry { Self.entry(.sample, nil) }
  func getSnapshot(in context: Context, completion: @escaping (PackingEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    completion(Self.entry(snap?.packing ?? (context.isPreview ? .sample : nil), snap))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<PackingEntry>) -> Void) {
    let now = Date()
    let snap = SnapshotStore.loadIfSynced()
    // a fresh entry at each midnight so "in 3 days" counts down with the app closed
    let cal = Calendar.current
    var entries = [Self.entry(snap?.packing, snap, at: now)]
    var d = cal.startOfDay(for: now)
    for _ in 0..<2 { // N380: asked again every 6 hours, so two midnights are plenty
      d = cal.date(byAdding: .day, value: 1, to: d) ?? d.addingTimeInterval(86400)
      entries.append(Self.entry(snap?.packing, snap, at: d.addingTimeInterval(60)))
    }
    completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(6 * 3600))))
  }
}

/// The packing ring in StayOdds orange.
private struct PackRing: View {
  let fraction: Double
  var lineWidth: CGFloat = 8
  var body: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.22), lineWidth: lineWidth)
      Circle().trim(from: 0, to: max(0.001, min(1, fraction)))
        .stroke(Brand.coral, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
  }
}

struct PackingView: View {
  @Environment(\.widgetFamily) var family
  let entry: PackingEntry

  var body: some View {
    Group {
      if let p = entry.packing {
        switch family {
        case .accessoryRectangular: lockRect(p)
        case .accessoryInline: FitInline(packedLine(p), symbol: "suitcase.fill")
        case .accessoryCircular: lockCircle(p)
        case .systemMedium: medium(p)
        default: small(p)
        }
      } else {
        ExtrasEmpty(family: family, symbol: "suitcase.fill", title: "Packing",
                    line: "Plan a trip and tick things off.", short: "Plan a trip to start packing", inline: "Plan a trip")
      }
    }
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        AccessoryWidgetBackground()
      } else {
        PhotoBackdrop(imageKey: entry.imageKey, regionKey: entry.regionKey, topOpacity: 0.45, bottomOpacity: 0.9)
      }
    }
    .widgetURL(URL(string: entry.deepLink))
  }

  private func packedLine(_ p: WidgetPacking) -> String {
    p.total > 0 && p.done >= p.total ? "All \(p.total) packed" : "\(p.done) of \(p.total) packed"
  }

  private var when: String {
    let d = entry.days
    if d < 0 { return "On the trip now" }
    if d == 0 { return "Trip starts today" }
    if d == 1 { return "Trip starts tomorrow" }
    return "In \(farWords(d))"
  }

  private func small(_ p: WidgetPacking) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Fit(p.tripName, 17, .black, lines: 2, least: 0.75).foregroundStyle(.white)
      Fit(when, 13, .heavy).foregroundStyle(.white) // apricot could not be read over a pale building
      Spacer(minLength: 0)
      HStack(alignment: .center, spacing: 10) {
        ZStack {
          PackRing(fraction: p.fraction, lineWidth: 7)
          Image(systemName: p.done >= p.total && p.total > 0 ? "checkmark" : "suitcase.rolling.fill")
            .font(.system(size: 17, weight: .bold)).foregroundStyle(.white)
        }
        .frame(width: 52, height: 52)
        VStack(alignment: .leading, spacing: 0) {
          Fit("\(p.done) of \(p.total)", 20, .black, design: .rounded, least: 0.6).foregroundStyle(.white)
            .monospacedDigit()
          Text("packed").font(.system(size: 12, weight: .bold)).foregroundStyle(.white.opacity(0.85))
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(14)
    .cplusPanel()
  }

  private func medium(_ p: WidgetPacking) -> some View {
    let left = max(0, p.total - p.done)
    return HStack(alignment: .center, spacing: 16) {
      ZStack {
        PackRing(fraction: p.fraction, lineWidth: 11)
        VStack(spacing: 0) {
          Text("\(p.done)").font(.system(size: 30, weight: .black, design: .rounded)).foregroundStyle(.white).monospacedDigit()
          Text("of \(p.total)").font(.system(size: 12, weight: .heavy)).foregroundStyle(.white.opacity(0.8))
        }
      }
      .frame(width: 104, height: 104)
      VStack(alignment: .leading, spacing: 3) {
        BrandLogoChip(logoKey: entry.logoKey, height: 17, maxWidthFactor: 4.5)
        Spacer(minLength: 0)
        Fit(p.tripName, 20, .black, lines: 2, least: 0.7).foregroundStyle(.white)
        Fit(when, 14, .heavy).foregroundStyle(Brand.apricot)
        // the ring says how many are packed: said once
        if left == 0 { Fit("Everything is packed", 13, .semibold).foregroundStyle(.white.opacity(0.88)) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(16)
    .cplusPanel()
  }

  private func lockRect(_ p: WidgetPacking) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 4) {
        Image(systemName: "suitcase.fill")
        Fit(p.tripName, 14, .black)
        Spacer(minLength: 2)
        Fit(entry.days >= 2 ? "\(entry.days)d" : when, 12, .heavy, least: 0.7)
      }
      Fit(packedLine(p), 12, .semibold)
      ProgressView(value: p.fraction).progressViewStyle(.linear).tint(Brand.coral)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func lockCircle(_ p: WidgetPacking) -> some View {
    Gauge(value: p.fraction) {
      Image(systemName: "suitcase.fill")
    } currentValueLabel: {
      Text("\(p.done)/\(p.total)").font(.system(size: 13, weight: .black, design: .rounded)).minimumScaleFactor(0.6)
    }
    .gaugeStyle(.accessoryCircular)
    .tint(Brand.coral)
    .accessibilityLabel("\(packedLine(p)) for \(p.tripName)")
  }
}

struct PackingWidget: Widget {
  let kind = "PackingWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: TripChoiceIntent.self, provider: ScopedProvider<PackingProvider, TripChoiceIntent>(base: PackingProvider())) { entry in
      PackingView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("Packing")
    .description("Track your packing for the next trip: how much is in the case and how many days are left.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - N149 (Oliver 14 Dec): long-press a widget, Edit Widget, choose what it shows
//
// Each widget keeps choosing by itself ("automatic", the default, as before 1.4.3) until you pick a trip, a hotel,
// two hotels or a watched stay. The old providers are reused as they are: ScopedProvider runs them inside
// SnapshotStore.$scope, so every snapshot they load is already narrowed to the choice.

@available(iOS 17.0, *)
protocol ScopedIntent: WidgetConfigurationIntent {
  var widgetScope: WidgetScope { get }
}

/// The first picture made from the person's own trips and hotels, the sample only before the first sync. The old providers answer
/// `getSnapshot` at once, so it can be read here.
struct RealFirst<Base: TimelineProvider>: TimelineProvider {
  let base: Base
  private final class Answer { var entry: Base.Entry? }
  static func entry(_ base: Base, in context: Base.Context) -> Base.Entry {
    guard SnapshotStore.hasSynced else { return base.placeholder(in: context) }
    let answer = Answer()
    base.getSnapshot(in: context) { answer.entry = $0 }
    return answer.entry ?? base.placeholder(in: context)
  }
  func placeholder(in context: Context) -> Base.Entry { Self.entry(base, in: context) }
  func getSnapshot(in context: Context, completion: @escaping (Base.Entry) -> Void) { base.getSnapshot(in: context, completion: completion) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Base.Entry>) -> Void) { base.getTimeline(in: context, completion: completion) }
}

@available(iOS 17.0, *)
struct ScopedProvider<Base: TimelineProvider, Intent: ScopedIntent>: AppIntentTimelineProvider {
  let base: Base
  func placeholder(in context: Context) -> Base.Entry { RealFirst<Base>.entry(base, in: context) }
  func snapshot(for configuration: Intent, in context: Context) async -> Base.Entry {
    await withCheckedContinuation { c in
      SnapshotStore.$scope.withValue(configuration.widgetScope) { base.getSnapshot(in: context) { c.resume(returning: $0) } }
    }
  }
  func timeline(for configuration: Intent, in context: Context) async -> Timeline<Base.Entry> {
    await withCheckedContinuation { c in
      SnapshotStore.$scope.withValue(configuration.widgetScope) { base.getTimeline(in: context) { c.resume(returning: $0) } }
    }
  }
}

private let autoChoice = "auto"

/// The raw snapshot, not narrowed, for listing what can be chosen
private func choiceSnapshot() -> StayOddsWidgetSnapshot { SnapshotStore.$scope.withValue(WidgetScope()) { SnapshotStore.load() } }

private func tripLine(_ t: WidgetTripSnapshot) -> String {
  [t.startLabel, t.stopCount > 0 ? "\(t.stopCount) hotel\(t.stopCount == 1 ? "" : "s")" : nil].compactMap { $0 }.joined(separator: " · ")
}

// A trip

@available(iOS 17.0, *)
struct TripChoiceEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Trip"
  static var defaultQuery = TripChoiceQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
  static let automatic = TripChoiceEntity(id: autoChoice, name: "Next trip", detail: "Changes by itself as your trips come up")
}

@available(iOS 17.0, *)
struct TripChoiceQuery: EntityQuery {
  func all() -> [TripChoiceEntity] {
    [.automatic] + choiceSnapshot().allTrips.map { TripChoiceEntity(id: $0.id, name: $0.name, detail: tripLine($0)) }
  }
  func entities(for identifiers: [String]) async throws -> [TripChoiceEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [TripChoiceEntity] { all() }
  func defaultResult() async -> TripChoiceEntity? { .automatic }
}

@available(iOS 17.0, *)
struct TripChoiceIntent: ScopedIntent {
  static var title: LocalizedStringResource = "Choose Trip"
  static var description = IntentDescription("Show your next trip, or always the same trip.")
  @Parameter(title: "Trip")
  var trip: TripChoiceEntity?
  var widgetScope: WidgetScope { WidgetScope(tripId: trip.flatMap { $0.id == autoChoice ? nil : $0.id }) }
}

// Which hotels: the whole shortlist or one trip's (Top pick, Shortlist)

@available(iOS 17.0, *)
struct HotelsFromEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotels"
  static var defaultQuery = HotelsFromQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
  static let automatic = HotelsFromEntity(id: autoChoice, name: "Your whole shortlist", detail: "Every hotel you've saved")
}

@available(iOS 17.0, *)
struct HotelsFromQuery: EntityQuery {
  func all() -> [HotelsFromEntity] {
    [.automatic] + choiceSnapshot().allTrips.map { HotelsFromEntity(id: $0.id, name: $0.name, detail: "Only this trip's hotels") }
  }
  func entities(for identifiers: [String]) async throws -> [HotelsFromEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [HotelsFromEntity] { all() }
  func defaultResult() async -> HotelsFromEntity? { .automatic }
}

@available(iOS 17.0, *)
struct HotelsFromIntent: ScopedIntent {
  static var title: LocalizedStringResource = "Choose Hotels"
  static var description = IntentDescription("Your whole shortlist, or only one trip's hotels.")
  @Parameter(title: "Hotels")
  var from: HotelsFromEntity?
  var widgetScope: WidgetScope {
    guard let id = from?.id, id != autoChoice else { return WidgetScope() }
    return WidgetScope(tripId: id, tripHotelsOnly: true)
  }
}

// A hotel of a trip (Drive to your hotel)

@available(iOS 17.0, *)
struct TripStopEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotel"
  static var defaultQuery = TripStopQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
  static let automatic = TripStopEntity(id: autoChoice, name: "Your next hotel", detail: "Changes by itself as your trip goes on")
}

@available(iOS 17.0, *)
struct TripStopQuery: EntityQuery {
  func all() -> [TripStopEntity] {
    var seen = Set<String>()
    var out: [TripStopEntity] = [.automatic]
    for t in choiceSnapshot().allTrips {
      for st in t.stops where seen.insert(st.id).inserted {
        out.append(TripStopEntity(id: st.id, name: st.name, detail: [st.location, t.name].filter { !$0.isEmpty }.joined(separator: " · ")))
      }
    }
    return out
  }
  func entities(for identifiers: [String]) async throws -> [TripStopEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [TripStopEntity] { all() }
  func defaultResult() async -> TripStopEntity? { .automatic }
}

@available(iOS 17.0, *)
struct DriveHotelIntent: ScopedIntent {
  static var title: LocalizedStringResource = "Choose Hotel"
  static var description = IntentDescription("Drive to your next hotel, or always the same one.")
  @Parameter(title: "Hotel")
  var hotel: TripStopEntity?
  var widgetScope: WidgetScope { WidgetScope(stopId: hotel.flatMap { $0.id == autoChoice ? nil : $0.id }) }
}

// Two hotels (Head-to-Head)

@available(iOS 17.0, *)
struct CompareHotelEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotel"
  static var defaultQuery = CompareHotelQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
  static let automatic = CompareHotelEntity(id: autoChoice, name: "Your last comparison", detail: "Follows Compare in the app")
}

@available(iOS 17.0, *)
struct CompareHotelQuery: EntityQuery {
  func all() -> [CompareHotelEntity] {
    var seen = Set<String>()
    var out: [CompareHotelEntity] = [.automatic]
    for h in choiceSnapshot().shortlist where seen.insert(h.id).inserted {
      out.append(CompareHotelEntity(id: h.id, name: h.name, detail: [h.stayOdds.map { "StayOdds \($0)" }, h.location].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")))
    }
    return out
  }
  func entities(for identifiers: [String]) async throws -> [CompareHotelEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [CompareHotelEntity] { all() }
  func defaultResult() async -> CompareHotelEntity? { .automatic }
}

@available(iOS 17.0, *)
// Never the name of an intent in targets/app (the app has its own for Siri): iOS then looks this widget's settings up
// in the app, finds the wrong one, and the widget stays a grey placeholder (found 24 Dec 2026)
struct CompareWidgetIntent: ScopedIntent {
  static var title: LocalizedStringResource = "Choose Hotels to Compare"
  static var description = IntentDescription("Your last comparison, or two hotels from your shortlist.")
  @Parameter(title: "First hotel")
  var first: CompareHotelEntity?
  @Parameter(title: "Second hotel")
  var second: CompareHotelEntity?
  var widgetScope: WidgetScope {
    guard let a = first?.id, let b = second?.id, a != autoChoice, b != autoChoice else { return WidgetScope() }
    return WidgetScope(compareA: a, compareB: b)
  }
}

// A watched stay (Price watch)

@available(iOS 17.0, *)
struct WatchedStayEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Watched price"
  static var defaultQuery = WatchedStayQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
  static let automatic = WatchedStayEntity(id: autoChoice, name: "Biggest news first", detail: "A new low, then your next booked stay")
}

@available(iOS 17.0, *)
struct WatchedStayQuery: EntityQuery {
  func all() -> [WatchedStayEntity] {
    [.automatic] + (choiceSnapshot().priceWatches ?? []).map {
      WatchedStayEntity(id: $0.watchKey, name: $0.hotelName, detail: [Extras.range($0.checkIn, $0.checkOut), $0.booked == true ? "Booked" : nil].compactMap { $0 }.joined(separator: " · "))
    }
  }
  func entities(for identifiers: [String]) async throws -> [WatchedStayEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [WatchedStayEntity] { all() }
  func defaultResult() async -> WatchedStayEntity? { .automatic }
}

@available(iOS 17.0, *)
struct WatchedStayIntent: ScopedIntent {
  static var title: LocalizedStringResource = "Choose Watched Price"
  static var description = IntentDescription("The biggest price news, or always the same hotel and dates.")
  @Parameter(title: "Stay")
  var stay: WatchedStayEntity?
  var widgetScope: WidgetScope { WidgetScope(watchKey: stay.flatMap { $0.id == autoChoice ? nil : $0.id }) }
}

// MARK: - WidgetBundle Entry Point
@main
struct StayOddsWidgetBundle: WidgetBundle {
  var body: some Widget {
    TripCountdownWidget()
    if #available(iOS 17.0, *) {
      PinnedHotelWidget()
    }
    ShortlistWatchlistWidget()
    LatestFilmedWidget()
    HeadToHeadWidget()
    CompareMapWidget()
    // N172: on iOS 26 the flight widgets also reload from Supabase's WidgetKit pushes (one widget of each kind:
    // the choice is made inside NextLegWidgetAuto / FlightBoardWidgetAuto)
    NextLegWidgetAuto()
    FlightBoardWidgetAuto()
    TripWeatherWidget()
    PassportWidget()
    WindowSeatWidget()
    PriceWatchWidget()
    PackingWidget()
    TopPickWidget()
    NearMeWidget()
    DriveHotelWidget()
    MyWidget()
    #if canImport(ActivityKit)
    // N96: iOS 18 gets the version with the Apple Watch (small) layout; one of the two, never both
    // N96: the Live Activity with the Apple Watch (small) layout, iOS 18 and later. The widget list can't take if/else
    // and registering the plain one as well would give iOS 18 two cards for the same activity, so iOS 17 (iPhone XS /
    // XR only) has no Live Activity; the bridge doesn't start one there.
    if #available(iOS 18.0, *) {
      StayOddsTripLiveActivityWithWatch()
    }
    #endif
    if #available(iOS 18.0, *) {
      StayOddsTripControl()
      StayOddsCompareControl()
    }
  }
}

// MARK: - N152 My Widget: widgets the user makes in the app (lib/widgetMaker.ts)
// The phone's AI (or the user's taps) picks the blocks; the app fills every value from StayOdds data and sends the
// finished card in snapshot.customWidgets. Widgets can't run code they're sent, so this one only draws: a photo or
// colour backdrop, the hotel's logo, a big hero value (often a live countdown) and up to four tiles or rows.

private enum CustomLook {
  static func accent(_ name: String?) -> Color {
    switch name {
    case "navy": return Color(red: 0.42, green: 0.60, blue: 0.98)
    case "gold": return Brand.amber
    case "sea": return Color(red: 0.30, green: 0.85, blue: 0.85)
    case "forest": return Color(red: 0.45, green: 0.85, blue: 0.50)
    case "plum": return Color(red: 0.86, green: 0.55, blue: 0.98)
    default: return Brand.apricot
    }
  }
  /// 1.4.6 the "colour" look: a bright shade of the accent, washed into its deep shade
  static func bright(_ name: String?) -> Color {
    switch name {
    case "navy": return Color(red: 0.18, green: 0.37, blue: 0.82)
    case "gold": return Color(red: 0.85, green: 0.58, blue: 0.10)
    case "sea": return Color(red: 0.07, green: 0.64, blue: 0.66)
    case "forest": return Color(red: 0.18, green: 0.62, blue: 0.29)
    case "plum": return Color(red: 0.61, green: 0.25, blue: 0.79)
    default: return Brand.coral
    }
  }
  /// the backdrop colour for the "dark" look, a deep shade of the accent
  static func deep(_ name: String?) -> Color {
    switch name {
    case "navy": return Color(red: 0.05, green: 0.10, blue: 0.24)
    case "gold": return Color(red: 0.22, green: 0.16, blue: 0.05)
    case "sea": return Color(red: 0.02, green: 0.18, blue: 0.22)
    case "forest": return Color(red: 0.05, green: 0.18, blue: 0.10)
    case "plum": return Color(red: 0.18, green: 0.07, blue: 0.24)
    default: return Brand.espresso
    }
  }
}

struct MyWidgetEntry: TimelineEntry {
  var date: Date
  let widget: WidgetCustom?
  let relevance: TimelineEntryRelevance?
  /// nothing made yet: invite the user to make one
  var noneMade = false
  /// 1.6.6 the map look's satellite picture
  var map: WidgetMapPicture? = nil
  /// N367: the flight by then, so its tile never stands at "Lands in" once that time has gone
  var leg: WidgetFlightSnapshot? = nil
  /// every saved flight, to know when the tile's own one is over
  var legs: [WidgetFlightSnapshot] = []
}

@available(iOS 17.0, *)
struct MyWidgetEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Your widget"
  static var defaultQuery = MyWidgetQuery()
  var id: String
  var name: String
  var detail: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(detail)") }
}

@available(iOS 17.0, *)
struct MyWidgetQuery: EntityQuery {
  /// the same first choice as on Android (Oliver, 28 Dec 2026: a widget made and saved later had to be picked by hand)
  static let newest = MyWidgetEntity(id: autoChoice, name: "Your newest widget", detail: "The last one you saved in StayOdds")
  func all() -> [MyWidgetEntity] {
    [Self.newest] + (SnapshotStore.load().customWidgets ?? []).map { MyWidgetEntity(id: $0.id, name: $0.name, detail: $0.subtitle ?? $0.title) }
  }
  func entities(for identifiers: [String]) async throws -> [MyWidgetEntity] { all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [MyWidgetEntity] { all() }
  /// a newly added My Widget follows the newest one you saved
  func defaultResult() async -> MyWidgetEntity? { Self.newest }
}

@available(iOS 17.0, *)
struct MyWidgetIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Choose Widget"
  static var description = IntentDescription("Show the newest widget you made, or always the same one.")
  @Parameter(title: "Widget")
  var widget: MyWidgetEntity?
}

@available(iOS 17.0, *)
struct MyWidgetProvider: AppIntentTimelineProvider {
  private func entry(_ c: MyWidgetIntent, _ context: Context, preview: Bool) async -> MyWidgetEntry {
    let all = SnapshotStore.loadIfSynced()?.customWidgets ?? []
    let w = all.first(where: { $0.id == c.widget?.id }) ?? all.first
    if w == nil && preview { return MyWidgetEntry(date: Date(), widget: .sample, relevance: nil) }
    let rel = w?.relevance.map { TimelineEntryRelevance(score: Float($0)) }
    var map: WidgetMapPicture?
    if w?.look == "map", let pins = w?.pins, !pins.isEmpty, !Extras.isAccessory(context.family) {
      map = await WidgetMapMaker.picture(pins, size: MapPanel.mapSize(context.family, context.displaySize), small: context.family == .systemSmall)
    }
    return MyWidgetEntry(date: Date(), widget: w, relevance: rel, noneMade: w == nil, map: map, leg: SnapshotStore.loadIfSynced()?.nextLeg(at: Date(), flightsOnly: true), legs: (SnapshotStore.loadIfSynced().flatMap { $0.legs ?? $0.flights } ?? []).filter(\.isFlight))
  }
  func placeholder(in context: Context) -> MyWidgetEntry { MyWidgetEntry(date: Date(), widget: SnapshotStore.loadIfSynced()?.customWidgets?.first ?? .sample, relevance: nil) }
  func snapshot(for configuration: MyWidgetIntent, in context: Context) async -> MyWidgetEntry { await entry(configuration, context, preview: context.isPreview) }
  func timeline(for configuration: MyWidgetIntent, in context: Context) async -> Timeline<MyWidgetEntry> {
    // countdowns tick by themselves (Text(date, style:)); the app refreshes the values when they change
    let e = await entry(configuration, context, preview: false)
    let waiting = e.map == nil && e.widget?.look == "map" // offline: the photo look until the map can be drawn
    let next = Date().addingTimeInterval(waiting ? 900 : 3 * 3600)
    // N249: "19 days" becomes "18 days" at midnight, not whenever the widget is next refreshed
    let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))
    // N367: and ready for the moment a countdown ends and each stage of the flight, as the time went past zero and counted up
    let snap = SnapshotStore.loadIfSynced(), now = Date()
    let ends = ([e.widget?.hero].compactMap { $0 } + (e.widget?.tiles ?? [])).compactMap { $0.countdownMs.map { Date(timeIntervalSince1970: $0 / 1000) } }
    let dates = Set([midnight].filter { $0 < next } + (ends + (snap?.flightTurns(after: now) ?? [])).filter { $0 > now && $0.timeIntervalSince(now) < 24 * 3600 }).sorted()
    return Timeline(entries: [e] + dates.map { at in var x = e; x.date = at; x.leg = snap?.nextLeg(at: at, flightsOnly: true); return x }, policy: .after(next))
  }
}

private struct CustomNowKey: EnvironmentKey { static let defaultValue: Date? = nil }
private extension EnvironmentValues { var customNow: Date? { get { self[CustomNowKey.self] } set { self[CustomNowKey.self] = newValue } } }

/// N249 (Oliver 27 Dec: "the information can have 3 dots after it because it doesn't fit"): the small line under a block,
/// said shorter in whole phrases and never cut in the middle ("£1,364 less than you paid", "£1,364 less").
private struct DetailFit: View {
  let text: String, size: CGFloat
  var lines: Int = 1
  init(_ text: String, _ size: CGFloat, lines: Int = 1) { self.text = text; self.size = size; self.lines = lines }
  static func phrases(_ text: String) -> [String] {
    var out = [text]
    func add(_ t: String) { let c = t.trimmingCharacters(in: .whitespaces); if c.count > 1, !out.contains(c) { out.append(c) } }
    for (long, short) in [(" less than you paid", " less"), ("Usual for the time of year", "Usual for now"), (" chance of rain", " rain")] where text.contains(long) {
      add(text.replacingOccurrences(of: long, with: short))
    }
    for sep in [" · ", ", "] {
      var parts = text.components(separatedBy: sep)
      while parts.count > 1 { parts.removeLast(); let t = parts.joined(separator: sep); add(t); if let b = FitWords.briefer(t) { add(b) } }
    }
    // "Heathrow by 18:35" says it as "By 18:35"
    if let first = text.components(separatedBy: " · ").first, let by = first.range(of: " by ") { add("By " + first[by.upperBound...]) }
    return out
  }
  /// over two lines at a dot or comma when there is one: "LHR → SIN" over "Fri 15 Jan · 21:35", never "Fri" over "15 Jan"
  static func twoLines(_ t: String) -> String? {
    for (sep, end) in [(" · ", ""), (", ", ",")] {
      if let at = t.range(of: sep) { return t[..<at.lowerBound] + end + "\n" + t[at.upperBound...] }
    }
    return FitWords.broken(t, 2).flatMap { $0.contains("\n") ? $0 : nil }
  }
  var body: some View {
    let all = Self.phrases(text)
    ViewThatFits(in: .horizontal) {
      ForEach(Array(all.enumerated()), id: \.offset) { _, t in
        Text(t).font(.system(size: size, weight: .semibold)).fixedSize()
        Text(t).font(.system(size: max(9.5, size * 0.88), weight: .semibold)).fixedSize()
        if lines > 1, let two = Self.twoLines(t) { Text(two).font(.system(size: max(9.5, size * 0.94), weight: .semibold)).fixedSize() }
      }
      Fit(all.last ?? text, size, .semibold, lines: lines)
    }
    .accessibilityElement(children: .ignore).accessibilityLabel(Text(text))
  }
}

private struct CustomHeroValue: View {
  @Environment(\.customNow) private var shownAt
  let tile: WidgetCustomTile
  let size: CGFloat
  var lines: Int = 1
  /// N370: the tiles that count to a take-off or a landing, and N376 to being at the airport for one (lib/widgetMaker.ts and `live` below name them)
  static func isFlight(_ tile: WidgetCustomTile) -> Bool { ["Next flight", "Flight leaves", "Lands in", "Due to land", "Be at the airport", "Leave for the airport"].contains(tile.label) }
  /// the value as words for today, however long ago the app was opened ("19 days")
  static func words(_ tile: WidgetCustomTile, _ now: Date) -> String {
    guard let ms = tile.countdownMs else { return tile.value }
    let d = Date(timeIntervalSince1970: ms / 1000)
    guard d.timeIntervalSince(now) > 36 * 3600 else { return tile.value }
    let cal = Calendar.current
    return farWords(max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day ?? 1), from: now)
  }
  var body: some View {
    let now = shownAt ?? Date()
    let left = tile.countdownMs.map { Date(timeIntervalSince1970: $0 / 1000).timeIntervalSince(now) } ?? 0
    let value = Self.words(tile, now)
    if let ms = tile.countdownMs, left > 0, left <= 36 * 3600 {
      if Self.isFlight(tile) { FlightWords(to: Date(timeIntervalSince1970: ms / 1000), now: now, size: size * 0.8) }
      else { LiveCountdown(to: Date(timeIntervalSince1970: ms / 1000), size: size * 0.8) }
    } else if tile.countdownMs == nil, lines > 1, value.count > 12, value.contains(" "), value.first?.isLetter == true || value.contains("°"), !value.hasPrefix("in ") {
      Fit(value, min(size * 0.8, max(14, size * 0.62)), .black, design: .rounded, lines: lines, least: 0.72)
    } else {
      Fit(value, size, .black, design: .rounded, least: 0.5).monospacedDigit()
    }
  }
}

/// N370: a flight's time left, big (My Widget, the flight board): in full words, one line as big as fits.
private struct FlightWords: View {
  let to: Date, now: Date, size: CGFloat
  var weight = Font.Weight.black
  var align = Alignment.leading
  @Environment(\.locale) private var locale
  private func words(_ k: CGFloat) -> FlightLeft { FlightLeft(goal: to, now: now, size: max(11, size * k), weight: weight, align: align) }
  /// N380: a box of the right size with the words laid over it, so only the size that fits is ever laid out. Eight live texts were
  /// each measured again and again for every step of a flight: 16 seconds for one widget, and iOS gave up and left it blank
  @ViewBuilder private func at(_ k: CGFloat) -> some View {
    if k > 0.2, #available(iOS 18.0, *) {
      let b = words(k).box(max(11, size * k), locale)
      Color.clear.frame(width: b.width, height: b.height).overlay(alignment: align) { words(k) }
    } else { words(k) }
  }
  var body: some View {
    ViewThatFits(in: .horizontal) { at(1); at(0.88); at(0.77); at(0.68); at(0.6); at(0.53); at(0.47)
      // too long for one line (German): room for two, or the end was cut off
      at(0.1).frame(minHeight: 28) }
  }
}

/// "19 hrs, 23 min" ticking by itself. A live text never reports its real width, so the longest it can be is measured
/// instead: on one line as big as fits, else over two lines, and never with three dots.
private struct LiveCountdown: View {
  let to: Date, size: CGFloat
  private func at(_ k: CGFloat, _ two: Bool) -> some View {
    let font = Font.system(size: size * k, weight: .black, design: .rounded)
    return ZStack(alignment: .leading) {
      Text(two ? "59 min,\n59 sec" : "59 min, 59 sec").fixedSize()
      Text(two ? "23 hrs,\n59 min" : "23 hrs, 59 min").fixedSize()
    }
    .font(font).monospacedDigit().hidden()
    .overlay(alignment: .leading) {
      Text(to, style: .relative).font(font).monospacedDigit().lineLimit(two ? 2 : 1).minimumScaleFactor(0.5)
        .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
    }
  }
  var body: some View {
    ViewThatFits(in: .horizontal) {
      at(1, false); at(0.88, false)
      if size <= 16 { at(1, true) } else { at(0.76, false); at(0.66, false); at(0.6, true) }
      at(min(1, 12 / size), true)
      at(min(1, 10 / size), true)
    }
  }
}

private struct CustomTileView: View {
  let tile: WidgetCustomTile
  let accent: Color
  let light: Bool
  var valueSize: CGFloat = 17
  /// a hotel's name as the value goes over two lines ("Mandarin Oriental" over "Pudong")
  var valueLines: Int = 1
  /// the label and the small line under the value
  var words: CGFloat = 11
  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 4) {
        if let k = tile.airlineLogoKey, let img = SharedArtwork.logo(k) {
          BareMark(image: img, height: words, onPhoto: !light, maxWidthFactor: 3)
        } else if let s = tile.symbol {
          Image(systemName: s).font(.system(size: words, weight: .bold)).foregroundStyle(accent)
        }
        Fit(tile.label.uppercased(), words, .heavy).kerning(0.4)
          .foregroundStyle(light ? Color.black.opacity(0.55) : .white.opacity(0.75))
      }
      CustomHeroValue(tile: tile, size: valueSize, lines: valueLines)
        .foregroundStyle(light ? Color.black : .white)
      if let d = tile.detail, !d.isEmpty {
        DetailFit(d, words, lines: valueLines).foregroundStyle(light ? Color.black.opacity(0.6) : .white.opacity(0.8))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct CustomRowView: View {
  let row: WidgetCustomRow
  let accent: Color
  let light: Bool
  var body: some View {
    HStack(spacing: 8) {
      ZStack {
        RoundedRectangle(cornerRadius: 7, style: .continuous).fill(Color.white.opacity(0.15))
        if let img = SharedArtwork.picture(imageKey: row.imageKey, regionKey: row.regionKey, filling: CGSize(width: 120, height: 120)) {
          Color.clear.overlay(Image(uiImage: img).resizable().keepColoursWhenTinted().aspectRatio(contentMode: .fill)).clipped().accessibilityHidden(true)
        }
      }
      .frame(width: 34, height: 34)
      .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
      VStack(alignment: .leading, spacing: 1) {
        if SharedArtwork.logo(row.logoKey) != nil {
          BrandLogoChip(logoKey: row.logoKey, height: 12, onPhoto: !light, maxWidthFactor: 5)
        }
        Fit(row.title, 13, .heavy).foregroundStyle(light ? Color.black : .white)
        if let d = row.detail, !d.isEmpty {
          Fit(d, 11, .semibold).foregroundStyle(light ? Color.black.opacity(0.6) : .white.opacity(0.78))
        }
      }
      Spacer(minLength: 4)
      Fit(row.value, 15, .black, design: .rounded).foregroundStyle(accent).monospacedDigit()
    }
  }
}

/// 1.4.7 (Oliver 17 Dec: "I prefer the smaller sizes", with a choice of small or large): a hotel as a row with a square
/// photo, its logo and score on one line and the name under it, so the countdown and weather still fit beside it.
private struct CustomPhotoRow: View {
  let row: WidgetCustomRow
  let accent: Color
  let light: Bool
  var thumb: CGFloat = 44
  var nameSize: CGFloat = 13
  var showDetail: Bool = true
  /// the score big on the right (wide widgets) instead of beside the logo
  var scoreRight: Bool = false
  var nameLines: Int? = nil
  var logoFactor: CGFloat = 5
  /// the place under the name on the large sizes too
  var place: Bool = false
  private var score: some View {
    Text(row.value).font(.system(size: nameSize, weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(accent).fixedSize()
  }

  var body: some View {
    HStack(spacing: thumb >= 70 ? 12 : 8) {
      ZStack {
        RoundedRectangle(cornerRadius: thumb * 0.18, style: .continuous).fill(Color.white.opacity(0.15))
        if let img = SharedArtwork.picture(imageKey: row.imageKey, regionKey: row.regionKey, filling: CGSize(width: thumb * 3.5, height: thumb * 3.5)) {
          Color.clear.overlay(Image(uiImage: img).resizable().keepColoursWhenTinted().aspectRatio(contentMode: .fill)).clipped().accessibilityHidden(true)
        }
      }
      .frame(width: thumb, height: thumb)
      .clipShape(RoundedRectangle(cornerRadius: thumb * 0.18, style: .continuous))
      .inkShadow(.black.opacity(0.3), radius: 2, y: 1)
      VStack(alignment: .leading, spacing: 2) {
        // N221: the score always shows; a wide logo that leaves no room for it goes
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 5) {
            if SharedArtwork.logo(row.logoKey) != nil {
              BrandLogoChip(logoKey: row.logoKey, height: thumb >= 70 ? 13 : 11, onPhoto: !light, maxWidthFactor: logoFactor)
            }
            if !scoreRight && !row.value.isEmpty { score }
          }
          HStack(spacing: 5) { if !scoreRight && !row.value.isEmpty { score } }
        }
        // long names wrap onto a second line rather than shrinking ("The Westin Bora Bora Resort & Spa")
        Fit(row.title, nameSize, .heavy, lines: nameLines ?? (thumb >= 46 ? 2 : 1), least: 0.8).foregroundStyle(light ? Color.black : .white)
        if place || (showDetail && thumb >= 70), let d = row.detail, !d.isEmpty {
          Fit(d, thumb >= 70 ? 12 : 11, .semibold).foregroundStyle(light ? Color.black.opacity(0.6) : .white.opacity(0.78))
        }
      }
      Spacer(minLength: 2)
      if scoreRight && !row.value.isEmpty {
        Fit(row.value, thumb >= 70 || place ? 20 : 16, .black, design: .rounded).foregroundStyle(accent).monospacedDigit()
      }
    }
  }
}

/// 1.4.6 (Oliver 16 Dec: "it'd be nice if you could make the hotels bigger"): a hotel as a big photo card, its
/// name and logo on the picture and the score in the corner.
private struct CustomHotelCard: View {
  let row: WidgetCustomRow
  let accent: Color
  var nameSize: CGFloat = 13
  var lines: Int = 2
  var body: some View {
    ZStack(alignment: .bottomLeading) {
      Color.white.opacity(0.12)
      if let img = SharedArtwork.picture(imageKey: row.imageKey, regionKey: row.regionKey) {
        Color.clear.overlay(Image(uiImage: img).resizable().keepColoursWhenTinted().aspectRatio(contentMode: .fill)).clipped().accessibilityHidden(true)
      }
      LinearGradient(colors: [.clear, .black.opacity(0.85)], startPoint: UnitPoint(x: 0.5, y: 0.35), endPoint: .bottom)
      VStack(alignment: .leading, spacing: 2) {
        if SharedArtwork.logo(row.logoKey) != nil {
          BrandLogoChip(logoKey: row.logoKey, height: 11, onPhoto: true, maxWidthFactor: 5)
        }
        Fit(row.title, nameSize, .black, lines: lines, least: 0.75).foregroundStyle(.white).inkShadow(.black.opacity(0.5), radius: 2, y: 1)
      }
      .padding(8)
    }
    .overlay(alignment: .topTrailing) {
      if !row.value.isEmpty {
        Text(row.value).font(.system(size: 12, weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(accent)
          .padding(.horizontal, 7).padding(.vertical, 2)
          .darkPlate(Capsule(), 0.55)
          .padding(6)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
  }
}

struct MyWidgetView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) private var renderingMode
  let entry: MyWidgetEntry

  private var w: WidgetCustom { entry.widget ?? .sample }
  // dark words only on its own cream ground, which StandBy and tinted Home Screens replace with a dark one
  private var light: Bool { w.look == "light" && renderingMode == .fullColor }
  private var photo: Bool { (w.look ?? "photo") == "photo" || (w.look == "map" && entry.map == nil) }
  private var accent: Color { light ? Brand.coral : CustomLook.accent(w.accent) }
  private var ink: Color { light ? .black : .white }
  private var heroTile: WidgetCustomTile? { (w.hero ?? w.tiles.first).map(live) }
  private var otherTiles: [WidgetCustomTile] { (w.hero == nil ? Array(w.tiles.dropFirst()) : w.tiles).map(live) }
  /// The flight's tile as it is at this moment (lib/widgetMaker.ts flightTile wrote it when the app was last open)
  private func live(_ t: WidgetCustomTile) -> WidgetCustomTile {
    guard ["Next flight", "Lands in", "In the air"].contains(t.label) else { return t }
    guard let leg = entry.leg, "\(t.value) \(t.detail ?? "")".contains(leg.flightCode) else {
      // its flight is over, and it stood at "Lands in" for good: on to the next one, or how that one ended
      guard let own = entry.legs.first(where: { "\(t.value) \(t.detail ?? "")".contains($0.flightCode) }), own.departureDate.map({ $0 <= entry.date }) ?? false else { return t }
      if let leg = entry.leg, let d = leg.departureDate, d > entry.date {
        return WidgetCustomTile(label: "Next flight", value: leg.departTime ?? leg.flightCode, symbol: "airplane", detail: "\(leg.flightCode) · \(leg.route)", countdownMs: t.countdownMs == nil ? nil : d.timeIntervalSince1970 * 1000, airlineLogoKey: leg.airlineLogoKey)
      }
      let off = own.cancelled == true
      return WidgetCustomTile(label: off ? "Cancelled" : "Landed", value: own.flightCode, symbol: off ? "xmark" : "airplane.arrival", detail: own.route, countdownMs: nil, airlineLogoKey: t.airlineLogoKey)
    }
    let now = entry.date, code = leg.flightCode, line = "\(code) · \(leg.route)"
    func tile(_ label: String, _ value: String, _ symbol: String = "airplane", ends: Date? = nil) -> WidgetCustomTile {
      WidgetCustomTile(label: label, value: value, symbol: symbol, detail: value == code ? leg.route : line, countdownMs: ends.map { $0.timeIntervalSince1970 * 1000 }, airlineLogoKey: t.airlineLogoKey)
    }
    switch leg.stage(now) {
    case .over: return t
    case .before, .boarding:
      // late by a push while the app was closed: the tile still counted to the old take-off
      guard let d = leg.departureDate, let at = leg.departTime, at.range(of: "^\\d{2}:\\d{2}$", options: .regularExpression) != nil else { return t }
      func moved(_ text: String) -> String { text.replacingOccurrences(of: "\\b\\d{2}:\\d{2}\\b", with: at, options: .regularExpression) }
      return WidgetCustomTile(label: t.label, value: moved(t.value), symbol: t.symbol, detail: t.detail.map(moved), countdownMs: t.countdownMs == nil ? nil : d.timeIntervalSince1970 * 1000, airlineLogoKey: t.airlineLogoKey)
    case .waiting: return tile("Not left yet", code, "airplane.departure")
    case .air: return leg.arrivalDate.map { tile("Lands in", leg.landsAt ?? code, ends: t.countdownMs == nil ? nil : $0) } ?? tile("In the air", code)
    case .due: return leg.arrivalDate.map { tile("Due to land", leg.landsAt ?? code, ends: t.countdownMs == nil ? nil : $0) } ?? tile("Flight", code)
    case .landingNow: return tile("Landing now", code)
    case .landed: return tile("Landed", leg.assumed(at: now) ? code : leg.landsAt ?? code, "airplane.arrival")
    case .cancelled: return tile("Cancelled", code, "xmark")
    case .diverted: return tile("Diverted", leg.goesTo)
    }
  }
  private var rows: [WidgetCustomRow] { w.rows ?? [] }
  /// the hotels as big photo cards (1.4.6); "list" is the small photos (1.4.7)
  private var cards: Bool { w.rowStyle == "cards" && !rows.isEmpty }
  private var colour: Bool { w.look == "colour" }

  var body: some View {
    Group {
      if entry.noneMade {
        ExtrasEmpty(family: family, symbol: "wand.and.stars", title: "Make your own widget",
                    line: "Open StayOdds, tap Make a widget and say what you want to see.", short: "Make a widget in StayOdds", inline: "Make a widget")
      } else if let map = entry.map, let pins = w.pins {
        GeometryReader { g in
          VStack(spacing: 0) {
            WidgetMapView(map: map, pins: pins, small: family == .systemSmall)
              .frame(height: g.size.height - MapPanel.height(family, total: g.size.height))
            mapPanel.frame(height: MapPanel.height(family, total: g.size.height))
          }
        }
      } else {
        switch family {
        case .accessoryRectangular: lockRect
        case .accessoryInline: inline
        case .systemMedium: medium
        case .systemLarge: large
        case .systemExtraLarge: extraLarge
        default: small
        }
      }
    }
    .environment(\.customNow, entry.date)
    .containerBackground(for: .widget) {
      if Extras.isAccessory(family) {
        AccessoryWidgetBackground()
      } else if entry.noneMade {
        PhotoBackdrop(imageKey: nil, regionKey: "maldives", topOpacity: 0.5, bottomOpacity: 0.92)
      } else if photo {
        PhotoBackdrop(imageKey: w.imageKey, regionKey: w.regionKey, topOpacity: 0.42, bottomOpacity: 0.9, middleOpacity: family == .systemLarge ? 0.36 : 0.12)
      } else if entry.map != nil {
        PlainGround(CustomLook.deep(w.accent))
      } else if renderingMode == .vibrant {
        Color.clear
      } else if light {
        PlainGround(LinearGradient(colors: [Brand.sand, Color.white], startPoint: .top, endPoint: .bottom))
      } else if colour {
        PlainGround(LinearGradient(colors: [CustomLook.bright(w.accent), CustomLook.deep(w.accent)], startPoint: .topLeading, endPoint: .bottomTrailing))
      } else {
        PlainGround(LinearGradient(colors: [CustomLook.deep(w.accent), Color.black], startPoint: .topLeading, endPoint: .bottomTrailing))
      }
    }
    .widgetURL(URL(string: entry.noneMade ? "stayodds://widget-maker" : (w.deepLink ?? "stayodds://")))
  }

  /// 1.6.6 the map look: the name and the blocks under the map
  @ViewBuilder private var mapPanel: some View {
    let all = [heroTile].compactMap { $0 } + otherTiles
    switch family {
    case .systemSmall:
      VStack(alignment: .leading, spacing: 1) {
        Fit(w.title, 13, .black, lines: 2, least: 0.75).foregroundStyle(.white)
        if let h = all.first {
          HStack(spacing: 4) {
            Fit(h.label, 11, .bold).foregroundStyle(.white.opacity(0.75))
            CustomHeroValue(tile: h, size: 13).foregroundStyle(accent)
          }
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(.horizontal, 13)
    case .systemMedium:
      HStack(spacing: 10) {
        if all.count < 3 {
          Fit(w.title, 14, .black, lines: 2, least: 0.75).foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        ForEach(Array(all.prefix(3).enumerated()), id: \.offset) { _, t in
          CustomTileView(tile: WidgetCustomTile(label: t.label, value: t.value, symbol: t.symbol, detail: nil, countdownMs: t.countdownMs, airlineLogoKey: t.airlineLogoKey), accent: accent, light: false, valueSize: 15, valueLines: 2)
        }
      }
      .frame(maxHeight: .infinity).padding(.horizontal, 14)
    default:
      VStack(alignment: .leading, spacing: 6) {
        let big = family == .systemExtraLarge
        Fit(w.title, big ? 22 : 18, .black, least: 0.75).foregroundStyle(.white)
        // a hotel with a logo on the map has its name here
        let named = all.isEmpty ? (w.pins ?? []).filter { SharedArtwork.logo($0.logoKey) != nil } : []
        if !named.isEmpty {
          HStack(alignment: .top, spacing: 12) {
            ForEach(Array(named.prefix(big ? 4 : 3).enumerated()), id: \.offset) { _, p in
              Fit(p.name, big ? 16 : 13, .bold, lines: 2, least: 0.8).foregroundStyle(.white.opacity(0.88)).frame(maxWidth: .infinity, alignment: .leading)
            }
          }
        }
        HStack(alignment: .top, spacing: 10) {
          ForEach(Array(all.prefix(family == .systemExtraLarge ? 4 : 3).enumerated()), id: \.offset) { _, t in
            CustomTileView(tile: t, accent: accent, light: false, valueSize: big ? 20 : 16, valueLines: 2, words: big ? 13 : 11)
          }
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(.horizontal, 16)
    }
  }

  @ViewBuilder private var header: some View { header(lines: 2) }
  @ViewBuilder private func header(lines: Int, logo: Bool = true, size: CGFloat = 15) -> some View {
    HStack(alignment: .top, spacing: 6) {
      VStack(alignment: .leading, spacing: 3) {
        if logo, SharedArtwork.logo(w.logoKey) != nil {
          if photo { LogoPlate(logoKey: w.logoKey, height: size) } else { BrandLogoChip(logoKey: w.logoKey, height: size, onPhoto: !light) }
        }
        Fit(w.title, size, .black, lines: lines, least: 0.75).foregroundStyle(ink)
      }
      Spacer(minLength: 0)
    }
  }

  private func heroBlock(_ size: CGFloat, lines: Int = 1, words: CGFloat = 12) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let h = heroTile {
        HStack(spacing: 4) {
          if let s = h.symbol { Image(systemName: s).font(.system(size: words, weight: .bold)).foregroundStyle(accent) }
          Fit(h.label.uppercased(), words - 1, .heavy).kerning(0.4).foregroundStyle(ink.opacity(0.75))
        }
        CustomHeroValue(tile: h, size: size, lines: lines).foregroundStyle(ink)
        if let d = h.detail, !d.isEmpty {
          DetailFit(d, words, lines: lines).foregroundStyle(ink.opacity(0.8))
        }
      }
    }
  }

  /// the big block (and the next) on one line, above the hotel cards
  @ViewBuilder private var summaryLine: some View {
    if let h = heroTile {
      let v = CustomHeroValue.words(h, entry.date)
      HStack(spacing: 4) {
        if let s = h.symbol { Image(systemName: s).font(.system(size: 11, weight: .bold)).foregroundStyle(accent) }
        // both blocks, or the big one, or just its value ("in 198 days"): never "Trip starts in 19…"
        ViewThatFits(in: .horizontal) {
          if let o = otherTiles.first { Text("\(h.label) \(v)  ·  \(FitWords.briefer(o.label) ?? o.label) \(CustomHeroValue.words(o, entry.date))").fixedSize() }
          Text("\(h.label) \(v)").fixedSize()
          if let b = FitWords.briefer(h.label) { Text("\(b) \(v)").fixedSize() }
          Text(v).fixedSize()
          Fit(v, 12, .heavy, least: 0.8)
        }
        .font(.system(size: 12, weight: .heavy)).foregroundStyle(ink.opacity(0.92))
      }
    }
  }

  private func cardRow(_ list: ArraySlice<WidgetCustomRow>, nameSize: CGFloat) -> some View {
    HStack(spacing: 8) {
      ForEach(Array(list.enumerated()), id: \.offset) { _, r in CustomHotelCard(row: r, accent: accent, nameSize: nameSize) }
    }
    .frame(maxHeight: .infinity)
  }

  /// whole, or without the logo, or with a one-line name: nothing runs off the smallest iPhone
  private var small: some View {
    ViewThatFits(in: .vertical) { small(logo: true, lines: 2); small(logo: false, lines: 2); small(logo: false, lines: 1) }
  }

  private func small(logo: Bool, lines: Int) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      header(lines: rows.isEmpty ? lines : 1, logo: logo)
      if cards {
        VStack(spacing: 6) {
          ForEach(Array(rows.prefix(2).enumerated()), id: \.offset) { _, r in CustomHotelCard(row: r, accent: accent, nameSize: 12, lines: 1) }
        }
        .frame(maxHeight: .infinity)
      } else if !rows.isEmpty {
        // 1.4.7 small photos: the hotels with their pictures, the countdown and the next block along the bottom
        let n = heroTile == nil ? 3 : 2
        let long = rows.prefix(n).contains { ($0.title.split(separator: " ").first?.count ?? 0) > 10 }
        VStack(alignment: .leading, spacing: n == 3 ? 5 : 7) {
          ForEach(Array(rows.prefix(n).enumerated()), id: \.offset) { _, r in
            CustomPhotoRow(row: r, accent: accent, light: light, thumb: n == 3 || long ? 30 : 38, nameSize: 12, showDetail: false)
          }
        }
        .padding(.top, 2)
        Spacer(minLength: 0)
        summaryLine
      } else {
        Spacer(minLength: 0)
        smallBottom
      }
    }
    .padding(14)
    .modifier(CustomShadow(on: !light))
  }

  @ViewBuilder private var smallBottom: some View {
      heroBlock(30)
      if let t = otherTiles.first {
        HStack(spacing: 4) {
          if let s = t.symbol { Image(systemName: s).font(.system(size: 11, weight: .bold)).foregroundStyle(accent) }
          Fit(CustomHeroValue.words(t, entry.date), 12, .heavy, least: 0.75).foregroundStyle(ink.opacity(0.9))
        }
      }
  }

  private var medium: some View {
    if cards {
      return AnyView(VStack(alignment: .leading, spacing: 6) {
        HStack(alignment: .firstTextBaseline) {
          header
          summaryLine.frame(maxWidth: 170, alignment: .trailing)
        }
        cardRow(rows.prefix(3), nameSize: 13)
      }
      .padding(14)
      .modifier(CustomShadow(on: !light)))
    }
    if !rows.isEmpty {
      // 1.4.7 small photos: the big block on the left, the hotels with their pictures on the right
      let list = { (thumb: CGFloat, gap: CGFloat) in VStack(alignment: .leading, spacing: gap) {
        ForEach(Array(rows.prefix(2).enumerated()), id: \.offset) { _, r in
          CustomPhotoRow(row: r, accent: accent, light: light, thumb: thumb, nameSize: 13, scoreRight: heroTile == nil, nameLines: 2, logoFactor: 3.2)
        }
      } }
      if heroTile == nil {
        let whole = { (thumb: CGFloat, gap: CGFloat, logo: Bool) in VStack(alignment: .leading, spacing: gap) {
          header(lines: 1, logo: logo)
          Spacer(minLength: 0)
          list(thumb, gap)
          Spacer(minLength: 0)
        } }
        return AnyView(ViewThatFits(in: .vertical) { whole(48, 8, true); whole(42, 6, true); whole(42, 6, false); whole(38, 4, false) }
        .padding(14)
        .modifier(CustomShadow(on: !light)))
      }
      return AnyView(HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 3) {
          header
          Spacer(minLength: 0)
          heroBlock(30)
          if let t = otherTiles.first {
            HStack(spacing: 4) {
              if let sym = t.symbol { Image(systemName: sym).font(.system(size: 11, weight: .bold)).foregroundStyle(accent) }
              Fit(CustomHeroValue.words(t, entry.date), 12, .heavy, least: 0.75).foregroundStyle(ink.opacity(0.9))
            }
          }
        }
        .frame(width: 104, alignment: .leading)
        Rectangle().fill(ink.opacity(0.18)).frame(width: 1).padding(.vertical, 4)
        list(48, 10).frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      .padding(14)
      .modifier(CustomShadow(on: !light)))
    }
    return AnyView(mediumTiles)
  }

  /// with each block's small line when it fits, else without
  private var mediumTiles: some View {
    ViewThatFits(in: .vertical) { mediumTiles(detail: true, lines: 2); mediumTiles(detail: false, lines: 2); mediumTiles(detail: false, lines: 1) }
  }

  private func mediumTiles(detail: Bool, lines: Int) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .top) {
        header(lines: lines)
        if let sub = w.subtitle {
          Fit(sub, 11, .semibold, lines: 2).foregroundStyle(ink.opacity(0.8))
            .multilineTextAlignment(.trailing).frame(maxWidth: 130, alignment: .trailing)
        }
      }
      Spacer(minLength: 0)
      HStack(alignment: .bottom, spacing: 10) {
        heroBlock(32, lines: 2).frame(maxWidth: .infinity, alignment: .leading)
        ForEach(Array(otherTiles.prefix(2).enumerated()), id: \.offset) { _, t in
          CustomTileView(tile: detail ? t : WidgetCustomTile(label: t.label, value: t.value, symbol: t.symbol, detail: nil, countdownMs: t.countdownMs, airlineLogoKey: t.airlineLogoKey), accent: accent, light: light, valueSize: 17, valueLines: 2)
        }
      }
    }
    .padding(14)
    .modifier(CustomShadow(on: !light))
  }

  private var large: some View {
    if cards {
      return AnyView(VStack(alignment: .leading, spacing: 8) {
        header
        if let sub = w.subtitle {
          Fit(sub, 12, .semibold).foregroundStyle(ink.opacity(0.82))
        }
        summaryLine
        if rows.count > 2 {
          cardRow(rows.prefix(2), nameSize: 15)
          cardRow(rows.dropFirst(2).prefix(2), nameSize: 15)
        } else {
          cardRow(rows.prefix(2), nameSize: 18)
        }
      }
      .padding(16)
      .modifier(CustomShadow(on: !light)))
    }
    if !rows.isEmpty {
      // 1.4.7 small photos: every block as a tile across the top, then the hotels as rows with big square pictures
      let top = Array(([heroTile].compactMap { $0 } + otherTiles).prefix(3))
      let thumb: CGFloat = rows.count <= 2 ? 84 : 62
      return AnyView(ViewThatFits(in: .vertical) {
        // every hotel first, then bigger pictures of fewer
        if rows.count > 3 { largeRows(top, Array(rows.prefix(4)), 56); largeRows(top, Array(rows.prefix(4)), 50, tight: true); largeRows(top, Array(rows.prefix(4)), 40, tight: true) }
        largeRows(top, Array(rows.prefix(3)), thumb); largeRows(top, Array(rows.prefix(3)), 50); largeRows(top, Array(rows.prefix(2)), 50)
      })
    }
    return AnyView(largeTiles)
  }

  private func largeRows(_ top: [WidgetCustomTile], _ shown: [WidgetCustomRow], _ thumb: CGFloat, tight: Bool = false) -> some View {
      VStack(alignment: .leading, spacing: 8) {
        // tight: the logo beside the name and the blocks without their small line, so the fourth hotel fits
        if tight {
          HStack(spacing: 8) {
            Fit(w.title, 17, .black, least: 0.75).foregroundStyle(ink)
            Spacer(minLength: 4)
            if photo { LogoPlate(logoKey: w.logoKey, height: 15) } else { BrandLogoChip(logoKey: w.logoKey, height: 15, onPhoto: !light) }
          }
        } else {
          header
        }
        if !tight, let sub = w.subtitle {
          Fit(sub, 12, .semibold).foregroundStyle(ink.opacity(0.82))
        }
        if !top.isEmpty {
          HStack(spacing: 8) {
            ForEach(Array(top.enumerated()), id: \.offset) { _, t in
              CustomTileView(tile: tight ? WidgetCustomTile(label: t.label, value: t.value, symbol: t.symbol, detail: nil, countdownMs: t.countdownMs, airlineLogoKey: t.airlineLogoKey) : t, accent: accent, light: light, valueSize: 16, valueLines: 2)
                .padding(.horizontal, 9).padding(.vertical, 7)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill((light ? Color.black : Color.white).opacity(0.12)))
            }
          }
        }
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(shown.enumerated()), id: \.offset) { _, r in
            Spacer(minLength: 4)
            CustomPhotoRow(row: r, accent: accent, light: light, thumb: thumb, nameSize: thumb >= 70 ? 16 : 14, scoreRight: true, nameLines: thumb < 50 ? 1 : nil, place: thumb >= 50)
          }
          Spacer(minLength: 4)
        }
        .frame(maxHeight: .infinity)
      }
      .padding(16)
      .modifier(CustomShadow(on: !light))
  }

  private var largeTiles: some View {
    ViewThatFits(in: .vertical) { largeTiles(1); largeTiles(0.86); largeTiles(0.72); largeTiles(0.6) }
  }

  /// everything a step bigger or smaller together, so the size is filled whatever was picked
  private func largeTiles(_ k: CGFloat) -> some View {
    let tiles = Array(otherTiles.prefix(4)), n = tiles.count
    return VStack(alignment: .leading, spacing: 8) {
      header(lines: 2, size: 24 * k)
      if let sub = w.subtitle {
        Fit(sub, max(12, 15 * k), .semibold).foregroundStyle(ink.opacity(0.85))
      }
      Spacer(minLength: 0)
      heroBlock(n == 0 ? 72 * k : 62 * k, words: max(12, 16 * k))
      if n > 0 {
        Rectangle().fill(ink.opacity(0.22)).frame(height: 1).padding(.vertical, 2)
        // three go side by side: never one alone beside an empty space
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: n == 4 ? 2 : n), alignment: .leading, spacing: 10) {
          ForEach(Array(tiles.enumerated()), id: \.offset) { _, t in
            CustomTileView(tile: t, accent: accent, light: light, valueSize: n == 3 ? 20 * k : 26 * k, valueLines: 2, words: n == 3 ? 11 : max(11, 13 * k))
          }
        }
      }
    }
    .padding(18)
    .modifier(CustomShadow(on: !light))
  }

  /// iPad: the photo on the left, everything else beside it and filling its half; with only the big block, the photo has
  /// the whole widget
  @ViewBuilder private var extraLarge: some View {
    if rows.isEmpty && otherTiles.isEmpty {
      VStack(alignment: .leading, spacing: 6) {
        if photo, SharedArtwork.logo(w.logoKey) != nil { LogoPlate(logoKey: w.logoKey, height: 28) }
        Fit(w.title, 34, .black, least: 0.7).foregroundStyle(ink)
        if let sub = w.subtitle { Fit(sub, 18, .semibold).foregroundStyle(ink.opacity(0.85)) }
        Spacer(minLength: 0)
        heroBlock(104, words: 20)
      }
      .padding(24)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .modifier(CustomShadow(on: !light))
    } else {
      GeometryReader { g in
        HStack(spacing: 0) {
          ZStack(alignment: .bottomLeading) {
            PhotoBackdrop(imageKey: w.imageKey, regionKey: w.regionKey, topOpacity: 0.3, bottomOpacity: 0.85)
            VStack(alignment: .leading, spacing: 6) {
              if SharedArtwork.logo(w.logoKey) != nil { LogoPlate(logoKey: w.logoKey, height: 24) }
              Fit(w.title, 26, .black, lines: 2, least: 0.7).foregroundStyle(.white)
              if let sub = w.subtitle { Fit(sub, 14, .semibold, lines: 2).foregroundStyle(.white.opacity(0.85)) }
              if let h = heroTile {
                CustomHeroValue(tile: h, size: 54).foregroundStyle(.white).padding(.top, 4)
                Fit(h.label, 14, .heavy).foregroundStyle(CustomLook.accent(w.accent))
                if let d = h.detail, !d.isEmpty { DetailFit(d, 14, lines: 2).foregroundStyle(.white.opacity(0.85)) }
              }
            }
            .padding(20)
            .modifier(CustomShadow(on: true))
          }
          .frame(width: g.size.width * (rows.isEmpty ? 0.48 : 0.42))
          .clipped()
          Group { if rows.isEmpty { xlTiles } else { xlHotels } }
            .padding(18)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background { PlainGround(light ? AnyShapeStyle(Brand.sand) : AnyShapeStyle(CustomLook.deep(w.accent).opacity(photo ? 0.92 : 0.0))) }
        }
      }
    }
  }

  /// up to three blocks one under the other, four in a square: the half is always full
  @ViewBuilder private var xlTiles: some View {
    let tiles = Array(otherTiles.prefix(4)), across = tiles.count == 4 ? 2 : 1
    VStack(spacing: 10) {
      ForEach(Array(stride(from: 0, to: tiles.count, by: across)), id: \.self) { i in
        HStack(spacing: 10) {
          ForEach(Array(tiles[i..<min(i + across, tiles.count)].enumerated()), id: \.offset) { _, t in
            CustomTileView(tile: t, accent: accent, light: light, valueSize: across == 2 ? 27 : 34, valueLines: 2, words: across == 2 ? 13 : 15)
              .padding(.horizontal, across == 2 ? 14 : 18)
              .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
              .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill((light ? Color.black : Color.white).opacity(light ? 0.06 : 0.1)))
          }
        }
      }
    }
  }

  /// the blocks along the top, then the hotels sharing all the height that is left
  private var xlHotels: some View {
    let tiles = Array(otherTiles.prefix(4)), across = tiles.count == 4 ? 2 : max(1, tiles.count)
    return VStack(alignment: .leading, spacing: 10) {
      if !tiles.isEmpty {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: across), alignment: .leading, spacing: 8) {
          ForEach(Array(tiles.enumerated()), id: \.offset) { _, t in
            CustomTileView(tile: t, accent: accent, light: light, valueSize: 20, valueLines: 2, words: 12)
          }
        }
        Rectangle().fill(ink.opacity(0.18)).frame(height: 1)
      }
      if cards {
        cardRow(rows.prefix(rows.count == 3 ? 3 : 2), nameSize: 15)
        if rows.count > 3 { cardRow(rows.dropFirst(2).prefix(2), nameSize: 15) }
      } else {
        ViewThatFits(in: .vertical) { xlRows(70); xlRows(58); xlRows(50); xlRows(42); xlRows(34) }
      }
    }
  }

  private func xlRows(_ thumb: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(rows.prefix(4).enumerated()), id: \.offset) { i, r in
        if i > 0 { Spacer(minLength: 5) }
        CustomPhotoRow(row: r, accent: accent, light: light, thumb: thumb, nameSize: thumb >= 58 ? 17 : 15, scoreRight: true, nameLines: 1, place: thumb >= 50)
      }
    }
    .frame(maxHeight: .infinity)
  }

  private var lockRect: some View {
    VStack(alignment: .leading, spacing: 1) {
      Fit(w.title, 14, .black)
      if let h = heroTile {
        HStack(spacing: 4) {
          if let s = h.symbol { Image(systemName: s) }
          CustomHeroValue(tile: h, size: 15)
        }
        .font(.system(size: 13, weight: .heavy))
      }
      if let t = otherTiles.first {
        Fit(t.value, 12, .semibold).foregroundStyle(.secondary)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var inline: some View {
    if let h = heroTile, let ms = h.countdownMs, CustomHeroValue.isFlight(h), #available(iOS 18.0, *), case let to = Date(timeIntervalSince1970: ms / 1000), to > entry.date, to.timeIntervalSince(entry.date) <= 36 * 3600 {
      Label {
        // the one line over the clock is short: "3 hours, 20 minutes" fills it, so the place joins in the last hour
        if to.timeIntervalSince(entry.date) >= 3540 || w.title.count > 15 { LeftWords.text(to, entry.date) } else { Text("\(w.title) ") + LeftWords.text(to, entry.date) }
      } icon: { Image(systemName: h.symbol ?? "sparkles") }
    } else if let h = heroTile, let ms = h.countdownMs, Date(timeIntervalSince1970: ms / 1000) > entry.date {
      Label { Text("\(w.title) ") + Text(Date(timeIntervalSince1970: ms / 1000), style: .relative) } icon: { Image(systemName: h.symbol ?? "sparkles") }
    } else {
      FitInline(w.title, tail: heroTile.map { " · " + CustomHeroValue.words($0, entry.date) } ?? "", symbol: heroTile?.symbol ?? "sparkles")
    }
  }
}

private struct CustomShadow: ViewModifier {
  let on: Bool
  func body(content: Content) -> some View {
    if on { content.cplusPanel() } else { content }
  }
}

@available(iOS 17.0, *)
struct MyWidget: Widget {
  let kind = "MyWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: MyWidgetIntent.self, provider: MyWidgetProvider()) { entry in
      MyWidgetView(entry: entry).realInPlaceholder()
    }
    .configurationDisplayName("My Widget")
    .description("Show a widget you made in StayOdds: say what you want to see and the app builds it from your trips and hotels.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge, .accessoryRectangular, .accessoryInline])
    .containerBackgroundRemovable(false)
    .contentMarginsDisabled()
  }
}

// MARK: - N153 Smart Stack: each travel widget tells iOS how much it matters right now, so the stack turns to the
// Flight Board on the way to the airport, Drive on arrival day and Packing in the last days before you go.
private enum Relevance {
  /// 100 from 6 h before a moment until `after` hours past it, 60 within two days, 25 within a week, else 5
  static func around(_ date: Date?, after: Double = 3) -> TimelineEntryRelevance {
    guard let d = date else { return TimelineEntryRelevance(score: 5) }
    let h = d.timeIntervalSinceNow / 3600
    if h <= 6 && h >= -after { return TimelineEntryRelevance(score: 100, duration: max(60, (h + after) * 3600)) }
    if h > 0 && h <= 48 { return TimelineEntryRelevance(score: 60) }
    if h > 0 && h <= 168 { return TimelineEntryRelevance(score: 25) }
    return TimelineEntryRelevance(score: 5)
  }
  static func today(_ iso: String?) -> Bool {
    guard let iso = iso, iso.count >= 10 else { return false }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date()) == String(iso.prefix(10))
  }
}

extension NextLegEntry {
  var relevance: TimelineEntryRelevance? { Relevance.around(leg?.departureEpochMs.map { Date(timeIntervalSince1970: $0 / 1000) }) }
}

extension FlightBoardEntry {
  var relevance: TimelineEntryRelevance? {
    guard let b = board, !sample, b.demo != true else { return TimelineEntryRelevance(score: 5) }
    // the whole journey counts: from 6 h before take-off until 3 h after landing
    let hoursToGo = b.departDate.timeIntervalSinceNow / 3600
    if hoursToGo <= 6 && b.arriveDate.timeIntervalSinceNow > -3 * 3600 { return TimelineEntryRelevance(score: 100) }
    return Relevance.around(b.departDate)
  }
}

extension DriveHotelEntry {
  var relevance: TimelineEntryRelevance? { TimelineEntryRelevance(score: Relevance.today(stop?.checkInISO) ? 90 : 5) }
}

extension TripWeatherEntry {
  var relevance: TimelineEntryRelevance? {
    guard let stop = wx?.current() else { return TimelineEntryRelevance(score: 5) }
    // mornings while you're away, and the days just before you go
    if Relevance.today(stop.checkIn) { return TimelineEntryRelevance(score: 70) }
    let hour = Calendar.current.component(.hour, from: Date())
    let away = (Extras.day(stop.checkIn) ?? .distantFuture) <= Date() && (Extras.day(stop.checkOut) ?? .distantPast) >= Date()
    if away { return TimelineEntryRelevance(score: hour >= 6 && hour < 11 ? 60 : 30) }
    return TimelineEntryRelevance(score: 10)
  }
}

extension PackingEntry {
  var relevance: TimelineEntryRelevance? {
    guard let p = packing, p.done < p.total else { return TimelineEntryRelevance(score: 5) }
    return TimelineEntryRelevance(score: p.inDays <= 1 ? 80 : p.inDays <= 3 ? 50 : 10)
  }
}


// ---- N172 (Oliver 18 Dec: "use both systems"): WidgetKit push. Supabase sends a tiny reload push (apns-push-type
// widgets, the same Apple push path as the Lock Screen card, so it gets through plane messaging Wi-Fi) when the flight
// changes; the widget then reloads and picks up the card's latest times (SnapshotStore.applyLiveCard, N171). ----
@available(iOS 26.0, *)
struct StayOddsWidgetPushHandler: WidgetPushHandler {
  func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
    let hex = pushInfo.token.map { String(format: "%02x", $0) }.joined()
    UserDefaults(suiteName: stayOddsAppGroup)?.set(hex, forKey: "stayodds_widget_push_token")
  }
}

@available(iOS 26.0, *)
struct NextLegWidgetPush: Widget {
  var body: some WidgetConfiguration { NextLegWidget().body.pushHandler(StayOddsWidgetPushHandler.self) }
}

@available(iOS 26.0, *)
struct FlightBoardWidgetPush: Widget {
  var body: some WidgetConfiguration { FlightBoardWidget().body.pushHandler(StayOddsWidgetPushHandler.self) }
}

/// N172: the push version on iOS 26, the plain one before. The widget list takes no if/else, but a widget body with an
/// explicit `return` in each branch of an `#available` check does (Swift's opaque-type availability rule).
struct NextLegWidgetAuto: Widget {
  var body: some WidgetConfiguration {
    if #available(iOS 26.0, *) {
      return NextLegWidget().body.pushHandler(StayOddsWidgetPushHandler.self)
    } else {
      return NextLegWidget().body
    }
  }
}

struct FlightBoardWidgetAuto: Widget {
  var body: some WidgetConfiguration {
    if #available(iOS 26.0, *) {
      return FlightBoardWidget().body.pushHandler(StayOddsWidgetPushHandler.self)
    } else {
      return FlightBoardWidget().body
    }
  }
}
