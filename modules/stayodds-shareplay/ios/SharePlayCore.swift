import Combine
import Foundation
import UIKit
#if canImport(GroupActivities)
import GroupActivities
#endif

// "Plan together": a StayOdds trip shared live on a FaceTime call (or SharePlay in Messages). This file has no
// Expo code in it, so it can be type-checked on its own; StayOddsSharePlayModule.swift hands it to JavaScript.
// The messages themselves are small JSON strings that JS writes and reads (trip snapshot, open hotel, add, vote).

#if canImport(GroupActivities)

/// The activity people see in FaceTime: "<trip name>" with "Plan a trip together" under it.
@available(iOS 15.0, *)
public struct PlanTripTogether: GroupActivity {
  public static let activityIdentifier = "com.stayodds.app.plan-together"

  public let tripId: String
  public let tripName: String
  public let hotelCount: Int

  public init(tripId: String, tripName: String, hotelCount: Int) {
    self.tripId = tripId
    self.tripName = tripName
    self.hotelCount = hotelCount
  }

  public var metadata: GroupActivityMetadata {
    var m = GroupActivityMetadata()
    let name = tripName.trimmingCharacters(in: .whitespacesAndNewlines)
    m.title = name.isEmpty ? "Plan a trip together" : name
    m.subtitle = hotelCount > 0
      ? "Plan a trip together on StayOdds · \(hotelCount) \(hotelCount == 1 ? "hotel" : "hotels")"
      : "Plan a trip together on StayOdds"
    m.type = .generic
    m.fallbackURL = URL(string: "https://stayodds.com/app/")
    if let icon = UIImage(named: "AppIcon") ?? Self.bundleIcon() {
      m.previewImage = icon.cgImage
    }
    return m
  }

  private static func bundleIcon() -> UIImage? {
    guard
      let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any],
      let primary = icons["CFBundlePrimaryIcon"] as? [String: Any],
      let files = primary["CFBundleIconFiles"] as? [String],
      let last = files.last
    else { return nil }
    return UIImage(named: last)
  }
}

/// What travels between phones: one JSON string, written and read by the JS side.
@available(iOS 15.0, *)
struct SharePlayWireMessage: Codable {
  let json: String
}

/// Watches for SharePlay sessions, joins them, and sends / receives messages. Everything runs on the main actor.
@available(iOS 15.0, *)
@MainActor
public final class SharePlayController {
  public var onJoined: (([String: Any]) -> Void)?
  public var onEnded: (([String: Any]) -> Void)?
  public var onParticipants: ((Int) -> Void)?
  public var onMessage: ((String, String) -> Void)?
  public var onCallChanged: ((Bool) -> Void)?

  private var session: GroupSession<PlanTripTogether>?
  private var messenger: GroupSessionMessenger?
  private var sessionSubs = Set<AnyCancellable>()
  private var callSubs = Set<AnyCancellable>()
  private var messageTask: Task<Void, Never>?
  private var sessionsTask: Task<Void, Never>?
  private let callObserver = GroupStateObserver()
  private weak var sharingSheet: UIViewController?

  public private(set) var isOnCall = false

  public init() {}

  /// Starts listening for sessions (ours, or one a friend started). Safe to call more than once.
  public func observe() {
    if sessionsTask == nil {
      sessionsTask = Task { @MainActor [weak self] in
        for await s in PlanTripTogether.sessions() {
          self?.configure(s)
        }
      }
    }
    if callSubs.isEmpty {
      isOnCall = callObserver.isEligibleForGroupSession
      callObserver.$isEligibleForGroupSession
        .receive(on: DispatchQueue.main)
        .sink { [weak self] eligible in
          guard let self else { return }
          if eligible != self.isOnCall {
            self.isOnCall = eligible
            self.onCallChanged?(eligible)
          }
        }
        .store(in: &callSubs)
    }
  }

  public var state: [String: Any] {
    var out: [String: Any] = ["available": true, "onCall": isOnCall, "active": false]
    if let s = session, case .joined = s.state {
      out["active"] = true
      out["participants"] = s.activeParticipants.count
      out["localId"] = s.localParticipant.id.uuidString
      out["tripId"] = s.activity.tripId
      out["tripName"] = s.activity.tripName
    }
    return out
  }

  /// Starts "Plan together". On a call it asks the system to start SharePlay; with no call (iOS 15.4+) it shows
  /// Apple's SharePlay sheet so the user can pick people in FaceTime or Messages.
  /// Calls back with: started, sheet, cancelled, disabled, no-call or error.
  public func start(tripId: String, name: String, hotelCount: Int, presenter: UIViewController?, completion: @escaping (String) -> Void) {
    observe()
    let activity = PlanTripTogether(tripId: tripId, tripName: name, hotelCount: hotelCount)
    if callObserver.isEligibleForGroupSession {
      Task { @MainActor in
        switch await activity.prepareForActivation() {
        case .activationPreferred:
          do {
            let ok = try await activity.activate()
            completion(ok ? "started" : "cancelled")
          } catch {
            completion("error")
          }
        case .activationDisabled:
          completion("disabled")
        case .cancelled:
          completion("cancelled")
        @unknown default:
          completion("error")
        }
      }
      return
    }
    if #available(iOS 15.4, *), let presenter {
      do {
        let sheet = try GroupActivitySharingController(activity)
        if let pop = sheet.popoverPresentationController {
          pop.sourceView = presenter.view
          pop.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
          pop.permittedArrowDirections = []
        }
        sharingSheet = sheet
        presenter.present(sheet, animated: true) { completion("sheet") }
      } catch {
        completion("error")
      }
      return
    }
    completion("no-call")
  }

  /// Sends one JSON message to everyone else in the session.
  public func send(_ json: String, completion: @escaping (Bool) -> Void) {
    guard let m = messenger else {
      completion(false)
      return
    }
    m.send(SharePlayWireMessage(json: json)) { error in
      DispatchQueue.main.async { completion(error == nil) }
    }
  }

  /// Leaves the session (or ends it for everyone).
  public func leave(forEveryone: Bool) {
    guard let s = session else { return }
    if forEveryone { s.end() } else { s.leave() }
  }

  private func configure(_ s: GroupSession<PlanTripTogether>) {
    if let old = session, old !== s {
      old.leave()
      reset()
    }
    session = s
    messenger = GroupSessionMessenger(session: s)
    sharingSheet?.dismiss(animated: true)
    sharingSheet = nil

    s.$state
      .receive(on: DispatchQueue.main)
      .sink { [weak self, weak s] state in
        guard let self, let s, s === self.session else { return }
        switch state {
        case .joined:
          self.listen(to: s)
          self.onJoined?(self.state)
        case .invalidated:
          let info: [String: Any] = ["tripId": s.activity.tripId, "tripName": s.activity.tripName]
          self.reset()
          self.onEnded?(info)
        default:
          break
        }
      }
      .store(in: &sessionSubs)

    s.$activeParticipants
      .receive(on: DispatchQueue.main)
      .sink { [weak self, weak s] people in
        guard let self, let s, s === self.session else { return }
        self.onParticipants?(people.count)
      }
      .store(in: &sessionSubs)

    s.join()
  }

  private func listen(to s: GroupSession<PlanTripTogether>) {
    guard messageTask == nil, let m = messenger else { return }
    messageTask = Task { @MainActor [weak self] in
      for await (message, context) in m.messages(of: SharePlayWireMessage.self) {
        self?.onMessage?(message.json, context.source.id.uuidString)
      }
    }
  }

  private func reset() {
    messageTask?.cancel()
    messageTask = nil
    sessionSubs.removeAll()
    messenger = nil
    session = nil
  }
}

#endif
