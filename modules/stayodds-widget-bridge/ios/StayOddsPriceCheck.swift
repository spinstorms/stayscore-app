import BackgroundTasks
import ExpoModulesCore
import Foundation

/// N98 (Oliver 11 Dec): price-drop alerts while StayOdds is closed. The app mirrors its price alerts here
/// (setPriceWatches). About once a day iOS wakes the app for a short background refresh; this checks each stay's
/// live price (the same small live-hotel-rates answer the app uses, one call per stay) and posts a notification
/// when it is 5% and at least 10 below the lowest price already shown. Nothing is stored on a server.
enum StayOddsPriceCheck {
  static let taskId = "com.stayodds.app.pricecheck"
  private static let watchesKey = "stayodds_price_watches_native_v1"
  private static let lowsKey = "stayodds_price_lows_native_v1"
  private static let ratesUrl = "https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-hotel-rates"
  private static let dueKey = "stayodds_price_check_due"
  private static var registered = false

  struct Watch: Codable {
    let key: String
    let hotelId: String
    let hotelName: String
    let nuiteeId: String
    let checkIn: String
    let checkOut: String
    let adults: Int
    let currency: String
    let lowTotal: Double
  }

  /// Must run before the app finishes launching (Apple's rule for BGTaskScheduler).
  static func register() {
    guard !registered else { return }
    registered = true
    BGTaskScheduler.shared.register(forTaskWithIdentifier: taskId, using: nil) { task in
      guard let refresh = task as? BGAppRefreshTask else {
        task.setTaskCompleted(success: false)
        return
      }
      handle(refresh)
    }
  }

  static func setWatches(_ json: String) {
    UserDefaults.standard.set(json, forKey: watchesKey)
    schedule()
  }

  /// N367: a live flight card is looked after whenever StayOdds is awake (StayOddsCards), and the next wake-up is asked for.
  /// `done` comes back on the main thread.
  static func tendCards(_ done: (() -> Void)? = nil) {
    guard #available(iOS 16.2, *) else { done?(); return }
    Task {
      await StayOddsCards.tend()
      schedule()
      if let done { await MainActor.run { done() } }
    }
  }

  /// The lowest price each alert has notified at, so the app doesn't announce the same drop again.
  static func lowsJson() -> String {
    let lows = UserDefaults.standard.dictionary(forKey: lowsKey) as? [String: Double] ?? [:]
    guard let data = try? JSONSerialization.data(withJSONObject: lows), let s = String(data: data, encoding: .utf8) else { return "{}" }
    return s
  }

  private static func watches() -> [Watch] {
    guard let json = UserDefaults.standard.string(forKey: watchesKey), let data = json.data(using: .utf8),
          let list = try? JSONDecoder().decode([Watch].self, from: data) else { return [] }
    let today = isoDay(Date())
    return list.filter { $0.checkIn >= today }
  }

  private static func isoDay(_ d: Date) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: d)
  }

  static func schedule() {
    let d = UserDefaults.standard, now = Date()
    var next: [Date] = []
    if watches().isEmpty { d.removeObject(forKey: dueKey) } else {
      // iOS decides the exact time; asking for no sooner than 12 hours keeps it to about one check a day per stay. A wake-up for
      // a flight's card in between doesn't put it off.
      let due = (d.object(forKey: dueKey) as? Date).flatMap { $0 > now ? $0 : nil } ?? now.addingTimeInterval(12 * 3600)
      d.set(due, forKey: dueKey)
      next.append(due)
    }
    if #available(iOS 16.2, *), let card = StayOddsCards.next() { next.append(card) }
    guard let first = next.min() else { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: taskId); return }
    let req = BGAppRefreshTaskRequest(identifier: taskId)
    req.earliestBeginDate = first
    try? BGTaskScheduler.shared.submit(req)
  }

  private static func handle(_ task: BGAppRefreshTask) {
    let due = (UserDefaults.standard.object(forKey: dueKey) as? Date).map { $0 <= Date() } ?? true
    tendCards { checkPrices(task, due: due) }
  }

  private static func checkPrices(_ task: BGAppRefreshTask, due: Bool) {
    let list = due ? Array(watches().prefix(8)) : []
    if list.isEmpty {
      task.setTaskCompleted(success: true)
      return
    }
    let session = URLSession(configuration: .ephemeral)
    task.expirationHandler = { session.invalidateAndCancel() }
    let group = DispatchGroup()
    let lock = NSLock()
    var lows = UserDefaults.standard.dictionary(forKey: lowsKey) as? [String: Double] ?? [:]
    var drops: [(Watch, Double, Double)] = []
    for w in list {
      var comps = URLComponents(string: ratesUrl)
      comps?.queryItems = [
        URLQueryItem(name: "hotel_ids", value: w.nuiteeId),
        URLQueryItem(name: "checkin", value: w.checkIn),
        URLQueryItem(name: "checkout", value: w.checkOut),
        URLQueryItem(name: "adults", value: String(w.adults)),
        URLQueryItem(name: "currency", value: w.currency),
      ]
      guard let url = comps?.url else { continue }
      var req = URLRequest(url: url, timeoutInterval: 12)
      req.setValue("application/json", forHTTPHeaderField: "Accept")
      group.enter()
      session.dataTask(with: req) { data, resp, _ in
        defer { group.leave() }
        guard (resp as? HTTPURLResponse)?.statusCode == 200, let data = data,
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rates = obj["rates"] as? [String: Any], let r = rates[w.nuiteeId] as? [String: Any],
              let total = (r["total"] as? NSNumber)?.doubleValue, total > 0 else { return }
        lock.lock()
        let low = min(w.lowTotal, lows[w.key] ?? w.lowTotal)
        if total <= low * 0.95 && low - total >= 10 {
          lows[w.key] = total.rounded()
          drops.append((w, low, total.rounded()))
        }
        lock.unlock()
      }.resume()
    }
    group.notify(queue: .main) {
      UserDefaults.standard.set(lows, forKey: lowsKey)
      if drops.isEmpty {
        task.setTaskCompleted(success: true)
        return
      }
      let post = DispatchGroup()
      for (w, from, to) in drops {
        let sym = w.currency == "GBP" ? "£" : w.currency == "EUR" ? "€" : w.currency == "USD" ? "$" : "\(w.currency) "
        let money = { (n: Double) -> String in
          let f = NumberFormatter()
          f.numberStyle = .decimal
          f.maximumFractionDigits = 0
          return sym + (f.string(from: NSNumber(value: n)) ?? String(Int(n)))
        }
        post.enter()
        StayOddsNearby.shared.notifyNow(
          title: "Price drop: \(w.hotelName)",
          body: "\(money(from)) → \(money(to)) for your dates.",
          url: "stayodds://hotel/\(w.hotelId)"
        ) { _ in post.leave() }
      }
      post.notify(queue: .main) { task.setTaskCompleted(success: true) }
    }
  }
}

/// Registers the background price check at launch (N98).
public class StayOddsPriceCheckAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    StayOddsPriceCheck.register()
    return true
  }

  /// N367: a flight's card that is over goes, and one that has moved on is drawn again, with or without internet
  public func applicationDidBecomeActive(_ application: UIApplication) { StayOddsPriceCheck.tendCards() }

  public func applicationDidEnterBackground(_ application: UIApplication) {
    var held = UIBackgroundTaskIdentifier.invalid
    let free = { if held != .invalid { application.endBackgroundTask(held); held = .invalid } }
    held = application.beginBackgroundTask(expirationHandler: free)
    StayOddsPriceCheck.tendCards(free)
  }
}
