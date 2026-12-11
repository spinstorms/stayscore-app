import Foundation
import SwiftUI
#if canImport(AlarmKit)
import AlarmKit
#endif

#if canImport(AlarmKit)
/// AlarmKit needs a metadata type; a wake-up alarm doesn't carry anything extra.
@available(iOS 26.0, *)
struct StayOddsWakeMetadata: AlarmMetadata {}
#endif

/// One-off wake-up alarms with AlarmKit (iOS 26+): a real alarm that rings through silent mode and Focus, like the
/// Clock app's, shown with the app's name. Free. On older iPhones isAvailable is false and the button hides.
enum StayOddsAlarms {
  static var isAvailable: Bool {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) { return true }
    #endif
    return false
  }

  /// "authorized" | "denied" | "notDetermined" | "unavailable"
  static var authorization: String {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      switch AlarmManager.shared.authorizationState {
      case .authorized: return "authorized"
      case .denied: return "denied"
      default: return "notDetermined"
      }
    }
    #endif
    return "unavailable"
  }

  /// Schedules one alarm at `fireAt`. Returns the alarm id, or nil (not allowed, in the past, or no AlarmKit).
  static func schedule(fireAt: Date, label: String) async -> String? {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      if fireAt.timeIntervalSinceNow < 5 { return nil }
      let manager = AlarmManager.shared
      var state = manager.authorizationState
      if state == .notDetermined {
        state = (try? await manager.requestAuthorization()) ?? .denied
      }
      guard state == .authorized else { return nil }
      let title = label.isEmpty ? "Wake up" : label
      let alert: AlarmPresentation.Alert
      if #available(iOS 26.1, *) {
        alert = AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: title))
      } else {
        alert = AlarmPresentation.Alert(
          title: LocalizedStringResource(stringLiteral: title),
          stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle")
        )
      }
      let attributes = AlarmAttributes<StayOddsWakeMetadata>(
        presentation: AlarmPresentation(alert: alert),
        tintColor: Color(red: 1.0, green: 0.69, blue: 0.4)
      )
      let id = UUID()
      let config = AlarmManager.AlarmConfiguration<StayOddsWakeMetadata>(schedule: .fixed(fireAt), attributes: attributes)
      do {
        _ = try await manager.schedule(id: id, configuration: config)
        return id.uuidString
      } catch {
        return nil
      }
    }
    #endif
    return nil
  }

  static func cancel(_ id: String) -> Bool {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *), let uuid = UUID(uuidString: id) {
      do {
        try AlarmManager.shared.cancel(id: uuid)
        return true
      } catch {
        return false
      }
    }
    #endif
    return false
  }
}
