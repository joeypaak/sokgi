#!/usr/bin/env bash
# Builds transcribe.cpp (the C/C++ speech engine) once, into native/<os>-<arch>/.
# Go links against the result through cgo (see internal/asr/engine.go).
# You only need to run this again when TRANSCRIBE_VERSION changes.
#
# On Windows, scripts/setup-windows.ps1 installs the tools and runs this.
# A Mac can build the engine for Windows too:
#   brew install mingw-w64 shaderc vulkan-headers spirv-headers
#   GOOS=windows GOARCH=amd64 ./scripts/build-native.sh
set -euo pipefail

TRANSCRIBE_VERSION="v0.6.0"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OS="${GOOS:-$(go env GOOS)}"
ARCH="${GOARCH:-$(go env GOARCH)}"

ON_WINDOWS=false
if command -v cygpath >/dev/null; then
  ON_WINDOWS=true
  ROOT="$(cygpath -m "$ROOT")" # C:/sokgi instead of /c/sokgi, which only bash understands.
fi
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
    if $ON_WINDOWS; then
      command -v glslc >/dev/null || { echo "Run scripts/setup-windows.ps1 first" >&2; exit 1; }
      TOOLS="$(cygpath -m "$(dirname "$(dirname "$(command -v glslc)")")")"
      GLSLC="$TOOLS/bin/glslc.exe" DLLTOOL=dlltool STRIP=strip
      ARGS+=(-DCMAKE_C_COMPILER=gcc -DCMAKE_CXX_COMPILER=g++
        -DCMAKE_SHARED_LINKER_FLAGS=-s -DCMAKE_MODULE_LINKER_FLAGS=-s) # -s leaves out the debug symbols.
    else
      TOOLS="$(brew --prefix)"
      GLSLC="$TOOLS/bin/glslc" DLLTOOL=x86_64-w64-mingw32-dlltool STRIP=x86_64-w64-mingw32-strip
      ARGS+=(-DCMAKE_TOOLCHAIN_FILE="$ROOT/scripts/windows-toolchain.cmake")
    fi
    # Vulkan comes with the graphics driver of each PC. To link to it, the
    # compiler only needs a list of its functions, which the headers have.
    mkdir -p "$BUILD"
    { echo "LIBRARY vulkan-1.dll"; echo EXPORTS
      grep -hoE "VKAPI_CALL vk[A-Za-z0-9]+" "$TOOLS"/include/vulkan/vulkan_{core,win32}.h | awk '{print $2}' | sort -u
    } > "$BUILD/vulkan-1.def"
    "$DLLTOOL" -d "$BUILD/vulkan-1.def" -l "$BUILD/libvulkan-1.dll.a"
    # DLLs, so the engine can pick the ones that fit the PC (see internal/asr/cgo.go).
    ARGS+=(-DCMAKE_PREFIX_PATH="$TOOLS"
      -DTRANSCRIBE_BUILD_SHARED=ON -DTRANSCRIBE_GGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON
      -DTRANSCRIBE_VULKAN=ON -DVulkan_INCLUDE_DIR="$TOOLS/include" -DVulkan_LIBRARY="$BUILD/libvulkan-1.dll.a"
      -DVulkan_GLSLC_EXECUTABLE="$GLSLC") ;;
esac

if command -v ninja >/dev/null; then ARGS+=(-G Ninja); fi
cmake -S "$SRC" -B "$BUILD" "${ARGS[@]}"
cmake --build "$BUILD" --config Release -j
cmake --install "$BUILD" --config Release
if [ "$OS" = windows ]; then
  # The DLLs share the C++ runtime of the compiler, so it has to come along.
  for dll in libstdc++-6 libgcc_s_seh-1 libwinpthread-1; do
    if $ON_WINDOWS; then
      file="$TOOLS/bin/$dll.dll"
    else
      file="$(find -L "$(x86_64-w64-mingw32-gcc -print-sysroot)" "$(brew --prefix mingw-w64)" -name "$dll.dll" -path '*x86_64*' 2>/dev/null | sed -n 1p)"
    fi
    "$STRIP" -o "$PREFIX/bin/$dll.dll" "$file"
  done
fi
echo "Installed to $PREFIX"
