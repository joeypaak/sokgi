# Sokgi

Local-first live transcription for Macs with Apple silicon. Speak, play a video, or drop an audio file, and Sokgi writes it down on your own computer. Nothing is uploaded.

**[Download](https://github.com/joeypaak/sokgi/releases/latest)** · **[Guides](https://sokgi.paak.sh)** · `brew install --cask joeypaak/tap/sokgi`

Sokgi 2 is written in **Go + Wails v3** with a React UI. Sokgi 1 (Rust + Tauri) also ran on Windows, Linux and Intel Macs; its last version is [v1.2.0](https://github.com/joeypaak/sokgi/releases/tag/v1.2.0), and its code is in this repository's history.

## Build it

You need a Mac with Apple silicon, Go 1.26+, Bun, CMake, Ninja, Xcode Command Line Tools, and the Wails CLI (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`).

```sh
./scripts/build-native.sh        # once: builds transcribe.cpp (Metal) into native/
wails3 dev                       # run with hot reload
wails3 build                     # → bin/sokgi
wails3 package                   # → bin/Sokgi.app
```

## Test it

```sh
go test ./...
go test -race ./internal/recorder/ ./internal/segmenter/
```

Tests that need a real Model look for Cohere Transcribe 2 Nano in `$SOKGI_MODELS_DIR`, or in Sokgi 2's or Sokgi 1's models folder (read only), and are skipped if none is found. The test for Conversation mode also needs `Nemotron-3-Diarization-Q8_0.gguf` there. They synthesize speech with macOS `say`.

## Release it

1. Set the version in `internal/app/service.go`, `build/config.yml`, `build/darwin/Info.plist` and `frontend/package.json`.
2. Push a tag such as `v2.1.0`. GitHub builds the app into a draft release.
3. Try the draft, write its notes, and publish it. Installed copies then offer the update, and the Homebrew cask follows.

## Layout

| Path | What it is |
| --- | --- |
| `main.go`, `platform*.go` | Starts Wails: window, tray, global shortcut, system audio hook |
| `updater.go` | Finds and installs new versions from GitHub releases |
| `internal/app` | The `Service` the UI calls (one Go method → one TS function) |
| `internal/store` | SQLite: Sessions, Segments, settings, migrations |
| `internal/search` | The search window: finds Sessions and commands with fzf's matching |
| `internal/models` | Model catalog, downloads with SHA-256 checks |
| `internal/asr` | cgo bridge to transcribe.cpp, Silero VAD, speaker model |
| `internal/audio` | Decode/encode (AudioToolbox on macOS, pure-Go WAV/Ogg), mic (miniaudio), system audio (ScreenCaptureKit) |
| `internal/segmenter` | Cuts speech into Segments where sentences end |
| `internal/speakers` | Who says what: follows voices, keeps their numbers |
| `internal/recorder` | Live pipeline: drafts, commits, saves audio |
| `internal/transcribe` | Whole files: Import and re-transcribe |
| `frontend/` | React 19 + Vite UI; `frontend/bindings` is generated |
| `docs/adr/` | Why things are the way they are |
| `docs/` (the rest) | The website, [sokgi.paak.sh](https://sokgi.paak.sh) |
| `scripts/release/`, `.github/` | Builds and publishes releases |

Words used in code and UI are defined in [GLOSSARY.md](GLOSSARY.md).

## License

Sokgi has no license file yet (to be decided). Pretendard is under the SIL Open Font License 1.1. The matching code of fzf is under the MIT License, Copyright (c) 2013-2026 Junegunn Choi.
