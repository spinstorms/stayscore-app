// StayOdds App Clip (com.stayodds.app.Clip, app 1.3.5): opens from a stayodds.com hotel link, a QR code or an NFC tag
// (https://stayodds.com/stayodds/<hotel>/) and shows that hotel: its real photo, brand logo, the StayOdds % in a big
// ring, where it is, three reasons, more photos, "Get StayOdds" (SKOverlay for the full app) and "See prices" (the
// hotel page on stayodds.com). Plain SwiftUI, no React Native, so the Clip stays tiny.
//
// Data: https://stayodds.com/data/share-facts.json (every hotel's score, guest sources, ranks, photo and price; ~300 KB
// gzipped, the smallest catalogue the site has), the brand logo map and the hotel page itself (for its gallery).

import SafariServices
import StoreKit
import SwiftUI
import UIKit

private let siteBase = URL(string: "https://stayodds.com")!

// MARK: - Palette (the app's dark theme: navy, teal accent, coral key)

private enum Palette {
  static let canvas = Color(red: 0.039, green: 0.122, blue: 0.145)  // #0A1F25 navyDeep
  static let card = Color(red: 0.102, green: 0.227, blue: 0.263)  // #1A3A43 navyCard
  static let accent = Color(red: 0.078, green: 0.722, blue: 0.651)  // #14B8A6
  static let accentInk = Color(red: 0.051, green: 0.067, blue: 0.063)  // #0D1110
  static let coral = Color(red: 0.957, green: 0.478, blue: 0.369)  // #F47A5E
  static let amber = Color(red: 0.961, green: 0.620, blue: 0.043)  // #F59E0B
  static let green = Color(red: 0.204, green: 0.827, blue: 0.600)  // #34D399
}

// MARK: - Model

struct GuestSource: Hashable {
  let name: String
  let rating: Double
  let scale: Double
  let count: Int
}

struct Reason: Hashable {
  let icon: String
  let title: String
  let detail: String
}

struct ClipHotel {
  let id: String
  let pageSlug: String
  let name: String
  let place: String
  let brand: String?
  let photoPath: String?
  let score: Int?
  let sources: [GuestSource]
  let critics: [String]
  let ourStay: String?
  let areaRank: (rank: Int, of: Int, group: String)?
  let priceRank: (rank: Int, of: Int, band: String, where: String)?
  let nightlyGbp: Int?
  let bestMonths: String?

  init?(id: String, pageSlug: String, raw: [String: Any]) {
    guard let name = raw["n"] as? String, !name.isEmpty else { return nil }
    self.id = id
    self.pageSlug = pageSlug
    self.name = name
    place = (raw["w"] as? String) ?? ""
    brand = raw["b"] as? String
    photoPath = raw["p"] as? String
    score = (raw["s"] as? NSNumber)?.intValue
    sources = ((raw["g"] as? [[Any]]) ?? []).compactMap { row in
      guard row.count >= 3, let name = row[0] as? String,
        let rating = (row[1] as? NSNumber)?.doubleValue,
        let scale = (row[2] as? NSNumber)?.doubleValue, scale > 0
      else { return nil }
      let count = row.count > 3 ? ((row[3] as? NSNumber)?.intValue ?? 0) : 0
      return GuestSource(name: name, rating: rating, scale: scale, count: count)
    }
    critics = (raw["c"] as? [String]) ?? []
    ourStay = raw["u"] as? String
    if let ar = raw["ar"] as? [Any], ar.count >= 3, let r = (ar[0] as? NSNumber)?.intValue,
      let of = (ar[1] as? NSNumber)?.intValue, let g = ar[2] as? String
    {
      areaRank = (r, of, g)
    } else {
      areaRank = nil
    }
    if let pr = raw["pr"] as? [Any], pr.count >= 4, let r = (pr[0] as? NSNumber)?.intValue,
      let of = (pr[1] as? NSNumber)?.intValue, let band = pr[2] as? String, let wh = pr[3] as? String
    {
      priceRank = (r, of, band, wh)
    } else {
      priceRank = nil
    }
    nightlyGbp = (raw["gbp"] as? NSNumber)?.intValue
    bestMonths = raw["bm"] as? String
  }

  var pageURL: URL { siteBase.appendingPathComponent("stayodds/\(pageSlug)/") }

  var photoURL: URL? {
    guard let p = photoPath, !p.isEmpty else { return nil }
    return URL(string: p.hasPrefix("http") ? p : "\(siteBase.absoluteString)/\(p)")
  }

  /// The same words the app uses under the score (components/HotelDetailContent.tsx)
  var band: String {
    guard let s = score else { return "Guest scores still coming in" }
    if s >= 90 { return "A great stay" }
    if s >= 82 { return "A very good stay" }
    if s >= 74 { return "A good stay, with caveats" }
    return "Mixed reviews"
  }

  var scoreColor: Color {
    guard let s = score else { return .white.opacity(0.6) }
    if s >= 90 { return Palette.green }
    if s >= 82 { return Palette.accent }
    if s >= 74 { return Palette.amber }
    return Palette.coral
  }

  var totalReviews: Int { sources.reduce(0) { $0 + $1.count } }

  var priceLine: String? {
    guard let gbp = nightlyGbp, gbp > 0 else { return nil }
    return "About £\(gbp.formatted()) a night"
  }

  /// Three reasons, best first: guests, our own stay, critics and awards, ranks, then the best months to go
  var reasons: [Reason] {
    var out: [Reason] = []
    if let top = sources.first {
      var detail = "\(Self.rating(top)) from \(top.count.formatted()) \(Self.reviewers(top))"
      if let next = sources.dropFirst().first {
        detail += " · \(Self.rating(next)) on \(next.name)"
      }
      out.append(Reason(icon: "star.fill", title: "Guests love it", detail: detail))
    }
    if let u = ourStay, !u.isEmpty {
      let detail = u == "visited" ? "Checked in person, not just read about" : "We scored it \(u) after our own stay"
      out.append(Reason(icon: "suitcase.rolling.fill", title: "We stayed here", detail: detail))
    }
    if !critics.isEmpty {
      out.append(Reason(icon: "rosette", title: "Critics agree", detail: critics.prefix(2).joined(separator: " · ")))
    }
    if let ar = areaRank, ar.rank > 0, ar.of > 1 {
      out.append(
        Reason(
          icon: "trophy.fill", title: "#\(ar.rank) of \(ar.of) in \(ar.group)",
          detail: "Ranked by guests against every hotel we track there"))
    }
    if let pr = priceRank, pr.rank > 0, pr.of > 1 {
      out.append(
        Reason(
          icon: "sterlingsign.circle.fill", title: "#\(pr.rank) of \(pr.of) at \(pr.band)",
          detail: "For guests, in \(pr.where)"))
    }
    if let bm = bestMonths, !bm.isEmpty {
      out.append(Reason(icon: "sun.max.fill", title: "Best months: \(bm)", detail: "When the weather is at its best"))
    }
    // newer hotels with little data still get three full rows, so the card never looks empty
    if let gbp = nightlyGbp, gbp > 0 {
      out.append(
        Reason(icon: "sterlingsign.circle.fill", title: "About £\(gbp.formatted()) a night", detail: "Live prices for your dates on stayodds.com"))
    }
    return Array(out.prefix(3))
  }

  /// The guide price already has its own row, so the button doesn't say it again
  var priceInReasons: Bool { reasons.contains { $0.title.hasPrefix("About £") } }

  private static func rating(_ s: GuestSource) -> String {
    let r = s.rating.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(s.rating)) : String(format: "%.1f", s.rating)
    return "\(r)/\(Int(s.scale))"
  }

  private static func reviewers(_ s: GuestSource) -> String {
    let lower = s.name.lowercased()
    if lower.contains("guest") { return lower }
    return "reviews on \(s.name)"
  }
}

@MainActor
final class ClipModel: ObservableObject {
  enum Phase {
    case idle
    case loading
    case ready(ClipHotel)
    case failed(String)
  }

  @Published var phase: Phase = .idle
  @Published var photo: UIImage?
  @Published var logo: UIImage?
  @Published var gallery: [URL] = []
  @Published var isTopPick = false

  private var loadedFor: String?
  private static var facts: [String: Any]?

  private let session: URLSession = {
    let cfg = URLSessionConfiguration.default
    cfg.requestCachePolicy = .useProtocolCachePolicy
    cfg.urlCache = URLCache(memoryCapacity: 8 << 20, diskCapacity: 40 << 20)
    cfg.timeoutIntervalForRequest = 20
    return URLSession(configuration: cfg)
  }()

  /// No invocation URL after a moment (opened from the App Library or Xcode): show a top pick instead of a blank page
  func startIfIdle() async {
    if let s = ProcessInfo.processInfo.environment["_XCAppClipURL"], let url = URL(string: s) {
      open(url)
      return
    }
    try? await Task.sleep(nanoseconds: 700_000_000)
    if case .idle = phase { open(nil) }
  }

  func open(_ url: URL?) {
    let slug = url.flatMap(Self.hotelSlug(from:))
    let key = slug ?? "*top*"
    if loadedFor == key, case .ready = phase { return }
    loadedFor = key
    phase = .loading
    photo = nil
    logo = nil
    gallery = []
    Task { await load(slug: slug) }
  }

  func retry() {
    let slug = loadedFor == "*top*" ? nil : loadedFor
    loadedFor = nil
    phase = .loading
    Task { await load(slug: slug) }
  }

  /// /stayodds/<slug>/ (the hotel page), /hotel/<id>/ and /hotels/<id>/ (older links), or ?hotel= / ?id=
  nonisolated static func hotelSlug(from url: URL) -> String? {
    let parts = url.pathComponents.filter { $0 != "/" && !$0.isEmpty }
    if parts.count >= 2, ["stayodds", "hotel", "hotels"].contains(parts[0].lowercased()) {
      return parts[1].lowercased()
    }
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    if let q = items.first(where: { $0.name == "hotel" || $0.name == "id" })?.value, !q.isEmpty {
      return q.lowercased()
    }
    return nil
  }

  private func load(slug: String?) async {
    do {
      let facts = try await loadFacts()
      var id = slug
      var page = slug
      if let s = slug, facts[s] == nil {
        // a renamed hotel's page lives at its new name; the page's own photo path gives the id the data uses
        id = try? await idFromPage(slug: s)
      }
      if slug == nil {
        id = Self.topPick(in: facts)
        page = id
        isTopPick = true
      } else {
        isTopPick = false
      }
      guard let hid = id, let raw = facts[hid] as? [String: Any],
        let hotel = ClipHotel(id: hid, pageSlug: page ?? hid, raw: raw)
      else {
        phase = .failed("We couldn't find that hotel. It may have a new address on stayodds.com.")
        return
      }
      // photo and logo arrive together with the text, so the card never jumps
      async let photoImg = image(at: hotel.photoURL)
      async let logoImg = logoImage(for: hotel)
      let (p, l) = await (photoImg, logoImg)
      photo = p
      logo = l
      phase = .ready(hotel)
      gallery = await galleryURLs(page: hotel.pageURL, skip: hotel.photoURL)
    } catch {
      phase = .failed("No connection right now. Check your signal and try again.")
    }
  }

  private func loadFacts() async throws -> [String: Any] {
    if let f = Self.facts { return f }
    let (data, resp) = try await session.data(from: siteBase.appendingPathComponent("data/share-facts.json"))
    guard (resp as? HTTPURLResponse)?.statusCode == 200,
      let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { throw URLError(.badServerResponse) }
    Self.facts = obj
    return obj
  }

  private static func topPick(in facts: [String: Any]) -> String? {
    var best: (id: String, score: Int, reviews: Int)?
    for (id, value) in facts {
      guard let raw = value as? [String: Any], raw["p"] != nil, let s = (raw["s"] as? NSNumber)?.intValue
      else { continue }
      let reviews = ((raw["g"] as? [[Any]]) ?? []).reduce(0) { $0 + (($1.count > 3 ? $1[3] as? NSNumber : nil)?.intValue ?? 0) }
      if best == nil || s > best!.score || (s == best!.score && reviews > best!.reviews) {
        best = (id, s, reviews)
      }
    }
    return best?.id
  }

  private func pageHTML(_ url: URL) async -> String? {
    guard let (data, resp) = try? await session.data(from: url),
      (resp as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return String(data: data, encoding: .utf8)
  }

  private func idFromPage(slug: String) async throws -> String? {
    guard let html = await pageHTML(siteBase.appendingPathComponent("stayodds/\(slug)/")) else { return nil }
    let re = try NSRegularExpression(pattern: #"assets/(?:card-photos|thumbs)/([a-z0-9-]+)\.webp"#)
    let range = NSRange(html.startIndex..., in: html)
    guard let m = re.firstMatch(in: html, range: range), let r = Range(m.range(at: 1), in: html) else { return nil }
    return String(html[r])
  }

  /// The hotel page's own gallery (real photos of the hotel), up to six, for the strip under the reasons
  private func galleryURLs(page: URL, skip: URL?) async -> [URL] {
    guard let html = await pageHTML(page),
      let re = try? NSRegularExpression(pattern: #"https://[^"' )]+\.(?:jpe?g|webp)"#, options: [.caseInsensitive])
    else { return [] }
    var seen = Set<String>()
    var out: [URL] = []
    for m in re.matches(in: html, range: NSRange(html.startIndex..., in: html)) {
      guard let r = Range(m.range, in: html) else { continue }
      let s = String(html[r])
      if s.contains("card-photos") || s.contains("thumbs/") || s.contains("logo") || s == skip?.absoluteString { continue }
      if seen.insert(s).inserted, let u = URL(string: s) { out.append(u) }
      if out.count == 6 { break }
    }
    return out
  }

  private func image(at url: URL?) async -> UIImage? {
    guard let url, let (data, resp) = try? await session.data(from: url),
      (resp as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return UIImage(data: data)
  }

  /// The hotel's own logo when the site has one, else its brand's logo (the same files the app and the site show)
  private func logoImage(for hotel: ClipHotel) async -> UIImage? {
    if let own = await image(at: siteBase.appendingPathComponent("assets/hotel-logos-hd/\(hotel.id).png")) {
      return own
    }
    guard let brand = hotel.brand,
      let (data, _) = try? await session.data(from: siteBase.appendingPathComponent("assets/brand-logos/map.json")),
      let map = try? JSONSerialization.jsonObject(with: data) as? [String: String],
      let path = map[brand]
    else { return nil }
    return await image(at: URL(string: siteBase.absoluteString + path))
  }
}

// MARK: - App

@main
struct StayOddsClipApp: App {
  @StateObject private var model = ClipModel()
  /// a shared flight (stayodds.com/flight/?f=..) shows the flight, everything else a hotel
  @State private var flight: SharedFlight? = ProcessInfo.processInfo.environment["_XCAppClipURL"].flatMap { URL(string: $0) }.flatMap { SharedFlight($0) }

  private func open(_ url: URL?) {
    flight = url.flatMap { SharedFlight($0) }
    if flight == nil { model.open(url) }
  }

  var body: some Scene {
    WindowGroup {
      Group {
        if let flight {
          SharedFlightView(flight: flight).id(flight)  // another link starts afresh: never the last flight's gate
        } else {
          ClipRootView()
            .environmentObject(model)
            .task { await model.startIfIdle() }
        }
      }
        .preferredColorScheme(.dark)
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
          open(activity.webpageURL)
        }
        .onOpenURL { open($0) }
    }
  }
}

// MARK: - Views

struct ClipRootView: View {
  @EnvironmentObject private var model: ClipModel

  var body: some View {
    ZStack {
      Palette.canvas.ignoresSafeArea()
      switch model.phase {
      case .idle, .loading:
        LoadingView()
      case .failed(let message):
        FailedView(message: message)
      case .ready(let hotel):
        HotelClipView(hotel: hotel)
          .transition(.opacity)
      }
    }
    .animation(.easeOut(duration: 0.35), value: model.phaseKey)
  }
}

extension ClipModel {
  var phaseKey: String {
    switch phase {
    case .idle: return "idle"
    case .loading: return "loading"
    case .failed: return "failed"
    case .ready(let h): return "ready-\(h.id)"
    }
  }
}

private struct BrandMark: View {
  var size: CGFloat = 34

  var body: some View {
    HStack(spacing: 10) {
      Image("stayodds-logo-white")
        .resizable()
        .scaledToFit()
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: size * 0.24, style: .continuous))
      Text("StayOdds")
        .font(.system(size: size * 0.62, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
    }
    .shadow(color: .black.opacity(0.35), radius: 6, y: 2)
  }
}

private struct LoadingView: View {
  var body: some View {
    VStack(spacing: 22) {
      BrandMark(size: 56)
      ProgressView()
        .tint(.white)
        .controlSize(.large)
      Text("Finding your hotel…")
        .font(.system(size: 19, weight: .semibold))
        .foregroundStyle(.white.opacity(0.8))
    }
  }
}

private struct FailedView: View {
  @EnvironmentObject private var model: ClipModel
  let message: String

  var body: some View {
    VStack(spacing: 22) {
      BrandMark(size: 56)
      Text(message)
        .font(.system(size: 20, weight: .semibold))
        .multilineTextAlignment(.center)
        .foregroundStyle(.white)
        .padding(.horizontal, 32)
      Button {
        model.retry()
      } label: {
        Text("Try again")
          .font(.system(size: 19, weight: .bold))
          .foregroundStyle(Palette.accentInk)
          .padding(.horizontal, 36)
          .padding(.vertical, 15)
          .background(Palette.accent, in: Capsule())
      }
      GetAppButton()
        .padding(.horizontal, 32)
    }
  }
}

struct HotelClipView: View {
  @EnvironmentObject private var model: ClipModel
  let hotel: ClipHotel
  @State private var showPrices = false

  var body: some View {
    GeometryReader { geo in
      ScrollView(showsIndicators: false) {
        VStack(alignment: .leading, spacing: 0) {
          hero(width: geo.size.width, height: max(360, geo.size.height * 0.52), topInset: geo.safeAreaInsets.top)
          ScoreCard(hotel: hotel)
            .padding(.horizontal, 16)
            .offset(y: -44)
            .padding(.bottom, -44)
          ReasonsCard(reasons: hotel.reasons)
            .padding(.horizontal, 16)
            .padding(.top, 14)
          if !model.gallery.isEmpty {
            GalleryStrip(urls: model.gallery)
              .padding(.top, 22)
          }
          Spacer(minLength: 24)
        }
      }
      .ignoresSafeArea(edges: .top)
      .safeAreaInset(edge: .bottom) {
        actions
      }
    }
    .sheet(isPresented: $showPrices) {
      SafariView(url: hotel.pageURL)
        .ignoresSafeArea()
    }
  }

  private func hero(width: CGFloat, height: CGFloat, topInset: CGFloat) -> some View {
    ZStack(alignment: .bottomLeading) {
      Group {
        if let photo = model.photo {
          Image(uiImage: photo)
            .resizable()
            .scaledToFill()
        } else {
          LinearGradient(
            colors: [Palette.card, Palette.canvas], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
      }
      .frame(width: width, height: height)
      .clipped()

      LinearGradient(
        stops: [
          .init(color: .black.opacity(0.45), location: 0),
          .init(color: .clear, location: 0.28),
          .init(color: .clear, location: 0.45),
          .init(color: Palette.canvas.opacity(0.75), location: 0.78),
          .init(color: Palette.canvas, location: 1),
        ], startPoint: .top, endPoint: .bottom
      )
      .frame(width: width, height: height)

      VStack(alignment: .leading, spacing: 8) {
        if model.isTopPick {
          Text("STAYODDS TOP PICK")
            .font(.system(size: 13, weight: .heavy))
            .tracking(1.2)
            .foregroundStyle(Palette.accentInk)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(Palette.accent, in: Capsule())
        }
        Text(hotel.name)
          .font(.system(size: 34, weight: .bold, design: .serif))
          .foregroundStyle(.white)
          .lineLimit(3)
          .minimumScaleFactor(0.6)
          .shadow(color: .black.opacity(0.4), radius: 8, y: 2)
        if !hotel.place.isEmpty {
          Text(hotel.place)
            .font(.system(size: 18, weight: .semibold))
            .foregroundStyle(.white.opacity(0.88))
            .lineLimit(2)
        }
      }
      .padding(.horizontal, 20)
      .padding(.bottom, 62)
    }
    .frame(width: width, height: height)
    .overlay(alignment: .topLeading) {
      HStack(alignment: .center) {
        BrandMark()
        Spacer()
        if let logo = model.logo {
          LogoPlate(image: logo)
        }
      }
      .padding(.horizontal, 18)
      .padding(.top, topInset + 10)
    }
  }

  private var actions: some View {
    HStack(spacing: 12) {
      Button {
        showPrices = true
      } label: {
        VStack(spacing: 2) {
          Text("See prices")
            .font(.system(size: 19, weight: .bold))
          if let line = hotel.priceLine, !hotel.priceInReasons {
            Text(line)
              .font(.system(size: 13, weight: .semibold))
              .opacity(0.8)
          }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, minHeight: 58)
        .background(.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
          RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(.white.opacity(0.35), lineWidth: 1))
      }
      GetAppButton()
    }
    .padding(.horizontal, 16)
    .padding(.top, 12)
    .padding(.bottom, 6)
    .background(.ultraThinMaterial)
  }
}

/// The full app's App Store card (SKOverlay) over the Clip
struct GetAppButton: View {
  @State private var showOverlay = false

  var body: some View {
    Button {
      showOverlay = true
    } label: {
      HStack(spacing: 10) {
        Image("stayodds-logo-white")
          .resizable()
          .scaledToFit()
          .frame(width: 26, height: 26)
          .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
        Text("Get StayOdds")
          .font(.system(size: 19, weight: .bold))
      }
      .foregroundStyle(Palette.accentInk)
      .frame(maxWidth: .infinity, minHeight: 58)
      .background(Palette.accent, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
    .appStoreOverlay(isPresented: $showOverlay) {
      SKOverlay.AppClipConfiguration(position: .bottom)
    }
  }
}

struct LogoPlate: View {
  let image: UIImage

  var body: some View {
    let h: CGFloat = 30
    let ratio = image.size.height > 0 ? image.size.width / image.size.height : 3
    Image(uiImage: image)
      .resizable()
      .scaledToFit()
      .frame(width: min(132, max(h, h * ratio)), height: h)
      .padding(.horizontal, 12)
      .padding(.vertical, 7)
      .background(.white.opacity(0.96), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
      .shadow(color: .black.opacity(0.3), radius: 8, y: 3)
  }
}

private struct ScoreRing: View {
  let score: Int?
  let color: Color
  var size: CGFloat = 128
  @State private var shown: CGFloat = 0

  var body: some View {
    ZStack {
      Circle()
        .stroke(.white.opacity(0.12), lineWidth: 13)
      Circle()
        .trim(from: 0, to: shown)
        .stroke(
          AngularGradient(colors: [color.opacity(0.65), color], center: .center),
          style: StrokeStyle(lineWidth: 13, lineCap: .round)
        )
        .rotationEffect(.degrees(-90))
      VStack(spacing: 0) {
        Text(score.map { "\($0)%" } ?? "–")
          .font(.system(size: 40, weight: .heavy, design: .rounded))
          .foregroundStyle(.white)
          .minimumScaleFactor(0.6)
          .lineLimit(1)
        Text("StayOdds")
          .font(.system(size: 13, weight: .bold))
          .foregroundStyle(.white.opacity(0.7))
      }
      .padding(18)
    }
    .frame(width: size, height: size)
    .onAppear {
      withAnimation(.easeOut(duration: 1.1).delay(0.15)) {
        shown = CGFloat(score ?? 0) / 100
      }
    }
  }
}

private struct ScoreCard: View {
  let hotel: ClipHotel

  var body: some View {
    HStack(spacing: 18) {
      ScoreRing(score: hotel.score, color: hotel.scoreColor)
      VStack(alignment: .leading, spacing: 6) {
        Text(hotel.band)
          .font(.system(size: 24, weight: .bold))
          .foregroundStyle(.white)
          .lineLimit(2)
          .minimumScaleFactor(0.7)
        if hotel.score != nil {
          Text("Chance of a great stay")
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(hotel.scoreColor)
        }
        if hotel.totalReviews > 0 {
          Text("From \(hotel.totalReviews.formatted()) guest reviews")
            .font(.system(size: 15, weight: .medium))
            .foregroundStyle(.white.opacity(0.7))
        }
      }
      Spacer(minLength: 0)
    }
    .padding(18)
    .background(
      RoundedRectangle(cornerRadius: 26, style: .continuous)
        .fill(Palette.card)
        .shadow(color: .black.opacity(0.35), radius: 18, y: 8)
    )
  }
}

private struct ReasonsCard: View {
  let reasons: [Reason]

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("Why it scores")
        .font(.system(size: 14, weight: .heavy))
        .tracking(1.1)
        .textCase(.uppercase)
        .foregroundStyle(.white.opacity(0.6))
      ForEach(reasons, id: \.self) { r in
        HStack(alignment: .top, spacing: 14) {
          Image(systemName: r.icon)
            .font(.system(size: 19, weight: .semibold))
            .foregroundStyle(Palette.accent)
            .frame(width: 44, height: 44)
            .background(Palette.accent.opacity(0.16), in: Circle())
          VStack(alignment: .leading, spacing: 3) {
            Text(r.title)
              .font(.system(size: 19, weight: .bold))
              .foregroundStyle(.white)
              .fixedSize(horizontal: false, vertical: true)
            Text(r.detail)
              .font(.system(size: 16, weight: .medium))
              .foregroundStyle(.white.opacity(0.75))
              .fixedSize(horizontal: false, vertical: true)
          }
        }
      }
    }
    .padding(20)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Palette.card))
  }
}

private struct GalleryStrip: View {
  let urls: [URL]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("More photos")
        .font(.system(size: 14, weight: .heavy))
        .tracking(1.1)
        .textCase(.uppercase)
        .foregroundStyle(.white.opacity(0.6))
        .padding(.horizontal, 20)
      ScrollView(.horizontal, showsIndicators: false) {
        HStack(spacing: 12) {
          ForEach(urls, id: \.self) { url in
            AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.25))) { phase in
              switch phase {
              case .success(let img):
                img.resizable().scaledToFill()
              default:
                Palette.card
              }
            }
            .frame(width: 250, height: 170)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
          }
        }
        .padding(.horizontal, 16)
      }
    }
  }
}

private struct SafariView: UIViewControllerRepresentable {
  let url: URL

  func makeUIViewController(context: Context) -> SFSafariViewController {
    let vc = SFSafariViewController(url: url)
    vc.preferredControlTintColor = UIColor(Palette.accent)
    vc.preferredBarTintColor = UIColor(Palette.canvas)
    return vc
  }

  func updateUIViewController(_ vc: SFSafariViewController, context: Context) {}
}
