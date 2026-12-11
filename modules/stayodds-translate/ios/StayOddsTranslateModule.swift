import ExpoModulesCore
import UIKit

/// JS: requireOptionalNativeModule('StayOddsTranslate') in lib/translate.ts. Apple's on-device Translation (iOS 18+);
/// on older iPhones isAvailable() is false and the app simply hides the translated bits.
public class StayOddsTranslateModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsTranslate")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    AsyncFunction("languageStatus") { (from: String, to: String, promise: Promise) in
      Task {
        let s = await StayOddsTranslator.status(from: from, to: to)
        promise.resolve(s)
      }
    }

    AsyncFunction("translateBatch") { (texts: [String], from: String, to: String, allowDownload: Bool, promise: Promise) in
      Task { @MainActor in
        let presenter = self.appContext?.utilities?.currentViewController()
        let out = await StayOddsTranslator.translate(texts, from: from, to: to, allowDownload: allowDownload, presenter: presenter)
        promise.resolve(out)
      }
    }
  }
}
