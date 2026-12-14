import AVFoundation
import UIKit
import VisionKit

/// "Scan a printed confirmation" (build 1.3.4+): the camera reads a paper booking confirmation, on the phone, with
/// VisionKit's live text scanner. When the traveller taps "Read this page" a sharp photo is taken and read with Vision
/// (the whole page, in reading order); the live text seen so far is the fallback. Nothing leaves the phone.
@MainActor
enum ConfirmationScanner {
  /// The phone can do it (iOS 16+, a Neural Engine phone). Camera permission is asked for when scanning starts.
  static var isSupported: Bool {
    if #available(iOS 16.0, *) {
      return DataScannerViewController.isSupported
    }
    return false
  }

  /// Calls back on the main queue with ("ok", text), ("cancelled", nil), ("denied", nil) or ("unavailable", nil).
  static func scan(from presenter: UIViewController, completion: @escaping (String, String?) -> Void) {
    guard #available(iOS 16.0, *), DataScannerViewController.isSupported else {
      completion("unavailable", nil)
      return
    }
    let start = {
      guard DataScannerViewController.isAvailable else {
        completion("unavailable", nil)
        return
      }
      let vc = ConfirmationScanController(completion: completion)
      vc.modalPresentationStyle = .fullScreen
      var top = presenter
      while let next = top.presentedViewController, !next.isBeingDismissed {
        top = next
      }
      top.present(vc, animated: true)
    }
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized:
      start()
    case .notDetermined:
      AVCaptureDevice.requestAccess(for: .video) { granted in
        DispatchQueue.main.async {
          MainActor.assumeIsolated {
            if granted { start() } else { completion("denied", nil) }
          }
        }
      }
    default:
      completion("denied", nil)
    }
  }
}

@available(iOS 16.0, *)
final class ConfirmationScanController: UIViewController, DataScannerViewControllerDelegate {
  private let completion: (String, String?) -> Void
  private let scanner = DataScannerViewController(
    recognizedDataTypes: [.text()],
    qualityLevel: .accurate,
    recognizesMultipleItems: true,
    isHighFrameRateTrackingEnabled: false,
    isPinchToZoomEnabled: true,
    isGuidanceEnabled: true,
    isHighlightingEnabled: true
  )
  /// every line seen while the camera moved over the page, kept in reading order of first sight
  private var seen: [RecognizedItem.ID: (order: Int, text: String)] = [:]
  private var counter = 0
  private var finished = false
  private let readButton = UIButton(type: .system)
  private let spinner = UIActivityIndicatorView(style: .medium)

  init(completion: @escaping (String, String?) -> Void) {
    self.completion = completion
    super.init(nibName: nil, bundle: nil)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    scanner.delegate = self
    addChild(scanner)
    scanner.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(scanner.view)
    NSLayoutConstraint.activate([
      scanner.view.topAnchor.constraint(equalTo: view.topAnchor),
      scanner.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      scanner.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      scanner.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
    scanner.didMove(toParent: self)

    // top: Cancel and a short hint on a soft blur
    let hint = UILabel()
    hint.text = "Hold your confirmation flat and fill the screen"
    hint.textColor = .white
    hint.font = .systemFont(ofSize: 15, weight: .semibold)
    hint.numberOfLines = 2
    hint.textAlignment = .center
    hint.adjustsFontForContentSizeCategory = true

    var cancelConfig = UIButton.Configuration.filled()
    cancelConfig.image = UIImage(systemName: "xmark")
    cancelConfig.baseBackgroundColor = UIColor.black.withAlphaComponent(0.45)
    cancelConfig.baseForegroundColor = .white
    cancelConfig.cornerStyle = .capsule
    let cancel = UIButton(configuration: cancelConfig, primaryAction: UIAction { [weak self] _ in
      self?.finish("cancelled", nil)
    })
    cancel.accessibilityLabel = "Cancel"

    let topBlur = UIVisualEffectView(effect: UIBlurEffect(style: .systemUltraThinMaterialDark))
    topBlur.layer.cornerRadius = 18
    topBlur.layer.cornerCurve = .continuous
    topBlur.clipsToBounds = true
    topBlur.contentView.addSubview(hint)

    for v in [topBlur, cancel, hint] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false }
    view.addSubview(topBlur)
    view.addSubview(cancel)
    NSLayoutConstraint.activate([
      cancel.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 10),
      cancel.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
      cancel.widthAnchor.constraint(equalToConstant: 44),
      cancel.heightAnchor.constraint(equalToConstant: 44),
      topBlur.centerYAnchor.constraint(equalTo: cancel.centerYAnchor),
      topBlur.leadingAnchor.constraint(equalTo: cancel.trailingAnchor, constant: 10),
      topBlur.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
      hint.topAnchor.constraint(equalTo: topBlur.contentView.topAnchor, constant: 10),
      hint.bottomAnchor.constraint(equalTo: topBlur.contentView.bottomAnchor, constant: -10),
      hint.leadingAnchor.constraint(equalTo: topBlur.contentView.leadingAnchor, constant: 14),
      hint.trailingAnchor.constraint(equalTo: topBlur.contentView.trailingAnchor, constant: -14),
    ])

    // bottom: the StayOdds orange "Read this page" button
    var readConfig = UIButton.Configuration.filled()
    readConfig.title = "Read this page"
    readConfig.image = UIImage(systemName: "doc.text.viewfinder")
    readConfig.imagePadding = 10
    readConfig.baseBackgroundColor = UIColor(red: 232 / 255, green: 80 / 255, blue: 26 / 255, alpha: 1)
    readConfig.baseForegroundColor = .white
    readConfig.cornerStyle = .capsule
    readConfig.contentInsets = NSDirectionalEdgeInsets(top: 16, leading: 28, bottom: 16, trailing: 28)
    readConfig.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attrs in
      var a = attrs
      a.font = .systemFont(ofSize: 18, weight: .bold)
      return a
    }
    readButton.configuration = readConfig
    readButton.addAction(UIAction { [weak self] _ in self?.readPage() }, for: .primaryActionTriggered)
    readButton.layer.shadowColor = UIColor.black.cgColor
    readButton.layer.shadowOpacity = 0.35
    readButton.layer.shadowRadius = 14
    readButton.layer.shadowOffset = CGSize(width: 0, height: 6)
    spinner.color = .white
    spinner.hidesWhenStopped = true
    for v in [readButton, spinner] as [UIView] {
      v.translatesAutoresizingMaskIntoConstraints = false
      view.addSubview(v)
    }
    NSLayoutConstraint.activate([
      readButton.centerXAnchor.constraint(equalTo: view.centerXAnchor),
      readButton.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -22),
      spinner.centerYAnchor.constraint(equalTo: readButton.centerYAnchor),
      spinner.leadingAnchor.constraint(equalTo: readButton.trailingAnchor, constant: 12),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    do {
      try scanner.startScanning()
    } catch {
      finish("unavailable", nil)
    }
  }

  private func remember(_ items: [RecognizedItem]) {
    for item in items {
      if case .text(let text) = item {
        let line = text.transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !line.isEmpty else { continue }
        if let old = seen[item.id] {
          seen[item.id] = (old.order, line)
        } else {
          counter += 1
          seen[item.id] = (counter, line)
        }
      }
    }
  }

  func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
    remember(allItems)
  }

  func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) {
    remember(updatedItems)
  }

  func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
    finish("unavailable", nil)
  }

  private var liveText: String {
    seen.values.sorted { $0.order < $1.order }.map { $0.text }.joined(separator: "\n")
  }

  private func readPage() {
    guard !finished else { return }
    readButton.isEnabled = false
    spinner.startAnimating()
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    Task { @MainActor in
      let live = self.liveText
      guard let photo = try? await self.scanner.capturePhoto() else {
        self.finish(live.isEmpty ? "cancelled" : "ok", live.isEmpty ? nil : live)
        return
      }
      TextReader.read(photo) { text in
        DispatchQueue.main.async {
          MainActor.assumeIsolated {
          // the still photo reads the whole page in order; keep the live lines if it somehow read less
          let best = text.count >= live.count / 2 ? text : live
          let trimmed = best.trimmingCharacters(in: .whitespacesAndNewlines)
          self.finish(trimmed.isEmpty ? "cancelled" : "ok", trimmed.isEmpty ? nil : String(trimmed.prefix(60000)))
          }
        }
      }
    }
  }

  private func finish(_ status: String, _ text: String?) {
    guard !finished else { return }
    finished = true
    scanner.stopScanning()
    spinner.stopAnimating()
    dismiss(animated: true) { [completion] in completion(status, text) }
  }
}
