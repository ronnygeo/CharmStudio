# Vendored

- `SherpaOnnxC.xcframework`: sherpa-onnx v1.13.8, `sherpa-onnx-v1.13.8-ios-shared-onnxruntime-static.xcframework.zip` from
  https://github.com/k2-fsa/sherpa-onnx/releases/tag/xcframework (sha256 of the zip
  e259a7d3b38ad7dec49bb078252a30bb42ede8355e2bb130cf8c1c78ed131f75). A dynamic framework with onnxruntime
  linked in statically; embedded in the app. (The `ios-static` zip has no onnxruntime and does not link.) Apache-2.0.
  v1.13.8, not v2.0.x: v2 removed the espeak-ng phonemizer that Kokoro en v0_19 needs.
- `SherpaOnnxSwift/SherpaOnnx.swift`: the Swift wrapper from the same tag (swift-api-examples), unmodified; it imports SherpaOnnxC only under `SWIFT_PACKAGE`, which project.yml defines.
- `licenses/`: sherpa-onnx Apache-2.0. The static library also carries onnxruntime (MIT) and espeak-ng
  (GPL-3.0-or-later, phonemizer). Check the espeak-ng licence against your distribution plans before any
  App Store release.
