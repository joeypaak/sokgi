#!/usr/bin/env bash
# Builds transcribe.cpp (the C/C++ speech engine) once, into native/<os>-<arch>/.
# Go links against the result through cgo (see internal/asr/engine.go).
# You only need to run this again when TRANSCRIBE_VERSION changes.
set -euo pipefail

TRANSCRIBE_VERSION="v0.6.0"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OS="$(go env GOOS)"
ARCH="$(go env GOARCH)"
SRC="$ROOT/third_party/transcribe.cpp-$TRANSCRIBE_VERSION"
BUILD="$ROOT/third_party/build-$OS-$ARCH"
PREFIX="$ROOT/native/$OS-$ARCH"

if [ ! -f "$SRC/CMakeLists.txt" ]; then
  echo "Downloading transcribe.cpp $TRANSCRIBE_VERSION..."
  mkdir -p "$SRC"
  curl -fsSL "https://github.com/handy-computer/transcribe.cpp/archive/refs/tags/$TRANSCRIBE_VERSION.tar.gz" \
    | tar -xz --strip-components=1 -C "$SRC"
fi

ARGS=(
  -DCMAKE_BUILD_TYPE=Release
  -DCMAKE_INSTALL_PREFIX="$PREFIX"
  -DTRANSCRIBE_INSTALL=ON
  -DTRANSCRIBE_BUILD_TESTS=OFF
  -DTRANSCRIBE_BUILD_EXAMPLES=OFF
  -DTRANSCRIBE_BUILD_TOOLS=OFF
  -DTRANSCRIBE_BUILD_SHARED=OFF
  -DGGML_NATIVE=OFF
  -DGGML_OPENMP=OFF
  -DTRANSCRIBE_USE_SYSTEM_BLAS=OFF
)
case "$OS" in
  darwin)
    ARGS+=(-DTRANSCRIBE_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0) ;;
  linux|windows)
    ARGS+=(-DTRANSCRIBE_VULKAN=ON) ;;
esac

if command -v ninja >/dev/null; then ARGS+=(-G Ninja); fi
cmake -S "$SRC" -B "$BUILD" "${ARGS[@]}"
cmake --build "$BUILD" --config Release -j
cmake --install "$BUILD" --config Release
echo "Installed to $PREFIX"
