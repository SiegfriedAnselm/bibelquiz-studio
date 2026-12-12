import Foundation
import Vision
import ImageIO

let args = CommandLine.arguments
guard args.count > 1 else {
  print("[]")
  exit(0)
}

let url = URL(fileURLWithPath: args[1])
guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
      let cgImage = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
  print("[]")
  exit(0)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["de-DE", "en-US"]
request.usesLanguageCorrection = true

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
do {
  try handler.perform([request])
} catch {
  print("[]")
  exit(0)
}

var items: [[String: Any]] = []
for obs in request.results ?? [] {
  guard let cand = obs.topCandidates(1).first else { continue }
  let full = cand.string
  var emitted = false
  var idx = full.startIndex
  while idx < full.endIndex {
    while idx < full.endIndex && full[idx].isWhitespace {
      idx = full.index(after: idx)
    }
    if idx >= full.endIndex { break }
    var end = idx
    while end < full.endIndex && !full[end].isWhitespace {
      end = full.index(after: end)
    }
    let word = String(full[idx..<end])
    if let rectObs = try? cand.boundingBox(for: idx..<end) {
      let b = rectObs.boundingBox
      items.append([
        "text": word,
        "x": Double(b.origin.x),
        "y": Double(1.0 - b.origin.y - b.size.height),
        "w": Double(b.size.width),
        "h": Double(b.size.height),
      ])
      emitted = true
    }
    idx = end
  }
  if !emitted {
    let b = obs.boundingBox
    items.append([
      "text": full,
      "x": Double(b.origin.x),
      "y": Double(1.0 - b.origin.y - b.size.height),
      "w": Double(b.size.width),
      "h": Double(b.size.height),
    ])
  }
}

if let data = try? JSONSerialization.data(withJSONObject: items, options: []),
   let json = String(data: data, encoding: .utf8) {
  print(json)
} else {
  print("[]")
}
