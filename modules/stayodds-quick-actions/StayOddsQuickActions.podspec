Pod::Spec.new do |s|
  s.name           = 'StayOddsQuickActions'
  s.version        = '1.0.0'
  s.summary        = 'Home Screen quick actions for StayOdds'
  s.description    = 'Hands the Home Screen quick action (press and hold the app icon) to the app, on launch and while running'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'UIKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
