#!/usr/bin/env bash
# Builds transcribe.cpp (the C/C++ speech engine) once, into native/<os>-<arch>/.
# Go links against the result through cgo (see internal/asr/engine.go).
# You only need to run this again when TRANSCRIBE_VERSION changes.
#
# For Windows, run it on a Mac: GOOS=windows GOARCH=amd64 ./scripts/build-native.sh
# That needs: brew install mingw-w64 shaderc vulkan-headers spirv-headers
# In WSL, scripts/wsl.sh setup does it.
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
  -DGGML_NATIVE=OFF
  -DGGML_OPENMP=OFF
  -DTRANSCRIBE_USE_SYSTEM_BLAS=OFF
)
case "$OS" in
  darwin)
    ARGS+=(-DTRANSCRIBE_BUILD_SHARED=OFF -DTRANSCRIBE_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON
      -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0) ;;
  linux)
    ARGS+=(-DTRANSCRIBE_BUILD_SHARED=OFF -DTRANSCRIBE_VULKAN=ON) ;;
  windows)
    [ "$ARCH" = amd64 ] || { echo "Only amd64 is supported on Windows" >&2; exit 1; }
    # Vulkan comes with the graphics driver of each PC. To link to it, the
    # compiler only needs a list of its functions, which the headers have.
    mkdir -p "$BUILD"
    if [ "$(uname)" = Darwin ]; then
      TOOLS="$(brew --prefix)"
      HEADERS="$TOOLS/include"
    else
      # /usr/include has Linux's own headers too, which a Windows build must not see.
      TOOLS=/usr
      HEADERS="$BUILD/headers"
      mkdir -p "$HEADERS"
      cp -R /usr/include/{vulkan,vk_video,spirv} "$HEADERS/"
      ARGS+=(-DGGML_VULKAN_SPIRV_INCLUDE_DIR="$HEADERS")
    fi
    { echo "LIBRARY vulkan-1.dll"; echo EXPORTS
      grep -hoE "VKAPI_CALL vk[A-Za-z0-9]+" "$HEADERS"/vulkan/vulkan_{core,win32}.h | awk '{print $2}' | sort -u
    } > "$BUILD/vulkan-1.def"
    x86_64-w64-mingw32-dlltool -d "$BUILD/vulkan-1.def" -l "$BUILD/libvulkan-1.dll.a"
    # DLLs, so the engine can pick the ones that fit the PC (see internal/asr/cgo.go).
    ARGS+=(-DCMAKE_TOOLCHAIN_FILE="$ROOT/scripts/windows-toolchain.cmake" -DCMAKE_PREFIX_PATH="$TOOLS"
      -DTRANSCRIBE_BUILD_SHARED=ON -DTRANSCRIBE_GGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON
      -DTRANSCRIBE_VULKAN=ON -DVulkan_INCLUDE_DIR="$HEADERS" -DVulkan_LIBRARY="$BUILD/libvulkan-1.dll.a"
      -DVulkan_GLSLC_EXECUTABLE="$TOOLS/bin/glslc") ;;
esac

if command -v ninja >/dev/null; then ARGS+=(-G Ninja); fi
cmake -S "$SRC" -B "$BUILD" "${ARGS[@]}"
cmake --build "$BUILD" --config Release -j
cmake --install "$BUILD" --config Release
if [ "$OS" = windows ]; then
  # The DLLs share the C++ runtime of the compiler, so it has to come along.
  for dll in libstdc++-6 libgcc_s_seh-1 libwinpthread-1; do
    file="$(x86_64-w64-mingw32-gcc -print-file-name="$dll.dll")"
    # Homebrew's compiler doesn't know where all of them are, and then gives only the name.
    [ -f "$file" ] || file="$(find -L "$(brew --prefix mingw-w64)" -name "$dll.dll" -path '*x86_64*' 2>/dev/null | sed -n 1p)"
    x86_64-w64-mingw32-strip -o "$PREFIX/bin/$dll.dll" "$file"
  done
fi
bash "$ROOT/scripts/build-speech.sh"
echo "Installed to $PREFIX"
