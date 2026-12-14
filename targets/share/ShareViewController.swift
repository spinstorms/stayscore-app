import UIKit
import UniformTypeIdentifiers

/// Share › StayOdds from Safari, Maps, Instagram or Notes: keeps the shared link or text for the app, which
/// looks up the hotel the next time it opens. Nothing leaves the phone.
final class ShareViewController: UIViewController {
  private let appGroup = "group.com.stayodds.app"
  private let key = "stayodds_pending_share"

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor.black.withAlphaComponent(0.35)
    collect { [weak self] text in
      DispatchQueue.main.async { self?.finish(with: text) }
    }
  }

  private func collect(_ done: @escaping (String?) -> Void) {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    let providers = items.flatMap { $0.attachments ?? [] }
    let title = items.compactMap { $0.attributedContentText?.string }.first(where: { !$0.isEmpty })
    if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.url.identifier) }) {
      p.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
        let url = (item as? URL)?.absoluteString ?? (item as? String)
        done([title, url].compactMap { $0 }.joined(separator: "\n"))
      }
      return
    }
    if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }) {
      p.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
        done((item as? String) ?? title)
      }
      return
    }
    done(title)
  }

  private func finish(with text: String?) {
    let clean = (text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    if !clean.isEmpty {
      let defaults = UserDefaults(suiteName: appGroup)
      defaults?.set(String(clean.prefix(2000)), forKey: key)
      defaults?.set(Date().timeIntervalSince1970, forKey: key + "_at")
    }
    let alert = UIAlertController(
      title: clean.isEmpty ? "Nothing to add" : "Sent to StayOdds",
      message: clean.isEmpty
        ? "Share a hotel's web page, map pin or name."
        : "Open StayOdds and we'll find this hotel's score for you.",
      preferredStyle: .alert
    )
    alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak self] _ in
      self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    })
    present(alert, animated: true)
  }
}
