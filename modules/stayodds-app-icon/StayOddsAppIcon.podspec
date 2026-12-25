Pod::Spec.new do |s|
  s.name           = 'StayOddsAppIcon'
  s.version        = '1.0.0'
  s.summary        = 'Lets people choose the StayOdds icon on their Home Screen'
  s.description    = 'Reads and changes the app icon (setAlternateIconName)'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'UIKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
