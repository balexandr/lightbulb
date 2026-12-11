Pod::Spec.new do |s|
  s.name           = 'LightbulbAudio'
  s.version        = '1.1.0'
  s.summary        = 'Plays the spoken briefing: on silent, and in the Kokoro voice'
  s.description    = s.summary
  s.author         = 'Lightbulb'
  s.homepage       = 'https://getlightbulb.app'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '*.{swift,h,mm}'
  # Fetched by scripts/fetch-voice-engine.sh before each EAS build.
  s.vendored_frameworks = 'onnxruntime.xcframework'
  s.weak_frameworks = 'CoreML'
  s.frameworks     = 'AVFoundation', 'CryptoKit', 'Network', 'Security', 'SystemConfiguration'
  s.libraries      = 'c++'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
  }
end
