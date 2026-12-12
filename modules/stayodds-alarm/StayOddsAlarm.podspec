Pod::Spec.new do |s|
  s.name           = 'StayOddsAlarm'
  s.version        = '1.0.0'
  s.summary        = 'Wake-up alarms for StayOdds (bedside clock)'
  s.description    = 'AlarmKit (iOS 26+) one-off wake-up alarms. Older iPhones report not available.'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'SwiftUI', 'Foundation'
  # AlarmKit is iOS 26+, ActivityKit 16.1+: weak-linked so the app still launches on older iPhones
  s.weak_frameworks = 'AlarmKit', 'ActivityKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
