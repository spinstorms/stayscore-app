Pod::Spec.new do |s|
  s.name           = 'StayOddsTranslate'
  s.version        = '1.0.0'
  s.summary        = 'On-device translation for StayOdds (taxi card, local phrases)'
  s.description    = 'Apple Translation framework (iOS 18+), all on the phone, free. Older iPhones report not available.'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'SwiftUI', 'UIKit'
  # Translation is iOS 18+, so it is weak-linked: the app still launches on older iPhones
  s.weak_frameworks = 'Translation'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
