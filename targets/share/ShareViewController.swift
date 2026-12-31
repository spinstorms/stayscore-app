import PDFKit
import UIKit
import UniformTypeIdentifiers

/// Share › StayOdds from Safari, Maps, Instagram or Notes: keeps the shared link or text for the app, which
/// looks up the hotel the next time it opens. N341: a screenshot or PDF of a booking is kept too, and the app reads it
/// on the phone when it opens. Nothing leaves the phone.
final class ShareViewController: UIViewController {
  private let appGroup = "group.com.stayodds.app"
  private let key = "stayodds_pending_share"

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = Self.color(0xF7F0E3, 0x141312)
    collectBooking { [weak self] saved in
      if saved { DispatchQueue.main.async { self?.finishBooking() }; return }
      self?.collect { text in
        DispatchQueue.main.async { self?.finish(with: text) }
      }
    }
  }

  /// pictures and PDFs, in the order they were chosen, copied to where the app can read them
  private func collectBooking(_ done: @escaping (Bool) -> Void) {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    let files: [(NSItemProvider, UTType)] = items.flatMap { $0.attachments ?? [] }.compactMap { p in
      if p.hasItemConformingToTypeIdentifier(UTType.pdf.identifier) { return (p, .pdf) }
      return p.hasItemConformingToTypeIdentifier(UTType.image.identifier) ? (p, .image) : nil
    }
    guard !files.isEmpty, let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { done(false); return }
    let dir = base.appendingPathComponent("shared-booking", isDirectory: true)
    try? FileManager.default.removeItem(at: dir)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let wait = DispatchGroup(), lock = NSLock()
    var kept = 0
    for (i, f) in files.prefix(5).enumerated() {
      wait.enter()
      f.0.loadFileRepresentation(forTypeIdentifier: f.1.identifier) { url, _ in
        if let url {
          let ext = f.1 == .pdf ? "pdf" : url.pathExtension.isEmpty ? "jpg" : url.pathExtension.lowercased()
          if (try? FileManager.default.copyItem(at: url, to: dir.appendingPathComponent("\(i).\(ext)"))) != nil { lock.lock(); kept += 1; lock.unlock() }
          wait.leave()
          return
        }
        // a screenshot shared straight from its preview has no file yet, only the picture
        f.0.loadItem(forTypeIdentifier: f.1.identifier, options: nil) { item, _ in
          let data = (item as? Data) ?? (item as? UIImage)?.jpegData(compressionQuality: 0.9) ?? (item as? URL).flatMap { try? Data(contentsOf: $0) }
          if let data, (try? data.write(to: dir.appendingPathComponent("\(i).\(f.1 == .pdf ? "pdf" : "jpg")"))) != nil { lock.lock(); kept += 1; lock.unlock() }
          wait.leave()
        }
      }
    }
    wait.notify(queue: .main) { done(kept > 0) }
  }

  private func finishBooking() {
    let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?.appendingPathComponent("shared-booking", isDirectory: true)
    let first = dir.flatMap { try? FileManager.default.contentsOfDirectory(at: $0, includingPropertiesForKeys: nil) }?.min { $0.lastPathComponent < $1.lastPathComponent }
    let picture = first.flatMap { f -> UIImage? in
      if f.pathExtension == "pdf" { return PDFDocument(url: f)?.page(at: 0)?.thumbnail(of: CGSize(width: 600, height: 800), for: .mediaBox) }
      return UIImage(contentsOfFile: f.path)?.preparingThumbnail(of: CGSize(width: 600, height: 800))
    }
    show(title: word(.sent), line: word(.booking), picture: picture)
  }

  // The page in StayOdds' own look (Oliver, 31 Dec 2026: "I don't want to have inconsistent design"): lib/palette.ts' page, box, ink
  // and orange, day and night. It was an Apple alert on grey.
  private static func color(_ day: UInt32, _ night: UInt32) -> UIColor {
    UIColor { let v = $0.userInterfaceStyle == .dark ? night : day
      return UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
  }

  private func show(title: String, line: String, picture: UIImage?) {
    let ink = Self.color(0x0F2B33, 0xF5F2EC), soft = Self.color(0x4A443C, 0xC4B9AD)
    let label = { (text: String, size: CGFloat, weight: UIFont.Weight, color: UIColor) -> UILabel in
      let l = UILabel(); l.text = text; l.textColor = color; l.numberOfLines = 0; l.textAlignment = .center
      l.font = UIFontMetrics.default.scaledFont(for: .systemFont(ofSize: size, weight: weight)); l.adjustsFontForContentSizeCategory = true
      return l
    }
    var parts: [UIView] = []
    if let picture, picture.size.width > 0 {
      let v = UIImageView(image: picture)
      v.contentMode = .scaleAspectFill; v.clipsToBounds = true; v.layer.cornerRadius = 16; v.layer.cornerCurve = .continuous
      v.layer.borderWidth = 1; v.layer.borderColor = UIColor.black.withAlphaComponent(0.08).cgColor
      v.heightAnchor.constraint(equalToConstant: 200).isActive = true
      v.widthAnchor.constraint(equalToConstant: 150).isActive = true
      parts.append(v)
    }
    parts += [label(title, 24, .black, ink), label(line, 17, .semibold, soft)]
    var look = UIButton.Configuration.filled()
    look.baseBackgroundColor = Self.color(0xE8501A, 0xE8501A); look.baseForegroundColor = .white; look.cornerStyle = .capsule
    look.contentInsets = .init(top: 15, leading: 20, bottom: 15, trailing: 20)
    look.attributedTitle = AttributedString(word(.done), attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 18, weight: .heavy)]))
    let done = UIButton(configuration: look, primaryAction: UIAction { [weak self] _ in
      self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    })
    parts.append(done)
    let stack = UIStackView(arrangedSubviews: parts)
    stack.axis = .vertical; stack.alignment = .center; stack.spacing = 10
    if parts.count > 3 { stack.setCustomSpacing(18, after: parts[0]) }
    stack.setCustomSpacing(22, after: parts[parts.count - 2])
    let box = UIView()
    box.backgroundColor = Self.color(0xFFFFFF, 0x26211D); box.layer.cornerRadius = 26; box.layer.cornerCurve = .continuous
    for v in [stack, box] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false }
    view.addSubview(box); box.addSubview(stack)
    let safe = view.safeAreaLayoutGuide
    let wide = box.widthAnchor.constraint(equalTo: safe.widthAnchor, constant: -40); wide.priority = .defaultHigh
    NSLayoutConstraint.activate([
      box.centerXAnchor.constraint(equalTo: safe.centerXAnchor), box.centerYAnchor.constraint(equalTo: safe.centerYAnchor), wide, box.widthAnchor.constraint(lessThanOrEqualToConstant: 420),
      stack.topAnchor.constraint(equalTo: box.topAnchor, constant: 24), stack.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -20),
      stack.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 20), stack.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -20),
      done.widthAnchor.constraint(equalTo: stack.widthAnchor),
    ])
    box.alpha = 0; box.transform = CGAffineTransform(translationX: 0, y: 18)
    if UIAccessibility.isReduceMotionEnabled { box.alpha = 1; box.transform = .identity; return }
    UIView.animate(withDuration: 0.45, delay: 0, usingSpringWithDamping: 0.85, initialSpringVelocity: 0) { box.alpha = 1; box.transform = .identity }
  }

  private enum Word: Int { case sent, booking, hotel, none, hint, done }
  /// the share menu has no app behind it to translate for it
  private func word(_ w: Word) -> String {
    let all: [String: [String]] = [
      "en": ["Sent to StayOdds", "Open StayOdds and it reads the booking for you.", "Open StayOdds to see this hotel's score.", "Nothing to add", "Share a hotel's web page, map pin or name, or a picture of a booking.", "Done"],
      "es": ["Enviado a StayOdds", "Abre StayOdds y leerá la reserva por ti.", "Abre StayOdds para ver la puntuación de este hotel.", "Nada que añadir", "Comparte la web, el mapa o el nombre de un hotel, o la imagen de una reserva.", "Listo"],
      "pt": ["Enviado ao StayOdds", "Abra o StayOdds e ele lê a reserva para você.", "Abra o StayOdds para ver a nota deste hotel.", "Nada para adicionar", "Compartilhe o site, o mapa ou o nome de um hotel, ou a imagem de uma reserva.", "OK"],
      "fr": ["Envoyé à StayOdds", "Ouvrez StayOdds, il lit la réservation pour vous.", "Ouvrez StayOdds pour voir la note de cet hôtel.", "Rien à ajouter", "Partagez le site, la carte ou le nom d'un hôtel, ou l'image d'une réservation.", "OK"],
      "de": ["An StayOdds gesendet", "Öffne StayOdds, dann wird die Buchung für dich gelesen.", "Öffne StayOdds, um die Bewertung dieses Hotels zu sehen.", "Nichts hinzuzufügen", "Teile die Website, den Kartenpunkt oder den Namen eines Hotels oder ein Bild einer Buchung.", "Fertig"],
      "it": ["Inviato a StayOdds", "Apri StayOdds e leggerà la prenotazione per te.", "Apri StayOdds per vedere il punteggio di questo hotel.", "Niente da aggiungere", "Condividi il sito, la mappa o il nome di un hotel, o l'immagine di una prenotazione.", "Fine"],
      "ar": ["تم الإرسال إلى StayOdds", "افتح StayOdds وسيقرأ الحجز لك.", "افتح StayOdds لرؤية تقييم هذا الفندق.", "لا يوجد ما يُضاف", "شارك موقع فندق أو مكانه على الخريطة أو اسمه، أو صورة حجز.", "تم"],
      "ja": ["StayOddsに送りました", "StayOddsを開くと予約を読み取ります。", "StayOddsを開くとこのホテルのスコアが見られます。", "追加するものがありません", "ホテルのページ、地図、名前、または予約の画像を共有してください。", "完了"],
      "id": ["Terkirim ke StayOdds", "Buka StayOdds dan pemesanannya akan dibaca untuk Anda.", "Buka StayOdds untuk melihat skor hotel ini.", "Tidak ada yang ditambahkan", "Bagikan situs, peta, atau nama hotel, atau gambar pemesanan.", "Selesai"],
      "fa": ["به StayOdds فرستاده شد", "StayOdds را باز کنید تا رزرو را برایتان بخواند.", "StayOdds را باز کنید تا امتیاز این هتل را ببینید.", "چیزی برای افزودن نیست", "صفحه، نقشه یا نام یک هتل، یا تصویر یک رزرو را هم‌رسانی کنید.", "تمام"],
      "zh": ["已发送到 StayOdds", "打开 StayOdds，它会为您读取预订。", "打开 StayOdds 查看这家酒店的评分。", "没有可添加的内容", "请分享酒店的网页、地图位置或名称，或预订的图片。", "完成"],
      "ko": ["StayOdds로 보냈어요", "StayOdds를 열면 예약을 읽어 드려요.", "StayOdds를 열면 이 호텔의 점수를 볼 수 있어요.", "추가할 내용이 없어요", "호텔의 웹페이지, 지도 위치나 이름, 또는 예약 이미지를 공유해 주세요.", "완료"],
    ]
    let lang = String((Locale.preferredLanguages.first ?? "en").prefix(2))
    return (all[lang] ?? all["en"]!)[w.rawValue]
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
    if clean.isEmpty { show(title: word(.none), line: word(.hint), picture: nil) } else { show(title: word(.sent), line: word(.hotel), picture: nil) }
  }
}
