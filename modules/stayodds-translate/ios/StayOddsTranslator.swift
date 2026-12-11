import Foundation
import SwiftUI
import UIKit
#if canImport(Translation)
import Translation
#endif

/// On-device translation with Apple's Translation framework (iOS 18+). Free and private: nothing leaves the phone.
/// A language pair may need a one-time download, which Apple asks the person about in its own sheet. That sheet (and,
/// before iOS 26, every session) needs a SwiftUI `.translationTask` host on screen, so we add a tiny invisible
/// hosting controller for the length of one request. On iOS 26+, when the languages are already on the phone, we
/// skip the host and make the session directly.
enum StayOddsTranslator {
  /// "installed" | "supported" (needs a download) | "unsupported"
  static func status(from: String, to: String) async -> String {
    #if canImport(Translation)
    if #available(iOS 18.0, *) {
      let s = await LanguageAvailability().status(from: language(from), to: language(to))
      switch s {
      case .installed: return "installed"
      case .supported: return "supported"
      default: return "unsupported"
      }
    }
    #endif
    return "unsupported"
  }

  /// Translates every text, in order. nil when the pair isn't supported, the person said no to the download, or
  /// `allowDownload` is false and the languages aren't on the phone yet.
  @MainActor
  static func translate(_ texts: [String], from: String, to: String, allowDownload: Bool, presenter: UIViewController?) async -> [String]? {
    if texts.isEmpty { return [] }
    #if canImport(Translation)
    if #available(iOS 18.0, *) {
      let src = language(from)
      let dst = language(to)
      let state = await LanguageAvailability().status(from: src, to: dst)
      if state == .unsupported { return nil }
      if state == .installed, #available(iOS 26.0, *) {
        let session = TranslationSession(installedSource: src, target: dst)
        if let out = try? await run(session, texts) { return out }
      }
      if state == .supported && !allowDownload { return nil }
      guard let presenter = presenter else { return nil }
      return await TranslateHost.run(texts, source: src, target: dst, presenter: presenter)
    }
    #endif
    return nil
  }

  #if canImport(Translation)
  /// "zh" alone is ambiguous for Apple; the taxi card and phrases want Simplified Chinese.
  @available(iOS 18.0, *)
  static func language(_ code: String) -> Locale.Language {
    let c = code.trimmingCharacters(in: .whitespaces)
    if c.lowercased() == "zh" { return Locale.Language(identifier: "zh-Hans") }
    return Locale.Language(identifier: c.isEmpty ? "en" : c)
  }

  @available(iOS 18.0, *)
  static func run(_ session: TranslationSession, _ texts: [String]) async throws -> [String] {
    let requests = texts.enumerated().map { TranslationSession.Request(sourceText: $0.element, clientIdentifier: String($0.offset)) }
    let responses = try await session.translations(from: requests)
    // responses can come back in any order: put them back by index
    var out = texts
    for r in responses {
      if let id = r.clientIdentifier, let i = Int(id), i >= 0, i < out.count { out[i] = r.targetText }
    }
    return out
  }
  #endif
}

#if canImport(Translation)
/// The invisible SwiftUI host for one translation request.
@available(iOS 18.0, *)
@MainActor
private final class TranslateHost {
  static func run(_ texts: [String], source: Locale.Language, target: Locale.Language, presenter: UIViewController) async -> [String]? {
    await withCheckedContinuation { (cont: CheckedContinuation<[String]?, Never>) in
      var finished = false
      var host: UIHostingController<TranslateHostView>?
      let finish: @MainActor ([String]?) -> Void = { result in
        if finished { return }
        finished = true
        if let h = host {
          h.willMove(toParent: nil)
          h.view.removeFromSuperview()
          h.removeFromParent()
        }
        host = nil
        cont.resume(returning: result)
      }
      let view = TranslateHostView(
        configuration: TranslationSession.Configuration(source: source, target: target),
        texts: texts,
        done: { result in Task { @MainActor in finish(result) } }
      )
      let h = UIHostingController(rootView: view)
      h.view.backgroundColor = .clear
      h.view.isUserInteractionEnabled = false
      h.view.frame = CGRect(x: 0, y: 0, width: 1, height: 1)
      h.view.alpha = 0.011
      presenter.addChild(h)
      presenter.view.addSubview(h.view)
      h.didMove(toParent: presenter)
      host = h
      // never hang the caller: a download can take a while on a slow connection, but not forever
      DispatchQueue.main.asyncAfter(deadline: .now() + 180) { finish(nil) }
    }
  }
}

@available(iOS 18.0, *)
private struct TranslateHostView: View {
  let configuration: TranslationSession.Configuration
  let texts: [String]
  let done: ([String]?) -> Void

  var body: some View {
    Color.clear
      .frame(width: 1, height: 1)
      .translationTask(configuration) { session in
        do {
          // asks Apple to download the languages if they aren't on the phone yet (Apple shows its own sheet)
          try await session.prepareTranslation()
          let out = try await StayOddsTranslator.run(session, texts)
          done(out)
        } catch {
          done(nil)
        }
      }
  }
}
#endif
