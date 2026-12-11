import AVFoundation
import ExpoModulesCore

public class LightbulbAudioModule: Module {
  private let voice = BriefingVoice()

  public func definition() -> ModuleDefinition {
    Name("LightbulbAudio")

    // Without this, iOS mutes speech while the phone is on silent.
    AsyncFunction("begin") { () throws -> Void in
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playback, mode: .spokenAudio, options: [])
      try session.setActive(true)
    }

    // Lets a podcast or music that was interrupted start again.
    AsyncFunction("end") { () throws -> Void in
      try AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }

    Function("isVoiceReady") { (sha256: String) -> Bool in
      return self.voice.isReady(sha256)
    }

    AsyncFunction("prepareVoice") { (url: URL, sha256: String, promise: Promise) in
      self.voice.prepare(url: url, sha256: sha256) { error in
        if let error {
          promise.reject("ERR_VOICE_DOWNLOAD", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("playVoice") { (sentences: [[Int]], sha256: String, promise: Promise) in
      self.voice.play(sentences, sha256: sha256) { result in
        switch result {
        case .success(let finished):
          promise.resolve(finished)
        case .failure(let error):
          promise.reject("ERR_VOICE_PLAY", error.localizedDescription)
        }
      }
    }

    AsyncFunction("stopVoice") { () -> Void in
      self.voice.stop()
    }

    OnDestroy {
      self.voice.stop()
    }
  }
}
