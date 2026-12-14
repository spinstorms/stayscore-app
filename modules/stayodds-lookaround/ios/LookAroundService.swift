import MapKit
import UIKit

/// Apple Maps Look Around for a hotel: is there street-level imagery at the entrance, a preview picture of it, and
/// the full-screen Look Around view. Everything comes from Apple Maps (free, no key). Scenes are kept for the session
/// so the preview card and the full-screen view share one request.
@available(iOS 16.0, *)
final class LookAroundService: @unchecked Sendable {
  static let shared = LookAroundService()

  private var scenes: [String: MKLookAroundScene] = [:]
  private var misses: Set<String> = []
  private var waiting: [String: [(MKLookAroundScene?) -> Void]] = [:]
  private var requests: [String: MKLookAroundSceneRequest] = [:]
  private var snapshotters: [ObjectIdentifier: MKLookAroundSnapshotter] = [:]

  private func key(_ lat: Double, _ lng: Double) -> String {
    String(format: "%.5f,%.5f", lat, lng)
  }

  /// The Look Around scene nearest the coordinate, or nil when Apple has no imagery there. Calls back on the main queue.
  func scene(lat: Double, lng: Double, completion: @escaping (MKLookAroundScene?) -> Void) {
    let k = key(lat, lng)
    DispatchQueue.main.async {
      if let s = self.scenes[k] {
        completion(s)
        return
      }
      if self.misses.contains(k) {
        completion(nil)
        return
      }
      if self.waiting[k] != nil {
        self.waiting[k]?.append(completion)
        return
      }
      self.waiting[k] = [completion]
      let request = MKLookAroundSceneRequest(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lng))
      self.requests[k] = request
      request.getSceneWithCompletionHandler { scene, error in
        DispatchQueue.main.async {
          if let scene = scene {
            self.scenes[k] = scene
          } else if error == nil {
            // Apple answered: no imagery here (a network error is not remembered, so it is tried again later)
            self.misses.insert(k)
          }
          self.requests[k] = nil
          let callbacks = self.waiting.removeValue(forKey: k) ?? []
          callbacks.forEach { $0(scene) }
        }
      }
    }
  }

  /// A street-level picture of the hotel, saved as a JPEG in Caches. Returns its file URL, or nil with no imagery.
  func snapshot(lat: Double, lng: Double, width: Double, height: Double, completion: @escaping (String?) -> Void) {
    let w = max(120, min(width, 1200))
    let h = max(80, min(height, 1200))
    let scale = UIScreen.main.scale
    let name = "stayodds-lookaround-\(key(lat, lng))-\(Int(w))x\(Int(h))@\(Int(scale)).jpg"
      .replacingOccurrences(of: ",", with: "_")
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory())
    let file = dir.appendingPathComponent(name)
    // a picture made in the last two weeks is reused (streets don't change that often)
    if let attrs = try? FileManager.default.attributesOfItem(atPath: file.path),
       let made = attrs[.modificationDate] as? Date,
       Date().timeIntervalSince(made) < 14 * 24 * 3600 {
      completion(file.absoluteString)
      return
    }
    scene(lat: lat, lng: lng) { scene in
      guard let scene = scene else {
        completion(nil)
        return
      }
      let options = MKLookAroundSnapshotter.Options()
      options.size = CGSize(width: w, height: h)
      options.traitCollection = UITraitCollection(displayScale: scale)
      options.pointOfInterestFilter = .excludingAll
      let snapshotter = MKLookAroundSnapshotter(scene: scene, options: options)
      let id = ObjectIdentifier(snapshotter)
      self.snapshotters[id] = snapshotter
      snapshotter.getSnapshotWithCompletionHandler { snapshot, _ in
        DispatchQueue.main.async {
          self.snapshotters[id] = nil
          guard let image = snapshot?.image, let data = image.jpegData(compressionQuality: 0.84) else {
            completion(nil)
            return
          }
          do {
            try data.write(to: file, options: .atomic)
            completion(file.absoluteString)
          } catch {
            completion(nil)
          }
        }
      }
    }
  }

  /// Opens Look Around full screen over the app, with the hotel's name and a Done button.
  func present(lat: Double, lng: Double, title: String?, from presenter: UIViewController, completion: @escaping (Bool) -> Void) {
    scene(lat: lat, lng: lng) { scene in
      guard let scene = scene else {
        completion(false)
        return
      }
      let look = MKLookAroundViewController(scene: scene)
      look.isNavigationEnabled = true
      look.showsRoadLabels = true
      look.pointOfInterestFilter = .includingAll
      look.badgePosition = .bottomTrailing
      look.navigationItem.title = title
      let nav = UINavigationController(rootViewController: look)
      look.navigationItem.rightBarButtonItem = UIBarButtonItem(
        systemItem: .done,
        primaryAction: UIAction { [weak nav] _ in nav?.dismiss(animated: true) }
      )
      let bar = UINavigationBarAppearance()
      bar.configureWithDefaultBackground()
      nav.navigationBar.standardAppearance = bar
      nav.navigationBar.scrollEdgeAppearance = bar
      nav.navigationBar.compactAppearance = bar
      nav.modalPresentationStyle = .fullScreen
      var top = presenter
      while let next = top.presentedViewController, !next.isBeingDismissed {
        top = next
      }
      top.present(nav, animated: true)
      completion(true)
    }
  }
}
