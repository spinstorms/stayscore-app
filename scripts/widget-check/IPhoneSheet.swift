
// ---- test page (scripts/widget-check/iphone.py adds this to a copy of the widgets; never in a store build) ----
private struct SheetFamilyKey: EnvironmentKey { static let defaultValue: WidgetFamily = .systemSmall }
extension EnvironmentValues { var sheetFamily: WidgetFamily { get { self[SheetFamilyKey.self] } set { self[SheetFamilyKey.self] = newValue } } }
extension View {
  func sheetGround<V: View>(@ViewBuilder _ v: () -> V) -> some View {
    frame(maxWidth: .infinity, maxHeight: .infinity).background { v().frame(maxWidth: .infinity, maxHeight: .infinity).clipped() }
  }
}
@main struct SheetPage {
  @MainActor static func main() async {
    let env = ProcessInfo.processInfo.environment
    let raw = (try? String(contentsOfFile: env["SHEET_DATA"] ?? "", encoding: .utf8)) ?? ""
    let docs = URL(fileURLWithPath: env["SHEET_OUT"] ?? "/tmp"), only = (env["SHEET_ONLY"] ?? "").split(separator: ",").map(String.init)
    // for this run only: nothing is written to the simulator
    let at = (env["SHEET_AT"] ?? "").split(separator: ",").compactMap { Double($0) }
    var given: [String: Any] = [stayOddsSnapshotKey: raw]
    if at.count == 2 { given["stayodds_last_lat"] = at[0]; given["stayodds_last_lng"] = at[1] }
    UserDefaults.standard.setVolatileDomain(given, forName: UserDefaults.argumentDomain)
    /// the Home Screen sizes in points: small, medium, large, extra large (iPad only)
    let points: [WidgetFamily: CGSize]
    func three(_ s: CGFloat, _ w: CGFloat, _ l: CGFloat) -> [WidgetFamily: CGSize] { [.systemSmall: CGSize(width: s, height: s), .systemMedium: CGSize(width: w, height: s), .systemLarge: CGSize(width: w, height: l)] }
    switch env["SHEET_SIZE"] ?? "pro" {
    case "standard": points = three(158, 338, 354)
    case "se": points = three(141, 292, 311)
    case "ipad": points = three(155, 342, 342).merging([.systemExtraLarge: CGSize(width: 715, height: 354)]) { a, _ in a }
    default: points = three(170, 364, 382)
    }
    let s = SnapshotStore.loadIfSynced(); let now = Date(); let list = s?.shortlist ?? []
    let trip = s?.upcomingTrip, drive = trip?.stops.first
    var all: [(String, [WidgetFamily], (WidgetFamily) -> AnyView)] = []
    let sm: [WidgetFamily] = [.systemSmall, .systemMedium], sml = sm + [.systemLarge], every = sml + [.systemExtraLarge]
    all.append(("TripCountdown", sml, { _ in AnyView(TripCountdownWidgetView(entry: TripCountdownEntry(date: now, trip: trip, relevance: nil, nextLeg: s?.flights?.first(where: { ($0.arrivalDate ?? now) > now })))) }))
    all.append(("PinnedHotel", sml, { _ in AnyView(PinnedHotelWidgetView(entry: PinnedHotelEntry(date: now, hotel: list.dropFirst().first, index: 1, total: list.count))) }))
    all.append(("ShortlistWatchlist", sml, { _ in AnyView(ShortlistWatchlistView(entry: ShortlistEntry(date: now, hotels: list))) }))
    all.append(("LatestFilmed", sm, { _ in AnyView(LatestFilmedView(entry: LatestFilmEntry(date: now, film: s?.latestFilm))) }))
    all.append(("HeadToHead", sm, { _ in AnyView(HeadToHeadView(entry: HeadToHeadEntry(date: now, pair: s?.compare))) }))
    all.append(("NextLeg", sm, { _ in AnyView(NextLegView(entry: NextLegEntry(date: now, leg: s?.nextLeg, tripName: trip?.name, imageKey: trip?.imageKey, regionKey: trip?.regionKey, SHEETBOARD))) }))
    all.append(("FlightBoard", sm, { _ in AnyView(FlightBoardView(entry: FlightBoardEntry(date: now, board: s?.flightBoard))) }))
    all.append(("TripWeather", sml, { _ in AnyView(TripWeatherView(entry: TripWeatherEntry(date: now, wx: s?.tripWeather))) }))
    all.append(("Passport", sml, { _ in AnyView(PassportView(entry: PassportProvider.entry(s?.passport, s))) }))
    all.append(("WindowSeat", sm, { _ in AnyView(WindowSeatView(entry: WindowSeatEntry(date: now, seat: s?.windowSeat))) }))
    all.append(("PriceWatch", sm, { _ in AnyView(PriceWatchView(entry: PriceWatchProvider.entry(s?.priceWatch, s))) }))
    all.append(("Packing", sm, { _ in AnyView(PackingView(entry: PackingProvider.entry(s?.packing, s))) }))
    all.append(("TopPick", sml, { _ in AnyView(TopPickView(entry: TopPickEntry(date: now, hotel: list.max(by: { ($0.stayOdds ?? 0) < ($1.stayOdds ?? 0) }), SHEETMORE))) }))
    all.append(("DriveHotel", sm, { _ in AnyView(DriveHotelView(entry: DriveHotelEntry(date: now, tripName: trip?.name, stop: drive, lat: drive?.lat, lng: drive?.lng))) }))
    all.append(("NearMe", sml, { _ in AnyView(NearMeView(entry: NearMeProvider.load())) }))
    let wanted = { (n: String) in only.isEmpty || only.contains(n) }
    // the satellite pictures are made first, one for each size
    func maps(_ pins: [WidgetMapPin]) async -> [WidgetFamily: WidgetMapPicture] {
      var out: [WidgetFamily: WidgetMapPicture] = [:]
      for f in every { if let size = points[f], !pins.isEmpty { out[f] = await WidgetMapMaker.picture(pins, size: MapPanel.mapSize(f, size), small: f == .systemSmall) } }
      if out.isEmpty, !pins.isEmpty { print("no satellite map: Apple's maps did not answer") }
      return out
    }
    let pins = s?.compare?.pins ?? [], pair = wanted("CompareMap") ? await maps(pins) : [:]
    all.append(("CompareMap", every, { f in AnyView(CompareMapView(entry: CompareMapEntry(date: now, pair: s?.compare, map: pair[f], miles: s?.miles ?? true, pins: pins))) }))
    // every widget in the snapshot, each under its own id: MyWidget_cards, MyWidget_list
    let mine = wanted("MyWidget") ? s?.customWidgets ?? [] : []
    if mine.isEmpty { all.append(("MyWidget", every, { _ in AnyView(MyWidgetView(entry: MyWidgetEntry(date: now, widget: nil, relevance: nil, noneMade: true))) })) }
    for w in mine {
      let m = w.look == "map" ? await maps(w.pins ?? []) : [:]
      all.append((mine.count == 1 ? "MyWidget" : "MyWidget_\(w.id)", every, { f in AnyView(MyWidgetView(entry: MyWidgetEntry(date: now, widget: w, relevance: nil, map: m[f]))) }))
    }
    for (name, families, view) in all where wanted(name.components(separatedBy: "_")[0]) {
      for f in families {
        guard let z = points[f] else { continue }
        let r = ImageRenderer(content: view(f).environment(\.sheetFamily, f).environment(\.colorScheme, .dark).frame(width: z.width, height: z.height).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous)))
        r.scale = 2.4375
        let end = f == .systemSmall ? "s" : f == .systemMedium ? "m" : f == .systemLarge ? "l" : "x"
        if let d = r.uiImage?.pngData() { try? d.write(to: docs.appendingPathComponent("\(name)-\(end).png")) }
      }
    }
    try? "ok".write(to: docs.appendingPathComponent("done"), atomically: true, encoding: .utf8)
    exit(0)
  }
}
