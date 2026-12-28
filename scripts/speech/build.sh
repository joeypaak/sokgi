#!/usr/bin/env bash
# From the extracted archive: bash build.sh ./tinyasr
# For Windows add: --target x86_64-pc-windows-gnu -C linker=x86_64-w64-mingw32-gcc
set -eu
out=$1
shift
rustc "$@" --edition 2024 -O --crate-type rlib --crate-name tinyasr --cfg 'feature="std"' src/lib.rs -o libtinyasr.rlib
rustc "$@" --edition 2024 -O --extern tinyasr=libtinyasr.rlib tiny.rs -o "$out"