// 포털 미리보기 영상을 용량 한도 안으로 다시 인코딩한다(macOS 전용, 설치 필요 없음).
//
//   swift tools/compress-video.swift marketing/preview-landscape.mp4 [목표 Mbps=14]
//
// 브라우저 녹화기(MediaRecorder)는 지정한 비트레이트를 무시하고 19.6초 1080p를
// 89MB로 남겼다(포털 한도 50MB). ffmpeg를 설치하지 않으려고 AVFoundation으로
// 해상도는 그대로 두고 비트레이트만 낮춘다. 소리 트랙은 버린다(포털: 소리 없음).
// 결과는 같은 이름에 덮어쓰고, 원본은 .orig.mp4로 남긴다.
import AVFoundation

let args = CommandLine.arguments
guard args.count >= 2 else {
  print("usage: swift tools/compress-video.swift <input.mp4> [Mbps]")
  exit(2)
}
let input = URL(fileURLWithPath: args[1])
let mbps = args.count >= 3 ? (Double(args[2]) ?? 14) : 14
let original = input.deletingPathExtension().appendingPathExtension("orig.mp4")
let tmp = input.deletingPathExtension().appendingPathExtension("tmp.mp4")
try? FileManager.default.removeItem(at: tmp)

let asset = AVURLAsset(url: input)
guard let track = asset.tracks(withMediaType: .video).first else {
  print("영상 트랙이 없다")
  exit(1)
}
let size = track.naturalSize
let reader = try AVAssetReader(asset: asset)
let readOut = AVAssetReaderTrackOutput(track: track, outputSettings: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
])
reader.add(readOut)

let writer = try AVAssetWriter(outputURL: tmp, fileType: .mp4)
let writeIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: size.width,
  AVVideoHeightKey: size.height,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: Int(mbps * 1_000_000),
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
  ],
])
writeIn.expectsMediaDataInRealTime = false
writer.add(writeIn)

reader.startReading()
writer.startWriting()
writer.startSession(atSourceTime: .zero)
let done = DispatchSemaphore(value: 0)
writeIn.requestMediaDataWhenReady(on: DispatchQueue(label: "encode")) {
  while writeIn.isReadyForMoreMediaData {
    if let sample = readOut.copyNextSampleBuffer() {
      writeIn.append(sample)
    } else {
      writeIn.markAsFinished()
      writer.finishWriting { done.signal() }
      return
    }
  }
}
done.wait()
guard writer.status == .completed else {
  print("인코딩 실패: \(writer.error?.localizedDescription ?? "?")")
  exit(1)
}

let fm = FileManager.default
try? fm.removeItem(at: original)
try fm.moveItem(at: input, to: original)
try fm.moveItem(at: tmp, to: input)
let bytes = (try fm.attributesOfItem(atPath: input.path)[.size] as? NSNumber)?.intValue ?? 0
let secs = CMTimeGetSeconds(AVURLAsset(url: input).duration)
print(String(format: "%@: %.1fs · %.1fMB · %dx%d (원본 → %@)",
             input.lastPathComponent, secs, Double(bytes) / 1e6, Int(size.width), Int(size.height),
             original.lastPathComponent))
if bytes > 50_000_000 { print("경고: 50MB를 넘는다 — 목표 Mbps를 낮춰 다시 돌려라"); exit(1) }
if secs > 20 { print("경고: 20초를 넘는다 — 포털이 20초에서 자른다") }
