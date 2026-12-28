# Sokgi

Local-first live transcription for Macs with Apple silicon and Windows PCs. Speak, play a video, or drop an audio file, and Sokgi writes it down on your own computer. Nothing is uploaded.

**[Download](https://github.com/joeypaak/sokgi/releases/latest)** · **[Guides](https://sokgi.paak.sh)** · `brew install --cask joeypaak/tap/sokgi`

Sokgi 2 is written in **Go + Wails v3** with a React UI. Sokgi 1 (Rust + Tauri) also ran on Linux and Intel Macs; its last version is [v1.2.0](https://github.com/joeypaak/sokgi/releases/tag/v1.2.0), and its code is in this repository's history.

TinyASR runs as a separate GPL-3.0-or-later program. Its source archive, license and build script ship in `tinyasr-source.tar.gz` in the Windows installation folder or `Sokgi.app/Contents/Resources` on Mac. The Swift helper uses Apple Speech on supported Macs running macOS 26 or newer. Rebuild both helpers with `bash scripts/build-speech.sh` after editing `scripts/speech/`.

## Build it

You need a Mac with Apple silicon, Go 1.26+, Bun, CMake, Ninja, Xcode 26+ Command Line Tools, stable Rust (via rustup), and the Wails CLI (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`).

```sh
./scripts/build-native.sh        # once: builds transcribe.cpp (Metal) into native/
wails3 dev                       # run with hot reload
wails3 build                     # → bin/sokgi
wails3 package                   # → bin/Sokgi.app
```

To work on Sokgi on a Windows PC with an Intel or AMD processor, use [WSL](https://learn.microsoft.com/windows/wsl/install) with Ubuntu 26.04 or later. Clone this repository into WSL's own home folder, not under `/mnt/c`. The code and the tools stay in WSL; the app opens on Windows.

```sh
./scripts/wsl.sh setup           # once: installs the tools, builds the engine
./scripts/wsl.sh dev             # run with hot reload
./scripts/wsl.sh test            # the Go tests, on Windows
```

The Windows installer is built on the Mac:

```sh
brew install mingw-w64 makensis shaderc vulkan-headers spirv-headers
rustup target add x86_64-pc-windows-gnu
GOOS=windows GOARCH=amd64 ./scripts/build-native.sh   # once
wails3 task windows:package                           # → bin/Sokgi-setup.exe
wails3 task windows:test                              # → bin/tests, to run on a PC
```

Coding agents find the project's rules in [AGENTS.md](AGENTS.md).

## Test it

```sh
go test ./...
go test -race ./internal/recorder/ ./internal/segmenter/
# On Windows in WSL:
./scripts/wsl.sh test
```

Tests that need a real Model look for Cohere Transcribe 2 Nano in `$SOKGI_MODELS_DIR`, or in Sokgi 2's or Sokgi 1's models folder (read only), and are skipped if none is found. The test for Conversation mode also needs `Nemotron-3-Diarization-Q8_0.gguf` there, and the one for My words `Qwen3-ASR-0.6B-Q8_0.gguf`. On macOS they synthesize speech with `say`; on Windows the graphics test can use a pre-recorded file via `$SOKGI_TEST_SPEECH`.

## Release it

1. Set the version in `internal/app/service.go`, `build/config.yml`, `build/darwin/Info.plist`, `build/darwin/Info.dev.plist`, `build/windows/info.json`, `build/windows/nsis/wails_tools.nsh`, `build/windows/wails.exe.manifest`, `build/linux/nfpm/nfpm.yaml` and `frontend/package.json`.
2. Push a tag such as `v2.1.0`. GitHub builds the app for Mac and Windows into a draft release.
3. Try the draft, write its notes, and publish it. Installed copies then offer the update, and the Homebrew cask follows.

## Layout

| Path | What it is |
| --- | --- |
| `main.go` | Starts the app, with the built UI inside |
| `internal/desktop` | The app on your computer (Wails): window, tray, menus, global shortcut, updates |
| `internal/app` | The `Service` the UI calls (one Go method → one TS function) |
| `internal/store` | SQLite: Sessions, Segments, settings, migrations |
| `internal/search` | The search window: finds Sessions and commands with fzf's matching |
| `internal/models` | Model catalog, downloads with SHA-256 checks |
| `internal/asr` | cgo bridge to transcribe.cpp, Silero VAD, speaker model |
| `internal/audio` | Decode/encode (AudioToolbox on macOS, Media Foundation on Windows, pure-Go WAV/Ogg), mic (miniaudio), system audio (ScreenCaptureKit on macOS, WASAPI loopback on Windows) |
| `internal/paths` | OS-specific data, model, and cache folders |
| `internal/words` | My words: hints for the model and spelling replacements |
| `internal/segmenter` | Cuts speech into Segments where sentences end |
| `internal/speakers` | Who says what: follows voices, keeps their numbers |
| `internal/recorder` | Live pipeline: drafts, commits, saves audio |
| `internal/transcribe` | Whole files: Import and re-transcribe |
| `frontend/` | React 19 + Vite UI; `frontend/bindings` is generated |
| `frontend/src/App.tsx` | The whole window: connects the hooks to the components |
| `frontend/src/hooks` | One job each: sessions, recording, playback, import, settings, … |
| `frontend/src/components` | What you see; `components/ui` has the small parts, such as switches |
| `frontend/src/domain` | What sessions, speakers and transcripts are; no UI |
| `frontend/src/lib` | Helpers: calls to Go, popups, animations, scrolling |
| `frontend/src/demo` | Pretend data for `bun run dev` in a browser, without Go |
| `docs/adr/` | Why things are the way they are |
| `docs/` (the rest) | The website, [sokgi.paak.sh](https://sokgi.paak.sh) |
| `scripts/release/`, `.github/` | Builds and publishes releases |

Words used in code and UI are defined in [GLOSSARY.md](GLOSSARY.md).

## License

Sokgi is under the [MIT License](LICENSE). The work by others that is inside the app, and its licenses, are listed in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt); `bun scripts/release/notices.ts > THIRD_PARTY_NOTICES.txt` updates that list.
