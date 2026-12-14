import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// On-device Apple Intelligence (Foundation Models framework, iOS 26+). Free, private and offline: nothing leaves
/// the phone. Every prompt the app sends is built only from StayOdds' own data, and the instructions tell the model
/// to use nothing else, so it explains and searches real scores rather than inventing any.
/// On older iOS, older iPhones, or with Apple Intelligence switched off, `status()` says so and the app hides the
/// features.
enum StayOddsOnDeviceAI {
  static func status() -> [String: Any] {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      switch SystemLanguageModel.default.availability {
      case .available:
        return ["available": true, "engine": "apple-intelligence"]
      case .unavailable(let reason):
        let why: String
        switch reason {
        case .deviceNotEligible: why = "device"
        case .appleIntelligenceNotEnabled: why = "disabled"
        case .modelNotReady: why = "downloading"
        @unknown default: why = "unavailable"
        }
        return ["available": false, "engine": "apple-intelligence", "reason": why]
      @unknown default:
        return ["available": false, "engine": "apple-intelligence", "reason": "unavailable"]
      }
    }
    #endif
    return ["available": false, "engine": "apple-intelligence", "reason": "os"]
  }

  static func generate(instructions: String, prompt: String, maxTokens: Int, temperature: Double) async throws -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      guard case .available = SystemLanguageModel.default.availability else {
        throw NSError(domain: "StayOddsOnDeviceAI", code: 1, userInfo: [NSLocalizedDescriptionKey: "unavailable"])
      }
      let session = LanguageModelSession(instructions: instructions)
      let options = GenerationOptions(temperature: temperature, maximumResponseTokens: max(32, min(maxTokens, 1200)))
      let response = try await session.respond(to: prompt, options: options)
      return response.content
    }
    #endif
    throw NSError(domain: "StayOddsOnDeviceAI", code: 2, userInfo: [NSLocalizedDescriptionKey: "unsupported"])
  }
}
