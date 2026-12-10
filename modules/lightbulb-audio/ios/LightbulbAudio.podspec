Pod::Spec.new do |s|
  s.name           = 'LightbulbAudio'
  s.version        = '1.0.0'
  s.summary        = 'Lets the spoken briefing play with the ring switch off'
  s.description    = s.summary
  s.author         = 'Lightbulb'
  s.homepage       = 'https://getlightbulb.app'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
end
