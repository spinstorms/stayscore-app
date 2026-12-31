import EventKit
import ExpoModulesCore
import PDFKit
import PhotosUI
import UIKit
import Vision

/// Booking import, all on the phone: text from a screenshot (Vision), text from a shared PDF (PDFKit, with
/// Vision for scanned pages) and upcoming calendar events (EventKit). Nothing is uploaded anywhere.
public class StayOddsBookingImportModule: Module {
  private var picker: ScreenshotPicker?
  private let eventStore = EKEventStore()

  public func definition() -> ModuleDefinition {
    Name("StayOddsBookingImport")

    Events("onShare")

    Function("isAvailable") { () -> Bool in true }

    AsyncFunction("pickImageAndReadText") { (promise: Promise) in
      DispatchQueue.main.async {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(nil)
          return
        }
        let picker = ScreenshotPicker { image in
          self.picker = nil
          guard let image = image else {
            promise.resolve(nil)
            return
          }
          TextReader.read(image) { text in promise.resolve(text) }
        }
        self.picker = picker
        picker.present(from: presenter)
      }
    }

    // N-scan (1.3.4): read a printed booking confirmation with the camera (VisionKit, iOS 16+)
    AsyncFunction("canScanConfirmation") { () -> Bool in
      MainActor.assumeIsolated { ConfirmationScanner.isSupported }
    }.runOnQueue(.main)

    AsyncFunction("scanConfirmationText") { (promise: Promise) in
      MainActor.assumeIsolated {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(["status": "unavailable"])
          return
        }
        ConfirmationScanner.scan(from: presenter) { status, text in
          var out: [String: Any] = ["status": status]
          if let text = text { out["text"] = text }
          promise.resolve(out)
        }
      }
    }.runOnQueue(.main)

    // N226 (1.7.0): boarding passes, by camera or from a screenshot
    AsyncFunction("canScanBoardingPass") { () -> Bool in
      MainActor.assumeIsolated { BoardingPassScanner.isSupported }
    }.runOnQueue(.main)

    AsyncFunction("scanBoardingPass") { (hint: String, promise: Promise) in
      MainActor.assumeIsolated {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(["status": "unavailable"])
          return
        }
        BoardingPassScanner.scan(from: presenter, hint: hint) { status, text in
          var out: [String: Any] = ["status": status]
          if let text = text { out["text"] = text }
          promise.resolve(out)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("pickImageAndReadBarcodes") { (promise: Promise) in
      DispatchQueue.main.async {
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(nil)
          return
        }
        let picker = ScreenshotPicker { image in
          self.picker = nil
          guard let image = image else {
            promise.resolve(nil)
            return
          }
          BoardingPassScanner.read(image) { promise.resolve($0) }
        }
        self.picker = picker
        picker.present(from: presenter)
      }
    }

    // N227 (1.7.0): when and where the photos were taken, for "Past trips from your photos"
    AsyncFunction("readPhotoPlaces") { (promise: Promise) in
      PhotoPlaces.read { status, points, looked in
        promise.resolve(["status": status, "points": points, "looked": looked])
      }
    }

    AsyncFunction("readTextFromFile") { (uri: String, promise: Promise) in
      let url: URL
      if uri.contains("://"), let parsed = URL(string: uri) {
        url = parsed
      } else {
        url = URL(fileURLWithPath: uri)
      }
      let scoped = url.startAccessingSecurityScopedResource()
      defer { if scoped { url.stopAccessingSecurityScopedResource() } }
      let ext = url.pathExtension.lowercased()
      if ext == "pdf", let doc = PDFDocument(url: url) {
        let text = doc.string ?? ""
        if text.trimmingCharacters(in: .whitespacesAndNewlines).count > 40 {
          promise.resolve(String(text.prefix(60000)))
          return
        }
        // scanned PDF: read the first pages as pictures
        var images: [UIImage] = []
        for i in 0..<min(doc.pageCount, 3) {
          if let page = doc.page(at: i) {
            images.append(page.thumbnail(of: CGSize(width: 1600, height: 2200), for: .mediaBox))
          }
        }
        TextReader.readAll(images) { promise.resolve($0) }
        return
      }
      if let data = try? Data(contentsOf: url), let image = UIImage(data: data) {
        TextReader.read(image) { promise.resolve($0) }
        return
      }
      if let text = try? String(contentsOf: url, encoding: .utf8) {
        promise.resolve(String(text.prefix(60000)))
        return
      }
      promise.resolve(nil)
    }

    AsyncFunction("readUpcomingCalendarEvents") { (daysAhead: Int, promise: Promise) in
      let finish: (Bool) -> Void = { granted in
        guard granted else {
          promise.resolve(nil)
          return
        }
        let start = Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date()
        let end = Calendar.current.date(byAdding: .day, value: max(1, min(daysAhead, 730)), to: Date()) ?? Date()
        let predicate = self.eventStore.predicateForEvents(withStart: start, end: end, calendars: nil)
        let events = self.eventStore.events(matching: predicate).prefix(800)
        let out: [[String: Any]] = events.map { e in
          var item: [String: Any] = [
            "title": e.title ?? "",
            "start": (e.startDate ?? Date()).timeIntervalSince1970 * 1000,
          ]
          if let end = e.endDate { item["end"] = end.timeIntervalSince1970 * 1000 }
          if let loc = e.location, !loc.isEmpty { item["location"] = loc }
          if let notes = e.notes, !notes.isEmpty { item["notes"] = String(notes.prefix(4000)) }
          return item
        }
        promise.resolve(out)
      }
      if #available(iOS 17.0, *) {
        self.eventStore.requestFullAccessToEvents { granted, _ in finish(granted) }
      } else {
        self.eventStore.requestAccess(to: .event) { granted, _ in finish(granted) }
      }
    }

    // N341: a screenshot or PDF shared to StayOdds (targets/share keeps it in the App Group). Read here on the phone, then
    // deleted. "Open in StayOdds" still comes as a file link, handled in JS.
    AsyncFunction("getSharedPayload") { (promise: Promise) in
      guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.stayodds.app") else { promise.resolve(nil); return }
      let dir = base.appendingPathComponent("shared-booking", isDirectory: true)
      let files = ((try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []).sorted { $0.lastPathComponent < $1.lastPathComponent }
      guard !files.isEmpty else { promise.resolve(nil); return }
      DispatchQueue.global(qos: .userInitiated).async {
        var words: [String] = [], pictures: [UIImage] = []
        for f in files {
          if f.pathExtension == "pdf", let doc = PDFDocument(url: f) {
            let text = (doc.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if text.count > 40 { words.append(String(text.prefix(60000))); continue }
            // a scanned PDF: its first pages as pictures
            for i in 0..<min(doc.pageCount, 3) {
              if let page = doc.page(at: i) { pictures.append(page.thumbnail(of: CGSize(width: 1600, height: 2200), for: .mediaBox)) }
            }
          } else if let d = try? Data(contentsOf: f), let img = UIImage(data: d) {
            pictures.append(img)
          }
        }
        let pdf = files.contains { $0.pathExtension == "pdf" }
        let finish = { (more: String?) in
          try? FileManager.default.removeItem(at: dir)
          let all = (words + [more ?? ""]).filter { !$0.isEmpty }.joined(separator: "\n\n")
          promise.resolve(all.isEmpty ? nil : ["extractedText": all, "label": pdf ? "Booking.pdf" : "Screenshot"])
        }
        if pictures.isEmpty { finish(nil) } else { TextReader.readAll(pictures) { finish($0) } }
      }
    }
    AsyncFunction("clearSharedPayload") { () in }
  }
}

/// Shows the system photo picker (no photo-library permission needed) and returns one image.
final class ScreenshotPicker: NSObject, PHPickerViewControllerDelegate {
  private let completion: (UIImage?) -> Void
  private var done = false

  init(completion: @escaping (UIImage?) -> Void) {
    self.completion = completion
  }

  func present(from presenter: UIViewController) {
    var config = PHPickerConfiguration()
    config.filter = .images
    config.selectionLimit = 1
    let vc = PHPickerViewController(configuration: config)
    vc.delegate = self
    presenter.present(vc, animated: true)
  }

  private func finish(_ image: UIImage?) {
    guard !done else { return }
    done = true
    completion(image)
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else {
      finish(nil)
      return
    }
    provider.loadObject(ofClass: UIImage.self) { object, _ in
      self.finish(object as? UIImage)
    }
  }
}

enum TextReader {
  static func read(_ image: UIImage, completion: @escaping (String) -> Void) {
    guard let cg = image.cgImage else {
      completion("")
      return
    }
    let request = VNRecognizeTextRequest { req, _ in
      let lines = (req.results as? [VNRecognizedTextObservation] ?? [])
        .compactMap { $0.topCandidates(1).first?.string }
      completion(lines.joined(separator: "\n"))
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        try VNImageRequestHandler(cgImage: cg, orientation: .up, options: [:]).perform([request])
      } catch {
        completion("")
      }
    }
  }

  static func readAll(_ images: [UIImage], completion: @escaping (String) -> Void) {
    var parts = [String](repeating: "", count: images.count)
    let lock = NSLock()
    let group = DispatchGroup()
    for (i, img) in images.enumerated() {
      group.enter()
      read(img) { text in
        lock.lock()
        parts[i] = text
        lock.unlock()
        group.leave()
      }
    }
    group.notify(queue: .main) { completion(parts.joined(separator: "\n")) }
  }
}
