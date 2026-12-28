---
title: Transcription pipeline
description: How Sokgi 2 captures sound, detects speech, turns it into sentences, and saves everything on your computer.
---

# Transcription pipeline

Sokgi has a React and TypeScript screen and a Go backend, joined by [Wails](https://wails.io). Recording, speech detection, speech recognition, encoding, and storage all run on your computer, using the selected local speech model.

```text
Microphone / system audio (16 kHz mono)
    │
    ▼
Silero VAD v6.2: is someone speaking? (loudness, if the model is missing)
    ├─ about every 900 ms of speech → selected model → transcript-draft
    └─ at a pause → did the sentence end? → SQLite → transcript-committed
    ▼ when recording stops
M4A / FLAC / WAV → audio/<session_id>.<ext>
```

## From sound to sentences

1. **Capture.** `internal/audio` records the microphone with miniaudio and system audio with ScreenCaptureKit (on Windows, with WASAPI), converts both to 16 kHz mono, and mixes them if you chose both.
2. **Speech or silence.** `internal/segmenter` checks every 0.1 s of sound with Silero VAD. If that model isn't installed, it uses loudness.
3. **Draft.** While someone speaks, the open line is transcribed about every 900 ms, or less often if the model is slow. The result is sent as `transcript-draft`. It is shown, not saved.
4. **Commit.** A finished line is saved, then sent as `transcript-committed`.

### When does a line end?

Speech models end almost everything they hear with a period, even when the speaker only stopped to think. So Sokgi keeps the line open at a pause of 0.7 s and listens to about 1.5 s of what comes next. If the model still writes the end of a sentence at that point, the sentence is over and the line is saved. If not, the line goes on.

- After 3 s of silence, a line ends in any case.
- Once a line is 10 s long, pauses of 0.2 s count too, so fast speakers also get separate lines.
- At 30 s, about as much as a model takes at once, Sokgi cuts the line at the best place it can find.

Import and re-transcribe use the same rules, so a file gives the same lines as a live recording. More in [decision 0010](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0010-sentences-end-in-context.md).

### Who is speaking?

In [conversation mode](/guides/conversation-mode/), a second model, Nemotron 3 Diarization, hears the same sound and says which voice speaks when. `internal/speakers` follows it.

- Where another person begins, the open line ends, so no line has two speakers.
- The words of a new line wait until it is clear who says them, but at most 1.5 s.
- Silero VAD often misses quiet voices. In this mode, it is enough if either of the two models hears speech.
- When recording stops, the speaker model hears everything once more and corrects lines it got wrong (`speakers-corrected`).

More in [decision 0011](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0011-conversation-mode.md).

## How Sokgi runs the selected model

Live drafts, imports and re-transcription all pass 16 kHz mono audio to `internal/asr`. The [selected model](/guides/models-and-gguf/) determines what happens next:

- **Cohere, KoASR and Qwen3-ASR** use [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp) inside the app. Go calls the C++ library through cgo. It uses Metal on Mac or [Vulkan or the processor on Windows](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0013-graphics-on-windows.md).
- **TinyASR** uses a Rust helper on the processor. Sokgi decompresses the selected language pack and sends it to the helper once when loading the model.
- **Apple Speech** (retained for older sessions) uses a Swift helper on macOS 26 and later. The helper asks macOS which languages are available and which are already installed. macOS handles downloads and shares the files with other apps.

The two helpers read audio through a local pipe and return text through another. The helper stays open between segments. Switching models closes it. The same sentence boundaries, speaker labels and spelling corrections apply to all three paths.

### Model selection and memory

`internal/models` lists downloadable files and system packs. For GGUF models, `internal/asr` estimates whether the weights and 1 GiB of working space will fit. It checks memory with `gopsutil` and accounts for dedicated graphics memory separately. On Windows, a model of at least 1 GiB can also trigger a warning when it runs without a dedicated card and the PC has at most 8 GiB of memory or four logical processors. These estimates help users choose a model. They never block a download.

### Starting and stopping recognition

- One model stays in memory. It is loaded before recording starts, so the first words don't wait for it, and unloaded if you delete it.
- **Clean** and **Verbatim** are passed on only to models that support them.
- Cancelling an import interrupts recognition. Stopping a recording finishes the open line before saving.

## Reading and saving audio files

The system's own tools read and write audio, AudioToolbox on macOS and Media Foundation on Windows, so Sokgi doesn't need `ffmpeg`. Small readers written in Go handle WAV and Ogg. Recordings are saved as M4A, FLAC, or WAV.

## Code layout

| Package | What it does |
| --- | --- |
| `main.go`, `internal/desktop` | Start Wails: window, title bar, menu bar or tray icon, menus, global shortcut, updates |
| `internal/app` | The [methods](/reference/methods-and-events/) the screen can call |
| `internal/recorder` | Live recording |
| `internal/transcribe` | Import and re-transcribe |
| `internal/segmenter` | Decides where lines end |
| `internal/speakers` | Who says what |
| `internal/words` | The user's words: hints for the model, and corrections |
| `internal/speechcmd` | Finds speech helpers beside the app executable |
| `internal/asr` | The speech engine, Silero VAD, and the speaker model |
| `internal/audio` | Capture, reading, and saving |
| `internal/models` | The model catalog and downloads |
| `internal/search` | The search window: finds sessions and commands like fzf |
| `internal/paths` | OS-specific data, model, and cache folders |
| `internal/store` | The [database](/reference/data-storage/) |

Only `internal/desktop` and `internal/app` know about Wails. `internal/app` gets the window's features through a `Platform` struct, so tests run without a window.
