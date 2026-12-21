# Sokgi 2

Local-first live transcription for macOS (Windows and Linux next). Speak, play a video, or drop an audio file, and Sokgi writes it down on your own computer. Nothing is uploaded.

Sokgi 2 rewrites [Sokgi 1](https://github.com/joeypaak/sokgi) (Rust + Tauri) in **Go + Wails v3**. The React UI was kept and redesigned.

## Build it

You need Go 1.26+, Bun, CMake, Ninja, Xcode Command Line Tools, and the Wails CLI (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`).

```sh
./scripts/build-native.sh        # once: builds transcribe.cpp (Metal) into native/
cd frontend && bun install && cd ..
wails3 dev                       # run with hot reload
wails3 build                     # → bin/sokgi
wails3 package                   # → bin/Sokgi.app
```

## Test it

```sh
go test ./internal/...           # unit tests
go test -race ./internal/recorder/
```

Tests that need a real Model look for Cohere Transcribe 2 Nano in `$SOKGI_MODELS_DIR`, or in Sokgi 2's or Sokgi 1's models folder (read only), and are skipped if none is found. They synthesize Korean speech with macOS `say`.

## Layout

| Path | What it is |
| --- | --- |
| `main.go`, `platform*.go` | Starts Wails: window, tray, global shortcut, system audio hook |
| `internal/app` | The `Service` the UI calls (one Go method → one TS function) |
| `internal/store` | SQLite: Sessions, Segments, search (FTS5 trigram), settings, migrations |
| `internal/models` | Model catalog, downloads with SHA-256 checks |
| `internal/asr` | cgo bridge to transcribe.cpp, Silero VAD |
| `internal/audio` | Decode/encode (AudioToolbox on macOS, pure-Go WAV/Ogg), mic (miniaudio), system audio (ScreenCaptureKit) |
| `internal/recorder` | Live pipeline: drafts, commits at pauses, saves audio |
| `internal/transcribe` | Whole-file transcription in pause-aligned windows |
| `internal/legacy` | One-time **Bring over** from Sokgi 1 |
| `frontend/` | React 19 + Vite UI; `frontend/bindings` is generated |
| `docs/adr/` | Why things are the way they are |

Words used in code and UI are defined in [GLOSSARY.md](GLOSSARY.md).

## License

Sokgi has no license file yet (to be decided). Pretendard is under the SIL Open Font License 1.1.
