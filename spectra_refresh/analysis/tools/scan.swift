import AVFoundation
// scan <file> <x0> <y0> <x1> <y1> <nx> <ny> <refx> <refy>  -> CSV on stdout: t, ref rgb, then rgb per patch
let A = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: A[1]))
let x0 = Double(A[2])!, y0 = Double(A[3])!, x1 = Double(A[4])!, y1 = Double(A[5])!
let nx = Int(A[6])!, ny = Int(A[7])!, rx = Int(A[8])!, ry = Int(A[9])!
let half = 5
let sem = DispatchSemaphore(value: 0)
Task {
  let track = try! await asset.loadTracks(withMediaType: .video)[0]
  let reader = try! AVAssetReader(asset: asset)
  let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
  reader.add(out); reader.startReading()
  var pts: [(Int, Int)] = [(rx, ry)]
  for j in 0..<ny { for i in 0..<nx {
    pts.append((Int(x0 + (Double(i) + 0.5) * (x1 - x0) / Double(nx)), Int(y0 + (Double(j) + 0.5) * (y1 - y0) / Double(ny))))
  } }
  var lines = [String]()
  while let sb = out.copyNextSampleBuffer() {
    let t = CMSampleBufferGetPresentationTimeStamp(sb).seconds
    let pb = CMSampleBufferGetImageBuffer(sb)!
    CVPixelBufferLockBaseAddress(pb, .readOnly)
    let base = CVPixelBufferGetBaseAddress(pb)!.assumingMemoryBound(to: UInt8.self)
    let bpr = CVPixelBufferGetBytesPerRow(pb)
    var s = String(format: "%.4f", t)
    for (cx, cy) in pts {
      var r = 0, g = 0, b = 0, n = 0
      for y in (cy - half)...(cy + half) { for x in (cx - half)...(cx + half) {
        let p = base + y * bpr + x * 4
        b += Int(p[0]); g += Int(p[1]); r += Int(p[2]); n += 1
      } }
      s += String(format: ",%.1f,%.1f,%.1f", Double(r) / Double(n), Double(g) / Double(n), Double(b) / Double(n))
    }
    lines.append(s)
    CVPixelBufferUnlockBaseAddress(pb, .readOnly)
  }
  print(lines.joined(separator: "\n"))
  sem.signal()
}
sem.wait()
