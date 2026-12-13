---
title: Your first recording
description: Install Sokgi on your Mac, record a voice memo, correct the transcript, and export notes or subtitles.
---

# Your first recording

Start with a short voice memo. You’ll see the words appear as you speak, then save a copy you can share. Already have a recording? After installing a model, [import your file](/guides/transcribe-audio-files/) instead.

## 1. Install Sokgi

On an Apple silicon Mac running macOS 13 or later, download the `.dmg` from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest). Open it, drag **Sokgi** into **Applications**, eject the disk image, then open Sokgi from Applications.

## 2. Download a speech model

Select **Download Cohere Transcribe 2 Nano** on the welcome screen. Allow about 500 MB for the download. Sokgi also installs a small model that detects pauses in speech.

Wait for **Ready to transcribe locally**. Once the models are installed, you can record and transcribe offline.

## 3. Record a voice memo

1. Press `⌘1` and select **Microphone** at the bottom of the window.
2. Click **Start recording** or press `⌘⇧R`. If macOS asks for microphone access, click **Allow**.
3. Say “Call the print shop tomorrow.” Pause briefly, then say “Ask when the posters will be ready.” Watch the preview settle into separate lines.
4. Press `⌘⇧R` again to stop. Sokgi saves the audio and transcript on your Mac.

## 4. Check the text

Click a timestamp to listen from that point. Click the words you want to correct, edit them, then click outside the line to save. When you’re done editing, press `Space` to play or pause.

## 5. Export your work

Press `⌘E`, choose a format, and pick a destination folder.

- **Export as Markdown (.md)** saves the transcript with timestamps and session notes. Choose this for meeting minutes or a voice memo.
- **Export as Subtitles (.srt)** saves timed captions for a video editor.

## Next steps

- [Record both sides of an online meeting](/guides/system-audio-macos/)
- [Choose a model for a different language](/guides/models-and-gguf/)
- [Keep or remove hesitations and repeated words](/explanation/clean-vs-verbatim/)
