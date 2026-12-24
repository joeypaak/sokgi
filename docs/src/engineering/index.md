---
title: Run Sokgi from source
description: Build Sokgi 2 on a Mac or a Windows PC with Go, Wails, and Bun, and trace a recording from the microphone to the database.
---

# Run Sokgi from source

To try the released app, see [Install Sokgi](/guides/install/). To work on it, you need a Mac with Apple silicon, or a Windows PC with an Intel or AMD processor.

## Start the app on a Mac

Install [Go](https://go.dev) 1.26 or later, [Bun](https://bun.sh), CMake, Ninja, and the Xcode Command Line Tools. Then:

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

Install [Git for Windows](https://git-scm.com/downloads/win). Then, in PowerShell:

```powershell
git clone https://github.com/joeypaak/sokgi.git C:\sokgi
cd C:\sokgi
powershell -ExecutionPolicy Bypass -File scripts\setup-windows.ps1   # once
```

The script installs Go, Bun, Wails, and a C++ compiler (MSYS2), then builds the speech engine. When it is done, quit Sokgi if it is installed and running, open a new terminal in `C:\sokgi`, and run `wails3 dev`.

The development app shows the same sessions as the installed one.

## Build the Windows installer

The installer is built on a Mac:

```bash
brew install mingw-w64 makensis shaderc vulkan-headers spirv-headers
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
cd frontend && bun run build
```

On Windows, run `wails3 task windows:test` instead of `go test ./...`.

Tests that need a real model use Cohere Transcribe 2 Nano from Sokgi's models folder, or from `$SOKGI_MODELS_DIR`, and are skipped when it isn't there. For audio changes, repeat the recording above too.

## Follow the implementation

- [Transcription pipeline](/explanation/architecture/): audio capture, speech detection, and sentences.
- [Methods and events](/reference/methods-and-events/): what the screen can ask Go, and what Go reports back.
- [Storage and SQLite schema](/reference/data-storage/): files, tables, and the search index.
- [Decision records](https://github.com/joeypaak/sokgi/tree/main/docs/adr): why things are the way they are.
