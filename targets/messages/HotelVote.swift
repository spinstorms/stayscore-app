import Foundation
import ImageIO
import SwiftUI
import UIKit

// N150 (Oliver 16 Dec): the group-chat hotel vote. Everything the bubble needs lives in the message URL (hotels and
// who voted for which), so there is no server: each vote sends a new message in the same MSSession and Messages
// replaces the bubble in place.

// MARK: - Palette (StayOdds navy and orange, as the App Clip and widgets)

enum VoteBrand {
  static let navy = Color(red: 0.039, green: 0.122, blue: 0.145) // #0A1F25 navyDeep
  static let navyCard = Color(red: 0.102, green: 0.227, blue: 0.263) // #1A3A43 navyCard
  static let ink = Color(red: 0.110, green: 0.165, blue: 0.267) // the key's navy in the app icon
  static let orange = Color(red: 0.910, green: 0.314, blue: 0.102) // widgets' coral #E8501A
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let sand = Color(red: 0.980, green: 0.965, blue: 0.941)
  static let gold = Color(red: 1.0, green: 0.769, blue: 0.361) // #FFC45C
}

// MARK: - A hotel on the ballot

struct VoteHotel: Identifiable, Hashable {
  let id: String
  var name: String
  var place: String
  var score: Int?
  /// a logo bundled with the widgets (logo_<brand> or logo_h_<id>), when the sender's app knew it
  var logoKey: String?

  /// the key the app caches this hotel's photo under in the App Group (lib/widgetSync.ts widgetImageKey)
  var imageKey: String {
    let safe = id.map { ch -> String in
      let ok = ch.isASCII && (ch.isLetter || ch.isNumber || ch == "_" || ch == "-")
      return ok ? String(ch) : "_"
    }.joined()
    return "h_" + String(safe.prefix(70))
  }

  /// the hotel's own name without the brand's long tail ("The Sira, a Luxury Collection Resort" -> "The Sira")
  var shortName: String {
    let cut = name.split(whereSeparator: { ",(—–".contains($0) }).first.map(String.init) ?? name
    let t = cut.trimmingCharacters(in: .whitespaces)
    return t.isEmpty ? name : t
  }

  var appLink: URL? { URL(string: "stayodds://hotel/\(id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id)") }
  var webLink: URL? { URL(string: "https://stayodds.com/stayodds/\(id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id)/") }

  init(id: String, name: String, place: String, score: Int?, logoKey: String?) {
    self.id = id
    self.name = name
    self.place = place
    self.score = score
    self.logoKey = logoKey
  }

  init(_ h: WidgetHotelSnapshot) {
    self.init(id: h.id, name: h.name, place: VoteHotel.place(h.location, h.country), score: h.stayOdds, logoKey: h.logoKey)
  }

  init(_ s: WidgetTripStop) {
    self.init(id: s.id, name: s.name, place: VoteHotel.place(s.location, s.country), score: s.stayOdds, logoKey: s.logoKey)
  }

  static func place(_ location: String?, _ country: String?) -> String {
    let town = (location ?? "").split(whereSeparator: { ",/".contains($0) }).map { $0.trimmingCharacters(in: .whitespaces) }.last ?? ""
    let c = (country ?? "").trimmingCharacters(in: .whitespaces)
    if town.isEmpty || town.lowercased() == c.lowercased() { return c }
    return c.isEmpty ? town : "\(town), \(c)"
  }
}

// MARK: - The vote, carried in the message URL

struct HotelVote: Equatable {
  var hotels: [VoteHotel]
  /// participant identifier (UUID string) -> the hotel id they picked; one vote each, and it can change
  var votes: [String: String] = [:]
  var creator: String?
  var lastVoter: String?

  static let marker = "sov"

  func count(_ h: VoteHotel) -> Int { votes.values.filter { $0 == h.id }.count }
  var total: Int { votes.count }

  /// the hotel with the most votes, nil while nobody has voted or two are level
  var leader: VoteHotel? {
    let counts = hotels.map { ($0, count($0)) }
    guard let top = counts.max(by: { $0.1 < $1.1 }), top.1 > 0 else { return nil }
    return counts.filter { $0.1 == top.1 }.count == 1 ? top.0 : nil
  }

  var url: URL? {
    // the leader's (or first hotel's) page on stayodds.com, so someone without the app (or on a Mac) lands somewhere
    // useful; the vote itself rides along in the query
    let page = leader ?? hotels.first
    var c = URLComponents(string: page?.webLink?.absoluteString ?? "https://stayodds.com/")
    var items: [URLQueryItem] = [URLQueryItem(name: HotelVote.marker, value: "1")]
    for (i, h) in hotels.enumerated() {
      items.append(URLQueryItem(name: "h\(i)", value: h.id))
      items.append(URLQueryItem(name: "n\(i)", value: h.name))
      if !h.place.isEmpty { items.append(URLQueryItem(name: "p\(i)", value: h.place)) }
      if let s = h.score { items.append(URLQueryItem(name: "s\(i)", value: String(s))) }
      if let k = h.logoKey, !k.isEmpty { items.append(URLQueryItem(name: "k\(i)", value: k)) }
    }
    let ballot = votes.compactMap { voter, hid -> String? in
      guard let i = hotels.firstIndex(where: { $0.id == hid }) else { return nil }
      return "\(voter):\(i)"
    }.sorted()
    if !ballot.isEmpty { items.append(URLQueryItem(name: "v", value: ballot.joined(separator: ","))) }
    if let c0 = creator { items.append(URLQueryItem(name: "by", value: c0)) }
    if let l = lastVoter { items.append(URLQueryItem(name: "last", value: l)) }
    c?.queryItems = items
    return c?.url
  }

  init(hotels: [VoteHotel], creator: String?) {
    self.hotels = hotels
    self.creator = creator
  }

  init?(url: URL?) {
    guard let url = url, let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
          items.contains(where: { $0.name == HotelVote.marker }) else { return nil }
    var q: [String: String] = [:]
    for it in items { if let v = it.value { q[it.name] = v } }
    var list: [VoteHotel] = []
    for i in 0..<4 {
      guard let id = q["h\(i)"], !id.isEmpty else { continue }
      list.append(VoteHotel(id: id, name: q["n\(i)"] ?? id, place: q["p\(i)"] ?? "", score: q["s\(i)"].flatMap { Int($0) },
                            logoKey: q["k\(i)"]))
    }
    guard list.count >= 2 else { return nil }
    hotels = list
    for pair in (q["v"] ?? "").split(separator: ",") {
      let bits = pair.split(separator: ":")
      guard bits.count == 2, let i = Int(bits[1]), list.indices.contains(i) else { continue }
      votes[String(bits[0])] = list[i].id
    }
    creator = q["by"]
    lastVoter = q["last"]
  }
}

// MARK: - Where the hotels come from: the widget snapshot (shortlist, trips) and the full catalogue

struct CatalogRow: Decodable {
  let id: String
  let n: String
  let l: String?
  let c: String?
  let s: Int?
}

enum VoteSources {
  static func snapshot() -> StayOddsWidgetSnapshot? { SnapshotStore.loadIfSynced() }

  static func shortlist(_ snap: StayOddsWidgetSnapshot?) -> [VoteHotel] {
    var seen = Set<String>()
    return (snap?.shortlist ?? []).map(VoteHotel.init).filter { seen.insert($0.id).inserted }
  }

  static func trips(_ snap: StayOddsWidgetSnapshot?) -> [(name: String, hotels: [VoteHotel])] {
    (snap?.allTrips ?? []).compactMap { t in
      var seen = Set<String>()
      let hs = t.stops.map(VoteHotel.init).filter { seen.insert($0.id).inserted }
      return hs.isEmpty ? nil : (t.name, hs)
    }
  }

  private static var catalogCache: [CatalogRow]?

  static func catalog() -> [CatalogRow] {
    if let c = catalogCache { return c }
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup),
          let data = try? Data(contentsOf: base.appendingPathComponent("hotel-catalog.json")),
          let list = try? JSONDecoder().decode([CatalogRow].self, from: data) else { return [] }
    catalogCache = list
    return list
  }

  static func fold(_ s: String) -> String {
    s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
      .replacingOccurrences(of: "&", with: " and ")
      .components(separatedBy: CharacterSet.alphanumerics.inverted)
      .filter { !$0.isEmpty }
      .joined(separator: " ")
  }

  /// every word typed must start a word of the name or place; best StayOdds score first
  static func search(_ text: String, limit: Int = 40) -> [VoteHotel] {
    let words = fold(text).split(separator: " ").map(String.init)
    let all = catalog()
    let hits: [CatalogRow]
    if words.isEmpty {
      hits = Array(all.sorted { ($0.s ?? 0) > ($1.s ?? 0) }.prefix(limit))
    } else {
      hits = Array(all.filter { row in
        let hay = " " + fold("\(row.n) \(row.l ?? "") \(row.c ?? "")")
        return words.allSatisfy { hay.contains(" " + $0) }
      }.sorted { ($0.s ?? 0) > ($1.s ?? 0) }.prefix(limit))
    }
    return hits.map { VoteHotel(id: $0.id, name: $0.n, place: VoteHotel.place($0.l, $0.c), score: $0.s, logoKey: nil) }
  }
}

// MARK: - Photos and logos

/// Hotel photos and brand logos for the picker, the board and the bubble. Photos: the copy the app saved for the
/// widgets, else the hotel's card photo or thumbnail on stayodds.com. Logos: the widgets' bundled logos (the
/// hotel's own first, then its brand's), else the hotel's own logo on stayodds.com.
@MainActor
final class VoteArt: ObservableObject {
  static let shared = VoteArt()

  @Published private(set) var photos: [String: UIImage] = [:]
  @Published private(set) var logos: [String: UIImage] = [:]
  private var asked = Set<String>()

  func photo(_ h: VoteHotel) -> UIImage? { photos[h.id] }
  func logo(_ h: VoteHotel) -> UIImage? { logos[h.id] }

  func ensure(_ h: VoteHotel) {
    guard asked.insert(h.id).inserted else { return }
    Task { await load(h) }
  }

  /// waits (up to `timeout` seconds) for every hotel's photo and logo, so the bubble is drawn with them
  func ready(_ hotels: [VoteHotel], timeout: Double = 6) async {
    await withTaskGroup(of: Bool.self) { race in
      race.addTask { @MainActor in
        await withTaskGroup(of: Void.self) { loads in
          for h in hotels where self.photos[h.id] == nil || self.logos[h.id] == nil {
            self.asked.insert(h.id)
            loads.addTask { @MainActor in await self.load(h) }
          }
        }
        return true
      }
      race.addTask {
        try? await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000))
        return false
      }
      _ = await race.next()
      race.cancelAll()
    }
  }

  private func load(_ h: VoteHotel) async {
    if photos[h.id] == nil {
      if let img = SharedArtwork.cachedPhoto(h.imageKey) {
        photos[h.id] = VoteArt.downscaled(img, maxPixel: 1200)
      } else {
        let enc = h.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? h.id
        for u in ["https://stayodds.com/assets/card-photos/\(enc).webp", "https://stayodds.com/assets/thumbs/\(enc).webp"] {
          if let img = await VoteArt.fetch(u, maxPixel: 1200) { photos[h.id] = img; break }
        }
      }
    }
    if logos[h.id] == nil {
      if let img = VoteArt.bundledLogo(for: h) {
        logos[h.id] = img
      } else {
        let enc = h.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? h.id
        if let img = await VoteArt.fetch("https://stayodds.com/assets/hotel-logos-hd/\(enc).png", maxPixel: 600) {
          logos[h.id] = img
        }
      }
    }
  }

  // MARK: bundled logos

  /// the extension's own bundle (brand logos), then the widgets extension next to it in the app (hotel logos)
  private static let bundles: [Bundle] = {
    var list = [Bundle.main]
    let plugIns = Bundle.main.bundleURL.deletingLastPathComponent()
    if let w = Bundle(url: plugIns.appendingPathComponent("StayOddsWidgets.appex")) { list.append(w) }
    return list
  }()

  static func image(named key: String) -> UIImage? {
    for b in bundles {
      if let p = b.path(forResource: key, ofType: "png"), let img = UIImage(contentsOfFile: p) { return img }
    }
    return nil
  }

  static func bundledLogo(for h: VoteHotel) -> UIImage? {
    if let k = h.logoKey, !k.isEmpty, let img = image(named: k) { return img }
    if let img = image(named: "logo_h_" + h.id.replacingOccurrences(of: "-", with: "_")) { return img }
    if let slug = brandSlug(for: h.name), let img = image(named: "logo_" + slug.replacingOccurrences(of: "-", with: "_")) { return img }
    return nil
  }

  /// brand name (folded) -> logo slug, from assets/brand-logos/map.json bundled as brand-map.json, longest first
  private static let brandNames: [(String, String)] = {
    guard let p = Bundle.main.path(forResource: "brand-map", ofType: "json"),
          let data = try? Data(contentsOf: URL(fileURLWithPath: p)),
          let map = try? JSONDecoder().decode([String: String].self, from: data) else { return [] }
    var out: [(String, String)] = []
    for (name, path) in map {
      let slug = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
      let full = VoteSources.fold(name)
      var forms = [full]
      for tail in [" hotels and resorts", " hotels", " resorts", " hotel"] where full.hasSuffix(tail) {
        forms.append(String(full.dropLast(tail.count)))
      }
      for f in forms where f.count >= 4 { out.append((f, slug)) }
    }
    return out.sorted { $0.0.count > $1.0.count }
  }()

  static func brandSlug(for hotelName: String) -> String? {
    let hay = " " + VoteSources.fold(hotelName) + " "
    if hay.hasPrefix(" w ") { return "w-hotels" }
    return brandNames.first(where: { hay.contains(" \($0.0) ") })?.1
  }

  // MARK: downloads

  private static func fetch(_ urlString: String, maxPixel: CGFloat) async -> UIImage? {
    guard let url = URL(string: urlString) else { return nil }
    var req = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 8)
    req.setValue("StayOdds-Messages", forHTTPHeaderField: "User-Agent")
    guard let (data, resp) = try? await URLSession.shared.data(for: req),
          (resp as? HTTPURLResponse)?.statusCode == 200 else { return nil }
    return decode(data, maxPixel: maxPixel)
  }

  /// decodes straight to a small bitmap (WebP too): Messages extensions have little memory
  nonisolated static func decode(_ data: Data, maxPixel: CGFloat) -> UIImage? {
    guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
    let opts: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixel,
    ]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    return UIImage(cgImage: cg)
  }

  nonisolated static func downscaled(_ img: UIImage, maxPixel: CGFloat) -> UIImage {
    let px = max(img.size.width, img.size.height) * img.scale
    guard px > maxPixel else { return img }
    let k = maxPixel / px
    let size = CGSize(width: img.size.width * img.scale * k, height: img.size.height * img.scale * k)
    let fmt = UIGraphicsImageRendererFormat()
    fmt.scale = 1
    return UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
  }
}
