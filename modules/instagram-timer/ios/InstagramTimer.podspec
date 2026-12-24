Pod::Spec.new do |s|
  s.name           = 'InstagramTimer'
  s.version        = '1.0.0'
  s.summary        = 'Minimal automatic Instagram time tracker and notification swarm for distraction'
  s.license        = 'MIT'
  s.author         = 'distraction'
  s.homepage       = 'https://github.com/distraction-app'
  s.platforms      = { :ios => '16.0' }
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'UserNotifications'
  s.weak_frameworks = 'AppIntents'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
