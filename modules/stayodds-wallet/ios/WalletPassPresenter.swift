import PassKit
import UIKit

/// "Add to Apple Wallet" for a stay (build 1.3.5+). The pass arrives already signed by the wallet-pass service, so
/// the app never holds the signing key. Adding a pass needs no Wallet entitlement: Apple's own sheet asks the
/// traveller.
@MainActor
final class WalletPassPresenter: NSObject, PKAddPassesViewControllerDelegate {
  static let shared = WalletPassPresenter()

  private var completion: ((String) -> Void)?
  private var pass: PKPass?

  /// This phone can add passes (Wallet is there and not restricted).
  static var canAddPasses: Bool {
    PKPassLibrary.isPassLibraryAvailable() && PKAddPassesViewController.canAddPasses()
  }

  /// Calls back with "added", "cancelled", "exists" (already in Wallet, opened there), "invalid" (not a pass),
  /// "busy" or "unavailable".
  func present(base64: String, from presenter: UIViewController, completion: @escaping (String) -> Void) {
    guard Self.canAddPasses else {
      completion("unavailable")
      return
    }
    guard self.completion == nil else {
      completion("busy")
      return
    }
    guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters),
          let pass = try? PKPass(data: data) else {
      completion("invalid")
      return
    }
    if PKPassLibrary().containsPass(pass) {
      // already in Wallet: show it there rather than an "already added" sheet
      if let url = pass.passURL {
        UIApplication.shared.open(url)
      }
      completion("exists")
      return
    }
    guard let sheet = PKAddPassesViewController(pass: pass) else {
      completion("unavailable")
      return
    }
    sheet.delegate = self
    self.pass = pass
    self.completion = completion
    var top = presenter
    while let next = top.presentedViewController, !next.isBeingDismissed {
      top = next
    }
    top.present(sheet, animated: true)
  }

  // PassKit calls this on the main thread
  nonisolated func addPassesViewControllerDidFinish(_ controller: PKAddPassesViewController) {
    MainActor.assumeIsolated {
      let added = pass.map { PKPassLibrary().containsPass($0) } ?? false
      let done = completion
      completion = nil
      pass = nil
      controller.dismiss(animated: true) {
        done?(added ? "added" : "cancelled")
      }
    }
  }
}
