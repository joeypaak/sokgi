---
title: Transcribe Local Audio Files
description: Switch to Upload Audio mode, transcribe WAV, MP3, M4A, FLAC, or OGG files with zero ffmpeg, and re-transcribe existing sessions.
---

Sokgi decodes and transcribes local audio files 100% on-device with no `ffmpeg` installation required.

## Transcribe a local audio file

1. Switch to **Upload audio files** mode by pressing `⌘2` or clicking the upload icon in the top bar.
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
2. Open **Session Settings** from the top bar.
3. Adjust the **Model**, **Language** (`Auto-detect`, `Korean`, `English`, or `Japanese`), or **Transcript mode** (`Clean` or `Verbatim` for Cohere models).
4. Click **Re-transcribe audio**.

Sokgi re-runs local inference on the session's saved audio file and replaces the transcript segments with the new output.
