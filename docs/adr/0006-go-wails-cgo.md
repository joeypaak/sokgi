# Go with Wails, and inference in-process through cgo

Sokgi 2 is written in Go with Wails v3 instead of Rust with Tauri. Go builds in seconds, and its plain style is easier to learn and read for the project's owner. The frontend stays React and TypeScript; Wails generates typed bindings for the Go `Service`, so every Go method is a normal async function in the UI.

Speech recognition runs inside the app process: transcribe.cpp (C/C++, with ggml and Metal) is built as static libraries by `scripts/build-native.sh` and called from Go through cgo. One Model stays loaded and is reused; a ctx-aware abort flag in C memory lets the app cancel long transcriptions.

## Considered Options

- **Stay on Rust + Tauri**: mature, but slow to compile and hard for the owner to read.
- **Run transcribe.cpp as a separate helper process**: crash isolation, but every audio chunk would have to cross a process boundary, and packaging becomes harder.
- **A pure-Go speech engine**: none exists at this quality, and no GPU support.
