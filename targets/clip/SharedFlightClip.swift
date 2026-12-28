// A flight someone shared (https://stayodds.com/flight/?f=BA117&a=LHR&b=JFK&t=..&u=..), for people without the app:
// where it is, when it lands, in their own time too, and "Get StayOdds". Same link, words, photos and live answers as the
// web page (uncharted-itinerary-live/assets/flight/page.js) and the same route rules as the app (lib/flightPath.ts).

import SwiftUI
import UIKit

private let site = "https://stayodds.com"
private let orange = Color(red: 0.910, green: 0.314, blue: 0.102)
private let night = Color(red: 0.039, green: 0.063, blue: 0.141)
private let soft = Color(red: 0.788, green: 0.839, blue: 1)

struct SharedFlight: Hashable {
  let flight: String
  let from: String
  let to: String
  let dep: Date
  let arr: Date
  let hotel: String?

  /// nil when it isn't a flight link or a part is missing (anyone can type one)
  init?(_ url: URL) {
    guard url.path.lowercased().hasPrefix("/flight"),
      let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
    else { return nil }
    let q = Dictionary(items.map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { a, _ in a })
    func ok(_ v: String, _ re: String) -> Bool { v.range(of: "^\(re)$", options: .regularExpression) != nil }
    let f = (q["f"] ?? "").uppercased(), a = (q["a"] ?? "").uppercased(), b = (q["b"] ?? "").uppercased()
    guard ok(f, "[A-Z0-9]{2}[0-9]{1,4}[A-Z]?"), ok(a, "[A-Z]{3}"), ok(b, "[A-Z]{3}"),
      ok(q["t"] ?? "", "[a-z0-9]{5,6}"), ok(q["u"] ?? "", "[a-z0-9]{5,6}"),
      let t = Int(q["t"]!, radix: 36), let u = Int(q["u"]!, radix: 36), u > t, u - t <= 1800
    else { return nil }
    flight = f
    from = a
    to = b
    dep = Date(timeIntervalSince1970: Double(t) * 60)
    arr = Date(timeIntervalSince1970: Double(u) * 60)
    hotel = (q["h"]).flatMap { ok($0, "[a-z0-9-]{3,90}") ? $0 : nil }
  }

  var label: String { "\(flight.prefix(2)) \(flight.dropFirst(2))" }
}

struct ClipAirport {
  let lat: Double
  let lng: Double
  let name: String
  let country: String
  let zone: TimeZone
  let town: String

  init?(_ v: Any?) {
    guard let a = v as? [Any], a.count >= 6, let la = a[0] as? Double, let ln = a[1] as? Double, let n = a[2] as? String,
      let c = a[3] as? String, let z = a[4] as? String, let tz = TimeZone(identifier: z), let t = a[5] as? String
    else { return nil }
    (lat, lng, name, country, zone, town) = (la, ln, n, c, tz, t)
  }
}

/// The app's rule for new times (lib/flightStatus.ts applyLiveTimes)
struct ClipTimes {
  var dep: Date
  var arr: Date
  var late = 0
  var arrLate = 0
  var off = false
  var landed = false
  var cancelled = false
  var diverted = false

  private static func clock(_ s: Any?) -> Int? {
    guard let v = s as? String, v.count >= 16 else { return nil }
    let c = Array(v)
    guard let h = Int(String(c[11...12])), let m = Int(String(c[14...15])) else { return nil }
    return h * 60 + m
  }
  static func gap(_ to: Int?, _ from: Int?) -> Int {
    guard let to, let from else { return 0 }
    let d = to - from
    return d > 720 ? d - 1440 : d < -720 ? d + 1440 : d
  }
  private static func clock(_ d: Date, _ z: TimeZone) -> Int {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = z
    return c.component(.hour, from: d) * 60 + c.component(.minute, from: d)
  }

  init(_ f: SharedFlight, _ a: ClipAirport, _ b: ClipAirport, _ live: [String: Any]?) {
    dep = f.dep
    arr = f.arr
    guard let live, let d = live["depart"] as? [String: Any], let r = live["arrive"] as? [String: Any] else { return }
    let status = live["flightStatus"] as? String
    cancelled = status == "cancelled"
    diverted = status == "diverted"
    landed = status == "landed"
    if cancelled { return }
    off = d["runway"] is String || status == "active" || landed
    let act = Self.clock(d["actual"]), sch = Self.clock(d["scheduled"])
    let given = Int(((d["delay"] as? NSNumber)?.doubleValue ?? 0).rounded())
    late = act != nil && sch != nil ? max(0, Self.gap(act, sch)) : given
    if late < 5 { late = 0 }
    let to = act ?? (late > 0 ? Self.clock(d["estimated"]) ?? sch.map { ($0 + late) % 1440 } : sch)
    dep = f.dep.addingTimeInterval(Double(Self.gap(to, Self.clock(f.dep, a.zone))) * 60)
    let aSch = Self.clock(r["scheduled"]), aEst = Self.clock(r["estimated"])
    let aGiven = Int(((r["delay"] as? NSNumber)?.doubleValue ?? 0).rounded())
    let none = !(r["delay"] is NSNumber) && (aEst == nil || aEst == aSch)
    let ad = aGiven >= 5 ? aGiven : none && late >= 15 ? late : 0
    var aTo = aSch
    if ad > 0 || (aEst != nil && aSch != nil && aEst != aSch) { aTo = aEst != nil && aEst != aSch ? aEst : aSch.map { ($0 + ad) % 1440 } }
    if !landed, let s = aSch, late >= 15, max(0, late - 20) > Self.gap(aTo, s) { aTo = (s + max(0, late - 20)) % 1440 }
    arr = f.arr.addingTimeInterval(Double(Self.gap(aTo, Self.clock(f.arr, b.zone))) * 60)
    arrLate = Self.gap(aTo, aSch)
  }
}

@MainActor
final class SharedFlightModel: ObservableObject {
  @Published var from: ClipAirport?
  @Published var to: ClipAirport?
  @Published var photo: UIImage?
  @Published var credit = ""
  @Published var logo: UIImage?
  @Published var hotel: (name: String, photo: UIImage?)?
  @Published var live: [String: Any]?
  @Published var failed = false
  private var words: [String: String] = [:]
  private var askedAt: Date?

  func t(_ s: String) -> String { words[s] ?? s }

  private func json(_ path: String) async -> Any? {
    guard let u = URL(string: site + path), let (d, r) = try? await URLSession.shared.data(from: u),
      (r as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return try? JSONSerialization.jsonObject(with: d)
  }
  private func image(_ path: String) async -> UIImage? {
    guard let u = URL(string: site + path), let (d, r) = try? await URLSession.shared.data(from: u),
      (r as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return UIImage(data: d)
  }

  func load(_ f: SharedFlight) async {
    failed = false
    async let w = json("/assets/flight/words.json")
    async let a = json("/assets/flight/airports/\(f.from.prefix(1)).json")
    async let b = json("/assets/flight/airports/\(f.to.prefix(1)).json")
    async let l = image("/assets/flight/airlines/\(f.flight.prefix(2)).png")
    let lang = (Locale.preferredLanguages.first ?? "en").lowercased()
    if let all = await w as? [String: [String: String]], let hit = all.first(where: { $0.key.lowercased().prefix(2) == lang.prefix(2) }) { words = hit.value }
    guard let x = ClipAirport((await a as? [String: Any])?[f.from]), let y = ClipAirport((await b as? [String: Any])?[f.to]) else {
      failed = true
      return
    }
    logo = await l
    (from, to) = (x, y)
    await ask(f)
    if let own = (await json("/assets/flight/places.json") as? [String: [String: String]])?[y.country] {
      photo = await image("/assets/flight/places/\(y.country).webp")
      credit = [own["author"], own["licence"]].compactMap { $0 }.joined(separator: ", ")
    } else if let c = (await json("/data/country-photos.json") as? [String: [String: String]])?[y.country] {
      photo = await image("/assets/country-photos/\(y.country).jpg")
      credit = [c["place"], c["author"], c["licence"]].compactMap { $0 }.joined(separator: ", ")
    }
    if let h = f.hotel, let facts = await json("/data/share-facts.json") as? [String: Any], let raw = facts[h] as? [String: Any], let n = raw["n"] as? String {
      var p: UIImage?
      if let q = raw["p"] as? String { p = await image("/" + q) }
      hotel = (n, p)
    }
  }

  /// The same moments as the app asks: from 8 hours before until an hour after landing, not in the quiet hours in the air
  func ask(_ f: SharedFlight) async {
    guard let a = from, let b = to else { return }
    let n = Date(), x = ClipTimes(f, a, b, live), go = x.dep.timeIntervalSince(n), land = x.arr.timeIntervalSince(n)
    let part = -go / max(1, x.arr.timeIntervalSince(x.dep))
    guard go <= 8 * 3600, land > -3600, go > -5400 || land <= 600 || (0.4...0.6).contains(part) else { return }
    if let at = askedAt, n.timeIntervalSince(at) < 600 || x.landed { return }
    askedAt = n
    let day = DateFormatter()
    day.locale = Locale(identifier: "en_US_POSIX")
    day.timeZone = a.zone
    day.dateFormat = "yyyy-MM-dd"
    let iso = ISO8601DateFormatter()
    var c = URLComponents(string: "https://yfupehkygkkccybefuam.supabase.co/functions/v1/flight-status")!
    c.queryItems = [
      .init(name: "flight", value: f.flight), .init(name: "date", value: day.string(from: f.dep)),
      .init(name: "departUtc", value: iso.string(from: f.dep)), .init(name: "arriveUtc", value: iso.string(from: f.arr)),
      .init(name: "from", value: f.from), .init(name: "to", value: f.to),
    ]
    var r = URLRequest(url: c.url!)
    let key = "sb_publishable_uOxstpHWaiYEhRUnmKY4hg_o_30iq0U"  // public key, as on the website
    r.setValue(key, forHTTPHeaderField: "apikey")
    r.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    guard let (d, _) = try? await URLSession.shared.data(for: r),
      let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], j["status"] as? String == "live"
    else { return }
    live = j
  }
}

// MARK: - The route (lib/flightPath.ts): round the airspace airlines avoid

enum ClipRoute {
  typealias P = (lat: Double, lng: Double)
  private static let avoid: [[(Double, Double)]] = [
    [(28, 70), (30, 60), (28, 56.5), (31.5, 52.5), (38, 47.5), (40, 43.5), (47.5, 41.8), (49, 46), (55, 51), (61, 50.5), (69, 55), (80, 50.8), (87, 49.2), (97, 50.5), (107, 50.5), (116, 49.8), (120, 52.5), (127, 49.8), (134, 48), (131, 43), (141, 45.5), (150, 46), (163, 52), (180, 62), (180, 73), (100, 79), (60, 78), (30, 70.5)],
    [(22.5, 48), (24, 52), (23.5, 54), (26.5, 55.7), (31, 56), (32, 52.3), (40, 49.6), (39.5, 47), (35, 45.6), (33, 44.4), (30, 45.6), (28, 45.6)],
    [(44, 39.5), (48, 38.5), (53, 37.3), (61, 36.6), (61.3, 31), (63, 25.2), (57, 25.6), (51, 27.8), (48.6, 30), (46, 33), (45.5, 35.5)],
    [(35.8, 36.6), (42, 37.2), (45, 37), (45.6, 35.4), (46.2, 33), (48.5, 30), (47.5, 29), (44.5, 29.2), (39, 32), (36, 32.3), (35.6, 34.6)],
    [(42.6, 16.5), (52, 17), (53, 16.6), (52, 15), (45, 12.6), (43.3, 12.7)],
    [(9.5, 30), (11.5, 33), (25, 32), (25, 22), (20, 20), (14, 22.5), (10, 24.5)],
    [(124.2, 40), (128, 41.5), (130.7, 42.3), (129.5, 40.7), (128.3, 38.6), (126.7, 37.8), (124.6, 38)],
  ]
  private static let ways: [P] = [
    (41.0, 29.0), (39.9, 32.9), (41.7, 44.8), (40.4, 49.9), (40.0, 53.0), (39.8, 59.0), (39.8, 64.4), (41.3, 69.3),
    (34.5, 69.2), (31.5, 74.3), (28.6, 77.2), (22.6, 88.4), (16.8, 96.2), (43.2, 76.9), (43.8, 87.6), (40.0, 116.0),
    (47.9, 106.9), (30.0, 31.2), (24.7, 46.7), (21.5, 39.2), (23.6, 58.6), (25.2, 55.3), (19.0, 72.8), (37.9, 23.7),
    (60.2, 25.0), (61.2, -149.9), (72.0, -40.0), (80.0, 10.0), (86.0, 100.0), (64.0, -22.0), (35.0, 24.0), (26.0, 51.6),
    (57.2, 21.0), (54.0, 19.5), (52.2, 20.5), (47.5, 20.5), (44.4, 26.1), (59.4, 18.0), (36.6, 127.2), (37.2, 123.0),
    (37.3, 131.5), (41.5, 144.0), (45.5, 155.0), (51.0, 167.0), (54.0, -178.0), (57.0, -160.0), (65.6, -168.9), (74.0, -170.0),
    (70.5, 18.0), (30.3, 36.6), (34.0, 33.0), (36.9, 34.6),
    (35.0, 9.5), (29.0, 6.0), (21.0, 4.0),
  ]
  private static func blocked(_ p: P) -> Bool { avoid.contains { inside(p, $0) } }
  private static func inside(_ p: P, _ ring: [P]) -> Bool {
      var inside = false
      var j = ring.count - 1
      for i in ring.indices {
        let (xi, yi) = ring[i], (xj, yj) = ring[j]
        if (yi > p.lat) != (yj > p.lat), p.lng < (xj - xi) * (p.lat - yi) / (yj - yi) + xi { inside.toggle() }
        j = i
      }
      return inside
  }
  private static func km(_ a: P, _ b: P) -> Double {
    let r = Double.pi / 180
    let h = pow(sin((b.lat - a.lat) * r / 2), 2) + cos(a.lat * r) * cos(b.lat * r) * pow(sin((b.lng - a.lng) * r / 2), 2)
    return 2 * 6371 * asin(min(1, sqrt(h)))
  }
  private static func along(_ a: P, _ b: P, _ f: Double) -> P {
    let r = Double.pi / 180, d = km(a, b) / 6371
    if d == 0 { return a }
    let p = sin((1 - f) * d) / sin(d), q = sin(f * d) / sin(d)
    let x = p * cos(a.lat * r) * cos(a.lng * r) + q * cos(b.lat * r) * cos(b.lng * r)
    let y = p * cos(a.lat * r) * sin(a.lng * r) + q * cos(b.lat * r) * sin(b.lng * r)
    let z = p * sin(a.lat * r) + q * sin(b.lat * r)
    return (atan2(z, sqrt(x * x + y * y)) / r, atan2(y, x) / r)
  }
  private static func clear(_ a: P, _ b: P, _ ends: [P], _ rings: [[P]]) -> Bool {
    let n = max(2, Int((km(a, b) / 120).rounded(.up)))
    for i in 1..<n {
      let p = along(a, b, Double(i) / Double(n))
      if ends.contains(where: { km(p, $0) < 250 }) { continue }
      if rings.contains(where: { inside(p, $0) }) { return false }
    }
    return true
  }
  static func points(_ a: P, _ b: P) -> [P] {
    let ends = [a, b]
    // a flight to or from one of those countries flies over it
    let rings = avoid.filter { ring in !ends.contains { inside($0, ring) } }
    guard km(a, b) > 1200, !clear(a, b, ends, rings) else { return ends }
    let nodes = ends + ways.filter { !blocked($0) }
    var dist = Array(repeating: Double.infinity, count: nodes.count), prev = Array(repeating: -1, count: nodes.count), done = Set<Int>()
    dist[0] = 0
    while let u = nodes.indices.filter({ !done.contains($0) && dist[$0] < .infinity }).min(by: { dist[$0] < dist[$1] }), u != 1 {
      done.insert(u)
      for v in nodes.indices where !done.contains(v) {
        let k = km(nodes[u], nodes[v])
        if k > 7000 || dist[u] + k >= dist[v] || !clear(nodes[u], nodes[v], ends, rings) { continue }
        dist[v] = dist[u] + k
        prev[v] = u
      }
    }
    guard prev[1] >= 0, dist[1] < km(a, b) * 1.8 else { return ends }
    var out: [P] = [], v = 1
    while v >= 0 {
      out.insert(nodes[v], at: 0)
      v = prev[v]
    }
    return out
  }
}

private struct RouteMap: View {
  let from: ClipAirport
  let to: ClipAirport
  let codes: (String, String)
  let part: Double

  var body: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      let m = window(w, h)
      ZStack(alignment: .topLeading) {
        ForEach([-1.0, 0, 1], id: \.self) { n in
          Image("dot-map").resizable()
            .frame(width: 360 * m.k, height: 180 * m.k)
            .offset(x: (-180 - m.left + n * 360) * m.k, y: (m.top - 90) * m.k)
            .opacity(0.5)
        }
        Canvas { c, _ in
          for i in 0...44 {
            let f = Double(i) / 44, p = at(m.pts, f)
            c.fill(Path(ellipseIn: CGRect(x: p.x - 2, y: p.y - 2, width: 4, height: 4)), with: .color(f <= part ? Color(red: 1, green: 0.604, blue: 0.384) : .white.opacity(0.55)))
          }
          for p in [at(m.pts, 0), at(m.pts, 1)] {
            c.fill(Path(ellipseIn: CGRect(x: p.x - 7, y: p.y - 7, width: 14, height: 14)), with: .color(orange))
            c.fill(Path(ellipseIn: CGRect(x: p.x - 4, y: p.y - 4, width: 8, height: 8)), with: .color(.white))
          }
        }
        code(codes.0, at(m.pts, 0), at(m.pts, 1), w, h)
        code(codes.1, at(m.pts, 1), at(m.pts, 0), w, h)
        let p = at(m.pts, part), a = at(m.pts, max(0, part - 0.02)), b = at(m.pts, min(1, part + 0.02))
        Image(systemName: "airplane")
          .font(.system(size: 17, weight: .bold))
          .foregroundStyle(orange)
          .rotationEffect(.radians(atan2(b.y - a.y, b.x - a.x)))
          .frame(width: 34, height: 34)
          .background(.white, in: Circle())
          .shadow(color: .black.opacity(0.35), radius: 6, y: 3)
          .position(p)
      }
      .frame(width: w, height: h, alignment: .topLeading)
    }
    .clipped()
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityHidden(true)
  }

  private func code(_ s: String, _ p: CGPoint, _ o: CGPoint, _ w: CGFloat, _ h: CGFloat) -> some View {
    Text(s).font(.system(size: 15, weight: .black)).foregroundStyle(.white)
      .position(x: min(max(p.x, 26), w - 26), y: p.y <= o.y && p.y > 42 ? p.y - 28 : min(h - 12, p.y + 28))
  }

  private func window(_ w: CGFloat, _ h: CGFloat) -> (k: Double, left: Double, top: Double, pts: [CGPoint]) {
    let r = ClipRoute.points((from.lat, from.lng), (to.lat, to.lng))
    var xs: [Double] = []
    for q in r {
      var x = q.lng
      if let l = xs.last {
        while x - l > 180 { x -= 360 }
        while x - l < -180 { x += 360 }
      }
      xs.append(x)
    }
    let x0 = xs.min()!, x1 = xs.max()!, y0 = r.map(\.lat).min()!, y1 = r.map(\.lat).max()!
    let k = max(w / 360, min(w / 50, (w - 68) / max(1, x1 - x0), (h - 68) / max(1, y1 - y0)))
    let left = (x0 + x1) / 2 - w / k / 2, top = (y0 + y1) / 2 + h / k / 2
    return (k, left, top, zip(xs, r).map { CGPoint(x: ($0 - left) * k, y: (top - $1.lat) * k) })
  }

  private func at(_ p: [CGPoint], _ f: Double) -> CGPoint {
    let l = zip(p, p.dropFirst()).map { hypot($1.x - $0.x, $1.y - $0.y) }
    var want = l.reduce(0, +) * f
    for (i, x) in l.enumerated() {
      if want <= x || i == l.count - 1 {
        let g = x > 0 ? min(1, want / x) : 0
        return CGPoint(x: p[i].x + (p[i + 1].x - p[i].x) * g, y: p[i].y + (p[i + 1].y - p[i].y) * g)
      }
      want -= x
    }
    return p[0]
  }
}

private struct FlipTiles: View {
  let left: TimeInterval

  var body: some View {
    let m = max(0, Int((left / 60).rounded(.up)))
    let parts: [(String, String)] =
      m >= 2880 ? [("\(m / 1440)", "d"), ("\(m % 1440 / 60)", "h")] : m >= 60 ? [("\(m / 60)", "h"), (String(format: "%02d", m % 60), "m")] : [("\(m)", "m")]
    HStack(alignment: .bottom, spacing: 4) {
      ForEach(parts, id: \.1) { p in
        HStack(alignment: .bottom, spacing: 4) {
        ForEach(Array(p.0.enumerated()), id: \.offset) { _, c in
          Text(String(c))
            .font(.system(size: 34, weight: .heavy, design: .monospaced))
            .foregroundStyle(.white)
            .frame(width: 36, height: 50)
            .background(LinearGradient(stops: [.init(color: Color(red: 0.137, green: 0.173, blue: 0.322), location: 0.5), .init(color: Color(red: 0.071, green: 0.102, blue: 0.235), location: 0.5)], startPoint: .top, endPoint: .bottom))
            .overlay(Rectangle().fill(night).frame(height: 1.5))
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        Text(p.1).font(.system(size: 20, weight: .heavy)).foregroundStyle(soft).fixedSize().padding(.trailing, 8).padding(.bottom, 4)
        }
      }
    }
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(parts.map { $0.0 + $0.1 }.joined(separator: " "))
  }
}

// MARK: - The screen

struct SharedFlightView: View {
  let flight: SharedFlight
  @StateObject private var m = SharedFlightModel()

  var body: some View {
    ZStack {
      night.ignoresSafeArea()
      if let a = m.from, let b = m.to {
        TimelineView(.periodic(from: .now, by: 20)) { tick in
          page(a, b, tick.date)
        }
      } else if m.failed {
        VStack(spacing: 18) {
          Text("We couldn't open this flight. Check your signal and try again.")
            .font(.system(size: 19, weight: .semibold)).multilineTextAlignment(.center).foregroundStyle(.white)
          Button("Try again") { Task { await m.load(flight) } }
            .font(.system(size: 18, weight: .bold)).buttonStyle(.borderedProminent).tint(orange)
        }
        .padding(28)
      } else {
        ProgressView().tint(.white).controlSize(.large)
      }
    }
    .task(id: flight.flight + flight.from) {
      await m.load(flight)
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 60_000_000_000)
        await m.ask(flight)
      }
    }
  }

  private func page(_ a: ClipAirport, _ b: ClipAirport, _ now: Date) -> some View {
    let x = ClipTimes(flight, a, b, m.live)
    let up = now >= x.dep && (x.off || m.live == nil || now >= x.dep.addingTimeInterval(5400))
    let down = x.landed || now >= x.arr.addingTimeInterval(m.live == nil ? 0 : 1200)
    let wait = !down && !up && now >= x.dep
    let part = x.cancelled || (!up && !down) ? 0 : down ? 1 : min(0.98, max(0.02, now.timeIntervalSince(x.dep) / x.arr.timeIntervalSince(x.dep)))
    return GeometryReader { g in
      ScrollView(showsIndicators: false) {
        VStack(alignment: .leading, spacing: 16) {
          VStack(alignment: .leading, spacing: 10) {
            ViewThatFits(in: .horizontal) {
              HStack(spacing: 10) { ident(a) }
              VStack(alignment: .leading, spacing: 8) { ident(a) }
            }
            Text("\(a.town) \(m.t("to")) \(b.town)")
              .font(.system(size: 40, weight: .black)).foregroundStyle(.white).lineLimit(3).minimumScaleFactor(0.6)
              .shadow(color: .black.opacity(0.5), radius: 10, y: 2)
            ViewThatFits(in: .horizontal) {
              HStack(alignment: .bottom) { count(x, up, down, wait, now); Spacer(minLength: 12); chip(x, up || down) }
              VStack(alignment: .leading, spacing: 12) { count(x, up, down, wait, now); chip(x, up || down) }
            }
            .padding(.top, 6)
          }
          .padding(.top, max(150, g.size.height * 0.24))
          VStack(spacing: 0) {
            RouteMap(from: a, to: b, codes: (flight.from, flight.to), part: part).frame(height: 200)
            HStack(alignment: .top, spacing: 0) {
              end(a, x.dep, flight.dep, down ? [] : extra("depart", gate: true))
              Rectangle().fill(.white.opacity(0.14)).frame(width: 1)
              end(b, x.arr, flight.arr, extra("arrive", gate: true))
            }
            .fixedSize(horizontal: false, vertical: true)
          }
          .background(LinearGradient(colors: [Color(red: 0.247, green: 0.384, blue: 0.812), Color(red: 0.133, green: 0.235, blue: 0.549), Color(red: 0.078, green: 0.125, blue: 0.31)], startPoint: .topTrailing, endPoint: .bottomLeading))
          .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
          if let h = m.hotel {
            HStack(spacing: 14) {
              if let p = h.photo { Image(uiImage: p).resizable().scaledToFill().frame(width: 116, height: 100).clipped() }
              VStack(alignment: .leading, spacing: 3) {
                Text(m.t("Staying at")).font(.system(size: 15, weight: .semibold)).foregroundStyle(soft)
                Text(h.name).font(.system(size: 19, weight: .bold)).foregroundStyle(.white)
              }
              .padding(.vertical, 12).padding(.trailing, 12)
              Spacer(minLength: 0)
            }
            .background(Color(red: 0.102, green: 0.137, blue: 0.282), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
          }
          Text(m.t(down || x.cancelled ? "Times are local to each airport." : m.live != nil ? "Times are local to each airport and update by themselves." : "Times are local to each airport. Delays, the gate and the bag belt show here from 8 hours before it leaves."))
            .font(.system(size: 15)).foregroundStyle(soft)
          if !m.credit.isEmpty { Text("\(m.credit), Wikimedia Commons").font(.system(size: 13)).foregroundStyle(soft.opacity(0.8)) }
        }
        .padding(.horizontal, 18)
        .padding(.bottom, 24)
        .frame(maxWidth: 620)
        .frame(maxWidth: .infinity)
        .background(alignment: .top) { photo(g.size.width, max(420, g.size.height * 0.56) + g.safeAreaInsets.top).offset(y: -g.safeAreaInsets.top) }
      }
      .safeAreaInset(edge: .bottom) {
        GetAppButton().padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 6).background(.ultraThinMaterial)
      }
    }
  }

  @ViewBuilder private func ident(_ a: ClipAirport) -> some View {
    if let l = m.logo { LogoPlate(image: l) }
    Text("\(flight.label)  \(day(flight.dep, a.zone, "EEEEdMMMM"))")
      .font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(2).shadow(color: .black.opacity(0.6), radius: 6, y: 1)
  }

  private func photo(_ w: CGFloat, _ h: CGFloat) -> some View {
    ZStack {
      if let p = m.photo { Image(uiImage: p).resizable().scaledToFill().transition(.opacity) }
      LinearGradient(stops: [.init(color: night.opacity(0.6), location: 0), .init(color: night.opacity(0.12), location: 0.34), .init(color: night.opacity(0.78), location: 0.76), .init(color: night, location: 1)], startPoint: .top, endPoint: .bottom)
    }
    .frame(width: w, height: h).clipped().animation(.easeOut(duration: 0.4), value: m.photo == nil)
  }

  @ViewBuilder private func count(_ x: ClipTimes, _ up: Bool, _ down: Bool, _ wait: Bool, _ now: Date) -> some View {
    if x.cancelled || down || wait {
      Text(m.t(x.cancelled ? "This flight is cancelled" : wait ? "Waiting to take off" : x.landed || m.live == nil ? "Landed" : "Should have landed"))
        .font(.system(size: 28, weight: .heavy)).foregroundStyle(.white)
    } else {
      VStack(alignment: .leading, spacing: 8) {
        Text(m.t(up ? "Lands in" : "Leaves in")).font(.system(size: 17, weight: .bold)).foregroundStyle(soft)
        FlipTiles(left: (up ? x.arr : x.dep).timeIntervalSince(now))
      }
    }
  }

  private func chip(_ x: ClipTimes, _ arriving: Bool) -> some View {
    let late = arriving ? x.arrLate : x.late
    let green = Color(red: 0.357, green: 0.89, blue: 0.604), amber = Color(red: 1, green: 0.753, blue: 0.38), red = Color(red: 1, green: 0.56, blue: 0.56)
    let (s, c): (String, Color) =
      x.cancelled ? (m.t("Cancelled"), red) : x.diverted ? (m.t("Diverted"), red) : m.live == nil ? (m.t("Timetable"), .white)
      : late >= 5 ? ("\(late >= 60 ? "\(late / 60)h \(late % 60)m" : "\(late)m") \(m.t("late"))", amber) : late <= -5 ? ("\(-late)m \(m.t("early"))", green) : (m.t("On time"), green)
    return Text(s).font(.system(size: 16, weight: .heavy)).foregroundStyle(c).padding(.horizontal, 15).padding(.vertical, 9).background(c.opacity(0.17), in: Capsule())
  }

  private func extra(_ side: String, gate: Bool) -> [String] {
    guard let d = m.live?[side] as? [String: Any] else { return [] }
    var out: [String] = []
    if let v = d["terminal"] as? String { out.append("\(m.t("Terminal")) \(v)") }
    if let v = d["gate"] as? String { out.append("\(m.t("Gate")) \(v)") }
    if let v = d["baggage"] as? String { out.append("\(m.t("Bags at belt")) \(v)") }
    return out
  }

  private func end(_ a: ClipAirport, _ at: Date, _ was: Date, _ info: [String]) -> some View {
    let here = clock(at, .current), there = clock(at, a.zone)
    return VStack(alignment: .leading, spacing: 3) {
      Text(a.name).font(.system(size: 17, weight: .heavy)).fixedSize(horizontal: false, vertical: true)
      Text(there).font(.system(size: 38, weight: .black)).monospacedDigit()
      if clock(was, a.zone) != there { Text("\(m.t("was")) \(Text(clock(was, a.zone)).strikethrough())").font(.system(size: 16, weight: .bold)).foregroundStyle(soft) }
      Group {
        Text(day(at, a.zone, "EEEdMMM"))
        if here != there { Text("\(here) \(m.t("your time"))") }
        ForEach(info, id: \.self) { Text($0) }
      }
      .font(.system(size: 15, weight: .medium)).foregroundStyle(Color(red: 0.827, green: 0.863, blue: 0.973))
    }
    .foregroundStyle(.white)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .padding(16)
  }

  private func clock(_ d: Date, _ z: TimeZone) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_GB")
    f.timeZone = z
    f.dateFormat = "HH:mm"
    return f.string(from: d)
  }
  private func day(_ d: Date, _ z: TimeZone, _ t: String) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: (Locale.preferredLanguages.first ?? "en-GB").hasPrefix("en") ? "en_GB" : Locale.preferredLanguages[0])
    f.timeZone = z
    f.setLocalizedDateFormatFromTemplate(t)
    return f.string(from: d)
  }
}
