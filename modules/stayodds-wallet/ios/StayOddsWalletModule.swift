import ExpoModulesCore
import PassKit
import UIKit

/// Apple Wallet stay passes (build 1.3.5+). JS: lib/walletPass.ts.
public class StayOddsWalletModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsWallet")

    AsyncFunction("canAddPasses") { () -> Bool in
      MainActor.assumeIsolated { WalletPassPresenter.canAddPasses }
    }.runOnQueue(.main)

    /// base64 .pkpass from the wallet-pass service -> "added" | "cancelled" | "exists" | "invalid" | "busy" | "unavailable"
    AsyncFunction("addPass") { (base64: String, promise: Promise) in
      MainActor.assumeIsolated {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve("unavailable")
          return
        }
        WalletPassPresenter.shared.present(base64: base64, from: presenter) { status in
          promise.resolve(status)
        }
      }
    }.runOnQueue(.main)
  }
}
