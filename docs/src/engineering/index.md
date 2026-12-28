---
title: Run Sokgi from source
description: Build Sokgi 2 on a Mac or in WSL with Go, Wails, and Bun, and trace a recording from the microphone to the database.
---

# Run Sokgi from source

To try the released app, see [Install Sokgi](/guides/install/). To work on it, you need a Mac with Apple silicon, or a Windows PC with an Intel or AMD processor.

## Start the app on a Mac

Install [Go](https://go.dev) 1.26 or later, [Bun](https://bun.sh), CMake, Ninja, Xcode 26 or later with its command line tools, and [Rust](https://rustup.rs/). Rust builds the TinyASR helper. The installed app includes it. Then:

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
git clone https://github.com/joeypaak/sokgi.git
cd sokgi
./scripts/build-native.sh   # once: builds the speech engine into native/
wails3 dev
```

`wails3 dev` opens the app and reloads it when a file changes. A change to a `.go` file restarts the app, which ends a running recording.

To build a copy you can keep, run `wails3 package`. It writes `bin/Sokgi.app`.

## Start the app on Windows

The code and the tools are in [WSL](https://learn.microsoft.com/windows/wsl/install), Linux inside Windows, and Sokgi opens as a normal Windows app. Install WSL with Ubuntu 26.04 or later. Then, in the Ubuntu terminal:

```bash
git clone https://github.com/joeypaak/sokgi.git ~/sokgi
cd ~/sokgi
./scripts/wsl.sh setup   # once: installs the tools and builds the speech engine
./scripts/wsl.sh dev
```

Keep the project in WSL's own home folder: under `/mnt/c`, builds are slow. The setup installs its tools with APT and asks for your Ubuntu password. If Sokgi is also installed on Windows, quit it first, because only one can run. Both show the same sessions.

## Build the Windows installer

The installer is built on a Mac:

```bash
brew install mingw-w64 makensis shaderc vulkan-headers spirv-headers
rustup target add x86_64-pc-windows-gnu
GOOS=windows GOARCH=amd64 ./scripts/build-native.sh   # once
wails3 task windows:package   # writes bin/Sokgi-setup.exe
wails3 task windows:test      # writes bin/tests, to run on a PC
```

## Trace a recording

Download the starter model in the app, select **Microphone**, and press `⌘⇧R`. In development, macOS may ask for the microphone and for system audio on behalf of your terminal or editor instead of Sokgi. Say two sentences, pause, then stop with the same shortcut.

| What to check | Where to look |
| --- | --- |
| The recording starts | `frontend/src/lib/backend.ts` calls `StartRecording` in `internal/app/transcription.go`, which starts `internal/recorder`. |
| Words appear while you speak | The recorder passes sound to `internal/segmenter`, which asks `internal/asr` for text, and sends `transcript-draft`. |
| A finished sentence stays | The recorder saves the segment through `internal/store` and sends `transcript-committed`. |
| The recording plays after reopening the session | Check `recording-stopped` and `GetPlayableAudioURL`. |

If text appears but is gone after reopening the session, look at the commit step first. Drafts live only on the screen.

## Check a change

```bash
go vet ./...
go test ./...
cd frontend && bun test && bun run build
```

In WSL, run `./scripts/wsl.sh test` instead of `go test ./...`, and pass `GOOS=windows GOARCH=amd64 CGO_ENABLED=1 CC=x86_64-w64-mingw32-gcc CXX=x86_64-w64-mingw32-g++` before `go vet ./...`.

Tests that need a real model use Cohere Transcribe 2 Nano from Sokgi's models folder, or from `$SOKGI_MODELS_DIR`, and are skipped when it isn't there. For audio changes, repeat the recording above too.

## Follow the implementation

- [Transcription pipeline](/explanation/architecture/): audio capture, speech detection, and sentences.
- [Methods and events](/reference/methods-and-events/): what the screen can ask Go, and what Go reports back.
- [Storage and SQLite schema](/reference/data-storage/): files, tables, and the search index.
- [Decision records](https://github.com/joeypaak/sokgi/tree/main/docs/adr): why things are the way they are.
