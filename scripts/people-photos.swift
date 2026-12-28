// Finds people in photos with the Mac's own Vision framework: free, nothing leaves the Mac. Used by scripts/people-photos.py.
// swiftc -O scripts/people-photos.swift -o <tool>; <tool> < list of files, one per line > one JSON line per file:
// {"f": file, "w": px, "h": px, "body": [[height, area, confidence]...], "face": [[height, area, confidence]...], "people": 0 to 1}  (heights and areas 0 to 1)
import Foundation
import ImageIO
import Vision

var files: [String] = []
while let l = readLine() { if !l.isEmpty { files.append(l) } }
let lock = NSLock()
func r(_ x: CGFloat) -> Double { (Double(x) * 1000).rounded() / 1000 }

DispatchQueue.concurrentPerform(iterations: files.count) { i in
  autoreleasepool {
    var out: [String: Any] = ["f": files[i]]
    if let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: files[i]) as CFURL, nil),
       let img = CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 1280, kCGImageSourceCreateThumbnailWithTransform: true] as CFDictionary) {
      let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any]
      out["w"] = p?[kCGImagePropertyPixelWidth] as? Int ?? img.width
      out["h"] = p?[kCGImagePropertyPixelHeight] as? Int ?? img.height
      let body = VNDetectHumanRectanglesRequest()
      body.upperBodyOnly = false
      let face = VNDetectFaceRectanglesRequest()
      let label = VNClassifyImageRequest()
      do {
        try VNImageRequestHandler(cgImage: img, options: [:]).perform([body, face, label])
        let box: (VNDetectedObjectObservation) -> [Double] = { [r($0.boundingBox.height), r($0.boundingBox.width * $0.boundingBox.height), Double(($0.confidence * 100).rounded() / 100)] }
        out["body"] = (body.results ?? []).map(box)
        // how sure Vision is that the picture is about people (adult, people, crowd...): finds the ones the boxes miss
        out["people"] = r(CGFloat((label.results ?? []).filter { ["people", "adult", "child", "crowd", "bride", "groom", "baby"].contains($0.identifier) }.map(\.confidence).max() ?? 0))
        out["face"] = (face.results ?? []).map(box)
      } catch { out["error"] = "\(error)" }
    } else { out["error"] = "unreadable" }
    let d = try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys, .withoutEscapingSlashes])
    lock.lock(); print(String(data: d, encoding: .utf8)!); lock.unlock()
  }
}
