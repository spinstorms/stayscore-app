Pod::Spec.new do |s|
  s.name           = 'StayOddsWidgetBridge'
  s.version        = '1.0.0'
  s.summary        = 'StayOdds shared App Group, WatchConnectivity, and WidgetKit sync bridge'
  s.description    = 'Syncs StayOdds trips, shortlist, and latest filmed stay to iOS WidgetKit and watchOS'
  s.author         = 'StayOdds'
  s.homepage       = 'https://stayodds.com'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WidgetKit', 'WatchConnectivity', 'CoreLocation', 'UserNotifications', 'StoreKit', 'Security', 'BackgroundTasks'
  s.weak_frameworks = 'ActivityKit', 'CoreSpotlight', 'AppIntents', 'UniformTypeIdentifiers', 'FoundationModels', 'ImagePlayground'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
  # the silent sound of a hotel card that comes up by itself (N339)
  s.resources = 'ios/*.caf'
end
