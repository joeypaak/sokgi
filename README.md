# Sokgi

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/readme-banner-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/brand/readme-banner-light.png" />
  <img alt="Sokgi — Local-first live transcription for Mac and Windows" src="assets/brand/readme-banner-light.png" />
</picture>

Local-first live transcription for Macs with Apple silicon and Windows PCs. Speak, play a video, or drop an audio file, and Sokgi writes it down on your own computer. Nothing is uploaded.

**[Download](https://github.com/joeypaak/sokgi/releases/latest)** · **[Guides](https://sokgi.paak.sh)** · `brew install --cask joeypaak/tap/sokgi`

Sokgi 2 is written in **Go + Wails v3** with a React UI. Sokgi 1 (Rust + Tauri) also ran on Linux and Intel Macs; its last version is [v1.2.0](https://github.com/joeypaak/sokgi/releases/tag/v1.2.0), and its code is in this repository's history.

[Choose a speech model](https://sokgi.paak.sh/guides/models-and-gguf/) for your computer. The four choices are KoASR, Fast, All-rounder and Tiny. Settings shows each model’s full name.

## Build it

You need a Mac with Apple silicon, Go 1.26+, Bun, CMake, Ninja, Xcode 26+ Command Line Tools, [stable Rust](https://rustup.rs/), and the Wails CLI (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`).

Rust builds the separate TinyASR program. Swift builds the Apple Speech helper. Both come with the installed app. After editing `scripts/speech/`, rebuild just the helpers with `bash scripts/build-speech.sh` and restart the development app.

```sh
./scripts/build-native.sh        # once: transcribe.cpp and the speech helpers
wails3 dev                       # run with hot reload
wails3 build                     # → bin/Sokgi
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

The regular tests that need a speech model look for Cohere Transcribe 2 Nano in `$SOKGI_MODELS_DIR`, or in Sokgi 2's or Sokgi 1's models folder (read only), and are skipped if none is found. The test for Conversation mode also needs `Nemotron-3-Diarization-Q8_0.gguf` there, and the one for My words `Qwen3-ASR-0.6B-Q8_0.gguf`. On macOS they synthesize speech with `say`; on Windows the graphics test can use a pre-recorded file via `$SOKGI_TEST_SPEECH`.

To test live drafts, import and re-transcription on a Mac, build the test beside the helpers. Set `TINYASR_EN` to the absolute path of the English pack. The test uses synthetic speech and a temporary database. Apple Speech needs the English (US) pack already installed.

```sh
go test -c -tags integration -o native/darwin-arm64/bin/helpers.test ./internal/app
TINYASR_EN="$HOME/Library/Application Support/sh.paak.sokgi/models/tinyasr-en-ru-uk.tzf.gz" \
  native/darwin-arm64/bin/helpers.test -test.run TestSpeechHelpers -test.v
```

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
| `internal/models` | File downloads with SHA-256 checks, macOS language packs and model warnings |
| `internal/asr` | Runs the selected model via transcribe.cpp or a local helper, plus speech detection and speaker recognition |
| `internal/speechcmd` | Maps language pack IDs to programs bundled with Sokgi |
| `scripts/speech` | Rust and Swift helpers and TinyASR rebuild instructions |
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

Sokgi's main application uses the [MIT License](LICENSE). The separate [TinyASR](https://github.com/dkaraush/tinyasr) program uses GPL-3.0-or-later. Its source, license and build instructions ship in `tinyasr-source.tar.gz` in the Windows installation folder or `Sokgi.app/Contents/Resources` on Mac.

See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) for dependency licenses. Regenerate it with `bun scripts/release/notices.ts > THIRD_PARTY_NOTICES.txt`.
