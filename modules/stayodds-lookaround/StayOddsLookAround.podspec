Pod::Spec.new do |s|
  s.name           = 'StayOddsLookAround'
  s.version        = '1.0.0'
  s.summary        = 'Apple Maps Look Around for StayOdds hotel pages'
  s.description    = 'Checks for Look Around imagery at a hotel, makes a street-level preview picture and opens Look Around full screen'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit', 'UIKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
