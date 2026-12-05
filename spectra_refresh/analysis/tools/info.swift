import AVFoundation
let sem = DispatchSemaphore(value: 0)
Task {
  for p in CommandLine.arguments.dropFirst() {
    let a = AVURLAsset(url: URL(fileURLWithPath: p))
    let d = try await a.load(.duration)
    print(p, "duration", d.seconds)
    for t in try await a.loadTracks(withMediaType: .video) {
      let sz = try await t.load(.naturalSize)
      let fr = try await t.load(.nominalFrameRate)
      let tf = try await t.load(.preferredTransform)
      let br = try await t.load(.estimatedDataRate)
      let fds = try await t.load(.formatDescriptions)
      print(" size", sz, "fps", fr, "transform", tf, "bitrate", br)
      for f in fds { print(" codec", CMFormatDescriptionGetMediaSubType(f).description, f.extensions[.fullRangeVideo] as Any) }
    }
    for m in try await a.load(.metadata) {
      let k = m.identifier?.rawValue ?? "?"
      let v = try? await m.load(.value)
      print(" meta", k, v ?? "nil")
    }
  }
  sem.signal()
}
sem.wait()
