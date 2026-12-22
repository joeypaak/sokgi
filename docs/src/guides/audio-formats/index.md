---
title: Choose Audio Recording Formats
description: Compare MP3, OGG, FLAC, and WAV recording formats in Sokgi and delete saved audio per session to free disk space.
---

# Choose Audio Recording Formats

Sokgi saves the audio from your live sessions so you can play it back or re-transcribe it later with a different model. You can choose the default recording format in **Settings** (`⌘,` on macOS, `Ctrl+,` on Windows and Linux).

## Compare recording formats

| Format | Label in Settings | Compression | Best for |
| --- | --- | --- | --- |
| **MP3** | `MP3 (Default)` | Lossy | Plays in Sokgi and almost any audio player on every platform. Recommended for most users. |
| **OGG** | `OGG (Best size-to-quality)` | Lossy (Opus/Vorbis) | Smallest file size for long voice recordings. When you play OGG audio in the app, Sokgi automatically caches a playback-compatible copy. |
| **FLAC** | `FLAC (Lossless)` | Lossless | Archival-quality audio with smaller files than WAV. |
| **WAV** | `WAV (Uncompressed)` | Uncompressed PCM | Maximum compatibility with external DAWs and audio tools when disk space is not a concern. |

## Change the default recording format

1. Open **Settings**.
2. Under **Audio** → **Saved recording format**, select **MP3 (Default)**, **OGG (Best size-to-quality)**, **FLAC (Lossless)**, or **WAV (Uncompressed)**.
3. New live sessions will be saved using the selected format. Existing sessions keep their original audio format.

## Delete saved audio for a session

If you want to keep a session's transcript and notes but free up disk space by removing its audio file:

1. Open the session in Sokgi.
2. Open the right sidebar with `⌘⇧\` (`Ctrl+Shift+\` on Windows and Linux) if it’s hidden.
3. Click **Delete audio**.

Deleting the audio removes the audio file from disk while preserving your transcript segments and session notes. Note that you will no longer be able to play back or re-transcribe that session.
