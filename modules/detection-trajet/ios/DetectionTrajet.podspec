Pod::Spec.new do |s|
  s.name           = 'DetectionTrajet'
  s.version        = '0.1.0'
  s.summary        = 'Autobadge : detection des arrivees et des departs'
  s.description    = 'Visites, zones et mouvements, journal garde sur le telephone.'
  s.author         = 'Autobadge'
  s.homepage       = 'https://autobadge.fr'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreLocation', 'CoreMotion', 'UserNotifications', 'UIKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
