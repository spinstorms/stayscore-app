import SwiftUI
import UIKit
import WidgetKit
import ImageIO
import AppIntents

/// N57 (5 Dec): WidgetKit refuses to archive a complication whose images are bigger than a limit tied to the watch's
/// screen (logged on the Ultra 49 mm simulator: "Widget archival failed due to image being too large - (640, 400),
/// totalArea: 256000 > max 96857"). The reload then fails and the face and gallery keep Apple's grey placeholder:
/// that is what build 37 showed on Oliver's Watch (bundled 640 x 400 destination photos; the N53 logos up to
/// 600 x 180 break it too). Smaller watches allow less, so every image a complication draws is decoded here to a
/// fixed pixel area that fits the smallest Apple Watch with room to spare: photos 36,000 px (240 x 150), logos
/// 9,000 px. Decoded once and shared between the 13 timeline entries.
enum WatchPhotos {
  static let photoArea: Double = 36_000
  static let logoArea: Double = 9_000
  private static let cache = NSCache<NSString, UIImage>()

  /// The image at `url`, scaled down (never up) so width x height stays under `maxArea` pixels
  static func fitted(_ url: URL, maxArea: Double) -> UIImage? {
    let id = "\(url.path)|\(Int(maxArea))" as NSString
    if let hit = cache.object(forKey: id) { return hit }
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
          let w = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
          let h = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue, w > 0, h > 0 else { return nil }
    let scale = min(1, (maxArea / (w * h)).squareRoot())
    // one pixel short of the limit, so rounding inside ImageIO can't tip it over
    let maxSide = max(1, Int((max(w, h) * scale).rounded(.down)) - 1)
    let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                 kCGImageSourceThumbnailMaxPixelSize: maxSide,
                                 kCGImageSourceCreateThumbnailWithTransform: true,
                                 kCGImageSourceShouldCacheImmediately: true]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    let img = UIImage(cgImage: cg)
    cache.setObject(img, forKey: id)
    return img
  }

  static func image(photoKey: String?, regionKey: String?) -> UIImage? {
    var url: URL? = nil
    if let k = photoKey, !k.isEmpty,
       let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup) {
      let u = base.appendingPathComponent("widget-images", isDirectory: true).appendingPathComponent("\(k).jpg")
      if FileManager.default.fileExists(atPath: u.path) { url = u }
    }
    if url == nil, let r = regionKey, !r.isEmpty {
      let k = r.replacingOccurrences(of: "-", with: "_")
      url = Bundle.main.url(forResource: "region_\(k)", withExtension: "jpg") ?? Bundle.main.url(forResource: "widget_\(k)", withExtension: "jpg")
    }
    guard let url else { return nil }
    return fitted(url, maxArea: photoArea)
  }

  /// The place behind a flight, lightly blurred (Oliver, 30 Dec 2026: "slightly lightly blurred, so it's not just a black bar").
  /// Softened here, not with .blur: a face is saved as pictures, and this one is finished and small (240 x 112 = 26,880 px)
  static func soft(photoKey: String?, regionKey: String?) -> UIImage? {
    let id = "soft|\(photoKey ?? "")|\(regionKey ?? "")" as NSString
    if let hit = cache.object(forKey: id) { return hit }
    guard let img = image(photoKey: photoKey, regionKey: regionKey), img.size.width > 0, img.size.height > 0 else { return nil }
    let space = CGColorSpaceCreateDeviceRGB()
    func draw(_ i: CGImage, _ w: CGFloat, _ h: CGFloat) -> CGImage? {
      guard let c = CGContext(data: nil, width: Int(w), height: Int(h), bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
      c.interpolationQuality = .high
      let k = max(w / CGFloat(i.width), h / CGFloat(i.height)), iw = CGFloat(i.width) * k, ih = CGFloat(i.height) * k
      c.draw(i, in: CGRect(x: (w - iw) / 2, y: (h - ih) / 2, width: iw, height: ih))
      return c.makeImage()
    }
    guard let cg = img.cgImage, let small = draw(cg, 110, 51), let out = draw(small, 240, 112) else { return img }
    let done = UIImage(cgImage: out)
    cache.setObject(done, forKey: id)
    return done
  }

  /// N354: the place itself, sharp, behind a flight in the air. Cut to the box (260 x 117 = 30,420 px, inside the photo budget), and only
  /// the last three kept: the start, the sky and the landing. Each step of the face still holds ONE picture, as before.
  private static let places: NSCache<NSString, UIImage> = { let c = NSCache<NSString, UIImage>(); c.countLimit = 3; return c }()
  static func place(_ regionKey: String?) -> UIImage? {
    guard let regionKey, !regionKey.isEmpty else { return nil }
    if let hit = places.object(forKey: regionKey as NSString) { return hit }
    let k = regionKey.replacingOccurrences(of: "-", with: "_")
    guard let url = Bundle.main.url(forResource: "region_\(k)", withExtension: "jpg") ?? Bundle.main.url(forResource: "widget_\(k)", withExtension: "jpg"),
          let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 300, kCGImageSourceShouldCacheImmediately: true] as [CFString: Any] as CFDictionary),
          let c = CGContext(data: nil, width: 260, height: 117, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    c.interpolationQuality = .high
    let f = max(260 / CGFloat(cg.width), 117 / CGFloat(cg.height)), w = CGFloat(cg.width) * f, h = CGFloat(cg.height) * f
    c.draw(cg, in: CGRect(x: (260 - w) / 2, y: (117 - h) / 2, width: w, height: h))
    guard let out = c.makeImage() else { return nil }
    let img = UIImage(cgImage: out)
    places.setObject(img, forKey: regionKey as NSString)
    return img
  }

  /// A bundled brand or airline logo, kept under the logo budget
  static func logo(_ key: String?) -> UIImage? {
    guard let key, !key.isEmpty, let url = Bundle.main.url(forResource: key, withExtension: "png") else { return nil }
    return fitted(url, maxArea: logoArea)
  }
}

// Watch face complications. The Watch app saves the snapshot the iPhone sends into the Watch's App Group, and these
// read it from there. Before the first sync they show a plain StayOdds mark, never sample data.

private let orange = Color(red: 1.0, green: 0.549, blue: 0.353)

struct WatchComplicationEntry: TimelineEntry {
  let date: Date
  let snapshot: StayOddsWidgetSnapshot?
  /** Hotel score face: even slots show your next trip's hotel, odd ones the best hotel near you (Oliver 4 Dec) */
  var slot: Int = 0
  /** N65: the hotel chosen for this complication in the face editor; nil = automatic (next trip / near you) */
  var pickedId: String? = nil
  /// a flight complication: it asks the Smart Stack to put it first from 3 hours before take-off until just after landing
  /// (Oliver 20 Dec: "when flying ... the flight time information should be the one that appears at the top")
  var flight = false
  var relevance: TimelineEntryRelevance? {
    guard flight, let leg = snapshot?.nextLeg(at: date), let d = leg.departureDate else { return nil }
    let a = leg.arrivalDate ?? d.addingTimeInterval(3 * 3600)
    let from = d.addingTimeInterval(-3 * 3600), to = a.addingTimeInterval(30 * 60)
    if date >= from && date < to { return TimelineEntryRelevance(score: 100, duration: to.timeIntervalSince(date)) }
    return TimelineEntryRelevance(score: 0)
  }
}

struct WatchComplicationProvider: TimelineProvider {
  /// flight complications rank themselves first while you travel (see WatchComplicationEntry.relevance)
  var flight = false
  func placeholder(in context: Context) -> WatchComplicationEntry {
    WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.loadIfSynced() ?? .placeholder)
  }

  func getSnapshot(in context: Context, completion: @escaping (WatchComplicationEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced() ?? (context.isPreview ? .placeholder : nil)
    completion(WatchComplicationEntry(date: Date(), snapshot: snap))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WatchComplicationEntry>) -> Void) {
    Task { completion(line(await WatchNews.shared.snapshot())) }
  }
  private func line(_ snap: StayOddsWidgetSnapshot?) -> Timeline<WatchComplicationEntry> {
    let now = Date()
    return Timeline(entries: pictures(now, snap, flight: flight), policy: .after(WatchNews.next(snap, now) ?? now.addingTimeInterval(6 * 3600)))
  }
}

/// The pictures of a face, made ahead so they are right with no internet: every half hour for 6 hours (countdowns tick over without the phone,
/// and the Hotel score face swaps between your next trip's hotel and the best one near you), the plane's steps, and the exact moment of
/// every change: boarding, leaving, landing, the hotel, the next flight. A change takes the place of a plain picture close to it.
/// N350: as few as that needs. The face shows nothing until every one is drawn.
private func pictures(_ now: Date, _ snap: StayOddsWidgetSnapshot?, flight: Bool, steps: Bool = true) -> [WatchComplicationEntry] {
  var plain = (1...12).map { now.addingTimeInterval(Double($0) * 1800) }, exact: [Date] = [], most = 12
  func near(_ p: Date) -> Double { exact.map { abs($0.timeIntervalSince(p)) }.min() ?? .infinity }
  if let snap {
    exact = Array(snap.flightTurns(after: now).filter { $0 < now.addingTimeInterval(26 * 3600) }.prefix(12))
    if let b = snap.board(at: now) ?? snap.nextLeg(at: now).flatMap({ snap.board(for: $0) }), steps {
      let on = inAirSteps(b.departDate, b.arriveDate, now: now), soon = { (d: Date) in d > now && d < now.addingTimeInterval(6 * 3600) }
      plain += on
      most += on.count + [b.departDate, b.arriveDate, b.arriveDate.addingTimeInterval(45 * 60)].filter(soon).count + (flight && soon(b.departDate.addingTimeInterval(-3 * 3600)) ? 1 : 0)
      // "1 minute" stands still for the last one, never "0 minutes". Before landing too, heard or not: as a plain step it was dropped for
      // being close to "Landed", and the face read "0 minutes" (the untouched watch, 1 Jan 2027)
      exact += [b.departDate, b.arriveDate].map { $0.addingTimeInterval(-60) }
      // after the belt, your hotel
      if [.landed, .air, .landingNow].contains(b.moment(at: now)) || !b.isFlight { exact.append(NextLegComplicationView.beltEnds(b)) }
      // the start of the "flight first" window, so the Smart Stack moves it up on time
      if flight { exact.append(b.departDate.addingTimeInterval(-3 * 3600)) }
    }
  }
  exact = Array(Set(exact.filter { $0 > now && $0 < now.addingTimeInterval(26 * 3600) }))
  plain = plain.filter { p in !exact.contains { abs($0.timeIntervalSince(p)) < 150 } }
  // never more than there were before the exact moments came (1.9.3): the plain picture nearest to an exact one makes way for it
  while plain.count + exact.count > most, let k = plain.indices.filter({ plain[$0] > now.addingTimeInterval(3600) }).min(by: { near(plain[$0]) < near(plain[$1]) }) { plain.remove(at: k) }
  return ([now] + Set(plain + exact).sorted()).map { d in
    var e = WatchComplicationEntry(date: d, snapshot: snap, slot: Int(d.timeIntervalSince(now) / 1800))
    e.flight = flight
    return e
  }
}

/// while a flight is in the air (or about to be), a moment every few minutes up to landing, so the plane on the line
/// moves along with the flight (Oliver 19 Dec). Never closer than 5 minutes apart.
/// N350: closely only for the next hour, and hourly after the half-hourly entries every face has for 6 hours. The face shows nothing until
/// every picture is drawn, and it asks for a new set each half hour anyway: 85 pictures for BA 15 left Oliver's Next leg blank (1 Jan 2027).
func inAirSteps(_ depart: Date, _ arrive: Date, now: Date) -> [Date] {
  let start = max(now, depart), span = arrive.timeIntervalSince(start)
  guard span > 0, arrive.timeIntervalSince(now) < 20 * 3600 else { return [] }
  let step = max(300, span / 72)
  var out: [Date] = []
  var t = start.addingTimeInterval(step)
  while t < arrive {
    out.append(t)
    let next = t.addingTimeInterval(step)
    t = next < now.addingTimeInterval(3600) ? next : max(t.addingTimeInterval(3600), now.addingTimeInterval(7 * 3600))
  }
  // N354: the two moments the photo and the badge change, each in place of the step nearest to it, so the face never saves more pictures
  let climb = FlightPart.climb(depart, arrive)
  for d in [depart.addingTimeInterval(climb), arrive.addingTimeInterval(-climb)] where d > now {
    if let k = out.indices.min(by: { abs(out[$0].timeIntervalSince(d)) < abs(out[$1].timeIntervalSince(d)) }) { out.remove(at: k) }
    out.append(d)
  }
  let last = arrive.addingTimeInterval(-60)
  if last > now { out.append(last) }
  return out
}

/// N354 (Oliver, 1 Jan 2027: "It shows a picture of the place you're going and the place you're starting... and then sky when you're
/// flying"): the start, the sky or the landing. The first and last twentieth of the flight, at least 15 minutes, never over a quarter.
enum FlightPart {
  case up, sky, down
  static func climb(_ depart: Date, _ arrive: Date) -> Double {
    let span = max(0, arrive.timeIntervalSince(depart))
    return min(span / 4, max(span / 20, 900))
  }
  static func at(_ now: Date, _ depart: Date, _ arrive: Date) -> FlightPart {
    let c = climb(depart, arrive)
    return now < depart.addingTimeInterval(c) ? .up : now >= arrive.addingTimeInterval(-c) ? .down : .sky
  }
  /// N361: the plane's own word first. KL 1013 left the ground 21 minutes after its time, when the clock had already taken the take-off
  /// sign away (1 Jan 2027). Under 3,000 m it is climbing out or coming down; with no word in the last 12 minutes, the clock's rule
  static func at(_ now: Date, _ depart: Date, _ arrive: Date, _ plane: PlaneHeard?, waits: Bool) -> FlightPart {
    if waits { return .up }
    guard let plane, let high = plane.altM, !plane.old(now) else { return at(now, depart, arrive) }
    return high >= 3000 ? .sky : now.timeIntervalSince(depart) < arrive.timeIntervalSince(now) ? .up : .down
  }
  var symbol: String { self == .up ? "airplane.departure" : self == .down ? "airplane.arrival" : "airplane" }
  /// a country with no photo of its own gets the sky, never another country
  func photo(from: String?, to: String?) -> String { (self == .up ? from : self == .down ? to : nil).flatMap { $0.isEmpty ? nil : $0 } ?? "sky" }
}

/// N3 + N6: in the Smart Stack (and on faces that show backgrounds) each complication sits on the hotel's own photo,
/// darkened so the score reads; with no photo yet, the dark StayOdds card. On tinted faces Apple shows it see-through.
struct ComplicationBackdrop: View {
  let photoKey: String?
  /** the destination's bundled photo when the hotel's own photo hasn't reached the Watch */
  var regionKey: String? = nil
  var ground: FaceGround = .photo
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.isLuminanceReduced) private var dim
  var body: some View {
    ZStack {
      Color(red: 0.078, green: 0.071, blue: 0.063)
      // a solid colour only where colours are real: on a tinted face it would be a plain block
      if let c = ground.colour(mode == .fullColor, dim) { c }
      else if ground == .place, let img = WatchPhotos.place(regionKey) {
        Color.clear.overlay(Image(uiImage: img).resizable().scaledToFill()).clipped()
        LinearGradient(colors: [.black.opacity(0.56), .black.opacity(0.46), .black.opacity(0.6)], startPoint: .top, endPoint: .bottom)
      }
      else if ground == .photo || ground == .soft, let img = ground == .soft ? WatchPhotos.soft(photoKey: photoKey, regionKey: regionKey) : WatchPhotos.image(photoKey: photoKey, regionKey: regionKey) {
        // the photo fills the complication's own frame (not its own larger fill size), so a rounded clip shows
        Color.clear
          .overlay(Image(uiImage: img).resizable().scaledToFill())
          .clipped()
        // darker only where the words are, so the hotel or destination shows clearly
        LinearGradient(stops: [.init(color: .black.opacity(0.6), location: 0), .init(color: .black.opacity(0.4), location: 0.55), .init(color: .black.opacity(0.64), location: 1)], startPoint: .leading, endPoint: .trailing)
      }
      if dim { Color.black.opacity(0.45) }
    }
  }
}

/// What a widget stands on: a photo, the same photo softened behind a flight, travel teal once the gate or the belt is out, or
/// the "take care" colour for a changed gate (lib/palette.ts). N337: a widget of your own can also be plain dark, cream, or in
/// its subject's colour: yellow for the weather, our orange for a score
enum FaceGround {
  /// `place`: the start, the sky or the landing, sharp, while a flight is in the air (N354)
  case photo, soft, place, teal, care, dark, sun, ours, cream
  static let ink = Color(red: 0.059, green: 0.169, blue: 0.200)
  static let careInk = Color(red: 0.353, green: 0.180, blue: 0.020), careFill = Color(red: 1.0, green: 0.890, blue: 0.722)
  /// Always On: a pale card would glare, so a changed gate stays dark with pale words
  func colour(_ real: Bool, _ dim: Bool) -> Color? {
    guard real else { return nil }
    if self == .teal { return Color(red: 0.043, green: 0.431, blue: 0.451) }
    if dim { return nil }
    switch self {
    case .care: return FaceGround.careFill
    case .sun: return Color(red: 0.976, green: 0.780, blue: 0.310)
    case .ours: return Color(red: 0.910, green: 0.314, blue: 0.102)
    case .cream: return Color(red: 0.969, green: 0.941, blue: 0.890)
    default: return nil
    }
  }
  /// dark words on a pale colour, pale ones on everything else
  func words(_ dim: Bool) -> Color {
    if self == .care { return dim ? FaceGround.careFill : FaceGround.careInk }
    return !dim && (self == .sun || self == .cream) ? FaceGround.ink : .white
  }
}

/// On the watch FACE Apple removes the container background (it shows only in the Smart Stack). On full-colour faces
/// the rectangular complication still draws its own content in colour, so the photo goes in as content there.
private struct FacePhoto: ViewModifier {
  @Environment(\.showsWidgetContainerBackground) private var shows
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.widgetFamily) private var family
  @Environment(\.isLuminanceReduced) private var dim
  let photoKey: String?
  let regionKey: String?
  var ground: FaceGround = .photo
  func body(content: Content) -> some View {
    if !shows && mode == .fullColor && family == .accessoryRectangular {
      // N53 (Oliver 5 Dec): the photo ran square to the slot's edges and looked cut off at the sides, with the text
      // right against them. Rounded like the Smart Stack card, filling the slot, with the logo and text 10 pt in from the
      // sides and 6 pt from top and bottom so nothing sits under the rounded corners.
      inked(content)
        .padding(.horizontal, 10).padding(.vertical, 6)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(ComplicationBackdrop(photoKey: photoKey, regionKey: regionKey, ground: ground).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous)))
    } else if family == .accessoryRectangular && mode == .fullColor {
      inked(content)
    } else {
      content
    }
  }
  private func inked(_ content: Content) -> some View {
    content.foregroundStyle(ground.words(dim))
  }
}

private extension View {
  func facePhoto(photoKey: String?, regionKey: String?, ground: FaceGround = .photo) -> some View {
    modifier(FacePhoto(photoKey: photoKey, regionKey: regionKey, ground: ground))
  }
}

/// The photo each complication uses: the next trip's first hotel, your top saved hotel, the nearest top hotel.
private func photoKey(id: String?, imageKey: String?) -> String? {
  if let k = imageKey, !k.isEmpty { return k }
  guard let id = id else { return nil }
  // same naming as the app's widgetImageKey(): h_<id with odd characters as _>
  let safe = String(id.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" }.prefix(70))
  return "h_\(safe)"
}

private func tripPhotoKey(_ s: StayOddsWidgetSnapshot?) -> String? {
  guard let stop = s?.upcomingTrip?.stops.first else { return nil }
  return photoKey(id: stop.id, imageKey: stop.imageKey)
}

/// N53: a detail line never ends in "…" (Oliver: no cut-offs anywhere). It shows the whole line if it fits, else
/// drops its last " · " parts one by one ("Check-in 10 Jul · Grand Asia & Maldives" -> "Check-in 10 Jul").
struct FitLine: View {
  let text: String
  var size: CGFloat = 11
  var weight: Font.Weight = .regular
  /// how small it may get before a fact goes
  var steps: [CGFloat] = [1, 0.9]
  /// the last of two facts is a name: "Bags · Four Seasons" before it goes altogether
  var trimLast = false
  var body: some View {
    // one flat list that is never empty: ViewThatFits stops the whole face when its last group has nothing in it
    let parts = text.components(separatedBy: " · ")
    let names = trimLast && parts.count == 2 ? FitWords.shorter(parts[1]).map { FitWords.Option(text: "\(parts[0]) · \($0)", scale: 0.9) } : []
    let all: [FitWords.Option] = (1...max(1, parts.count)).reversed().flatMap { n in (n == 1 ? names : []) + steps.map { FitWords.Option(text: parts.prefix(n).joined(separator: " · "), scale: $0) } }
      + FitWords.shorter(parts.first ?? text).map { FitWords.Option(text: $0, scale: 0.9) }
    ViewThatFits(in: .horizontal) {
      ForEach(Array(all.enumerated()), id: \.offset) { _, o in
        Text(o.text).font(.system(size: size * o.scale, weight: weight)).lineLimit(1).fixedSize(horizontal: true, vertical: false)
      }
      Text(all.last?.text ?? text).font(.system(size: size, weight: weight)).lineLimit(1).minimumScaleFactor(0.6)
    }
    .accessibilityElement(children: .ignore).accessibilityLabel(Text(text))
  }
}

/// Two or more facts across the whole width, the first at the left edge and the last at the right, as on the other lines of the
/// face (Oliver, 31 Dec 2026: "why is the time and the flight number left aligned instead of being spread out"). The last facts go
/// when they do not all fit; the ones that stay are always spread.
struct SpreadLine: View {
  let text: String
  var size: CGFloat = 11
  var weight: Font.Weight = .regular
  var trimLast = false
  var body: some View {
    let parts = text.components(separatedBy: " · ").filter { !$0.isEmpty }
    if parts.count > 1 {
      let names = trimLast && parts.count == 2 ? FitWords.shorter(parts[1]).filter { $0 != parts[1] }.map { [parts[0], $0] } : []
      let all = (2...parts.count).reversed().map { Array(parts.prefix($0)) } + names
      ViewThatFits(in: .horizontal) {
        ForEach(Array(all.enumerated()), id: \.offset) { _, a in
          row(a, 1)
          row(a, 0.92)
        }
        FitLine(text: parts[0], size: size, weight: weight)
      }
      .accessibilityElement(children: .ignore).accessibilityLabel(Text(text))
    } else { FitLine(text: text, size: size, weight: weight, trimLast: trimLast) }
  }
  private func row(_ a: [String], _ scale: CGFloat) -> some View {
    HStack(spacing: 0) {
      ForEach(Array(a.enumerated()), id: \.offset) { i, p in
        if i > 0 { Spacer(minLength: 7) }
        Text(p).font(.system(size: size * scale, weight: weight)).lineLimit(1).fixedSize()
      }
    }
  }
}

/// The wordings to try, each once and never none. ViewThatFits stops the whole widget process, so every complication goes
/// blank, when two choices are the same or there are none: "TG910 · lands 05:55" came twice for a flight landing in home's
/// own time zone, and the price for a price watch with no change (crash reports 27 to 29 Dec 2026).
private func choices(_ words: [String?]) -> [String] {
  var seen = Set<String>()
  let out = words.compactMap { $0 }.filter { !$0.isEmpty && seen.insert($0).inserted }
  return out.isEmpty ? ["StayOdds"] : out
}

/// The first of these that fits whole, for a line with set wordings.
struct FitChoice: View {
  let words: [String], size: CGFloat, weight: Font.Weight
  init(_ words: [String?], _ size: CGFloat, _ weight: Font.Weight) { self.words = choices(words); self.size = size; self.weight = weight }
  var body: some View {
    // each wording whole, then a little smaller; the last one always stays inside the slot. A line with one long wording used to
    // stretch the whole card past both edges of the face (Oliver's own watch, 31 Dec 2026)
    ViewThatFits(in: .horizontal) {
      ForEach(Array([1, 0.86].flatMap { k in words.map { ($0, CGFloat(k)) } }.enumerated()), id: \.offset) { _, o in
        Text(o.0).font(.system(size: size * o.1, weight: weight)).lineLimit(1).fixedSize(horizontal: true, vertical: false)
      }
      Text(words.last ?? "").font(.system(size: size, weight: weight)).lineLimit(1).minimumScaleFactor(0.6)
    }
  }
}

/// The same for the one line beside the clock.
struct FitChoiceInline: View {
  let words: [String], symbol: String
  init(_ words: [String?], symbol: String) { self.words = choices(words); self.symbol = symbol }
  var body: some View {
    ViewThatFits(in: .horizontal) { ForEach(words, id: \.self) { Label($0, systemImage: symbol) } }
  }
}

/// The score on its white plate, as on every photo in StayOdds; plain figures where a face repaints colours
struct ScorePlate: View {
  @Environment(\.widgetRenderingMode) private var mode
  let odds: Int
  var size: CGFloat = 17
  var body: some View {
    let t = Text("\(odds)%").font(.system(size: size, weight: .black, design: .rounded)).lineLimit(1).fixedSize()
    if mode == .fullColor {
      t.foregroundStyle(brandOrange).padding(.horizontal, 6).padding(.vertical, 1).background(Capsule().fill(.white))
    } else { t.widgetAccentable() }
  }
}
private let brandOrange = Color(red: 0.910, green: 0.314, blue: 0.102)

/// A hotel on a widget: its score on the plate, its logo (or what the widget is), its name large, one line under it.
/// The first size that is whole, never empty.
struct HotelFace: View {
  @Environment(\.widgetRenderingMode) private var mode
  let odds: Int?
  let logo: String?
  let tag: String
  var symbol: String? = nil
  let name: String
  let detail: String
  var body: some View {
    ViewThatFits(in: .vertical) { card(18, 17, 12); card(16, 15, 11.5); card(14, 13.5, 11) }
  }
  private func card(_ s: CGFloat, _ n: CGFloat, _ d: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 5) {
        if let odds { ScorePlate(odds: odds, size: s) }
        if mode == .fullColor, let img = WatchPhotos.logo(logo) {
          BareMark(image: img, height: 16, onPhoto: true, maxWidthFactor: 4.2)
        } else {
          if let symbol { Image(systemName: symbol).font(.system(size: 11, weight: .bold)) }
          FitChoice([tag, FitWords.shorter(tag).last], 11, .heavy)
        }
      }
      Fit(name, n, .black)
      SpreadLine(text: detail, size: d, weight: .semibold)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A small round widget: one word over one figure
private struct RoundFace: View {
  let top: String, value: String
  var under = false
  var symbol: String? = nil
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: -1) {
        if !under { label }
        Text(value).font(.system(size: under ? 18 : 16, weight: .black, design: .rounded)).minimumScaleFactor(0.6).lineLimit(1).padding(.horizontal, 3).widgetAccentable()
        if under { label }
      }
    }
  }
  @ViewBuilder private var label: some View {
    if let symbol { Image(systemName: symbol).font(.system(size: 12, weight: .black)) }
    else { Text(top).font(.system(size: 10, weight: .heavy)).lineLimit(1).fixedSize() }
  }
}

/// A flight on a widget (Oliver, 30 Dec 2026, option B): one big thing, two short lines beside it, then the facts, the most
/// important first. `mid` is the plane on its line while it is up. The first size that is whole, never empty.
private struct FlightFace<Big: View, Side: View, Mid: View>: View {
  let line: [String?], more: [String?]
  var tz: TimeZone? = nil
  var home = "Home"
  var trimLast = false
  @ViewBuilder let big: (CGFloat) -> Big
  @ViewBuilder let side: (CGFloat) -> Side
  @ViewBuilder let mid: () -> Mid
  var body: some View {
    ViewThatFits(in: .vertical) {
      card(28, 12, true); card(25, 11.5, true); card(22, 11, true); card(19, 11, true); card(26, 12, false); card(21, 11, false)
    }
  }
  private func card(_ b: CGFloat, _ t: CGFloat, _ all: Bool) -> some View {
    let l = line.compactMap { $0 }.joined(separator: " · "), m = more.compactMap { $0 }.joined(separator: " · ")
    return VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 4) {
        big(b).frame(maxWidth: .infinity, alignment: .leading)
        VStack(alignment: .trailing, spacing: 0) { side(t) }
          .font(.system(size: t, weight: .bold)).lineLimit(1).fixedSize(horizontal: true, vertical: false).layoutPriority(1)
      }
      .layoutPriority(1) // or the counter is squeezed to a third of the height
      mid()
      let words = FitLine(text: l.isEmpty ? "StayOdds" : l, size: t, weight: .bold, trimLast: trimLast)
      if let tz {
        // home's clock, live, while away (1.5.3); on the smallest watch without "now", and never in place of the route
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 0) { words; Spacer(minLength: 5); HomeClockNow(tz: tz, name: "\(home) now", size: 13) }
          HStack(spacing: 0) { words; Spacer(minLength: 5); HomeClockNow(tz: tz, name: home, size: 13) }
          HStack(spacing: 0) { FitLine(text: l, size: 11, weight: .bold, trimLast: trimLast); Spacer(minLength: 4); HomeClockNow(tz: tz, name: home, size: 11.5) }
          // the smallest watch: the terminal goes before home's clock does
          if let route = line.compactMap({ $0 }).first, route != l { HStack(spacing: 0) { FitLine(text: route, size: 11, weight: .bold); Spacer(minLength: 4); HomeClockNow(tz: tz, name: home, size: 11.5) } }
          words
        }
      } else { SpreadLine(text: l.isEmpty ? "StayOdds" : l, size: t, weight: .bold, trimLast: trimLast) }
      if all, !m.isEmpty { SpreadLine(text: m, size: min(11.5, t), weight: .semibold) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
/// the big word or figure of a flight widget
private func big(_ t: String, _ size: CGFloat) -> some View {
  Text(t).font(.system(size: size, weight: .black, design: .rounded)).lineLimit(1).minimumScaleFactor(0.5).widgetAccentable()
}
private func bigTimer(_ from: Date, _ to: Date, _ size: CGFloat, ticks: Bool = false) -> some View { BigTimer(from: from, to: to, size: size, ticks: ticks) }
/// N358: with the wrist down Apple hides the seconds ("8:--", Oliver, 1 Jan 2027: "make that look better"), so the time left is
/// said in words then, "8 minutes", which still counts down by itself.
/// N367: with the wrist up too: nobody knows a take-off or a landing to the second, and a clock ticking to 0:00 with the plane still at
/// the gate looked wrong (Oliver, 1 Jan 2027). The last minute stands still as "1 minute".
/// `ticks`: anything else you count down to (a boat, a check-in) keeps its seconds while the wrist is up
private func timeLeft(_ from: Date, _ to: Date, ticks: Bool = false) -> Text {
  if ticks { return Text(timerInterval: from...max(from.addingTimeInterval(1), to), countsDown: true) }
  if to.timeIntervalSince(from) <= 61 { return Text("1 minute") }
  if #available(watchOS 11.0, *) {
    return Text(.currentDate, format: .timer(countingDownIn: from..<to, showsHours: true, maxFieldCount: 2, maxPrecision: .seconds(60)))
  }
  return Text(timerInterval: from...to, countsDown: true)
}
private struct BigTimer: View {
  let from: Date, to: Date, size: CGFloat
  var ticks = false
  @Environment(\.isLuminanceReduced) private var dim
  var body: some View {
    // "1 hour, 20 minutes" stands on two lines
    let words = !ticks || dim, two = words && to.timeIntervalSince(from) >= 3600
    timeLeft(from, to, ticks: !words).font(.system(size: two ? max(13, size * 0.5) : words ? size * 0.72 : size, weight: .black, design: .rounded)).monospacedDigit()
      .multilineTextAlignment(.leading).lineLimit(two ? 2 : 1).minimumScaleFactor(0.5).widgetAccentable()
  }
}
/// A flight in the air on the watch face (Oliver, 1 Jan 2027): the time left in words with the wrist up or down, as nobody knows a
/// landing to the second; where the plane is, how high and how fast, when it has been heard; else the route and home's clock.
private struct AirFace<Mid: View>: View {
  let from: Date, to: Date, tint: Color, lands: String, landsHome: String?, route: String, plane: PlaneHeard?
  var tz: TimeZone? = nil
  var home = "Home"
  /// the one answer of FlightFacts
  var stage: FlightStage = .air
  /// nobody knows when it lands
  var unknown = false
  var code = ""
  @ViewBuilder let mid: () -> Mid
  var body: some View {
    let facts = plane?.current(from)?.faceLines(from) ?? []
    // home's clock only when the watch itself shows another time: "15:49 UK now" stood right under 15:49
    let clock = tz.flatMap { $0.secondsFromGMT(for: from) == TimeZone.current.secondsFromGMT(for: from) ? nil : $0 }
    ViewThatFits(in: .vertical) { card(21, 12, facts, clock); card(19, 11.5, facts, clock); card(17, 11, facts, clock); card(15, 10.5, facts, nil) }
  }
  private func card(_ b: CGFloat, _ t: CGFloat, _ facts: [String], _ clock: TimeZone?) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      // the landing on the home clock never goes: "Lands in" gives up its room first
      let both = landsHome.map { "\(lands) · \($0)" } ?? lands
      Group {
        if unknown { Text(code.isEmpty ? route : code) }
        else {
          ViewThatFits(in: .horizontal) {
            if stage != .landingNow { HStack(spacing: 4) { Text(stage == .waiting ? "On the ground" : stage == .due ? "Due to land" : "Lands in"); Spacer(minLength: 4); Text(both) } }
            Text("\(stage == .waiting || stage == .due ? "Due" : "Lands") \(both)")
            Text(both).minimumScaleFactor(0.75)
          }
        }
      }.font(.system(size: t, weight: .bold)).lineLimit(1)
      Group {
        switch stage {
        case .waiting: Text("Waiting to take off")
        case .landingNow: Text("Landing now")
        default: if unknown { Text(stage == .due ? "No news yet" : "In the air") } else { WordsLeft(from: from, to: to) }
        }
      }.font(.system(size: b, weight: .black, design: .rounded)).monospacedDigit().foregroundStyle(tint)
        .lineLimit(1).minimumScaleFactor(0.7).widgetAccentable().padding(.top, -1)
      mid()
      if facts.isEmpty {
        HStack(spacing: 0) { Text(route).font(.system(size: t, weight: .bold)).lineLimit(1); Spacer(minLength: 5); if let clock { HomeClockNow(tz: clock, name: "\(home) now", size: 12.5) } }
      } else {
        ViewThatFits(in: .horizontal) {
          // the whole line a little smaller before a fact goes
          ForEach([CGFloat(1), 0.95, 0.9, 0.85], id: \.self) { k in Text(facts[0]).font(.system(size: max(10, t * k), weight: .bold)).lineLimit(1).fixedSize() }
          ForEach(facts.dropFirst(), id: \.self) { Text($0).font(.system(size: t, weight: .bold)).lineLimit(1).fixedSize() }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
/// "1 hour, 7 minutes", counting down by itself; a clock on watches before 11
private struct WordsLeft: View {
  let from: Date, to: Date
  var body: some View { timeLeft(from, to) }
}
/// "Leaves in" over the time left, beside a gate; with over an hour to go, "Leaves at 15:45"
private struct LeavesSide: View {
  let from: Date, to: Date, clock: String?, size: CGFloat
  var body: some View {
    let at = to.timeIntervalSince(from) >= 3600 ? clock : nil
    Text(at == nil ? "Leaves in" : "Leaves at")
    (at.map { Text($0) } ?? timeLeft(from, to)).font(.system(size: size + 3, weight: .black, design: .rounded)).monospacedDigit()
      .multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.7).frame(width: 72, alignment: .trailing)
  }
}

/// A name for the curved label in a corner or round a bezel, short enough for the smallest watch (Oliver 24 Dec: nothing
/// cut off, nothing with "…" in it).
private func curved(_ name: String?, less: Int = 0) -> String? { name.map { FitWords.within($0, 18 - less) } }

/// "T4" or "T4 North", but "Satellite" on its own
private func terminalShort(_ x: String) -> String { x.first?.isNumber == true || (x.count <= 2 && x.uppercased().first != "T") ? "T\(x)" : x }

/// "3h", "2d 10h". In the last hour the time it leaves (`clock`): a picture made ahead stands still, and "28m" was up to half an hour old
private func countdown(to date: Date?, from now: Date, clock: String? = nil) -> String? {
  guard let date = date else { return nil }
  let secs = date.timeIntervalSince(now)
  if secs > 0, secs < 3600, let clock, !clock.isEmpty { return clock }
  if secs <= 0 { return "now" }
  let hours = Int(secs / 3600)
  if hours < 1 { return "\(max(1, Int(secs / 60)))m" }
  if hours < 24 { return "\(hours)h" }
  // days and hours up to a week ("2d 10h"), never "58h" (Oliver 20 Dec), the same as the phone's Flights page
  if hours < 168 { return hours % 24 == 0 ? "\(hours / 24)d" : "\(hours / 24)d \(hours % 24)h" }
  // calendar days, the count every other screen shows; months from two months away
  let cal = Calendar.current
  return farShort(cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: date)).day ?? hours / 24, from: now)
}

// MARK: - 1. Trip: days to go and the trip score

struct TripComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let trip = entry.snapshot?.upcomingTrip
    let days = trip?.daysUntil, today = trip?.leavesToday == true
    switch family {
    case .accessoryRectangular:
      let n = days ?? 0
      let when = trip == nil ? "Plan a trip" : days == nil ? trip?.stopsText ?? "" : n == 1 ? "Tomorrow" : n > 0 ? farWords(n) : today ? "Today" : "Now"
      let rest = trip.map { [days == nil ? nil : $0.stopsText, $0.tripScore.map { "Trip score \($0)%" }].compactMap { $0 }.joined(separator: " · ") } ?? ""
      ViewThatFits(in: .vertical) {
        ForEach([28, 25, 21] as [CGFloat], id: \.self) { size in
          VStack(alignment: .leading, spacing: 0) {
            big(when, size)
            Fit(trip?.name ?? "Open StayOdds on iPhone", 15, .bold)
            if !rest.isEmpty { SpreadLine(text: rest, size: 12, weight: .semibold) }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    case .accessoryInline:
      if let d = days {
        FitInline(trip?.name ?? "StayOdds trip", head: d > 0 ? "\(farShort(d)) · " : today ? "Today · " : "Now · ", symbol: "suitcase.rolling")
      } else {
        FitInline(trip?.name ?? "StayOdds", symbol: "suitcase.rolling")
      }
    default:
      Group {
        if let d = days, d > 0 { let f = farOff(d); RoundFace(top: f.unit.uppercased(), value: "\(f.n)", under: true) }
        else { RoundFace(top: days != nil ? "TRIP" : "SCORE", value: days != nil ? (today ? "Today" : "Now") : trip?.tripScore.map { "\($0)%" } ?? "-", under: true) }
      }
      .widgetLabel(trip?.tripScore.map { "Trip score \($0)%" } ?? curved(trip?.name) ?? "StayOdds")
    }
  }
}

struct TripComplication: Widget {
  let kind = "StayOddsWatchTripCountdown"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      TripComplicationView(entry: entry).facePhoto(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Trip countdown")
    .description("See the days to your next trip and its StayOdds trip score.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 2. Hotel score: your top saved hotel

/// The hotel the Hotel Score complication shows. Oliver 4 Dec: with two trips planned and nothing saved it said
/// "Save a hotel" (the only fallback was a top-rated pick near the trip, and Iceland has none), so the order is:
/// your top saved hotel, then the best-scoring hotel of your next trip, then the trip's top-rated pick, then the
/// best near you. Only with none of those does it ask you to save one.
struct HotelPick {
  let id: String?
  let name: String
  let stayOdds: Int?
  let detail: String
  let imageKey: String?
  let regionKey: String?
  var logoKey: String? = nil

  /// Your next trip's hotel first (the one you're staying in now, else the next check-in), swapping every half hour
  /// with the best hotel near you; then your top saved hotel. "Save a hotel" only when there is nothing at all.
  static func resolve(_ s: StayOddsWidgetSnapshot?, slot: Int = 0) -> HotelPick? {
    guard let s else { return nil }
    let trip = nextTripStop(s)
    let near = s.nearby?.first.map { h in
      HotelPick(id: h.id, name: h.name, stayOdds: h.stayOdds, detail: "Near you · \(h.location)", imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey)
    }
    if slot % 2 == 1, let near, near.id != trip?.id { return near }
    if let trip { return trip }
    if let near { return near }
    if let h = s.shortlist.first {
      return HotelPick(id: h.id, name: h.name, stayOdds: h.stayOdds, detail: scores(h), imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey)
    }
    if let h = s.upcomingTrip?.topRated {
      return HotelPick(id: h.id, name: h.name, stayOdds: h.stayOdds, detail: scores(h), imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey)
    }
    return nil
  }

  private static func scores(_ h: WidgetHotelSnapshot) -> String {
    if let g = h.guestScore, let c = h.criticScore { return "Guests \(g)% · Critics \(c)%" }
    if let g = h.guestScore { return "Guests \(g)% · \(h.location)" }
    if let c = h.criticScore { return "Critics \(c)% · \(h.location)" }
    return h.location
  }

  /// The soonest trip that isn't over: the stop you're in now, else the next one (the Trip Planner's own order and
  /// dates). Trips with no dates yet give their first stop.
  static func nextTripStop(_ s: StayOddsWidgetSnapshot) -> HotelPick? {
    let now = Date()
    let cal = Calendar.current
    let today = cal.startOfDay(for: now)
    func day(_ iso: String?) -> Date? {
      guard let p = iso?.split(separator: "-").compactMap({ Int($0) }), p.count == 3 else { return nil }
      return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }
    // each trip's stop still ahead; a trip you're on now sorts first, then by check-in, undated trips last
    let candidates: [(trip: WidgetTripSnapshot, stop: WidgetTripStop, key: Date)] = s.allTrips.compactMap { trip in
      let ahead = trip.stops.first { st in
        guard let d = day(st.checkInISO), let end = cal.date(byAdding: .day, value: st.nights, to: d) else { return true }
        return end > today
      }
      guard let st = ahead else { return nil }
      let key = day(st.checkInISO).map { max($0, today) }
        ?? trip.daysUntil.flatMap { cal.date(byAdding: .day, value: $0, to: today) } ?? .distantFuture
      return (trip, st, key)
    }
    if let pick = candidates.min(by: { $0.key < $1.key }) {
      let trip = pick.trip, st = pick.stop
      let when: String
      if let d = day(st.checkInISO) {
        let days = cal.dateComponents([.day], from: today, to: d).day ?? 0
        if days <= 0 { when = "Staying now" }
        else if days == 1 { when = "Check-in tomorrow" }
        else if days < 15 { when = "Check-in in \(days) days" }
        else { when = "Check-in \(st.checkInLabel ?? "")" }
      } else if let n = trip.daysUntil {
        when = n == 0 ? "Today" : "In \(farWords(n))"
      } else {
        when = st.location
      }
      return HotelPick(id: st.id, name: st.name, stayOdds: st.stayOdds,
                       detail: "\(when) · \(trip.name)",
                       imageKey: st.imageKey, regionKey: st.regionKey ?? trip.regionKey, logoKey: st.logoKey)
    }
    return nil
  }

  var photoKeyValue: String? { photoKey(id: id, imageKey: imageKey) }
}

struct HotelScoreComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let entry: WatchComplicationEntry

  var body: some View {
    let top = HotelPick.chosen(entry)
    switch family {
    case .accessoryRectangular:
      HotelFace(odds: top?.stayOdds, logo: top?.logoKey, tag: "STAYODDS", name: top?.name ?? (entry.snapshot == nil ? "Open StayOdds on iPhone" : "Save a hotel"), detail: top?.detail ?? "Its score shows here")
    case .accessoryInline:
      FitInline(top?.name ?? "StayOdds", head: top?.stayOdds.map { "\($0)% " } ?? "", symbol: "star.fill")
    default:
      Gauge(value: Double(top?.stayOdds ?? 0), in: 0...100) {
        Text("ODDS")
      } currentValueLabel: {
        Text(top?.stayOdds.map { "\($0)%" } ?? "-").font(.system(size: 14, weight: .black, design: .rounded)).minimumScaleFactor(0.7).lineLimit(1)
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(brandOrange)
      .widgetLabel(curved(top?.name) ?? "StayOdds")
    }
  }
}

// MARK: N65 (Oliver 5 Dec): choose any hotel for the Hotel score complication, like the phone's Hotel Score widget.
// watchOS has no parameter editor for complications, so each choice is offered as its own recommendation in the face
// editor: "Next trip & near you" (automatic, as before), then your pinned hotels, trip hotels and saved hotels.

struct WatchHotelEntity: AppEntity {
  let id: String
  let name: String
  let location: String
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hotel"
  static var defaultQuery = WatchHotelQuery()
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(location)") }
}

struct WatchHotelQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [WatchHotelEntity] {
    WatchHotelChoices.all().filter { identifiers.contains($0.id) }
  }
  func suggestedEntities() async throws -> [WatchHotelEntity] { WatchHotelChoices.all() }
}

enum WatchHotelChoices {
  struct Choice { let id, name, location: String; let stayOdds: Int?; let imageKey, regionKey, logoKey: String? }
  /// pinned hotels first, then the hotels on your trips, then the rest of your saved hotels and the best near you
  static func hotels(_ s: StayOddsWidgetSnapshot?) -> [Choice] {
    guard let s else { return [] }
    func c(_ h: WidgetHotelSnapshot) -> Choice { Choice(id: h.id, name: h.name, location: h.location, stayOdds: h.stayOdds, imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey) }
    func c(_ t: WidgetTripStop) -> Choice {
      let base = t.id.components(separatedBy: "~r").first ?? t.id
      return Choice(id: base, name: t.name, location: t.location, stayOdds: t.stayOdds, imageKey: t.imageKey, regionKey: t.regionKey, logoKey: t.logoKey)
    }
    let pinned = Set(s.pinnedIds ?? [])
    let all: [Choice] = s.shortlist.filter { pinned.contains($0.id) }.map(c) + s.allTrips.flatMap { $0.stops.map(c) } + s.shortlist.map(c) + (s.nearby ?? []).map(c)
    var seen = Set<String>()
    return all.filter { seen.insert($0.id).inserted }
  }
  static func all() -> [WatchHotelEntity] {
    hotels(SnapshotStore.loadIfSynced()).prefix(20).map { WatchHotelEntity(id: $0.id, name: $0.name, location: $0.location) }
  }
}

struct WatchSelectHotelIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Choose a hotel"
  static var description = IntentDescription("Show one hotel's StayOdds score, or leave it empty for your next trip's hotel.")
  @Parameter(title: "Hotel") var hotel: WatchHotelEntity?
  init() {}
  init(hotel: WatchHotelEntity?) { self.hotel = hotel }
}

struct WatchHotelProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> WatchComplicationEntry { WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.loadIfSynced() ?? .placeholder) }
  func snapshot(for configuration: WatchSelectHotelIntent, in context: Context) async -> WatchComplicationEntry {
    WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.loadIfSynced() ?? (context.isPreview ? .placeholder : nil), pickedId: configuration.hotel?.id)
  }
  func timeline(for configuration: WatchSelectHotelIntent, in context: Context) async -> Timeline<WatchComplicationEntry> {
    let snap = SnapshotStore.loadIfSynced(); let now = Date()
    let entries = (0...12).map { WatchComplicationEntry(date: now.addingTimeInterval(Double($0) * 1800), snapshot: snap, slot: $0, pickedId: configuration.hotel?.id) }
    return Timeline(entries: entries, policy: .atEnd)
  }
  func recommendations() -> [AppIntentRecommendation<WatchSelectHotelIntent>] {
    [AppIntentRecommendation(intent: WatchSelectHotelIntent(hotel: nil), description: "Next trip & near you")]
      + WatchHotelChoices.all().prefix(12).map { AppIntentRecommendation(intent: WatchSelectHotelIntent(hotel: $0), description: Text($0.name)) }
  }
}

extension HotelPick {
  /// the hotel picked for this complication, else the automatic choice
  static func chosen(_ entry: WatchComplicationEntry) -> HotelPick? {
    if let id = entry.pickedId, let h = WatchHotelChoices.hotels(entry.snapshot).first(where: { $0.id == id }) {
      return HotelPick(id: h.id, name: h.name, stayOdds: h.stayOdds, detail: h.location, imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey)
    }
    return resolve(entry.snapshot, slot: entry.slot)
  }
}

struct HotelScoreComplication: Widget {
  let kind = "StayOddsWatchPinnedHotel"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: WatchSelectHotelIntent.self, provider: WatchHotelProvider()) { entry in
      let top = HotelPick.chosen(entry)
      HotelScoreComplicationView(entry: entry).facePhoto(photoKey: top?.photoKeyValue, regionKey: top?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: top?.photoKeyValue, regionKey: top?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Hotel score")
    .description("See any hotel's StayOdds score, or your next trip's hotel swapping with the best near you.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 3. Next leg: flight, seaplane, boat, train or drive

struct NextLegComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let entry: WatchComplicationEntry

  /// What it shows at a moment: a flight or a journey as the Flight board shows it, your hotel once you are there, or a journey more than a
  /// day away. Oliver 20 Dec: Next leg and Flight board should "say the same thing and show the same thing"
  enum Shows { case board(WidgetFlightBoard), hotel(WidgetTripStop, String?), far(WidgetFlightSnapshot?), way(WidgetFlightSnapshot, Date, Date) }
  /// "After the baggage, it should be hotel directions and information about the hotel" (Oliver 20 Dec)
  static func beltEnds(_ b: WidgetFlightBoard) -> Date { (b.landedAt.map { Date(timeIntervalSince1970: $0 / 1000) } ?? b.arriveDate).addingTimeInterval(45 * 60) }
  static func shows(_ entry: WatchComplicationEntry) -> Shows {
    let now = entry.date, s = entry.snapshot, trip = s?.upcomingTrip, next = s?.nextLeg(at: now)
    // down and off the board: your hotel until three hours after the landing, unless you fly on within half a day
    if next.map({ ($0.departureDate ?? now) > now.addingTimeInterval(12 * 3600) }) ?? true, let stop = trip?.stay(at: now),
       let down = (s?.legs ?? s?.flights ?? []).last(where: { l in
         guard l.cancelled != true, let f = s?.board(for: l)?.facts ?? l.facts, f.stage(at: now) == .over, let at = f.landedAt ?? f.arrive else { return false }
         return at <= now && now < at.addingTimeInterval(3 * 3600)
       }) { return .hotel(stop, down.arrivePlace ?? down.toCode) }
    guard let leg = next, let b = s?.board(for: leg)?.said(at: now) else { return .far(next) }
    // a boat, a train or a drive keeps its own look: the time to go, then the hotel once you are there
    if !leg.isFlight {
      if let a = leg.arrivalDate, now >= a, let stop = trip?.stay(at: now) { return .hotel(stop, leg.arrivePlace ?? leg.toCode) }
      if let d = leg.departureDate, let a = leg.arrivalDate, a > d, now >= d, now < a { return .way(leg, d, a) }
      return .far(leg)
    }
    let stage = b.moment(at: now)
    // landed: the belt, then the hotel you are going to
    if stage == .landed, now >= beltEnds(b), let stop = trip?.stay(at: now) { return .hotel(stop, leg.arrivePlace ?? leg.toCode) }
    if s?.flightBoard?.isSame(leg) == true || stage != .before || b.departDate.timeIntervalSince(now) < 24 * 3600 { return .board(b) }
    return .far(leg)
  }

  /// where a tap goes: the taxi card once the face shows your hotel (the address for the driver), otherwise the flight
  /// page, which has home's clock now (Oliver 20 Dec: the face opened on Trips; one link per widget, Apple's rule)
  static func link(_ entry: WatchComplicationEntry) -> URL? {
    if case .hotel = shows(entry) { return URL(string: "stayodds-watch://taxi") }
    return URL(string: "stayodds-watch://flights")
  }

  /// the country you land in behind the flight, then your hotel once you are there
  static func ground(_ entry: WatchComplicationEntry) -> (photo: String?, region: String?, ground: FaceGround) {
    let trip = entry.snapshot?.upcomingTrip
    switch shows(entry) {
    case .hotel: return (tripPhotoKey(entry.snapshot), trip?.regionKey, .photo)
    case .board(let b):
      let g = FlightBoardComplicationView.ground(b, entry)
      return (g.ground == .place ? nil : b.imageKey, g.region ?? (g.ground == .place ? nil : trip?.regionKey), g.ground)
    case .far(let leg): return (nil, leg?.regionKey ?? trip?.regionKey, .soft)
    case .way(let leg, _, _): return (nil, leg.regionKey ?? trip?.regionKey, .soft)
    }
  }

  var body: some View {
    switch Self.shows(entry) {
    case .board(let b): FlightBoardComplicationView(entry: entry, only: b)
    case .hotel(let stop, let place): LandedHotelComplication(stop: stop, place: place) // tap: the taxi card (link() above)
    case .way(let leg, let d, let a):
      let lands = leg.arriveLocal?.split(separator: " ").first.map(String.init) ?? ""
      InAirComplication(code: leg.flightCode, logoKey: leg.airlineLogoKey, fromCode: leg.fromCode ?? "", toCode: leg.toCode ?? "", lands: lands, home: homeLanding(leg, local: lands), delay: leg.arrivePlan == nil ? leg.delayMinutes : LandsLate.by(was: leg.arrivePlan, lands: lands, known: true, delay: leg.delayMinutes),
                        homeTz: leg.homeZoneIfAway, homeName: leg.homeName ?? "Home", depart: d, arrive: a, symbol: leg.symbolName, at: entry.date, plane: leg.plane, stage: a.timeIntervalSince(entry.date) <= 61 ? .landingNow : .air, ticks: true)
    case .far(let leg): beforeView(leg: leg, left: countdown(to: leg?.departureDate, from: entry.date, clock: leg?.isFlight == true ? leg?.departTime : nil))
    }
  }

  @ViewBuilder private func beforeView(leg: WidgetFlightSnapshot?, left: String?) -> some View {
    switch family {
    case .accessoryRectangular:
      let far = (leg?.departureDate).map { $0.timeIntervalSince(entry.date) >= 24 * 3600 } ?? true
      FlightFace(line: leg.map { [$0.fromCode?.isEmpty == false && $0.toCode?.isEmpty == false ? "\($0.fromCode!) to \($0.toCode!)" : $0.route, $0.terminal.map { terminalShort($0) }] } ?? ["Open StayOdds"],
                 more: [leg?.driveMinutes.map { "\($0) min drive" }, leg?.dateLabel, leg?.departTime, leg?.seat.map { "Seat \($0)" }, leg?.flightCode].map { $0?.isEmpty == false ? $0 : nil },
                 tz: leg?.homeZoneIfAway, home: leg?.homeName ?? "Home") { size in
        if let d = leg?.departureDate, d > entry.date, !far { bigTimer(entry.date, d, size, ticks: leg?.isFlight == false) } else { big(left ?? leg?.modeLabel ?? "Add a flight", size) }
      } side: { _ in AirlineMark(key: leg?.airlineLogoKey, symbol: leg?.symbolName ?? "airplane") } mid: { EmptyView() }
    case .accessoryInline:
      FitInline(leg?.route ?? "StayOdds", tail: left.map { " · \($0)" } ?? "", symbol: leg?.symbolName ?? "airplane")
    default:
      RoundFace(top: "", value: left ?? "-", symbol: leg?.symbolName ?? "airplane")
      .widgetLabel(curved(leg?.route) ?? "Next leg")
    }
  }
}

/// In the air, Next leg and Flight board show exactly the same thing, so nobody wonders which is right (Oliver 19 Dec on
/// LO 492: "they should both show the same information when flying... a little airplane... the time left"): the airline
/// logo (full colour) and a small plane, the flight number, the time left counting down, the route with the landing time
/// and the progress bar. The bar, ring and clock are Apple's timer views, so they move on their own all flight.
/// The one flight colour rule (lib/flightColors.ts): green on time, amber 15+ min late, red 45+ min late or cancelled
/// `known`: live data has said something. With only the timetable it is white, as in the app (N254)
func flightStatusTint(delay: Int?, cancelled: Bool? = nil, known: Bool = true) -> Color {
  if cancelled == true { return Color(red: 1.0, green: 0.318, blue: 0.278) }
  let d = delay ?? 0
  if d >= 45 { return Color(red: 1.0, green: 0.318, blue: 0.278) }
  if d >= 15 { return Color(red: 1.0, green: 0.639, blue: 0.102) }
  return known ? Color(red: 0.204, green: 0.780, blue: 0.435) : .white
}

struct InAirComplication: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let code: String
  let logoKey: String?
  let fromCode: String
  let toCode: String
  let lands: String
  /// the landing on the home clock with its name, "17:50 UK" (nil when it's the same as the local time)
  var home: String? = nil
  /// minutes late, for the status colour of the plane, flight number, clock, bar and ring (Oliver 19 Dec)
  var delay: Int? = nil
  /// home's clock, shown live when there's no separate home landing time (landing at home from abroad)
  var homeTz: TimeZone? = nil
  var homeName: String = "Home"
  let depart: Date
  let arrive: Date
  /// a boat or a train keeps its own sign; a flight's changes at take-off and landing (N354)
  var symbol: String? = nil
  /// the time this entry is drawn for: the plane sits where the flight is then (timelines add one every few minutes)
  var at: Date = Date()
  var plane: PlaneHeard? = nil
  /// waiting to take off, in the air, due or landing now (FlightFacts): the same words in every shape
  var stage: FlightStage = .air
  var unknown = false
  var known = true
  /// a boat or a drive: its seconds stay
  var ticks = false
  /// both landing times, never one alone (Oliver 19 Dec: "it should show both arrival times... also the UK time")
  private var landsLine: String { home.map { "\(lands) · \($0)" } ?? "lands \(lands)" }
  var body: some View {
    // green is good news, and "No news yet" is none
    let tint = flightStatusTint(delay: delay, known: known && !(unknown && stage == .due)), waits = stage == .waiting, due = lands.isEmpty || unknown ? "No news yet" : "Due \(lands)"
    switch family {
    case .accessoryRectangular:
      AirFace(from: at, to: arrive, tint: tint, lands: lands.isEmpty ? toCode : toCode.count == 3 ? "\(lands) \(toCode)" : lands, landsHome: home,
              route: fromCode.isEmpty ? (code.isEmpty ? "In the air" : code) : "\(fromCode) to \(toCode)", plane: waits || stage == .due ? nil : plane, tz: homeTz, home: homeName, stage: stage, unknown: unknown, code: code) {
        PlaneTrack(progress: waits ? 0 : unknown ? 0.5 : flightProgress(depart, arrive, at: at), tint: tint, symbol: symbol ?? FlightPart.at(at, depart, arrive, plane, waits: waits).symbol, mark: 0.64).frame(height: 15.5)
      }
    case .accessoryInline:
      switch stage {
      case .waiting: FitChoiceInline(["\(code) · Waiting to take off", "Waiting to take off", "On the ground"], symbol: "airplane.departure")
      case .landingNow: FitChoiceInline(["\(code) · Landing now", "Landing now"], symbol: "airplane.arrival")
      case .due: FitChoiceInline(unknown || lands.isEmpty ? ["\(code) · \(due)", due] : ["\(code) · due \(lands)\(home.map { " (\($0))" } ?? "")", "Due to land \(lands)", due], symbol: "airplane")
      default:
        if unknown || lands.isEmpty { FitChoiceInline(["\(code) · In the air", "In the air"], symbol: "airplane") }
        else { FitChoiceInline(["\(code) · lands \(lands)\(home.map { " (\($0))" } ?? "")", "\(code) · lands \(lands)", "Lands \(lands)"], symbol: "airplane") }
      }
    case .accessoryCorner:
      let icon = Image(systemName: waits ? "airplane.departure" : "airplane").font(.system(size: 16, weight: .bold))
      if stage == .air, !unknown {
        icon.widgetLabel { ProgressView(timerInterval: depart...max(depart.addingTimeInterval(1), arrive), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(tint) }
      } else { icon.widgetLabel(short(due)) }
    default:
      if stage == .air, !unknown {
        ProgressView(timerInterval: depart...max(depart.addingTimeInterval(1), arrive), countsDown: false) { Image(systemName: "airplane") } currentValueLabel: { ringed }
          .progressViewStyle(.circular).tint(tint)
          .widgetLabel { timeLeft(at, arrive, ticks: ticks) }
      } else {
        // the ring fills by itself only when the plane was heard to leave
        ProgressView(value: waits ? 0 : stage == .landingNow ? 1 : unknown ? 0.5 : flightProgress(depart, arrive, at: at)) { Image(systemName: "airplane") } currentValueLabel: { ringed }
          .progressViewStyle(.circular).tint(tint)
          .widgetLabel(short(due))
      }
    }
  }
  /// beside a round slot and in a corner, where 18 letters fit
  private func short(_ due: String) -> String { stage == .waiting ? "On the ground" : stage == .landingNow ? "Landing now" : stage == .due ? due : "In the air" }
  private var ringed: some View {
    VStack(spacing: -1) {
      Image(systemName: stage == .waiting ? "airplane.departure" : "airplane.arrival").font(.system(size: 11, weight: .black))
      if !lands.isEmpty, !unknown { Text(lands).font(.system(size: 13, weight: .black, design: .rounded)).lineLimit(1).minimumScaleFactor(0.75) }
    }
  }
}

/// "UK 01:05": home's clock, live, ticking on the face by itself (1.5.3, Oliver 20 Dec: home time visible at all times)
struct HomeClockNow: View {
  let tz: TimeZone
  let name: String
  var size: CGFloat = 17
  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 3) {
      Group {
        if #available(watchOS 11.0, *) { Text(.currentDate, format: WidgetFlightSnapshot.homeClockStyle(tz)) }
        else { Text(Date(), format: WidgetFlightSnapshot.homeClockStyle(tz)) }
      }
      .font(.system(size: size, weight: .black, design: .rounded)).monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.7).frame(width: size * 3.3, alignment: .trailing)
      Text(name).font(.system(size: 10.5, weight: .bold)).lineLimit(1).fixedSize()
    }
  }
}

/// how far through the flight `at` is, 0 to 1
func flightProgress(_ depart: Date, _ arrive: Date, at: Date) -> Double {
  let span = arrive.timeIntervalSince(depart)
  guard span > 0 else { return 0 }
  return min(1, max(0, at.timeIntervalSince(depart) / span))
}

/// the route line with the plane on it: flown part solid in the status colour, the rest dotted
struct PlaneTrack: View {
  let progress: Double
  let tint: Color
  var symbol = "airplane"
  /// the sign's size in its disc
  var mark: CGFloat = 0.6
  var body: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height, d = h
      let x = d / 2 + (w - d) * progress
      ZStack(alignment: .leading) {
        Path { p in p.move(to: CGPoint(x: 0, y: h / 2)); p.addLine(to: CGPoint(x: w, y: h / 2)) }
          .stroke(Color.white.opacity(0.35), style: StrokeStyle(lineWidth: 1.5, dash: [2.5, 2.5]))
        Capsule().fill(tint).frame(width: max(0, x), height: 3).offset(y: 0)
        Circle().fill(tint).frame(width: d, height: d)
          .overlay(Image(systemName: symbol).font(.system(size: d * mark, weight: .black)).foregroundStyle(.black))
          .position(x: x, y: h / 2)
      }
      .widgetAccentable()
    }
  }
}

/// "17:50 UK": the landing on the home clock, when it differs from the local one
func homeLanding(_ leg: WidgetFlightSnapshot?, local: String) -> String? {
  guard let h = leg?.arriveHome?.split(separator: " ").first.map(String.init), !h.isEmpty, h != local, let name = leg?.homeName, !name.isEmpty else { return nil }
  return "\(h) \(name)"
}

/// N95: landed. Your hotel takes over: its name and StayOdds score on its own photo.
struct LandedHotelComplication: View {
  @Environment(\.widgetFamily) var family
  let stop: WidgetTripStop
  let place: String?
  var body: some View {
    switch family {
    case .accessoryRectangular:
      HotelFace(odds: stop.stayOdds, logo: stop.logoKey, tag: place?.uppercased() ?? "YOUR HOTEL", name: stop.name, detail: "\(stop.nights) night\(stop.nights == 1 ? "" : "s")")
    case .accessoryInline:
      FitInline(stop.name, tail: stop.stayOdds.map { " · \($0)%" } ?? "", symbol: "bed.double.fill")
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Image(systemName: "bed.double.fill").font(.system(size: 11, weight: .bold))
          if let odds = stop.stayOdds { Text("\(odds)").font(.system(size: 15, weight: .black, design: .rounded)) }
        }
      }
      .widgetLabel(curved(stop.name) ?? "Your hotel")
    }
  }
}

struct NextLegComplication: Widget {
  let kind = "StayOddsWatchFlightStarlink"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider(flight: true)) { entry in
      let g = NextLegComplicationView.ground(entry)
      NextLegComplicationView(entry: entry).widgetURL(NextLegComplicationView.link(entry)).facePhoto(photoKey: g.photo, regionKey: g.region, ground: g.ground)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: g.photo, regionKey: g.region, ground: g.ground) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Next leg")
    .description("Count down to your next flight, seaplane, boat, train or drive.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 4. Best odds near you

struct NearMeComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let top = entry.snapshot?.nearby?.first
    switch family {
    case .accessoryRectangular:
      HotelFace(odds: top?.stayOdds, logo: nil, tag: "NEAR YOU", symbol: "location.fill", name: top?.name ?? "Open StayOdds nearby", detail: top?.location ?? "Turn on location in StayOdds")
    case .accessoryInline:
      FitInline(top?.name ?? "Best near you", head: top?.stayOdds.map { "\($0)% " } ?? "", symbol: "location.fill")
    default:
      Gauge(value: Double(top?.stayOdds ?? 0), in: 0...100) {
        Image(systemName: "location.fill")
      } currentValueLabel: {
        Text(top?.stayOdds.map { "\($0)%" } ?? "-").font(.system(size: 14, weight: .black, design: .rounded)).minimumScaleFactor(0.7).lineLimit(1)
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(brandOrange)
      .widgetLabel(curved(top?.name) ?? "Best near you")
    }
  }
}

struct NearMeComplication: Widget {
  let kind = "StayOddsWatchNearMe"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      NearMeComplicationView(entry: entry).facePhoto(photoKey: photoKey(id: entry.snapshot?.nearby?.first?.id, imageKey: entry.snapshot?.nearby?.first?.imageKey), regionKey: entry.snapshot?.nearby?.first?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: photoKey(id: entry.snapshot?.nearby?.first?.id, imageKey: entry.snapshot?.nearby?.first?.imageKey), regionKey: entry.snapshot?.nearby?.first?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Best near you")
    .description("See the highest-scoring hotel near you.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 5. Taxi card (1.3.5): one tap to the hotel in the local language, ready for the driver

/// The few taxi-card fields the complication needs from the iPhone's `watchExtras` (full model in StayOddsWatchApp.swift)
private struct TaxiExtrasEnvelope: Decodable {
  struct Stay: Decodable {
    let hotelId: String
    var localName: String? = nil
  }
  struct Extras: Decodable {
    var stays: [Stay]? = nil
  }
  let watchExtras: Extras?
}

/// Tonight's stay (same rule as the Watch app's WatchStay.current) and its local-script name
private enum TaxiStay {
  static let iso: DateFormatter = {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
  }()

  static func current(_ s: StayOddsWidgetSnapshot?, at now: Date) -> WidgetTripStop? {
    guard let t = s?.upcomingTrip, t.id != "trip_showcase_asia_maldives", !t.stops.isEmpty else { return nil }
    let today = iso.string(from: now)
    let cal = Calendar(identifier: .gregorian)
    if let tonight = t.stops.first(where: { st in
      guard let i = st.checkInISO, let d = iso.date(from: i), let o = cal.date(byAdding: .day, value: max(1, st.nights), to: d) else { return false }
      return i <= today && today < iso.string(from: o)
    }) { return tonight }
    return t.stops.first(where: { ($0.checkInISO ?? "") > today }) ?? t.stops.first
  }

  /// true on a day you're staying at (or arriving at) one of the trip's hotels
  static func onTrip(_ s: StayOddsWidgetSnapshot?, at now: Date) -> Bool {
    guard let st = current(s, at: now), let i = st.checkInISO, let d = iso.date(from: i),
          let o = Calendar(identifier: .gregorian).date(byAdding: .day, value: max(1, st.nights), to: d) else { return false }
    let today = iso.string(from: now)
    return i <= today && today <= iso.string(from: o)
  }

  static func localName(for id: String?) -> String? {
    guard let id, let raw = UserDefaults(suiteName: stayOddsAppGroup)?.string(forKey: stayOddsSnapshotKey),
          let data = raw.data(using: .utf8),
          let env = try? JSONDecoder().decode(TaxiExtrasEnvelope.self, from: data) else { return nil }
    return env.watchExtras?.stays?.first { $0.hotelId == id }?.localName.flatMap { $0.isEmpty ? nil : $0 }
  }
}

struct TaxiEntry: TimelineEntry {
  let date: Date
  let stop: WidgetTripStop?
  let localName: String?
  let relevance: TimelineEntryRelevance?
}

struct TaxiProvider: TimelineProvider {
  func placeholder(in context: Context) -> TaxiEntry {
    entry(at: Date(), snap: SnapshotStore.loadIfSynced())
  }

  private func entry(at date: Date, snap: StayOddsWidgetSnapshot?) -> TaxiEntry {
    let stop = TaxiStay.current(snap, at: date)
    // Smart Stack: high on the days you're at (or arriving at) a hotel, out of the way otherwise
    let score: Float = stop == nil ? 0 : (TaxiStay.onTrip(snap, at: date) ? 60 : 5)
    return TaxiEntry(date: date, stop: stop, localName: TaxiStay.localName(for: stop?.id), relevance: TimelineEntryRelevance(score: score))
  }

  func getSnapshot(in context: Context, completion: @escaping (TaxiEntry) -> Void) {
    completion(entry(at: Date(), snap: SnapshotStore.loadIfSynced()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TaxiEntry>) -> Void) {
    let snap = SnapshotStore.loadIfSynced()
    let now = Date()
    var entries = [entry(at: now, snap: snap)]
    // the hotel changes at midnight on a moving day
    if let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 1), matchingPolicy: .nextTime) {
      entries.append(entry(at: midnight, snap: snap))
    }
    completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(6 * 3600))))
  }
}

struct TaxiComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.showsWidgetContainerBackground) private var onCard
  let entry: TaxiEntry

  var body: some View {
    let stop = entry.stop
    switch family {
    case .accessoryRectangular:
      // in the Smart Stack it is a small white taxi card; on a face it takes the face's colours
      let ink: Color = onCard ? .black : .primary
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "car.fill").font(.system(size: 10, weight: .bold))
          Text("TAXI CARD").font(.system(size: 10.5, weight: .heavy))
          Spacer(minLength: 2)
          if let key = stop?.logoKey, let logo = WatchPhotos.logo(key) {
            let aspect = logo.size.height > 0 ? max(0.2, logo.size.width / logo.size.height) : 3
            let w = min(11 * aspect, 44)
            Image(uiImage: logo).renderingMode(.template).resizable().scaledToFit()
              .frame(width: w, height: w / aspect)
              .foregroundStyle(ink.opacity(0.8))
          }
        }
        .foregroundStyle(onCard ? Color(red: 0.898, green: 0.325, blue: 0.180) : orange)
        Fit(entry.localName ?? stop?.name ?? "Your hotel", 16, .heavy, least: 0.6)
          .foregroundStyle(ink)
        Fit(stop.map { entry.localName != nil ? $0.name : $0.location } ?? "Add a trip on iPhone", 11, .semibold)
          .foregroundStyle(onCard ? Color.black.opacity(0.6) : .secondary)
      }
    case .accessoryInline:
      FitInline(stop?.name ?? "card", head: stop == nil ? "Taxi " : "Taxi to ", symbol: "car.fill", plain: "hotel")
    case .accessoryCorner:
      Image(systemName: "car.fill")
        .font(.system(size: 20, weight: .bold))
        .widgetLabel(curved(stop?.name) ?? "Taxi card")
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Image(systemName: "car.fill").font(.system(size: 16, weight: .bold))
          Text("TAXI").font(.system(size: 8, weight: .heavy))
        }
      }
      .widgetLabel(curved(stop?.name) ?? "Taxi card")
    }
  }
}

struct TaxiCardComplication: Widget {
  let kind = "StayOddsWatchTaxiCard"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: TaxiProvider()) { entry in
      TaxiComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://taxi"))
        .containerBackground(for: .widget) { Color.white }
        .realInPlaceholder()
    }
    .configurationDisplayName("Taxi card")
    .description("Show your hotel to a taxi driver in the local language, in one tap.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - Trip weather (1.4.2): the weather at the hotel you're at, or the next one

struct TripWeatherComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let wx = entry.snapshot?.tripWeather
    let stop = wx?.current(entry.date)
    let day = (wx != nil && stop != nil) ? wx!.daysAhead(stop!, entry.date).first : nil
    let sym = day.map { WxLook.symbol($0.code) } ?? "cloud.sun.fill"
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: sym).symbolRenderingMode(.multicolor).font(.system(size: 15, weight: .semibold)) // a set size: without one it grew with the text size
          Fit(stop?.place ?? "Trip weather", 14, .black, least: 0.7)
          Spacer(minLength: 2)
          if let d = day, let wx { Text(wx.temp(d.hi)).font(.system(size: 16, weight: .black, design: .rounded)) }
        }
        if let d = day, let wx {
          Fit(WxLook.words(d.code), 12, .semibold).foregroundStyle(orange)
          // the next days in one line: "Fri 36° Sat 35°"
          let next = wx.daysAhead(stop!, entry.date).dropFirst().prefix(2).map { "\(WxLook.dayLetter($0.date)) \(wx.temp($0.hi))" }.joined(separator: " · ")
          SpreadLine(text: next.isEmpty ? "H:\(wx.temp(d.hi)) · L:\(wx.temp(d.lo))" : next, weight: .semibold).foregroundStyle(.primary.opacity(0.85))
        } else {
          FitLine(text: "Open StayOdds on iPhone", weight: .semibold).foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      FitInline(stop?.place ?? "Trip", tail: day.flatMap { d in wx.map { " " + $0.temp(d.hi) } } ?? "", symbol: sym)
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Image(systemName: sym).symbolRenderingMode(.multicolor).font(.system(size: 13, weight: .semibold))
          Text(day.flatMap { d in wx.map { $0.temp(d.hi) } } ?? "–").font(.system(size: 16, weight: .black, design: .rounded)).minimumScaleFactor(0.6)
        }
      }
      .widgetLabel(curved(stop?.place) ?? "Trip weather")
    }
  }
}

struct TripWeatherComplication: Widget {
  let kind = "StayOddsWatchTripWeather"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchComplicationProvider()) { entry in
      let stop = entry.snapshot?.tripWeather?.current(entry.date)
      TripWeatherComplicationView(entry: entry).facePhoto(photoKey: stop?.imageKey, regionKey: stop?.regionKey).containerBackground(for: .widget) { ComplicationBackdrop(photoKey: stop?.imageKey, regionKey: stop?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Trip weather")
    .description("See the weather at your hotel today, or at the next one on your trip.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 1.4.2 complications: top pick, flight board, head to head, passport, price watch, packing
// They share one provider whose placeholder is filled with each feature's sample data (the plain .placeholder snapshot
// has no flight board, compare, passport, price watch or packing), so the face gallery never shows them empty.

extension StayOddsWidgetSnapshot {
  /// .placeholder plus every 1.4.2 sample, for gallery placeholders only (never once the iPhone has synced)
  static var watchSample: StayOddsWidgetSnapshot {
    var s = StayOddsWidgetSnapshot.placeholder
    s.flightBoard = .sample
    if s.shortlist.count >= 2 { s.compare = WidgetCompareSnapshot(a: s.shortlist[0], b: s.shortlist[1]) }
    s.passport = .sample
    s.windowSeat = .sample
    s.priceWatch = .sample
    s.packing = .sample
    return s
  }
}

struct WatchExtrasProvider: TimelineProvider {
  /// the flight board ranks itself first in the Smart Stack while you travel
  var flight = false
  func placeholder(in context: Context) -> WatchComplicationEntry {
    WatchComplicationEntry(date: Date(), snapshot: SnapshotStore.loadIfSynced() ?? .watchSample)
  }

  func getSnapshot(in context: Context, completion: @escaping (WatchComplicationEntry) -> Void) {
    let snap = SnapshotStore.loadIfSynced() ?? (context.isPreview ? .watchSample : nil)
    completion(WatchComplicationEntry(date: Date(), snapshot: snap))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WatchComplicationEntry>) -> Void) {
    Task { completion(line(await WatchNews.shared.snapshot())) }
  }
  private func line(_ snap: StayOddsWidgetSnapshot?) -> Timeline<WatchComplicationEntry> {
    let now = Date()
    return Timeline(entries: pictures(now, snap, flight: flight), policy: .after(WatchNews.next(snap, now) ?? now.addingTimeInterval(6 * 3600)))
  }
}

/// "£7,349"; "£12k" when `short` and it's 10,000 or more
private func money(_ symbol: String, _ v: Int, short: Bool = false) -> String {
  if short && v >= 10_000 { return "\(symbol)\(Int((Double(v) / 1000).rounded()))k" }
  let f = NumberFormatter()
  f.numberStyle = .decimal
  f.locale = Locale(identifier: "en_GB")
  return symbol + (f.string(from: NSNumber(value: v)) ?? "\(v)")
}

/// "97%", or "-" with no score (no dashes beyond a hyphen in what the face shows)
private func score(_ v: Int?) -> String { v.map { "\($0)%" } ?? "-" }

/// "41,260"
private func grouped(_ v: Int) -> String {
  let f = NumberFormatter()
  f.numberStyle = .decimal
  f.locale = Locale(identifier: "en_GB")
  return f.string(from: NSNumber(value: v)) ?? "\(v)"
}

/// "20 to 24 Jan" (or "28 Jan to 2 Feb") from two yyyy-MM-dd dates
private func stayDates(_ inISO: String, _ outISO: String) -> String? {
  let p = DateFormatter()
  p.locale = Locale(identifier: "en_US_POSIX")
  p.timeZone = TimeZone(identifier: "UTC")
  p.dateFormat = "yyyy-MM-dd"
  guard let a = p.date(from: inISO), let b = p.date(from: outISO) else { return nil }
  let o = DateFormatter()
  o.locale = Locale(identifier: "en_GB")
  o.timeZone = TimeZone(identifier: "UTC")
  o.dateFormat = "d MMM"
  let cal = Calendar(identifier: .gregorian)
  if cal.component(.month, from: a) == cal.component(.month, from: b) {
    o.dateFormat = "d"
    let first = o.string(from: a)
    o.dateFormat = "d MMM"
    return "\(first) to \(o.string(from: b))"
  }
  return "\(o.string(from: a)) to \(o.string(from: b))"
}

// MARK: Top pick: the best-scoring hotel on your shortlist

private func topPick(_ s: StayOddsWidgetSnapshot?) -> WidgetHotelSnapshot? {
  s?.shortlist.max { ($0.stayOdds ?? -1) < ($1.stayOdds ?? -1) }
}

struct TopPickComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let entry: WatchComplicationEntry

  var body: some View {
    let h = topPick(entry.snapshot)
    switch family {
    case .accessoryRectangular:
      HotelFace(odds: h?.stayOdds, logo: h?.logoKey, tag: "TOP PICK", symbol: "crown.fill", name: h?.name ?? (entry.snapshot == nil ? "Open StayOdds on iPhone" : "Save a hotel"),
                detail: h.map { [$0.location, $0.awardLabel].compactMap { $0 }.joined(separator: " · ") } ?? "Your best one shows here")
    case .accessoryInline:
      FitInline(h?.name ?? "Top pick", head: h.map { "\(score($0.stayOdds)) " } ?? "", symbol: "crown.fill")
    default:
      Gauge(value: Double(h?.stayOdds ?? 0), in: 0...100) {
        Image(systemName: "crown.fill")
      } currentValueLabel: {
        Text(h?.stayOdds.map { "\($0)%" } ?? "-").font(.system(size: 14, weight: .black, design: .rounded)).minimumScaleFactor(0.7).lineLimit(1)
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(brandOrange)
      .widgetLabel(curved(h?.name) ?? "Top pick")
    }
  }
}

struct TopPickComplication: Widget {
  let kind = "StayOddsWatchTopPick"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      let h = topPick(entry.snapshot)
      let key = photoKey(id: h?.id, imageKey: h?.imageKey)
      TopPickComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://shortlist"))
        .facePhoto(photoKey: key, regionKey: h?.regionKey)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: key, regionKey: h?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Top pick")
    .description("See the best-scoring hotel on your shortlist and its StayOdds score.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Flight board: gate, delay and status of the next or current flight, as the tent board shows it

private let boardGreen = Color(red: 0.204, green: 0.780, blue: 0.435)
private let boardRed = Color(red: 1.0, green: 0.318, blue: 0.278)

/// the airline's own logo on a small white plate; the journey's symbol on tinted faces or without a logo
private struct AirlineMark: View {
  @Environment(\.widgetRenderingMode) private var mode
  let key: String?, symbol: String
  var body: some View {
    if mode == .fullColor, let logo = WatchPhotos.logo(key) {
      Image(uiImage: logo).resizable().scaledToFit().frame(maxWidth: 48, maxHeight: 12).fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 5).padding(.vertical, 1.5).background(Capsule().fill(Color.white))
    } else {
      Image(systemName: symbol).font(.system(size: 14, weight: .bold))
    }
  }
}

private extension WidgetFlightBoard {
  /// the gate it had before, when it was changed
  var oldGate: String? { gateWas.flatMap { $0.isEmpty || $0 == gate ? nil : $0 } }
  func ground(at now: Date) -> FaceGround {
    let st = moment(at: now)
    if st == .landed { return baggage == nil ? .soft : .teal }
    guard st == .before || st == .boarding, gate != nil else { return .soft }
    return oldGate == nil ? .teal : .care
  }
}

/// the flight on the board at this moment: for an hour after landing, or until the next one is due
private func boardFlight(_ entry: WatchComplicationEntry) -> WidgetFlightBoard? { entry.snapshot?.board(at: entry.date)?.said(at: entry.date) }

private struct BoardStatus {
  let words: String
  let color: Color
  let symbol: String
  init(_ b: WidgetFlightBoard, at now: Date) {
    let stage = b.moment(at: now)
    if stage == .cancelled { words = "Cancelled"; color = boardRed; symbol = "xmark.octagon.fill"; return }
    if stage == .diverted { words = b.divertedTo.map { "Diverted to \($0)" } ?? "Diverted"; color = orange; symbol = "arrow.triangle.turn.up.right.diamond.fill"; return }
    // a boat, seaplane, train or car (1.4.2: the board shows your next journey of any kind) in its own words and symbol
    if !b.isFlight {
      switch stage {
      case .landed, .over: words = "Arrived"; color = boardGreen; symbol = "checkmark.circle.fill"
      case .boarding: words = b.mode == "train" ? "Leaving soon" : "Boarding"; color = orange; symbol = b.symbolName
      // nothing has said so: no "On time", no flight colour (N254)
      case .before: words = b.liveKnown == true ? "On time" : "Scheduled"; color = b.liveKnown == true ? boardGreen : .white; symbol = b.symbolName
      default: words = b.mode == "boat" ? "At sea" : b.mode == "seaplane" ? "In the air" : "On the way"; color = boardGreen; symbol = b.symbolName
      }
      return
    }
    switch stage {
    case .landed, .over:
      words = b.baggage.map { "Landed · Belt \($0)" } ?? "Landed"; color = flightStatusTint(delay: b.lateNow(.landed)); symbol = "airplane.arrival"
    case .air:
      words = "In the air"; color = flightStatusTint(delay: b.lateNow(stage)); symbol = "airplane"
    case .waiting:
      words = "Waiting to take off"; color = .white; symbol = "airplane.departure"
    case .landingNow:
      words = "Landing now"; color = flightStatusTint(delay: b.lateNow(stage)); symbol = "airplane.arrival"
    case .due:
      words = b.arriveUnknown == true ? "No news yet" : "Due \(b.arriveTime ?? "to land")"; color = .white; symbol = "airplane"
    case .boarding:
      words = "Boarding"; color = orange; symbol = "figure.walk"
    default:
      if let d = b.delayMinutes, d >= 5 {
        words = "Delayed \(d >= 60 ? "\(d / 60)h \(d % 60)m" : "\(d)m")"; color = orange; symbol = "clock.badge.exclamationmark"
      } else if b.liveKnown != true {
        // only the timetable so far: no guess, no flight colour (N254)
        words = "Scheduled"; color = .white; symbol = "airplane.departure"
      } else {
        words = "On time"; color = boardGreen; symbol = "airplane.departure"
      }
    }
  }
}

struct FlightBoardComplicationView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
  let entry: WatchComplicationEntry

  /// Next leg draws its own flight with it
  var only: WidgetFlightBoard? = nil

  private static func leg(_ b: WidgetFlightBoard, _ entry: WatchComplicationEntry) -> WidgetFlightSnapshot? { (entry.snapshot?.legs ?? entry.snapshot?.flights ?? []).first { b.isSame($0) } }
  /// from its leaving time until it is down, as one picture with the plane on its line
  private static func up(_ b: WidgetFlightBoard, _ stage: FlightStage) -> Bool { b.isFlight && [.waiting, .air, .due, .landingNow].contains(stage) }

  /// what the flight stands on; in the air the same photo as Next leg
  static func ground(_ entry: WatchComplicationEntry) -> (region: String?, ground: FaceGround) {
    boardFlight(entry).map { ground($0, entry) } ?? (nil, .soft)
  }
  static func ground(_ b: WidgetFlightBoard, _ entry: WatchComplicationEntry) -> (region: String?, ground: FaceGround) {
    let stage = b.moment(at: entry.date), leg = leg(b, entry)
    if up(b, stage) { return (FlightPart.at(entry.date, b.departDate, b.arriveDate, b.plane, waits: stage == .waiting).photo(from: leg?.fromRegionKey, to: leg?.regionKey ?? b.regionKey), .place) }
    return (b.regionKey ?? leg?.regionKey, b.ground(at: entry.date))
  }

  var body: some View {
    if let b = only ?? boardFlight(entry) {
      board(b, status: BoardStatus(b, at: entry.date))
    } else {
      empty
    }
  }

  @ViewBuilder private func board(_ b: WidgetFlightBoard, status: BoardStatus) -> some View {
    let stage = b.moment(at: entry.date), leg = Self.leg(b, entry)
    // the home landing comes from the same flight in the trip's legs, else from the board
    let home = leg.flatMap { homeLanding($0, local: b.arriveTime ?? "") } ?? (leg == nil ? b.landsAtHome : nil)
    if Self.up(b, stage) {
      // the same as Next leg in the air (Oliver 19 Dec)
      InAirComplication(code: b.flightCode, logoKey: b.airlineLogoKey, fromCode: b.fromCode, toCode: b.toCode,
                        lands: b.arriveTime ?? "", home: home, delay: b.lateNow(stage), homeTz: leg?.homeZoneIfAway, homeName: leg?.homeName ?? "Home",
                        depart: b.departDate, arrive: b.arriveDate, at: entry.date, plane: b.plane, stage: stage, unknown: b.arriveUnknown == true, known: b.liveKnown == true || (b.delayMinutes ?? 0) >= 5)
    } else {
      boardBody(b, status: status, stage: stage, home: home, leg: leg)
    }
  }

  @ViewBuilder private func boardBody(_ b: WidgetFlightBoard, status: BoardStatus, stage: FlightStage, home: String?, leg: WidgetFlightSnapshot?) -> some View {
    let gate = b.gate.map { "Gate \($0)" }
    switch family {
    case .accessoryRectangular:
      let route = "\(b.fromCode) to \(b.toCode)", times = [b.departTime, b.arriveTime].compactMap { $0 }.joined(separator: " to ")
      let late = b.cancelled == true ? nil : b.delayMinutes.flatMap { $0 >= 5 ? ($0 >= 60 ? "\($0 / 60)h \($0 % 60)m late" : "\($0) min late") : nil }
      let term = b.terminal.map { terminalShort($0) }, seat = b.seat.map { "Seat \($0)" }, drive = b.driveMinutes.flatMap { $0 > 0 ? "\($0) min drive" : nil }
      let soon = b.departDate.timeIntervalSince(entry.date) < 24 * 3600
      if b.cancelled == true {
        FlightFace(line: [route, b.flightCode], more: ["Check the airline app"]) { big("Cancelled", $0).foregroundStyle(boardRed) } side: { _ in EmptyView() } mid: { EmptyView() }
      } else if stage == .diverted {
        FlightFace(line: [b.divertedTo.map { "Now to \($0)" } ?? route, b.flightCode], more: ["Check the airline app"]) { big("Diverted", $0) } side: { _ in AirlineMark(key: b.airlineLogoKey, symbol: b.symbolName) } mid: { EmptyView() }
      } else if stage == .landed {
        // home's time stands beside the route, or the smallest watch had no room for it
        // nobody heard it land: no time and no belt, and home's clock as it is now
        let guess = b.assumed(at: entry.date), home = guess ? nil : home, beside = b.baggage == nil && b.hotelName == nil ? home : nil
        FlightFace(line: b.baggage == nil ? [b.hotelName ?? route, beside] : ["Bags", b.hotelName ?? route],
                   more: [beside == nil ? home : nil, b.arriveTerminal.map { terminalShort($0) }, b.hotelName == nil ? nil : route, b.flightCode], tz: guess ? leg?.homeZoneIfAway : nil, home: leg?.homeName ?? "Home", trimLast: b.baggage != nil && b.hotelName != nil) { size in
          if let belt = b.baggage { big(belt, size + 4) } else { big(status.words, size).foregroundStyle(status.color) }
        } side: { size in
          if b.baggage != nil { Text(b.isFlight ? "Landed" : "Arrived") } else { AirlineMark(key: b.airlineLogoKey, symbol: b.symbolName) }
          if let at = b.arriveTime { Text(at).font(.system(size: size + 3, weight: .black, design: .rounded)) }
        } mid: { EmptyView() }
      } else if stage == .air {
        // a boat, a train or a car on its way: a countdown only when its arrival is known
        FlightFace(line: [route], more: [b.arriveUnknown == true ? nil : b.arriveTime.map { "Arrives \($0)" }, b.flightCode]) { size in
          if b.arriveUnknown == true { big(status.words, size) } else { bigTimer(entry.date, b.arriveDate, size) }
        } side: { _ in AirlineMark(key: b.airlineLogoKey, symbol: b.symbolName) } mid: {
          if b.arriveUnknown != true { PlaneTrack(progress: b.progress(at: entry.date), tint: boardGreen, symbol: b.symbolName).frame(height: 12).padding(.vertical, 1) }
        }
      } else if let g = b.gate {
        // the gate first and biggest, then the seat; the drive to the airport leads the small line (Oliver 20 Dec)
        // N357: it says "Boarding" too, as the card in the Smart Stack does (Oliver, 1 Jan 2027: "they shouldn't say different things")
        let now = stage == .boarding ? status.words : nil
        FlightFace(line: b.oldGate.map { ["New gate", "was \($0)", now == nil ? seat : nil] } ?? ["Gate", now, now == nil ? late : nil, term, seat],
                   more: [b.oldGate == nil ? nil : now, b.oldGate == nil && now == nil ? nil : late, drive, b.oldGate == nil ? nil : term, route, times, b.flightCode]) { big(g, $0 + 4) } side: { size in
          if soon { LeavesSide(from: entry.date, to: b.departDate, clock: b.departTime, size: size) } else { Text("Leaves in"); Text(countdown(to: b.departDate, from: entry.date) ?? "") }
        } mid: { EmptyView() }
      } else {
        // boarding is said on the second line, which every size of watch keeps
        let now = stage == .boarding ? status.words : nil
        FlightFace(line: [route, now ?? term], more: [now == nil ? nil : term, drive, times, seat, b.flightCode, late == nil && now == nil ? status.words : nil]) { size in
          Group { if soon { bigTimer(entry.date, b.departDate, size) } else { big(countdown(to: b.departDate, from: entry.date) ?? status.words, size) } }
            .foregroundStyle((b.delayMinutes ?? 0) >= 15 ? AnyShapeStyle(flightStatusTint(delay: b.delayMinutes)) : AnyShapeStyle(.primary))
        } side: { _ in
          if let late { Text(late).foregroundStyle((b.delayMinutes ?? 0) >= 15 ? AnyShapeStyle(flightStatusTint(delay: b.delayMinutes)) : AnyShapeStyle(.primary)) } else { Text("Leaves in") }
          AirlineMark(key: b.airlineLogoKey, symbol: b.symbolName)
        } mid: { EmptyView() }
      }
    case .accessoryInline:
      // N357: "Boarding · Gate D22" in the last 45 minutes
      let gate = stage == .before || stage == .boarding ? gate : nil
      let says = gate.map { stage == .boarding ? "\(status.words) · \($0)" : $0 } ?? status.words
      FitChoiceInline(["\(b.flightCode) · \(says)", says, gate ?? status.words, b.flightCode], symbol: status.symbol)
    default:
      if stage == .air {
        ProgressView(timerInterval: b.departDate...max(b.departDate.addingTimeInterval(1), b.arriveDate), countsDown: false) {
          Image(systemName: b.symbolName)
        } currentValueLabel: {
          Image(systemName: b.symbolName).font(.system(size: 13, weight: .bold))
        }
        .progressViewStyle(.circular).tint(boardGreen)
        .widgetLabel(b.arriveUnknown == true ? status.words : "\(b.flightCode) arrives \(b.arriveTime ?? "")")
      } else {
        Group {
          if stage == .cancelled || stage == .diverted { ZStack { AccessoryWidgetBackground(); Image(systemName: status.symbol).font(.system(size: 20, weight: .bold)).foregroundStyle(status.color) } }
          else if stage == .landed { RoundFace(top: "BAGS", value: b.baggage ?? b.arriveTime ?? "Landed", symbol: b.baggage == nil ? status.symbol : nil) }
          else if let g = b.gate, g.count <= 4 { RoundFace(top: "GATE", value: g) }
          else { RoundFace(top: "", value: countdown(to: b.departDate, from: entry.date, clock: b.departTime) ?? "-", symbol: b.isFlight ? "airplane.departure" : b.symbolName) }
        }
        .widgetLabel(stage == .diverted ? status.words : "\(b.flightCode) · \(status.words)")
      }
    }
  }

  @ViewBuilder private var empty: some View {
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        big("No flight", 24)
        FitLine(text: entry.snapshot == nil ? "Open StayOdds on iPhone" : "Add one in StayOdds", size: 12, weight: .semibold)
      }
    case .accessoryInline:
      Label("No flights today", systemImage: "airplane")
    default:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "airplane").font(.system(size: 18, weight: .bold))
      }
      .widgetLabel("Flight board")
    }
  }
}

struct FlightBoardComplication: Widget {
  let kind = "StayOddsWatchFlightBoard"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider(flight: true)) { entry in
      let b = boardFlight(entry), g = FlightBoardComplicationView.ground(entry)
      FlightBoardComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://flights"))
        .facePhoto(photoKey: b?.imageKey, regionKey: g.region, ground: g.ground)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: b?.imageKey, regionKey: g.region, ground: g.ground) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Flight board")
    .description("Track your flight's gate, delays and status from boarding to the baggage belt.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Head to head: the two hotels you last compared

private func shortName(_ name: String) -> String {
  var n = name
  for p in ["The ", "Four Seasons Resort ", "Four Seasons "] where n.hasPrefix(p) && n.count > p.count + 3 { n = String(n.dropFirst(p.count)) }
  return n.components(separatedBy: ",").first ?? n
}

struct CompareComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let c = entry.snapshot?.compare
    let sa = c?.a.stayOdds ?? 0, sb = c?.b.stayOdds ?? 0
    // the winner leads; a tie keeps the order you compared them in and highlights neither
    let first = c.map { sb > sa ? $0.b : $0.a }
    let second = c.map { sb > sa ? $0.a : $0.b }
    let tie = sa == sb
    let far = c?.apart(miles: entry.snapshot?.miles ?? (Locale.current.measurementSystem != .metric))
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "scalemass.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          Text("HEAD TO HEAD").font(.system(size: 11, weight: .heavy)).foregroundStyle(orange).fixedSize()
          Spacer(minLength: 2)
          // how far apart they are (1.6.6+); without positions, the winning margin
          if let far {
            ViewThatFits(in: .horizontal) {
              Text("\(far) apart").fixedSize()
              Text(far).fixedSize()
              Text(far).lineLimit(1).minimumScaleFactor(0.6)
            }
            .font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.primary.opacity(0.85))
          }
          else if c != nil && !tie { Text("+\(abs(sa - sb))").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.primary.opacity(0.85)) }
        }
        if let first, let second {
          row(first, winner: !tie)
          row(second, winner: false).foregroundStyle(.primary.opacity(0.85))
        } else {
          Fit("Compare two hotels", 13, .bold)
          FitLine(text: entry.snapshot == nil ? "Open StayOdds on iPhone" : "Tap Compare on any hotel", weight: .semibold).foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      if let first, let second {
        FitInline(shortName(first.name), tail: " \(score(first.stayOdds)) v \(score(second.stayOdds))", symbol: "scalemass.fill")
      } else {
        Label("Head to head", systemImage: "scalemass.fill")
      }
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(first?.stayOdds.map { "\($0)" } ?? "-").font(.system(size: 16, weight: .black, design: .rounded))
            .foregroundStyle(tie ? Color.primary : orange).widgetAccentable()
          Text(second.map { "v \($0.stayOdds.map { "\($0)" } ?? "-")" } ?? "v -").font(.system(size: 11, weight: .bold, design: .rounded))
            .foregroundStyle(.secondary)
        }
      }
      .widgetLabel(first.map { (tie ? "Dead heat" : "\(curved(shortName($0.name), less: 5) ?? "") wins") } ?? "Head to head")
    }
  }

  @ViewBuilder private func row(_ h: WidgetHotelSnapshot, winner: Bool) -> some View {
    HStack(spacing: 3) {
      if winner { Image(systemName: "crown.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange).widgetAccentable() }
      Fit(shortName(h.name), 12.5, winner ? .bold : .semibold)
      Spacer(minLength: 2)
      Text(score(h.stayOdds)).font(.system(size: 13, weight: .black, design: .rounded))
        .foregroundStyle(winner ? orange : Color.secondary)
    }
  }
}

struct CompareComplication: Widget {
  let kind = "StayOddsWatchCompare"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      let c = entry.snapshot?.compare
      let win = c.map { ($0.b.stayOdds ?? 0) > ($0.a.stayOdds ?? 0) ? $0.b : $0.a }
      let key = photoKey(id: win?.id, imageKey: win?.imageKey)
      CompareComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://compare"))
        .facePhoto(photoKey: key, regionKey: win?.regionKey)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: key, regionKey: win?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Head to head")
    .description("See the two hotels you last compared, their StayOdds scores and how far apart they are.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Passport: your flights this year

private func lapsText(_ laps: Double) -> String {
  laps >= 10 ? "\(Int(laps.rounded()))" : String(format: "%.1f", laps)
}

struct PassportComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let p = entry.snapshot?.passport
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "globe.europe.africa.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          FitChoice([p.map { "PASSPORT \(String($0.year))" }, "PASSPORT"], 11, .heavy).foregroundStyle(orange)
          Spacer(minLength: 2)
          if let p { Text("\(lapsText(p.laps))×").font(.system(size: 13, weight: .black, design: .rounded)).fixedSize().layoutPriority(1).widgetAccentable() }
        }
        if let p {
          SpreadLine(text: "\(p.flights) flight\(p.flights == 1 ? "" : "s") · \(grouped(p.miles)) mi", size: 13, weight: .bold)
          SpreadLine(text: "\(lapsText(p.laps)) laps of the world · \(p.hours) h · \(p.airports) airports", weight: .semibold).foregroundStyle(.secondary)
        } else {
          Fit("Your year in flights", 13, .bold)
          FitLine(text: entry.snapshot == nil ? "Open StayOdds on iPhone" : "Add a flight in StayOdds", weight: .semibold).foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      FitChoiceInline([p.map { "\($0.flights) flights · \(grouped($0.miles)) mi" }, p.map { "\(grouped($0.miles)) mi" }, "Passport"], symbol: "globe.europe.africa.fill")
    default:
      // the ring fills towards your next whole lap of the world (1.7 laps = a ring out of 2)
      let laps = p?.laps ?? 0
      Gauge(value: laps, in: 0...max(1, laps.rounded(.up))) {
        Image(systemName: "globe.europe.africa.fill")
      } currentValueLabel: {
        Text(p.map { lapsText($0.laps) } ?? "-").font(.system(size: 15, weight: .black, design: .rounded))
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(brandOrange)
      .widgetLabel(p.map { "\($0.flights) flights in \(String($0.year))" } ?? "Passport")
    }
  }
}

struct PassportComplication: Widget {
  let kind = "StayOddsWatchPassport"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      PassportComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://flights"))
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: nil) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Passport")
    .description("Track your flights, miles and laps of the world this year.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Window seat: which side of the plane to sit on for the next flight (1.7.0)

struct WindowSeatComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    // gone when the flight is down or will not go; a late one keeps it until it has landed
    let w = entry.snapshot?.windowSeat.flatMap { w -> WidgetWindowSeat? in
      let bare = { (x: String) in x.replacingOccurrences(of: " ", with: "").uppercased() }
      let leg = (entry.snapshot?.legs ?? entry.snapshot?.flights ?? []).first { bare($0.flightCode) == bare(w.flight) && $0.fromCode == w.from && abs(($0.arrivalEpochMs ?? w.arrMs) - w.arrMs) < 12 * 3_600_000 }
      guard let f = leg.flatMap({ entry.snapshot?.board(for: $0)?.facts }) else { return w.arrive > entry.date ? w : nil }
      return [.landed, .cancelled, .over].contains(f.stage(at: entry.date)) ? nil : w
    }
    let first = w?.see.first
    let symbol = first?.symbol ?? "airplane"
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: symbol).font(.system(size: 12, weight: .bold)).foregroundStyle(orange)
          Fit(w?.title ?? "Window seat", 13, .heavy).foregroundStyle(orange).widgetAccentable()
        }
        Fit(first?.name ?? "Which side to sit on", 14, .bold)
        SpreadLine(text: w.map { [first?.time ?? "", $0.flight].filter { !$0.isEmpty }.joined(separator: " · ") } ?? (entry.snapshot == nil ? "Open StayOdds on iPhone" : "Add a flight in StayOdds"), weight: .semibold).foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    case .accessoryInline:
      FitChoiceInline([w.flatMap { w in first.map { "\(w.short): \($0.name)" } }, w?.title, w?.short, w == nil ? "Window seat" : nil], symbol: symbol)
    default:
      VStack(spacing: 1) {
        Image(systemName: symbol).font(.system(size: 15, weight: .bold)).foregroundStyle(orange)
        if let w {
          Image(systemName: w.arrow).font(.system(size: 14, weight: .black))
          .widgetAccentable()
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(w.map { "\($0.title), \(first?.name ?? "")" } ?? "Window seat")
      .widgetLabel(FitWords.within(first?.name ?? "Window seat", 16))
    }
  }
}

struct WindowSeatComplication: Widget {
  let kind = "StayOddsWatchWindowSeat"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      WindowSeatComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://flights"))
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: nil) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Window seat")
    .description("See which side of the plane to sit on for the sunset and the sights.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Price watch: what your watched or booked stay costs now, and what you've saved

struct PriceWatchComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let w = entry.snapshot?.priceWatch
    let up = w.map { $0.total - ($0.dropFrom ?? $0.startTotal) } ?? 0
    let change: String? = w.flatMap { w in
      if w.saved > 0 { return "\(money(w.symbol, w.saved)) less" }
      if up > 0 { return "\(money(w.symbol, up)) more" }
      return nil
    }
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "tag.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          FitChoice(w?.isSuggestion == true ? ["NEXT STAY", "STAY"] : (w?.booked == true ? ["BOOKED PRICE", "BOOKED", "PRICE"] : ["PRICE WATCH", "PRICE"]), 11, .heavy).foregroundStyle(orange)
          Spacer(minLength: 2)
          if let w { Text(money(w.symbol, w.total)).font(.system(size: 13, weight: .black, design: .rounded)).fixedSize().layoutPriority(1) }
        }
        Fit(w?.hotelName ?? "Watch a hotel's price", 13, .bold)
        if let w {
          HStack(spacing: 4) {
            if let change {
              Text(change).font(.system(size: 11, weight: .heavy))
                .foregroundStyle(w.saved > 0 ? boardGreen : boardRed).widgetAccentable()
              Spacer(minLength: 2)
            }
            SpreadLine(text: [w.isSuggestion ? "Tap to watch" : (change == nil ? "No change yet" : nil), stayDates(w.checkIn, w.checkOut)].compactMap { $0 }.joined(separator: " · "), weight: .semibold)
              .foregroundStyle(.secondary)
          }
        } else {
          FitLine(text: entry.snapshot == nil ? "Open StayOdds on iPhone" : "Tap Watch price on a hotel", weight: .semibold).foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      FitChoiceInline([w.map { "\(money($0.symbol, $0.total))\(change.map { " · \($0)" } ?? "")" }, w.map { money($0.symbol, $0.total) }, "Price watch"], symbol: "tag.fill")
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Image(systemName: w == nil ? "tag.fill" : (w!.saved > 0 ? "arrow.down" : (up > 0 ? "arrow.up" : "tag.fill")))
            .font(.system(size: 12, weight: .bold)).widgetAccentable()
          Text(w.map { money($0.symbol, $0.saved > 0 ? $0.saved : $0.total, short: true) } ?? "-")
            .font(.system(size: 14, weight: .black, design: .rounded)).minimumScaleFactor(0.5).lineLimit(1).padding(.horizontal, 5)
        }
      }
      .widgetLabel(w.map { $0.isSuggestion ? (curved(shortName($0.hotelName)) ?? "Tap to watch") : (change ?? "\(money($0.symbol, $0.total)) now") } ?? "Price watch")
    }
  }
}

struct PriceWatchComplication: Widget {
  let kind = "StayOddsWatchPriceWatch"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      let w = entry.snapshot?.priceWatch
      let key = photoKey(id: w?.hotelId, imageKey: nil)
      PriceWatchComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://shortlist"))
        .facePhoto(photoKey: key, regionKey: nil)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: key) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Price watch")
    .description("See what your watched or booked stay costs now and how much you've saved.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: Packing: how much is packed for your next trip

private func whenWords(_ days: Int) -> String {
  days <= 0 ? "today" : (days == 1 ? "tomorrow" : "in \(farWords(days))")
}

struct PackingComplicationView: View {
  @Environment(\.widgetFamily) var family
  let entry: WatchComplicationEntry

  var body: some View {
    let p = entry.snapshot?.packing
    let all = p.map { $0.total > 0 && $0.done >= $0.total } ?? false
    switch family {
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: all ? "checkmark.seal.fill" : "suitcase.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(orange)
          Text("PACKING").font(.system(size: 11, weight: .heavy)).foregroundStyle(orange)
          Spacer(minLength: 2)
          if let p { Text(whenWords(p.inDays)).font(.system(size: 11, weight: .bold, design: .rounded)) }
        }
        if let p {
          HStack(spacing: 0) {
            Fit(p.tripName, 13, .bold)
            Spacer(minLength: 6)
            Text(all ? "All packed" : "\(p.done) of \(p.total)").font(.system(size: 13, weight: .bold)).lineLimit(1).fixedSize().layoutPriority(1)
          }
          Gauge(value: p.fraction) { EmptyView() }
            .gaugeStyle(.accessoryLinearCapacity).tint(orange).widgetAccentable()
        } else {
          Fit("Nothing to pack yet", 13, .bold)
          FitLine(text: entry.snapshot == nil ? "Open StayOdds on iPhone" : "Start a packing list", weight: .semibold).foregroundStyle(.secondary)
        }
      }
    case .accessoryInline:
      FitChoiceInline([p.map { all ? "\($0.tripName) all packed" : "\($0.done) of \($0.total) packed · \(whenWords($0.inDays))" }, p.map { all ? "All packed" : "\($0.done) of \($0.total) packed" }, "Packing"], symbol: "suitcase.fill")
    default:
      Gauge(value: p?.fraction ?? 0) {
        Image(systemName: "suitcase.fill")
      } currentValueLabel: {
        if all {
          Image(systemName: "checkmark").font(.system(size: 15, weight: .black))
        } else {
          Text(p.map { "\($0.done)/\($0.total)" } ?? "-").font(.system(size: 13, weight: .black, design: .rounded)).minimumScaleFactor(0.6)
        }
      }
      .gaugeStyle(.accessoryCircularCapacity)
      .tint(brandOrange)
      .widgetLabel(p.map { "Packing \(whenWords($0.inDays))" } ?? "Packing")
    }
  }
}

struct PackingComplication: Widget {
  let kind = "StayOddsWatchPacking"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WatchExtrasProvider()) { entry in
      PackingComplicationView(entry: entry)
        .widgetURL(URL(string: "stayodds-watch://trips"))
        .facePhoto(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: tripPhotoKey(entry.snapshot), regionKey: entry.snapshot?.upcomingTrip?.regionKey) }
        .realInPlaceholder()
    }
    .configurationDisplayName("Packing")
    .description("Track how much is packed for your next trip and how many days are left.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - N337 My Widget: the widgets you make in StayOdds on the iPhone ("Make a widget"), on the watch face too (Oliver, 31
// Dec 2026: "we've got a template, and then if you want to add one thing on there, you can do that"). The iPhone sends the
// finished cards (snapshot.customWidgets); this draws the first block big and the next two as lines under it.

struct MyWatchEntry: TimelineEntry {
  let date: Date
  let snapshot: StayOddsWidgetSnapshot?
  let widget: WidgetCustom?
  var relevance: TimelineEntryRelevance? { widget?.relevance.map { TimelineEntryRelevance(score: Float($0)) } }
}

struct MyWatchEntity: AppEntity {
  let id: String
  let name: String
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Your widget"
  static var defaultQuery = MyWatchQuery()
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct MyWatchQuery: EntityQuery {
  static func all() -> [MyWatchEntity] { (SnapshotStore.loadIfSynced()?.customWidgets ?? []).map { MyWatchEntity(id: $0.id, name: $0.name) } }
  func entities(for identifiers: [String]) async throws -> [MyWatchEntity] { Self.all().filter { identifiers.contains($0.id) } }
  func suggestedEntities() async throws -> [MyWatchEntity] { Self.all() }
}

struct MyWatchIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Choose Widget"
  static var description = IntentDescription("Show the newest widget you made, or always the same one.")
  @Parameter(title: "Widget") var widget: MyWatchEntity?
  init() {}
  init(widget: MyWatchEntity?) { self.widget = widget }
}

struct MyWatchProvider: AppIntentTimelineProvider {
  private func card(_ c: MyWatchIntent, _ s: StayOddsWidgetSnapshot?) -> WidgetCustom? {
    let all = s?.customWidgets ?? []
    return all.first { $0.id == c.widget?.id } ?? all.first
  }
  func placeholder(in context: Context) -> MyWatchEntry {
    let s = SnapshotStore.loadIfSynced()
    return MyWatchEntry(date: Date(), snapshot: s, widget: s?.customWidgets?.first ?? .sample)
  }
  func snapshot(for configuration: MyWatchIntent, in context: Context) async -> MyWatchEntry {
    let s = SnapshotStore.loadIfSynced()
    return MyWatchEntry(date: Date(), snapshot: s, widget: card(configuration, s) ?? (context.isPreview ? .sample : nil))
  }
  func timeline(for configuration: MyWatchIntent, in context: Context) async -> Timeline<MyWatchEntry> {
    let s = await WatchNews.shared.snapshot(), w = card(configuration, s), now = Date(), end = now.addingTimeInterval(6 * 3600)
    var dates = (0...12).map { now.addingTimeInterval(Double($0) * 1800) }
    // exactly when the words change: days to a clock, the moment itself, take-off, landing, midnight
    var turns: [Date] = [Calendar.current.startOfDay(for: now.addingTimeInterval(86400))]
    if let ms = w?.hero?.countdownMs { let d = Date(timeIntervalSince1970: ms / 1000); turns += [d, d.addingTimeInterval(-36 * 3600)] }
    if MyFace.leg(w, s, now) != nil { turns += s?.flightTurns(after: now) ?? [] }
    dates += turns.filter { $0 > now && $0 < end }.sorted().prefix(12)
    return Timeline(entries: Set(dates).sorted().map { MyWatchEntry(date: $0, snapshot: s, widget: w) }, policy: .after(WatchNews.next(s, now) ?? end))
  }
  /// watchOS has no editor for a complication, so each widget you made is offered by its name in the face editor
  func recommendations() -> [AppIntentRecommendation<MyWatchIntent>] {
    [AppIntentRecommendation(intent: MyWatchIntent(widget: nil), description: "Your newest widget")]
      + MyWatchQuery.all().prefix(12).map { AppIntentRecommendation(intent: MyWatchIntent(widget: $0), description: Text($0.name)) }
  }
}

/// What a made widget says at one moment: the big thing, its short form for a round slot, and the lines under it
struct MyFace {
  var big = "", short = "", unit = ""
  var timer: Date? = nil
  /// N376: the time to a flight, or to being at the airport for it, is said in words; a boat or a check-in keeps its clock
  var inWords = false
  var isScore = false
  /// each line with its shorter wordings, the longest first
  var lines: [[String]] = []
  var symbol = "sparkles"
  var ground: FaceGround = .photo
  var link = "stayodds-watch://trips"

  private static func bare(_ s: String) -> String { s.replacingOccurrences(of: " ", with: "").uppercased() }

  /// the flight the big block is about, if it is one: the block's value is then the flight's code and nothing else
  /// Once that one is down and another is due, or an hour later, it is about your next flight: nil when there is none
  static func leg(_ w: WidgetCustom?, _ s: StayOddsWidgetSnapshot?, _ now: Date) -> WidgetFlightSnapshot? {
    guard let h = w?.hero else { return nil }
    let same = ((s?.legs ?? []) + (s?.flights ?? [])).filter { bare($0.flightCode) == bare(h.value) }
    let gap = { (l: WidgetFlightSnapshot) in h.countdownMs.map { ms in min(abs((l.departureEpochMs ?? 0) - ms), abs((l.arrivalEpochMs ?? 0) - ms)) } ?? 0 }
    guard let own = same.min(by: { gap($0) < gap($1) }) else { return nil }
    // a connection takes over when the first is down, as in the other boxes and the app
    let stage = s?.board(for: own)?.moment(at: now), next = s?.nextLeg(at: now, flightsOnly: true)
    if stage == .over { return next }
    if stage == .landed, let next, (next.departureEpochMs ?? 0) > (own.departureEpochMs ?? 0) { return next }
    return own
  }

  private static func place(_ t: WidgetCustomTile, _ s: StayOddsWidgetSnapshot?) -> String? {
    s?.tripWeather?.stops.map(\.place).filter { !$0.isEmpty && t.label.contains($0) }.max { $0.count < $1.count }
  }
  private static func isWeather(_ t: WidgetCustomTile) -> Bool { t.value.contains("°") }

  private static func days(_ t: WidgetCustomTile, _ now: Date) -> Int? {
    guard let ms = t.countdownMs else { return nil }
    let d = Date(timeIntervalSince1970: ms / 1000), cal = Calendar.current
    guard d.timeIntervalSince(now) > 36 * 3600 else { return nil }
    return max(1, cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day ?? 1)
  }

  /// a block as one line
  private static func line(_ t: WidgetCustomTile, _ s: StayOddsWidgetSnapshot?, _ now: Date) -> [String] {
    if let n = days(t, now), t.symbol != "key.fill" { return ["\(farWords(n, from: now)) to go", farWords(n, from: now)] }
    if isWeather(t) { return [place(t, s).map { "\($0) \(t.value)" }, t.value].compactMap { $0 } }
    if t.airlineLogoKey != nil || t.value.contains(" · ") { return [t.value] + t.value.components(separatedBy: " · ").prefix(1) }
    // "Check-in Mon 18 Jan" before the date alone
    let last = t.label.split(separator: " ").last.map { $0.prefix(1).uppercased() + $0.dropFirst() } ?? t.label
    return ["\(t.label) \(t.value)"] + (t.symbol == "key.fill" ? ["\(last) \(t.value)"] : []) + [t.value]
  }

  init(_ w: WidgetCustom?, _ s: StayOddsWidgetSnapshot?, at now: Date) {
    guard let w else {
      big = "Make yours"; short = "Make"; unit = "yours"; ground = .dark
      lines = [["In StayOdds on iPhone", "On your iPhone"], ["Make a widget"]]
      return
    }
    let compare = w.deepLink?.contains("compare") == true
    if compare || w.deepLink?.contains("hotel/") == true { link = "stayodds-watch://shortlist" }
    var must: [[String]] = [], extra: [[String]] = []
    // the picks under the big one, in the order they were tapped. The trip's hotels were left out unless they came first (N349,
    // Oliver, 31 Dec 2026: "it's not clear why sometimes the information isn't shown")
    var picks = w.tiles.map { Self.line($0, s, now) }
    if w.hero != nil, w.rowsFirst != true, let at = w.rowsAt, let r = w.rows?.first {
      picks.insert(([r.title] + FitWords.shorter(r.title)).map { r.value.isEmpty ? $0 : "\($0) \(r.value)" }, at: min(max(0, at), picks.count))
    }
    if let h = w.hero, w.rowsFirst != true || w.rows?.isEmpty != false {
      symbol = h.symbol ?? "sparkles"
      big = h.value; short = h.value
      let detail = h.detail.map { [$0] + $0.components(separatedBy: " · ").prefix(1) }
      if let l = Self.leg(w, s, now), let dep = l.departureDate {
        link = "stayodds-watch://flights"
        let to = l.arrivePlace ?? l.toCode ?? ""
        let name = to.isEmpty ? [l.flightCode] : ["\(l.flightCode) to \(to)", "\(l.flightCode) \(l.toCode ?? "")", l.flightCode]
        let board = s?.board(for: l)?.said(at: now), stage = board?.moment(at: now) ?? .before
        let at = l.arriveLocal?.components(separatedBy: " ").first ?? (board?.arriveUnknown == true ? nil : board?.arriveTime)
        let lands = at == nil ? name : to.isEmpty ? (stage == .due ? ["Due to land", "Due"] : ["Lands"]) : stage == .due ? ["Due to land in \(to)", "Due to land", "Due"] : ["Lands in \(to)", "Lands"]
        switch stage {
        case .cancelled: big = "Cancelled"; short = "Off"; unit = l.flightCode; must = [name]
        case .diverted: big = "Diverted"; short = board?.divertedTo ?? "New"; unit = "airport"; must = [board?.divertedTo.map { ["Now to \($0)"] } ?? name]; extra = [name]
        case .landed, .over:
          big = "Landed"; short = "Here"; unit = l.toCode ?? ""; must = [[to.isEmpty ? l.flightCode : to]]; symbol = "airplane.arrival"
          if let belt = board?.baggage, !belt.isEmpty { extra = [["Bags on belt \(belt)", "Belt \(belt)"]] }
        case .waiting: big = "Waiting to take off"; short = at ?? l.flightCode; unit = at == nil ? "" : "due"; symbol = "airplane.departure"; must = [name]; extra = at.map { [["Due to land \($0)", "Due \($0)"]] } ?? []
        case .landingNow: big = "Landing now"; short = at ?? "Now"; unit = "lands"; symbol = "airplane.arrival"; must = [to.isEmpty ? name : [to]]; extra = [name]
        case .air, .due:
          big = at ?? (stage == .due ? "No news yet" : "In the air"); short = at ?? l.flightCode; unit = at == nil ? "" : stage == .due ? "due" : "lands"; symbol = "airplane"
          must = [lands]; extra = [name]
        default:
        if let g = board?.gate, !g.isEmpty {
          big = "Gate \(g)"; short = g; unit = "gate"
          // N357: and that it is boarding, as the other flight widgets say
          must = stage == .boarding && board?.isFlight == true ? [["Boarding"], name] : [name]
          extra = [l.departTime.map { ["Leaves \($0)"] }].compactMap { $0 }
        } else {
          big = l.departTime ?? l.flightCode; short = big; unit = l.toCode ?? "flight"
          // a time alone reads as tonight: more than a day away it says the day
          if dep.timeIntervalSince(now) > 24 * 3600, let day = l.dateLabel { must = [["\(l.flightCode) · \(day)", day]]; extra = [name] } else { must = stage == .boarding && board?.isFlight == true ? [["Boarding"], name] : [name] }
        }
        }
      } else if let n = Self.days(h, now) {
        let f = farOff(n, from: now)
        big = farWords(n, from: now); short = "\(f.n)"; unit = f.unit
        extra = [[w.title]]
        if h.symbol == "key.fill" { must = [Self.line(WidgetCustomTile(label: h.label, value: h.value, symbol: h.symbol), s, now)]; extra = [detail].compactMap { $0 } + extra }
      } else if let ms = h.countdownMs, ms / 1000 > now.timeIntervalSince1970 {
        // under a day and a half: a clock ticking by itself, and always what it counts to
        timer = Date(timeIntervalSince1970: ms / 1000)
        inWords = ["Be at the airport", "Leave for the airport", "Flight leaves"].contains(h.label)
        let left = timer!.timeIntervalSince(now)
        short = left >= 3600 ? "\(Int(left / 3600))h" : "\(max(1, Int(left / 60)))m"; unit = "to go"
        must = [[h.label]]; extra = [detail].compactMap { $0 }
      } else if Self.isWeather(h) {
        short = h.value.components(separatedBy: " ").first ?? h.value; unit = ""
        // two more picks fill both lines: the photo and the hotel under it say where
        if picks.count < 2 { must = [[Self.place(h, s) ?? h.label, h.label]] }
        extra = [detail].compactMap { $0 }
      } else if h.symbol == "star.fill", h.value.hasSuffix("%") {
        isScore = true; unit = "score"
        must = [compare ? h.detail ?? w.title : w.title].map { [$0] + FitWords.shorter($0) }; extra = [[h.label]]
      } else if h.symbol == "tag.fill" {
        unit = "price"; must = [w.title].map { [$0] + FitWords.shorter($0) }; extra = [[h.label], detail ?? []].filter { !$0.isEmpty }
      } else {
        let pct = h.detail?.components(separatedBy: ",").first.flatMap { $0.hasSuffix("%") ? $0 : nil }
        short = pct ?? FitWords.within(h.value, 7); unit = ""; must = [[h.label]]; extra = [detail, [w.title]].compactMap { $0 }
        if h.symbol == "sparkles" { short = "Add" }
        if h.symbol == "bag.fill" { short = h.value.components(separatedBy: CharacterSet.decimalDigits.inverted).filter { !$0.isEmpty }.prefix(2).joined(separator: "/") }
      }
    } else if let r = w.rows?.first {
      big = r.value.isEmpty ? r.title : r.value; short = big; isScore = r.value.hasSuffix("%"); unit = "score"; symbol = "star.fill"
      must = [[r.title] + FitWords.shorter(r.title)] + (w.hero.map { [Self.line($0, s, now)] } ?? [])
      extra = (w.rows ?? []).dropFirst().prefix(1).map { r in (([r.title] + FitWords.shorter(r.title)).map { "\($0) \(r.value)" }) }
    } else {
      big = w.title; short = FitWords.shorter(w.title).last ?? w.title; symbol = "photo"
    }
    var seen: Set<String> = [big]
    lines = Array((must + picks + extra).filter { !($0.first ?? "").isEmpty && seen.insert($0[0]).inserted }.prefix(2))
    switch w.look {
    case "dark": ground = .dark
    case "light": ground = .cream
    case "colour": ground = isScore ? .ours : w.hero.map(Self.isWeather) == true ? .sun : .teal
    default: ground = .photo
    }
  }
}

struct MyWatchView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.isLuminanceReduced) private var dim
  let entry: MyWatchEntry
  let f: MyFace

  var body: some View {
    let first = f.lines.first ?? []
    switch family {
    case .accessoryRectangular:
      ViewThatFits(in: .vertical) { card(31, 14); card(28, 13); card(25, 12.5); card(22, 12); card(19, 11) }
    case .accessoryInline:
      if let t = f.timer { Label { timeLeft(entry.date, t, ticks: !dim && !f.inWords) } icon: { Image(systemName: f.symbol) } }
      else { FitChoiceInline(first.map { "\(f.big) · \($0)" } + [f.big, f.big == "Waiting to take off" ? "On the ground" : nil], symbol: f.symbol) }
    default:
      Group {
        if f.unit.isEmpty { RoundFace(top: "", value: f.short, symbol: f.symbol) }
        else { RoundFace(top: FitWords.within(f.unit.uppercased(), 7), value: f.short, under: true) }
      }
      .widgetLabel(curved(first.first { $0.count <= 18 } ?? first.last) ?? "StayOdds")
    }
  }

  private func card(_ b: CGFloat, _ t: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let to = f.timer { bigTimer(entry.date, to, b, ticks: !f.inWords) }
      else if f.isScore, mode == .fullColor, let n = Int(f.big.dropLast()) { ScorePlate(odds: n, size: b * 0.8) }
      // "Waiting to take off": smaller, never short of its last word
      else if f.big == "Waiting to take off", f.lines.count > 1 { big(f.big, b * 0.72) }
      else { Fit(f.big, b, .black, design: .rounded, least: 0.55).widgetAccentable() }
      ForEach(Array(f.lines.enumerated()), id: \.offset) { i, words in
        FitChoice(words, t, .bold).foregroundStyle(i == 1 && mode == .fullColor && f.ground != .ours && f.ground.words(dim) == .white ? Color(red: 1, green: 0.85, blue: 0.66) : f.ground == .photo || mode != .fullColor ? .primary : f.ground.words(dim))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct MyWatchComplication: Widget {
  let kind = "StayOddsWatchMyWidget"
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: kind, intent: MyWatchIntent.self, provider: MyWatchProvider()) { entry in
      let w = entry.widget, f = MyFace(w, entry.snapshot, at: entry.date)
      MyWatchView(entry: entry, f: f)
        .widgetURL(URL(string: f.link))
        .facePhoto(photoKey: w?.imageKey, regionKey: w?.regionKey, ground: f.ground)
        .containerBackground(for: .widget) { ComplicationBackdrop(photoKey: w?.imageKey, regionKey: w?.regionKey, ground: f.ground) }
        .realInPlaceholder()
    }
    .configurationDisplayName("My Widget")
    .description("Show a widget you made in StayOdds on your iPhone.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline])
  }
}

@main
struct StayOddsWatchWidgetsBundle: WidgetBundle {
  var body: some Widget {
    TripComplication()
    MyWatchComplication()
    HotelScoreComplication()
    NextLegComplication()
    NearMeComplication()
    TaxiCardComplication()
    TripWeatherComplication()
    TopPickComplication()
    FlightBoardComplication()
    CompareComplication()
    PassportComplication()
    WindowSeatComplication()
    PriceWatchComplication()
    PackingComplication()
  }
}
