---
title: Run Sokgi from source
description: Set up the desktop development environment on macOS, Linux, or Windows and trace a recording through React, Tauri, and the Rust speech engine.
---

# Run Sokgi from source

To try the released app, see [Install Sokgi](/guides/install/). To work on the desktop app, start with the native build so you can test audio capture and speech recognition.

## Start the desktop app

On every platform, install [Bun](https://bun.sh) 1.4 or later, stable Rust, and CMake. Then add the platform tools:

- **macOS**: Xcode Command Line Tools.
- **Linux** (Ubuntu 24.04):

  ```bash
  sudo apt install build-essential pkg-config cmake clang libwebkit2gtk-4.1-dev \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
    libasound2-dev libvulkan-dev glslc spirv-headers
  ```

- **Windows**: Visual Studio Build Tools with the C++ workload, WebView2 (preinstalled on Windows 11), and the [LunarG Vulkan SDK](https://vulkan.lunarg.com/sdk/home), which sets `VULKAN_SDK`.

See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for more on toolchain setup.

```bash
git clone https://github.com/joeypaak/sokgi.git
cd sokgi
bun install
bun run tauri dev
```

The Tauri CLI starts Vite and compiles the Rust app. Running `bun run dev` alone opens the frontend without the native backend.

## Check a new machine

Two examples test audio capture and the speech engine without the app:

```bash
# Record 3 seconds from the microphone (mic) or system audio (system) and print the level
cargo run -p sokgi-session --example audio_probe -- system 3

# List the compute devices that loaded (CPU, Vulkan, Metal)
cargo run -p sokgi-core --example transcribe_file -- --devices

# Transcribe a file
cargo run -p sokgi-core --example transcribe_file -- <model.gguf> <audio>
```

If `--devices` lists only the CPU on a machine with a GPU, check the Vulkan driver (Linux and Windows).

## Trace a recording

In the desktop window, download the starter model, select **Microphone**, and press `⌘⇧R` (`Ctrl+Shift+R` on Windows and Linux). Allow microphone access when prompted. For system audio on macOS, give your terminal or IDE permission under **System Settings → Privacy & Security → Screen & System Audio Recording**. Say a sentence, pause, then stop with the same shortcut.

| What to check | Where to look |
| --- | --- |
| The recording starts | `apps/desktop/src/lib/backend.ts` calls `start_recording` in `apps/desktop/src-tauri/src/commands.rs`, which starts the recorder in `crates/sokgi-session/src/recorder.rs`. |
| Words appear while you speak | The recorder passes audio to `crates/sokgi-core/src/asr.rs` and reports a draft `RecorderEvent`; `commands.rs` forwards it to the webview as `transcript-draft`. |
| Text stays after a pause | The recorder saves the final segments and reports them; the webview receives `transcript-committed`. See `crates/sokgi-session/src/db.rs` for persistence. |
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
