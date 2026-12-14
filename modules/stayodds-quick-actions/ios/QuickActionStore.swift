import Foundation

/// Holds the Home Screen quick action (press and hold the StayOdds icon) until the app's JavaScript is ready for it.
/// A cold start delivers the action before React Native has loaded, so it waits here; once JS listens, actions go
/// straight through.
final class QuickActionStore: @unchecked Sendable {
  static let shared = QuickActionStore()

  /// Our own quick action types all start with this (set in Info.plist UIApplicationShortcutItems by the config plugin).
  static let prefix = "com.stayodds.app.qa."

  private let lock = NSLock()
  private var pending: String?
  private var listener: ((String) -> Void)?

  /// "trip", "around", "search" or "scout" from "com.stayodds.app.qa.trip" etc.; nil for anything else.
  static func action(from type: String) -> String? {
    guard type.hasPrefix(prefix) else { return nil }
    let action = String(type.dropFirst(prefix.count))
    return action.isEmpty ? nil : action
  }

  func receive(_ action: String) {
    lock.lock()
    let l = listener
    if l == nil { pending = action }
    lock.unlock()
    if let l = l {
      DispatchQueue.main.async { l(action) }
    }
  }

  /// The action the app was opened with (or that arrived before JS listened), once.
  func take() -> String? {
    lock.lock()
    defer { lock.unlock() }
    let a = pending
    pending = nil
    return a
  }

  func setListener(_ l: ((String) -> Void)?) {
    lock.lock()
    listener = l
    lock.unlock()
  }
}
