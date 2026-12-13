#!/usr/bin/env bash
set -euo pipefail
module="$(cd "$(dirname "$0")" && pwd)"
cd "$module/../../../.."
export PATH="$HOME/.cargo/bin:$PATH"
platform="${1:-${EAS_BUILD_PLATFORM:-}}"
if [[ -n "${EAS_BUILD:-}" ]] && ! command -v rustup >/dev/null; then
  curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal
fi
out="$module/$platform/generated"
mkdir -p "$out"
cargo build -p sokgi-uniffi --locked --lib --features cli --bin bindgen
case "$(uname)" in
  Darwin) lib=target/debug/libsokgi_mobile.dylib ;;
  Linux) lib=target/debug/libsokgi_mobile.so ;;
esac
generate() {
  target/debug/bindgen generate --no-format --library "$lib" --language "$1" --out-dir "$2"
}
case "$platform" in
  ios)
    export IPHONEOS_DEPLOYMENT_TARGET=16.4
    rustup target add aarch64-apple-ios aarch64-apple-ios-sim
    generate swift "$out"
    cargo build -p sokgi-uniffi --locked --release --lib --target aarch64-apple-ios --target aarch64-apple-ios-sim
    rm -rf "$out/SokgiRust.xcframework"
    xcodebuild -create-xcframework \
      -library target/aarch64-apple-ios/release/libsokgi_mobile.a \
      -library target/aarch64-apple-ios-sim/release/libsokgi_mobile.a \
      -output "$out/SokgiRust.xcframework"
    ;;
  android)
    rustup target add aarch64-linux-android x86_64-linux-android
    command -v cargo-ndk >/dev/null || cargo install cargo-ndk --version 4.1.2 --locked
    generate kotlin "$out/kotlin"
    export ANDROID_NDK_ROOT="${ANDROID_NDK_HOME:-${ANDROID_NDK_ROOT:-$ANDROID_HOME/ndk/27.1.12297006}}"
    cargo ndk --link-libcxx-shared -t arm64-v8a -t x86_64 --platform 24 -o "$out/jniLibs" build -p sokgi-uniffi --locked --release --lib
    ;;
  *) echo 'Expected ios or android' >&2; exit 1 ;;
esac
