Pod::Spec.new do |s|
  s.name           = 'PlacesUIBridge'
  s.version        = '1.0.0'
  s.summary        = 'Google place search (Places UI Kit) for JavaScript.'
  s.description    = 'Local Expo module: the search and the place card come from the app target, which links Google Places Swift SDK as a Swift package.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
