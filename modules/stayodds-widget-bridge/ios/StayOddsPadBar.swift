import ExpoModulesCore
import UIKit

/// N332 (Oliver, 30 Dec 2026): the iPad's bar at the top stayed light grey at night. Its glass kept its own idea of day or night,
/// left over from the start of the app, while everything round it was dark. At night it is told so; by day it is left to itself.
/// Nothing a tab setting or an over-the-air update can reach, so it is done here, once, for the whole app.
public class StayOddsPadBarAppDelegate: ExpoAppDelegateSubscriber {
  public func applicationDidBecomeActive(_ application: UIApplication) {
    guard UIDevice.current.userInterfaceIdiom == .pad else { return }
    // the tabs are made a moment after the app opens
    for wait in [0.0, 0.3, 1.0, 2.5, 6.0] {
      DispatchQueue.main.asyncAfter(deadline: .now() + wait) { Self.install() }
    }
  }

  private static func install() {
    for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
      for window in scene.windows {
        guard let tabs = tabBarController(in: window.rootViewController), let view = tabs.viewIfLoaded else { continue }
        if let keeper = view.subviews.first(where: { $0 is PadBarKeeper }) as? PadBarKeeper {
          keeper.keepInStep()
        } else {
          let keeper = PadBarKeeper(frame: view.bounds)
          keeper.autoresizingMask = [.flexibleWidth, .flexibleHeight]
          keeper.isUserInteractionEnabled = false
          keeper.isAccessibilityElement = false
          keeper.backgroundColor = .clear
          view.insertSubview(keeper, at: 0)
          keeper.keepInStep()
        }
      }
    }
  }

  private static func tabBarController(in controller: UIViewController?) -> UITabBarController? {
    guard let controller else { return nil }
    if let tabs = controller as? UITabBarController { return tabs }
    for child in controller.children {
      if let tabs = tabBarController(in: child) { return tabs }
    }
    return nil
  }
}

/// An empty view behind the pages. It hears of every change that can leave the bar behind: day and night, turning the iPad,
/// and a new window size, after which iPadOS may make a new bar.
private final class PadBarKeeper: UIView {
  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    keepInStep()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    keepInStep()
    // the new bar comes with the turn or the new size, not before it
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.keepInStep() }
  }

  func keepInStep() {
    guard let root = superview, let bar = floatingBar(in: root, depth: 0) else { return }
    let style: UIUserInterfaceStyle = traitCollection.userInterfaceStyle == .dark ? .dark : .unspecified
    if bar.overrideUserInterfaceStyle != style { bar.overrideUserInterfaceStyle = style }
  }

  private func floatingBar(in view: UIView, depth: Int) -> UIView? {
    guard depth < 4 else { return nil }
    for child in view.subviews {
      if String(describing: type(of: child)).hasSuffix("FloatingTabBar") { return child }
      if let found = floatingBar(in: child, depth: depth + 1) { return found }
    }
    return nil
  }
}
