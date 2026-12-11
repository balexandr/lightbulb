import AVFoundation
import CryptoKit
import Foundation

struct VoiceError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

// The Kokoro voice. Its files are downloaded once, so the app stays small.
final class BriefingVoice {
  // One 256-float style per sentence length, ahead of the model in the download.
  private static let styleRows = 510
  private static let styleRowBytes = 256 * 4

  private let work = DispatchQueue(label: "lightbulb.voice", qos: .userInitiated)
  private let files = DispatchQueue(label: "lightbulb.voice.files", qos: .utility)
  private let lock = NSLock()
  private var preparing = false
  private var current: VoicePlayback?

  private var root: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("LightbulbVoice", isDirectory: true)
  }

  private func folder(_ sha256: String) -> URL { root.appendingPathComponent(sha256, isDirectory: true) }
  private func modelURL(_ sha256: String) -> URL { folder(sha256).appendingPathComponent("model.onnx") }
  private func styleURL(_ sha256: String) -> URL { folder(sha256).appendingPathComponent("style.bin") }

  func isReady(_ sha256: String) -> Bool {
    FileManager.default.fileExists(atPath: modelURL(sha256).path)
  }

  // Wi-Fi only, and only a file matching sha256 is kept.
  func prepare(url: URL, sha256: String, completion: @escaping (Error?) -> Void) {
    lock.lock()
    let busy = preparing
    if !busy { preparing = true }
    lock.unlock()
    if busy || isReady(sha256) {
      if !busy { setPreparing(false) }
      completion(nil)
      return
    }

    let config = URLSessionConfiguration.ephemeral
    config.allowsExpensiveNetworkAccess = false
    config.allowsConstrainedNetworkAccess = false
    config.timeoutIntervalForRequest = 90
    config.timeoutIntervalForResource = 900
    let session = URLSession(configuration: config)
    session.downloadTask(with: url) { temporary, response, error in
      // The temporary file is deleted when this returns.
      var held: URL?
      var failure: Error? = error
      if let temporary, (response as? HTTPURLResponse)?.statusCode == 200 {
        let target = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
          try FileManager.default.moveItem(at: temporary, to: target)
          held = target
        } catch let moveError {
          failure = moveError
        }
      }
      session.finishTasksAndInvalidate()
      self.files.async {
        do {
          guard let held else { throw failure ?? VoiceError(message: "Voice download failed") }
          defer { try? FileManager.default.removeItem(at: held) }
          try self.install(held, sha256: sha256)
          self.setPreparing(false)
          completion(nil)
        } catch {
          self.setPreparing(false)
          completion(error)
        }
      }
    }.resume()
  }

  private func setPreparing(_ value: Bool) {
    lock.lock()
    preparing = value
    lock.unlock()
  }

  func install(_ download: URL, sha256: String) throws {
    let packed = try Data(contentsOf: download, options: .mappedIfSafe)
    let hash = SHA256.hash(data: packed).map { String(format: "%02x", $0) }.joined()
    guard hash == sha256 else { throw VoiceError(message: "Voice file does not match") }
    let unpacked = try (packed as NSData).decompressed(using: .lzma) as Data
    let styleBytes = Self.styleRows * Self.styleRowBytes
    guard unpacked.count > styleBytes else { throw VoiceError(message: "Voice file is too short") }

    // Clears out any older voice too.
    try? FileManager.default.removeItem(at: root)
    try FileManager.default.createDirectory(at: folder(sha256), withIntermediateDirectories: true)
    var backedUp = root
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? backedUp.setResourceValues(values)
    try unpacked.prefix(styleBytes).write(to: styleURL(sha256), options: .atomic)
    // Last, because its presence is what says the voice is ready.
    try unpacked.dropFirst(styleBytes).write(to: modelURL(sha256), options: .atomic)
  }

  // Completes with true once everything was heard, false if it was stopped.
  func play(_ sentences: [[Int]], sha256: String, completion: @escaping (Result<Bool, Error>) -> Void) {
    stop()
    let playback = VoicePlayback(completion: completion)
    lock.lock()
    current = playback
    lock.unlock()

    work.async {
      do {
        if playback.hasEnded { return }
        let styles = try Data(contentsOf: self.styleURL(sha256))
        let model = try LBVoiceModel(path: self.modelURL(sha256).path)
        for (index, tokens) in sentences.enumerated() {
          if playback.hasEnded { return }
          try autoreleasepool {
            let row = min(tokens.count, Self.styleRows - 1) * Self.styleRowBytes
            let samples = try model.samples(
              forTokens: tokens.map { NSNumber(value: $0) },
              style: styles.subdata(in: row..<(row + Self.styleRowBytes)))
            try playback.add(samples, isLast: index == sentences.count - 1)
          }
        }
      } catch {
        playback.end(.failure(error))
      }
    }
  }

  func stop() {
    lock.lock()
    let playback = current
    current = nil
    lock.unlock()
    playback?.end(.success(false))
  }
}

// One briefing being heard.
final class VoicePlayback {
  private static let sampleRate = 24000.0
  private static let pauseFrames = 4800

  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let format = AVAudioFormat(standardFormatWithSampleRate: VoicePlayback.sampleRate, channels: 1)!
  // Everything touching the audio engine happens here.
  private let audio = DispatchQueue(label: "lightbulb.voice.audio", qos: .userInitiated)
  private let lock = NSLock()
  private var ended = false
  private let completion: (Result<Bool, Error>) -> Void
  private var observers: [NSObjectProtocol] = []

  init(completion: @escaping (Result<Bool, Error>) -> Void) {
    self.completion = completion
    engine.attach(player)
    engine.connect(player, to: engine.mainMixerNode, format: format)
    let center = NotificationCenter.default
    // Headphones plugged in or out.
    observers.append(center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
      self?.audio.async { self?.resume() }
    })
    #if os(iOS)
    // A phone call.
    observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] note in
      let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
      if type == AVAudioSession.InterruptionType.began.rawValue {
        self?.end(.success(false))
      }
    })
    #endif
  }

  var hasEnded: Bool {
    lock.lock()
    defer { lock.unlock() }
    return ended
  }

  private func resume() {
    guard !hasEnded, !engine.isRunning else { return }
    do {
      try engine.start()
      player.play()
    } catch {
      end(.success(false))
    }
  }

  func add(_ samples: Data, isLast: Bool) throws {
    let count = samples.count / MemoryLayout<Float>.size
    let total = count + Self.pauseFrames
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(total)),
          let channel = buffer.floatChannelData?[0] else {
      throw VoiceError(message: "No audio buffer")
    }
    buffer.frameLength = AVAudioFrameCount(total)
    channel.update(repeating: 0, count: total)
    samples.withUnsafeBytes { raw in
      guard let source = raw.bindMemory(to: Float.self).baseAddress else { return }
      channel.update(from: source, count: count)
    }
    try audio.sync {
      if hasEnded { return }
      if !engine.isRunning {
        try engine.start()
      }
      player.scheduleBuffer(buffer, at: nil, options: [], completionCallbackType: .dataPlayedBack) { [weak self] _ in
        if isLast { self?.end(.success(true)) }
      }
      if !player.isPlaying {
        player.play()
      }
    }
  }

  func end(_ result: Result<Bool, Error>) {
    lock.lock()
    let alreadyEnded = ended
    ended = true
    lock.unlock()
    if alreadyEnded { return }
    audio.async {
      self.observers.forEach { NotificationCenter.default.removeObserver($0) }
      self.observers = []
      self.player.stop()
      self.engine.stop()
      self.completion(result)
    }
  }
}
