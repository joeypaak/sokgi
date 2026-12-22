---
title: Transcribe Local Audio Files
description: Transcribe a WAV, MP3, M4A, FLAC, or OGG file and try a different model on a saved recording.
---

# Transcribe Local Audio Files

Sokgi transcribes files on your computer without sending them anywhere. Shortcuts below are shown for macOS; on Windows and Linux, press `Ctrl` instead of `⌘`.

## Transcribe a local audio file

1. Switch to **Import audio files** mode by pressing `⌘2`.
2. Click **Choose audio file**.
3. Select a local audio file in any of the supported formats:
   - **WAV** (`.wav`)
   - **MP3** (`.mp3`)
   - **M4A** (`.m4a`)
   - **FLAC** (`.flac`)
   - **OGG** (`.ogg`)
4. Sokgi decodes the file locally and transcribes it using your active model. A progress bar displays the current stage (`Decoding audio...` and `Transcribing locally...`).

When transcription finishes, Sokgi opens the new session with timestamped segments ready to search, edit, or export (`⌘E`).

## Re-transcribe an existing session

If you want to run a different model, change the language, or switch between **Clean** and **Verbatim** transcript modes on a session that still has saved audio:

1. Open the session you want to re-transcribe.
2. Open **Session settings** from the top bar.
3. Adjust the **Model**, **Language** (`Auto-detect`, `Korean`, `English`, or `Japanese`), or **Transcript mode** (`Clean` or `Verbatim` for Cohere models).
4. Export any edits you want to keep with `⌘E`. Click **Re-transcribe audio**, then **Confirm** when asked to replace the transcript.

Sokgi replaces the transcript and keeps the saved audio.
