---
title: Run Sokgi from source
description: Set up the macOS desktop development environment and trace a recording through React, Tauri, and the Rust speech engine.
---

# Run Sokgi from source

To try the released app, follow [Your first recording](/tutorials/first-live-session/). To work on the desktop app, start with the native build so you can test audio capture and speech recognition.

## Start the desktop app

On an Apple silicon Mac, install Xcode Command Line Tools, [Bun](https://bun.sh) 1.4 or later, stable Rust, and CMake. See the [Tauri macOS prerequisites](https://v2.tauri.app/start/prerequisites/#macos) for toolchain setup.

```bash
git clone https://github.com/joeypaak/sokgi.git
cd sokgi
bun install
bun run tauri dev
```

The Tauri CLI starts Vite and compiles the Rust app. Running `bun run dev` alone opens the frontend without the native backend.

## Trace a recording

In the desktop window, download the starter model, select **Microphone**, and press `⌘⇧R`. Allow microphone access when prompted. For system audio, give your terminal or IDE permission under **System Settings → Privacy & Security → Screen & System Audio Recording**. Say a sentence, pause, then stop with `⌘⇧R`.

| What to check | Where to look |
| --- | --- |
| The recording starts | `apps/desktop/src/lib/backend.ts` calls `start_recording` in `apps/desktop/src-tauri/src/commands.rs`. |
| Words appear while you speak | `apps/desktop/src-tauri/src/recorder.rs` passes audio to `crates/sokgi-core/src/asr.rs` and emits `transcript-draft`. |
| Text stays after a pause | The recorder saves the final segments and emits `transcript-committed`. See `apps/desktop/src-tauri/src/db.rs` for persistence. |
| The recording plays after reopening the session | Check `recording-stopped` and `get_playable_audio_path`. |

If drafts appear but the text disappears after reopening, check the commit and database steps first. Drafts only live in the UI.

## Check a change

Run the checks relevant to the code you changed from the repository root:

```bash
bun run build
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml
```

The first command type-checks and builds the desktop frontend. The second checks the native app and its Rust dependencies. For audio changes, repeat the recording test above.

## Benchmark models

To compare models and quants on accuracy (Korean CER, English WER), speed, memory, and live-draft latency, use the benchmark in `scripts/bench/`. It runs public test sets through Sokgi's own transcription path. Because a full run takes many hours, run it on a Mac with a fan or a rented Mac mini rather than a fanless laptop. See `scripts/bench/README.md` for setup.

## Follow the implementation

- [Transcription pipeline](/explanation/architecture/): audio capture, speech detection, inference, and encoding.
- [Tauri commands and events](/reference/tauri-commands/): request parameters, return types, and event payloads.
- [Storage and SQLite schema](/reference/data-storage/): files, tables, and search indexes.
