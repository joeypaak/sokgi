#!/usr/bin/env bash
# Build only the speech helpers. The main native build calls this too.
set -euo pipefail
cd "$(dirname "$0")/.."
os=$(go env GOOS)
arch=$(go env GOARCH)
out="$PWD/native/$os-$arch/bin"
mkdir -p "$out"

case "$os-$arch" in
  darwin-arm64)
    xcrun swiftc -parse-as-library -O -target arm64-apple-macos26.0 \
      scripts/speech/apple.swift -o "$out/apple-speech"
    target=(--target aarch64-apple-darwin)
    binary=tinyasr ;;
  windows-amd64)
    target=(--target x86_64-pc-windows-gnu -C linker=x86_64-w64-mingw32-gcc)
    binary=tinyasr.exe ;;
  linux-*) exit 0 ;;
  *) echo "Unsupported speech helper target: $os-$arch" >&2; exit 1 ;;
esac

rev=39021c5372df3d311c9968583c60331e03ab097b
models=7a22af6ecb5b28aab96afb92be6b528b079a4d7d
vad_sha=4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13
dir="third_party/tinyasr-$rev"
mkdir -p "$dir"
cp scripts/speech/{tiny.rs,build.sh} "$dir/"
cd "$dir"

# Fetch only the source at this commit. The full archive includes every
# language pack, even though the user chooses which ones to download later.
if [[ ! -f .source-ready ]]; then
  git init -q
  git config remote.origin.url https://github.com/dkaraush/tinyasr.git
  git config remote.origin.promisor true
  git config remote.origin.partialclonefilter blob:none
  git fetch -q --no-tags --depth=1 --filter=blob:none origin "$rev"
  git checkout -q "$rev" -- src LICENSE Cargo.toml
  touch .source-ready
fi

# TinyASR needs its own speech detector in ONNX format.
vad="silero-$vad_sha.gz"
if [[ ! -f "$vad" ]]; then
  curl -fsSL "https://huggingface.co/TelegramMessenger/TinyASR/resolve/$models/models/silero_vad.onnx.gz" -o "$vad.part"
  echo "$vad_sha  $vad.part" | shasum -a 256 -c -
  mv "$vad.part" "$vad"
fi
echo "$vad_sha  $vad" | shasum -a 256 -c -
gzip -dc "$vad" > silero_vad.onnx

# Ship the corresponding source and rebuild instructions with the program.
COPYFILE_DISABLE=1 tar -czf "$out/tinyasr-source.tar.gz" src LICENSE Cargo.toml tiny.rs build.sh silero_vad.onnx
bash build.sh "$out/$binary" "${target[@]}"
