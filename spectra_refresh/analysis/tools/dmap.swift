import AVFoundation
// dmap <file> <x0> <y0> <x1> <y1> <ds> <out.pgm>  : per-pixel time (frame idx) of the big bright->dark fall
let A = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: A[1]))
let x0 = Int(A[2])!, y0 = Int(A[3])!, x1 = Int(A[4])!, y1 = Int(A[5])!, ds = Int(A[6])!
let w = (x1 - x0) / ds, h = (y1 - y0) / ds
let sem = DispatchSemaphore(value: 0)
Task {
  let track = try! await asset.loadTracks(withMediaType: .video)[0]
  let reader = try! AVAssetReader(asset: asset)
  let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
  reader.add(out); reader.startReading()
  var cube = [[UInt8]]()
  while let sb = out.copyNextSampleBuffer() {
    let pb = CMSampleBufferGetImageBuffer(sb)!
    CVPixelBufferLockBaseAddress(pb, .readOnly)
    let base = CVPixelBufferGetBaseAddress(pb)!.assumingMemoryBound(to: UInt8.self)
    let bpr = CVPixelBufferGetBytesPerRow(pb)
    var f = [UInt8](repeating: 0, count: w * h)
    for j in 0..<h { for i in 0..<w {
      var s = 0
      for dy in 0..<ds { for dx in 0..<ds {
        let p = base + (y0 + j * ds + dy) * bpr + (x0 + i * ds + dx) * 4
        s += Int(p[1]) * 2 + Int(p[2]) + Int(p[0])   // 2G+R+B
      } }
      f[j * w + i] = UInt8(min(255, s / (4 * ds * ds)))
    } }
    cube.append(f)
    CVPixelBufferUnlockBaseAddress(pb, .readOnly)
  }
  let n = cube.count, a = 48, gap = 24
  var res = [UInt16](repeating: 0, count: w * h)
  var drop = [UInt8](repeating: 0, count: w * h)
  var pre = [Int](repeating: 0, count: n + 1)
  for k in 0..<(w * h) {
    for t in 0..<n { pre[t + 1] = pre[t] + Int(cube[t][k]) }
    var best = -1, bt = 0
    var t = a
    while t + gap + a < n {
      let d = (pre[t] - pre[t - a]) - (pre[t + gap + a] - pre[t + gap])
      if d > best { best = d; bt = t + gap / 2 }
      t += 1
    }
    res[k] = UInt16(bt); drop[k] = UInt8(min(255, best / a))
  }
  var hdr = "P5\n\(w) \(h)\n65535\n".data(using: .ascii)!
  for v in res { hdr.append(UInt8(v >> 8)); hdr.append(UInt8(v & 255)) }
  try! hdr.write(to: URL(fileURLWithPath: A[7]))
  var h2 = "P5\n\(w) \(h)\n255\n".data(using: .ascii)!
  h2.append(contentsOf: drop)
  try! h2.write(to: URL(fileURLWithPath: A[7] + ".drop.pgm"))
  let s = res.sorted()
  print("frames", n, "size", w, h, "delay frame pct 1/50/99:", s[s.count / 100], s[s.count / 2], s[s.count * 99 / 100])
  sem.signal()
}
sem.wait()
