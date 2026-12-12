Pod::Spec.new do |s|
  s.name           = 'StayOddsWallet'
  s.version        = '1.0.0'
  s.summary        = 'Adds StayOdds stay passes to Apple Wallet'
  s.description    = 'Shows the Add to Apple Wallet sheet for a signed .pkpass made by the wallet-pass service; no signing key in the app'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PassKit', 'UIKit'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
