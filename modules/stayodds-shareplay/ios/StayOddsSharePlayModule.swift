import ExpoModulesCore
import UIKit

/// "Plan together" for JS (build 1.3.4+, iOS 15+): start SharePlay for a trip, send small JSON messages and hear
/// about sessions and messages. Older builds, Android and the web don't have this module, so the JS side
/// (lib/sharePlay.ts) simply hides the button there.
public class StayOddsSharePlayModule: Module {
  /// SharePlayController, kept as AnyObject so the class itself needs no availability check.
  private var box: AnyObject?

  public func definition() -> ModuleDefinition {
    Name("StayOddsSharePlay")

    Events("onSessionJoined", "onSessionEnded", "onParticipantsChanged", "onMessage", "onCallChanged")

    // Listen for sessions from the start, so a friend's invitation that opened the app is joined straight away.
    OnCreate {
      Task { @MainActor in self.setUp() }
    }

    Function("isAvailable") { () -> Bool in
      if #available(iOS 15.0, *) { return true }
      return false
    }

    AsyncFunction("getState") { (promise: Promise) in
      Task { @MainActor in
        if #available(iOS 15.0, *), let c = self.controller() {
          promise.resolve(c.state)
        } else {
          promise.resolve(["available": false, "onCall": false, "active": false])
        }
      }
    }

    AsyncFunction("start") { (tripId: String, name: String, hotelIds: [String], promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 15.0, *), let c = self.controller() else {
          promise.resolve("unavailable")
          return
        }
        let presenter = self.appContext?.utilities?.currentViewController()
        c.start(tripId: tripId, name: name, hotelCount: hotelIds.count, presenter: presenter) { result in
          promise.resolve(result)
        }
      }
    }

    AsyncFunction("send") { (json: String, promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 15.0, *), let c = self.controller() else {
          promise.resolve(false)
          return
        }
        c.send(json) { ok in promise.resolve(ok) }
      }
    }

    AsyncFunction("leave") { (forEveryone: Bool, promise: Promise) in
      Task { @MainActor in
        if #available(iOS 15.0, *) { self.controller()?.leave(forEveryone: forEveryone) }
        promise.resolve(nil)
      }
    }
  }

  @MainActor
  private func setUp() {
    guard #available(iOS 15.0, *), let c = controller() else { return }
    c.observe()
  }

  @available(iOS 15.0, *)
  @MainActor
  private func controller() -> SharePlayController? {
    if let c = box as? SharePlayController { return c }
    let c = SharePlayController()
    c.onJoined = { [weak self] info in self?.sendEvent("onSessionJoined", info) }
    c.onEnded = { [weak self] info in self?.sendEvent("onSessionEnded", info) }
    c.onParticipants = { [weak self] count in self?.sendEvent("onParticipantsChanged", ["participants": count]) }
    c.onMessage = { [weak self] json, from in self?.sendEvent("onMessage", ["json": json, "from": from]) }
    c.onCallChanged = { [weak self] onCall in self?.sendEvent("onCallChanged", ["onCall": onCall]) }
    box = c
    return c
  }
}
