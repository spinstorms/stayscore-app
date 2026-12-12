Pod::Spec.new do |s|
  s.name           = 'StayOddsDirections'
  s.version        = '1.0.0'
  s.summary        = 'In-app directions for StayOdds from Apple Maps'
  s.description    = 'Driving and walking routes (line, distance, time, steps) and public transport times from MapKit MKDirections, shown inside the app'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit', 'CoreLocation'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
