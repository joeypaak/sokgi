---
title: Architecture
description: How Sokgi's local-first transcription pipeline combines transcribe.cpp, Silero VAD, Symphonia, and per-OS audio capture on macOS, Windows, and Linux.
---

# Architecture

Sokgi is a local-first desktop transcription app for macOS, Windows, and Linux, built with Tauri v2, React, and TypeScript on the frontend and a native Rust backend. Every stage of the pipeline—audio capture, voice activity detection, speech recognition, audio encoding, and storage—runs on your machine without cloud APIs or external CLI dependencies.

## End-to-end local pipeline

```text
Mic / System Audio (16 kHz mono f32 PCM)
        │
        ▼
  Silero VAD v6.2 (with RMS fallback)
        │
        ├── Every ~900 ms while speaking ──▶ transcribe.cpp ──▶ transcript-draft
        │
        └── On 700 ms pause / 18 s cap / stop ──▶ transcribe.cpp ──▶ SQLite + transcript-committed
        │
        ▼ (on stop)
  Pure-Rust Encoder (MP3 / OGG / FLAC / WAV) ──▶ audio/<session_id>.<ext>
```

## Inference engine: `transcribe.cpp` (`ggml`)

Speech recognition runs in-process through Rust bindings to `transcribe.cpp`, backed by `ggml`. Quantized GGUF models (such as `cohere-transcribe-2.0-nano-Q8_0.gguf`, `Qwen3-ASR-1.7B-Q4_K_M.gguf`, and `whisper-large-v3-turbo-Q8_0.gguf`) run on whichever compute device is available:

- **macOS**: the Metal backend is compiled in, so models run on the GPU on both Apple silicon and Intel Macs.
- **Linux and Windows**: `transcribe.cpp` is a shared library with loadable backend modules: one CPU module per x86 ISA level, plus Vulkan. `crates/sokgi-core/src/backends.rs` calls `transcribe_cpp::init_backends_default()` once per process, before the first model loads. Models run on the GPU when a Vulkan driver is present and fall back to the best CPU module otherwise. The installer ships the modules in `/usr/lib/Sokgi` on Linux and next to `sokgi.exe` on Windows.
Each catalog model lists its quants in `crates/sokgi-core/src/catalog.rs`: a Standard file (`Q8_0`) and, for most models, a smaller Compact file. Every download URL is pinned to a Hugging Face commit and checked against its size and SHA-256. Only one quant per model is kept on disk; switching downloads and verifies the new file before deleting the old one, so the model ID and any session that uses it stay the same.

To avoid cold-start delays during live recording:
- `RecordingManager::start` calls `asr.ensure_loaded(...)` before opening audio capture streams, pre-warming the active model in memory.
- `TranscribeCppEngine` caches a single `LoadedModel` behind a `Mutex`, reloading only when the requested `model_id` or path changes, and unloading immediately if the user deletes that model.

When a model loads, the engine reads its capabilities from `transcribe.cpp` and requests only what the model supports:

- **Timestamps**: segment timestamps if the model produces them. Qwen3-ASR produces none, so each transcribed window becomes one segment spanning the window.
- **Transcript style**: for models that support it (the Cohere models), the session’s `transcript_mode` maps `clean` to `TranscriptStyle::Clean` and `verbatim` to `TranscriptStyle::Verbatim`. Other models run with their default style.

## Live transcription: Silero VAD v6.2 rolling draft-then-commit

Live transcription balances low-latency visual feedback with clean, accurate committed lines:

1. **Audio mixing**: The recording worker polls microphone and system audio channels every 40 ms, downmixed and resampled to 16 kHz mono `f32` PCM, and mixes them when `AudioSource::Both` is selected.
2. **Voice activity detection**: Each incoming chunk passes through `VadProcessor`, which runs **Silero VAD v6.2** (`silero-vad-v6.2-F32.gguf`) via `transcribe.cpp`. Speech is detected if Silero returns any speech segment or a peak probability `>= 0.45`. If the VAD weights are not yet installed, `VadProcessor` falls back to an RMS energy gate (`rms >= 0.012`).
3. **Rolling drafts**: While speech is active and the utterance buffer has at least 0.5 s of audio (`8,000` samples), Sokgi runs ASR roughly every **900 ms** and emits `transcript-draft`. The UI displays this as a live updating preview without writing it to SQLite.
4. **Pause-aware commits**: When silence persists for **700 ms**—or when continuous speech reaches an **18-second** cap (`16,000 * 18` samples), or when recording stops—Sokgi runs a final ASR pass on the utterance buffer, persists the resulting segments to `sokgi.db`, emits `transcript-committed`, and clears the draft.

## Pure-Rust audio decoding and encoding (no `ffmpeg`)

Sokgi avoids bundling or requiring `ffmpeg`:

- **Decoding**: `decode_audio_to_pcm16k` uses **Symphonia** in pure Rust to probe and decode WAV, MP3, M4A/AAC, FLAC, and OGG files directly into 16 kHz mono `f32` PCM for file import, re-transcription, and appending to existing sessions.
- **Encoding**: Saved session recordings are encoded directly from 16 kHz PCM using `mp3lame-encoder` (MP3), `vorbis-rs` (OGG), `flacenc` (FLAC), and `hound` (WAV).
- **Playback**: Because not every platform's WebView plays OGG in `<audio>` elements, `get_playable_audio_path` transparently caches a WAV copy in `cache/` for OGG recordings.

## Code layout and platform code

Sokgi's backend is split so that a future Terminal app can share everything except the UI:

- **`crates/sokgi-core`**: models, the speech engine, speech detection, and audio decoding.
- **`crates/sokgi-session`**: the sessions database (`db.rs`), the live recorder (`recorder.rs`), audio capture (`audio/`), Import and re-transcription (`transcribe.rs`), the shared data paths (`paths.rs`), and a watcher that notices when another process writes to the database (`watch.rs`). It does not depend on Tauri. The recorder reports each draft, commit, level reading, and stop as a `RecorderEvent` to a callback.
- **`apps/desktop/src-tauri`**: a thin Tauri layer. `commands.rs` exposes the [commands](/reference/tauri-commands/) and forwards recorder events to the webview; `lib.rs` turns external database changes into the `data-changed` event.

Platform- and engine-specific code sits behind traits:

- **`AsrEngine`** (`crates/sokgi-core/src/asr.rs`): Abstracts model lifecycle (`ensure_loaded`, `unload_if_matches`) and PCM inference (`transcribe_pcm`). `TranscribeCppEngine` is the default implementation; a mock engine can be swapped in for tests without changing the recorder.
- **`CaptureHandle`** (`crates/sokgi-session/src/audio/mod.rs`): Abstracts active audio capture streams with a single `stop(self: Box<Self>)` method. Microphone capture uses `cpal` on every platform. System audio is compiled per OS:

  | OS | System audio | Module |
  | --- | --- | --- |
  | macOS | ScreenCaptureKit | `system_macos.rs` |
  | Windows | WASAPI loopback on the default output device | `system_windows.rs` |
  | Linux | Monitor source of the default output through PulseAudio (or PipeWire with `pipewire-pulse`) | `system_linux.rs` |