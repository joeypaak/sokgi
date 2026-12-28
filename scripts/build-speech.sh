#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
os=$(go env GOOS)
out="$PWD/native/$os-$(go env GOARCH)/bin"
mkdir -p "$out"
target=(--target aarch64-apple-darwin)
ext=""
if [[ "$os" == windows ]]; then
  target=(--target x86_64-pc-windows-gnu -C linker=x86_64-w64-mingw32-gcc)
  ext=.exe
elif [[ "$os" == darwin ]]; then
  xcrun swiftc -parse-as-library -O -target arm64-apple-macos26.0 scripts/speech/apple.swift -o "$out/apple-speech"
else
  exit 0
fi

rev=39021c5372df3d311c9968583c60331e03ab097b
dir="third_party/tiny-$rev"
mkdir -p "$dir"
cp scripts/speech/{tiny.rs,build.sh} "$dir/"
cd "$dir"
if [[ ! -f .downloaded ]]; then
  curl -fsSL "https://codeload.github.com/dkaraush/tinyasr/tar.gz/$rev" |
    tar -xz --strip-components=1 "tinyasr-$rev/src" "tinyasr-$rev/LICENSE" "tinyasr-$rev/Cargo.toml"
  curl -fsSL https://huggingface.co/TelegramMessenger/TinyASR/resolve/7a22af6ecb5b28aab96afb92be6b528b079a4d7d/models/silero_vad.onnx.gz -o vad.gz
  touch .downloaded
fi
echo "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13  vad.gz" | shasum -a 256 -c -
gzip -dc vad.gz > silero_vad.onnx
# Include the helper's corresponding source, license, assets and build commands.
tar -czf "$out/tinyasr-source.tar.gz" src LICENSE Cargo.toml tiny.rs build.sh silero_vad.onnx
bash build.sh "$out/tinyasr$ext" "${target[@]}"