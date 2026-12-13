Pod::Spec.new do |s|
  s.name = 'SokgiAsr'
  s.version = '1.0.0'
  s.summary = 'On-device Sokgi transcription'
  s.homepage = 'https://sokgi.app'
  s.license = 'MIT'
  s.author = 'Sokgi'
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift', 'generated/*.{swift,h}'
  s.vendored_frameworks = 'generated/SokgiRust.xcframework'
  s.frameworks = 'Metal', 'MetalKit', 'Accelerate'
  s.libraries = 'c++', 'iconv'
end
