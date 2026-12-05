import AVFoundation
import ImageIO
import UniformTypeIdentifiers
// grab <file> <outdir> <start> <end> <step> <maxdim>
let A = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: A[1]))
let out = A[2]; let t0 = Double(A[3])!, t1 = Double(A[4])!, step = Double(A[5])!, maxd = Double(A[6])!
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
let g = AVAssetImageGenerator(asset: asset)
g.requestedTimeToleranceBefore = .zero; g.requestedTimeToleranceAfter = .zero
g.appliesPreferredTrackTransform = true
g.maximumSize = CGSize(width: maxd, height: maxd)
var t = t0
while t <= t1 + 1e-6 {
  var actual = CMTime.zero
  if let img = try? g.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 2400), actualTime: &actual) {
    let name = String(format: "%@/t%07.2f.jpg", out, t)
    let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: name) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(d, img, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
    CGImageDestinationFinalize(d)
  } else { do { _ = try g.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 2400), actualTime: &actual) } catch { print("fail", t, error) } }
  t += step
}
