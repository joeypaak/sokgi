---
title: Your First Live Session
description: Launch Sokgi, download a local transcription model, record a live session, edit a transcript segment inline, and export your notes.
---

In this tutorial, you will launch Sokgi on macOS, download a local speech-to-text model, record a short live session, edit a transcript segment inline, and export the result as Markdown or SRT subtitles.

## Prerequisites

- macOS with Apple Silicon or Metal-capable GPU
- Node.js, Rust, and Tauri v2 development toolchain installed
- A working microphone

## 1. Launch Sokgi

From the repository root, start the desktop app in development mode:

```bash
npm run tauri dev
```

When the window opens, Sokgi starts in **Live transcribe** mode (`⌘1`) with an empty session ready for recording.

## 2. Download Cohere Transcribe 2 Nano

Sokgi runs speech recognition 100% locally. Before recording, download a model:

1. Open **Settings** by pressing `⌘,` (or clicking the gear icon).
2. Select the **Models** tab.
3. Find **Cohere Transcribe 2 Nano (Q8_0)** (~500 MB, marked as recommended) and click **Download**.

When you download your first speech-to-text model, Sokgi automatically downloads **Silero VAD v6.2 (F32)** (~2 MB) alongside it for pause-aware live transcription.

Wait until the progress bar completes and the model shows as installed, then close Settings.

## 3. Record your first live session

1. Make sure you are in **Live transcribe** mode (`⌘1`).
2. In the bottom dock, verify that your microphone (`MacBook Pro Mic`) is selected as the audio source.
3. Click the **Record** button or press `⌘⇧R` to start recording.
4. If macOS prompts for microphone access, click **Allow**.
5. Speak a few sentences naturally, pausing briefly between thoughts.

As you speak, Silero VAD detects pauses and Sokgi appends timestamped transcript segments to the main view in real time.

6. Click **Stop** or press `⌘⇧R` again to end the session. Sokgi saves both the transcript and the recorded audio locally.

## 4. Edit a transcript segment inline

To fix a typo or refine wording after recording:

1. Click directly on any transcript segment in the main view.
2. Edit the text inline.
3. Click outside the segment (or finish editing) to save your changes to the local session database.

## 5. Export your transcript

When your transcript is ready to share or archive:

1. Click the **Export** button in the top bar or press `⌘E`.
2. Choose one of the export formats:
   - **Export as Markdown (.md)** — saves a clean Markdown document with timestamps and session notes.
   - **Export as Subtitles (.srt)** — saves standard SubRip subtitle cues (`HH:MM:SS,000`) for video editors.
3. Pick a destination folder in the macOS save dialog.

## Next steps

- Need to record a meeting or call? See [Capture System Audio on macOS](/guides/system-audio-macos/).
- Have an existing recording to transcribe? See [Transcribe Local Audio Files](/guides/transcribe-audio-files/).
- Want to compare models or import your own `.gguf` file? See [Manage Models and Custom GGUF Files](/guides/models-and-gguf/).
