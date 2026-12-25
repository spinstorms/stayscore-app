import AVFoundation
import CoreLocation
import Photos
import UIKit
import Vision
import VisionKit

/// Boarding passes (build 1.7.0+): the camera reads the pass's barcode (PDF417 on paper, Aztec or QR on a phone), or a
/// screenshot of one is read. Only the code's text comes back; nothing leaves the phone.
@MainActor
enum BoardingPassScanner {
  static let symbologies: [VNBarcodeSymbology] = [.pdf417, .aztec, .qr, .dataMatrix]

  static var isSupported: Bool {
    if #available(iOS 16.0, *) { return DataScannerViewController.isSupported }
    return false
  }

  static func scan(from presenter: UIViewController, hint: String, completion: @escaping (String, String?) -> Void) {
    guard #available(iOS 16.0, *), DataScannerViewController.isSupported else {
      completion("unavailable", nil)
      return
    }
    let start = {
      guard DataScannerViewController.isAvailable else {
        completion("unavailable", nil)
        return
      }
      let vc = BoardingPassScanController(hint: hint, completion: completion)
      vc.modalPresentationStyle = .fullScreen
      var top = presenter
      while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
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

  /// every barcode's text in a picture, the longest first (a boarding pass is far longer than a web address)
  nonisolated static func read(_ image: UIImage, done: @escaping ([String]) -> Void) {
    guard let cg = image.cgImage else { return done([]) }
    DispatchQueue.global(qos: .userInitiated).async {
      let request = VNDetectBarcodesRequest()
      request.symbologies = [.pdf417, .aztec, .qr, .dataMatrix]
      try? VNImageRequestHandler(cgImage: cg, orientation: .init(image.imageOrientation), options: [:]).perform([request])
      done((request.results ?? []).compactMap { $0.payloadStringValue }.sorted { $0.count > $1.count })
    }
  }
}

private extension CGImagePropertyOrientation {
  init(_ o: UIImage.Orientation) {
    switch o {
    case .up: self = .up
    case .down: self = .down
    case .left: self = .left
    case .right: self = .right
    case .upMirrored: self = .upMirrored
    case .downMirrored: self = .downMirrored
    case .leftMirrored: self = .leftMirrored
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}

@available(iOS 16.0, *)
final class BoardingPassScanController: UIViewController, DataScannerViewControllerDelegate {
  private let completion: (String, String?) -> Void
  private let hintText: String
  private var finished = false
  private let scanner = DataScannerViewController(
    recognizedDataTypes: [.barcode(symbologies: BoardingPassScanner.symbologies)],
    qualityLevel: .accurate,
    recognizesMultipleItems: false,
    isHighFrameRateTrackingEnabled: false,
    isPinchToZoomEnabled: true,
    isGuidanceEnabled: false,
    isHighlightingEnabled: true
  )

  init(hint: String, completion: @escaping (String, String?) -> Void) {
    self.hintText = hint
    self.completion = completion
    super.init(nibName: nil, bundle: nil)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    scanner.delegate = self
    addChild(scanner)
    scanner.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(scanner.view)
    scanner.didMove(toParent: self)

    let hint = UILabel()
    hint.text = hintText
    hint.textColor = .white
    hint.font = .preferredFont(forTextStyle: .headline)
    hint.adjustsFontForContentSizeCategory = true
    hint.numberOfLines = 0
    hint.textAlignment = .center
    let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemUltraThinMaterialDark))
    blur.layer.cornerRadius = 20
    blur.layer.cornerCurve = .continuous
    blur.clipsToBounds = true
    blur.contentView.addSubview(hint)

    var config = UIButton.Configuration.filled()
    config.image = UIImage(systemName: "xmark")
    config.baseBackgroundColor = UIColor.black.withAlphaComponent(0.45)
    config.baseForegroundColor = .white
    config.cornerStyle = .capsule
    let cancel = UIButton(configuration: config, primaryAction: UIAction { [weak self] _ in self?.finish("cancelled", nil) })
    cancel.accessibilityLabel = NSLocalizedString("Cancel", bundle: Bundle(for: UIApplication.self), comment: "")

    for v in [blur, cancel, hint] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false }
    view.addSubview(blur)
    view.addSubview(cancel)
    let safe = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      scanner.view.topAnchor.constraint(equalTo: view.topAnchor),
      scanner.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      scanner.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      scanner.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      cancel.topAnchor.constraint(equalTo: safe.topAnchor, constant: 10),
      cancel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
      cancel.widthAnchor.constraint(equalToConstant: 44),
      cancel.heightAnchor.constraint(equalToConstant: 44),
      blur.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -28),
      blur.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
      blur.widthAnchor.constraint(lessThanOrEqualTo: safe.widthAnchor, constant: -40),
      blur.widthAnchor.constraint(lessThanOrEqualToConstant: 460),
      hint.topAnchor.constraint(equalTo: blur.contentView.topAnchor, constant: 14),
      hint.bottomAnchor.constraint(equalTo: blur.contentView.bottomAnchor, constant: -14),
      hint.leadingAnchor.constraint(equalTo: blur.contentView.leadingAnchor, constant: 18),
      hint.trailingAnchor.constraint(equalTo: blur.contentView.trailingAnchor, constant: -18),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    do { try scanner.startScanning() } catch { finish("unavailable", nil) }
  }

  func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
    for item in allItems {
      // boarding passes start "M1" to "M4"; any other code on the page (a web address, a bag tag) is passed over
      if case .barcode(let code) = item, let text = code.payloadStringValue, text.count >= 58, text.first == "M" {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        finish("ok", text)
        return
      }
    }
  }

  func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
    finish("unavailable", nil)
  }

  private func finish(_ status: String, _ text: String?) {
    guard !finished else { return }
    finished = true
    scanner.stopScanning()
    dismiss(animated: true) { [completion] in completion(status, text) }
  }
}

/// "Past trips from your photos" (build 1.7.0+): when and where each photo was taken, never the picture itself.
enum PhotoPlaces {
  /// "ok" with [ms, latitude, longitude] triples in one flat list, "limited" when only some photos were allowed, or "denied"
  static func read(done: @escaping (String, [Double], Int) -> Void) {
    PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
      guard status == .authorized || status == .limited else { return done("denied", [], 0) }
      DispatchQueue.global(qos: .userInitiated).async {
        let options = PHFetchOptions()
        options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
        options.includeAssetSourceTypes = [.typeUserLibrary]
        let assets = PHAsset.fetchAssets(with: .image, options: options)
        var flat: [Double] = []
        var last: (t: Double, lat: Double, lng: Double)?
        assets.enumerateObjects { a, _, _ in
          guard let date = a.creationDate, let c = a.location?.coordinate, CLLocationCoordinate2DIsValid(c), !(c.latitude == 0 && c.longitude == 0) else { return }
          let t = date.timeIntervalSince1970 * 1000
          // a burst in one spot is one point: within half an hour and about a kilometre of the last one kept
          if let l = last, t - l.t < 1_800_000, abs(l.lat - c.latitude) < 0.01, abs(l.lng - c.longitude) < 0.01 { return }
          last = (t, c.latitude, c.longitude)
          flat.append(contentsOf: [t, (c.latitude * 10_000).rounded() / 10_000, (c.longitude * 10_000).rounded() / 10_000])
        }
        done(status == .limited ? "limited" : "ok", flat, assets.count)
      }
    }
  }
}
