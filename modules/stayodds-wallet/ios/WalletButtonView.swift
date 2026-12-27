import ExpoModulesCore
import PassKit
import UIKit

/// Apple's own "Add to Apple Wallet" button (N251, Oliver 27 Dec: "Why aren't you getting the logo from Apple directly?").
/// Apple asks apps to use PKAddPassButton and never a drawing of it; iOS draws it in the phone's language. The tap is
/// the JS button around it, so this view only shows itself and says how wide it wants to be at the height it was given.
final class WalletButtonView: ExpoView {
  private let button = PKAddPassButton(addPassButtonStyle: .blackOutline)
  let onFit = EventDispatcher()
  private var told: CGSize = .zero
  var tall: CGFloat = 44 { didSet { if tall != oldValue { told = .zero; tell() } } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.isUserInteractionEnabled = false
    button.isAccessibilityElement = false
    addSubview(button)
  }

  override func didMoveToWindow() { super.didMoveToWindow(); tell() }
  override func layoutSubviews() { super.layoutSubviews(); button.frame = bounds }

  private func tell() {
    guard window != nil else { return }
    let own = button.intrinsicContentSize
    guard own.width > 0, own.height > 0 else { return }
    // never smaller than Apple draws it, never stretched out of its own shape
    let k = max(1, tall / own.height)
    let size = CGSize(width: ceil(own.width * k), height: ceil(own.height * k))
    guard size != told else { return }
    told = size
    onFit(["width": size.width, "height": size.height])
  }
}
