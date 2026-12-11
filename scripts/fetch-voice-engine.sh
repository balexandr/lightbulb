#!/bin/bash
# Gets ONNX Runtime, which runs the briefing voice on iPhone. It comes from
# Microsoft's NuGet package, not CocoaPods: that download's certificate has
# been broken since 2026-12-08 (microsoft/onnxruntime#34408).
set -euo pipefail

if [ "${EAS_BUILD_PLATFORM:-ios}" != "ios" ]; then
  exit 0
fi

VERSION=1.30.0
SHA256=30df119bd9164eaa187666d93147448fdd4a9a1a3caf83f1505daf7af2d1c5d2
DEST="$(cd "$(dirname "$0")/.." && pwd)/modules/lightbulb-audio/ios"

if [ -d "$DEST/onnxruntime.xcframework" ]; then
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

curl -fsSL --retry 3 -o "$TMP/ort.nupkg" \
  "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$VERSION/microsoft.ml.onnxruntime.$VERSION.nupkg"
echo "$SHA256  $TMP/ort.nupkg" | shasum -a 256 -c -
unzip -q "$TMP/ort.nupkg" 'runtimes/ios/native/*' -d "$TMP"
unzip -q "$TMP/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$TMP"
rm -rf "$TMP/onnxruntime.xcframework/ios-arm64_x86_64-maccatalyst/__MACOSX"
mv "$TMP/onnxruntime.xcframework" "$DEST/"
