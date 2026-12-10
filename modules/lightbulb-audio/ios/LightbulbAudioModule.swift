import AVFoundation
import ExpoModulesCore

public class LightbulbAudioModule: Module {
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
  }
}
