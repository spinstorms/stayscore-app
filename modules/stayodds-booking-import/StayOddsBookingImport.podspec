Pod::Spec.new do |s|
  s.name           = 'StayOddsBookingImport'
  s.version        = '1.0.0'
  s.summary        = 'Reads booking text from screenshots, PDFs, printed confirmations (camera) and the calendar on the phone for StayOdds'
  s.description    = 'On-device booking import for StayOdds: Vision text recognition, PDFKit text and EventKit events'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'PDFKit', 'EventKit', 'PhotosUI', 'UIKit', 'VisionKit', 'AVFoundation', 'Photos', 'CoreLocation'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
end
