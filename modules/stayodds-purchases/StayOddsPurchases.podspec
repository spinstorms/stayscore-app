Pod::Spec.new do |s|
  s.name           = 'StayOddsPurchases'
  s.version        = '1.0.0'
  s.summary        = 'App Store subscriptions for StayOdds (StoreKit 2), off until switched on'
  s.description    = 'Lists, buys and restores the flight tracking subscription through the App Store'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit', 'UIKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
