---
title: Choose a recording format
description: Compare the M4A, FLAC, and WAV recording formats in Sokgi, export a recording, and delete saved audio to free disk space.
---

# Choose a recording format

Sokgi saves the audio of your live sessions so you can play it back or transcribe it again with a different model. On Windows, press `Ctrl` instead of `⌘`.

## Compare formats

| Format | Name in Settings | Compression | Best for |
| --- | --- | --- | --- |
| **M4A** | `M4A · AAC (Default)` | Lossy | Most recordings. Small files that play on almost any device. |
| **FLAC** | `FLAC (Lossless)` | Lossless | Keeping the exact sound in less space than WAV. |
| **WAV** | `WAV (Uncompressed)` | None | Audio editors that need uncompressed files. |

## Change the default format

Open **Settings** (`⌘,`) → **Audio** → **Saved recording format** and choose a format. It applies to new recordings; saved ones keep their format.

## Continue a recording safely

Sokgi writes a temporary file as you record. When continuing a session, wait for recording to start before speaking. Sokgi first copies the earlier audio into the new file, so leave enough space for both files.

If Sokgi cannot read the earlier audio, it leaves the file alone. On Mac, this includes FLAC recordings that end before the length stored in the file header. Start a new session to record. When you stop, Sokgi finishes writing the new audio before replacing the earlier file. If saving fails, check free disk space. If Sokgi shows a file path, copy that file somewhere safe before recording again.

If some lines fail to save, Sokgi retries when more lines arrive and when you stop. If the transcript is still incomplete, check the saved audio before you [transcribe the session again](/guides/transcribe-audio-files/).

## Export a recording

Open the session, press `⌘E`, and choose **Export audio**. Sokgi saves a copy in the format the recording already has, so nothing is lost. Imported files keep their original format, such as MP3.

## Delete only the audio

1. Open the session.
2. Open the right sidebar with `⌘⇧\` (`Ctrl+Shift+\`) if it’s hidden. In a narrow window, point at its button instead.
3. Click **Delete audio**.

The transcript and notes stay, but you can no longer play the session or transcribe it again.
Stop recording first. Deleting the audio or the whole session also removes its cached playback copy.
