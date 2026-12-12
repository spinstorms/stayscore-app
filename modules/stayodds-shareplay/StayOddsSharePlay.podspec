Pod::Spec.new do |s|
  s.name           = 'StayOddsSharePlay'
  s.version        = '1.0.0'
  s.summary        = 'Plan together: SharePlay for StayOdds trips'
  s.description    = 'Shares a StayOdds trip live on a FaceTime call or in Messages with GroupActivities (iOS 15+): the shortlist, which hotel is open and everyone\'s votes'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'GroupActivities'
  s.frameworks = 'UIKit', 'Combine'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
