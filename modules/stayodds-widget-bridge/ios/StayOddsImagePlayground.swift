import UIKit
#if canImport(ImagePlayground)
import ImagePlayground
#endif

/// N154 (1.4.4): a postcard of a stay drawn by Apple's Image Playground on the phone (free and private, iOS 18.1+
/// on Apple Intelligence devices). The words describe the place (lib/postcardScene.ts); a starting photo is optional. Returns the saved PNG's file URL.
enum StayOddsImagePlayground {
  static func available() -> Bool {
    #if canImport(ImagePlayground)
    if #available(iOS 18.1, *) { return ImagePlaygroundViewController.isAvailable }
    #endif
    return false
  }

  @MainActor
  static func make(concepts: [String], photoPath: String?, completion: @escaping (String?) -> Void) {
    #if canImport(ImagePlayground)
    if #available(iOS 18.1, *), ImagePlaygroundViewController.isAvailable, let top = topController() {
      let vc = ImagePlaygroundViewController()
      vc.concepts = concepts.prefix(4).map { ImagePlaygroundConcept.text($0) }
      if let img = photoPath.flatMap(loadImage) { vc.sourceImage = img }
      // N290: a new picture in the card's landscape shape, and never a question about who should be in it
      if #available(iOS 26.4, *) {
        var o = ImagePlaygroundOptions()
        o.personalization = .disabled
        if #available(iOS 27.0, *), photoPath == nil {
          o.creationStrategy = .generateNew
          o.sizeSpecification = .closest(to: CGSize(width: 1420, height: 1000))
        }
        vc.options = o
      }
      let delegate = Delegate(completion: completion)
      vc.delegate = delegate
      // the sheet holds no strong reference to its delegate: keep it alive until it answers
      objc_setAssociatedObject(vc, &Delegate.key, delegate, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
      top.present(vc, animated: true)
      return
    }
    #endif
    completion(nil)
  }

  /// a file path, a file:// URL, or an https photo (fetched here: the sheet opens a moment later)
  private static func loadImage(_ p: String) -> UIImage? {
    if p.hasPrefix("http"), let u = URL(string: p), let d = try? Data(contentsOf: u) { return UIImage(data: d) }
    return UIImage(contentsOfFile: p.replacingOccurrences(of: "file://", with: ""))
  }

  private static func topController() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
    var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController
    while let p = top?.presentedViewController { top = p }
    return top
  }

  #if canImport(ImagePlayground)
  @available(iOS 18.1, *)
  private final class Delegate: NSObject, ImagePlaygroundViewController.Delegate {
    static var key: UInt8 = 0
    let completion: (String?) -> Void
    init(completion: @escaping (String?) -> Void) { self.completion = completion }

    func imagePlaygroundViewController(_ controller: ImagePlaygroundViewController, didCreateImageAt imageURL: URL) {
      // copy out of Apple's temporary folder so the app can share or save it
      let dest = FileManager.default.temporaryDirectory.appendingPathComponent("stayodds-postcard-\(Int(Date().timeIntervalSince1970)).png")
      try? FileManager.default.removeItem(at: dest)
      let ok = (try? FileManager.default.copyItem(at: imageURL, to: dest)) != nil
      controller.dismiss(animated: true)
      completion(ok ? dest.absoluteString : imageURL.absoluteString)
    }

    func imagePlaygroundViewControllerDidCancel(_ controller: ImagePlaygroundViewController) {
      controller.dismiss(animated: true)
      completion(nil)
    }
  }
  #else
  private final class Delegate: NSObject {
    static var key: UInt8 = 0
    init(completion: @escaping (String?) -> Void) {}
  }
  #endif
}
