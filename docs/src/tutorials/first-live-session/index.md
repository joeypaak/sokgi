---
title: Your first recording
description: Install Sokgi, record a voice memo, correct the transcript, and export notes or subtitles.
---

# Your first recording

Start with a short voice memo. You’ll see the words appear as you speak, then save a copy you can share. Already have a recording? After installing a model, [import your file](/guides/transcribe-audio-files/) instead.

On Windows, press `Ctrl` instead of `⌘`, and `Shift` instead of `⇧`.

## 1. Install Sokgi

Download Sokgi and open it. See [Install Sokgi](/guides/install/) for the file to choose and what to do if macOS or Windows warns about it.

## 2. Download a speech model

Click **New Session**, then **Download Cohere Transcribe 2 Nano**. Allow about 500 MB for the download. Sokgi also installs a small model that detects pauses in speech.

Wait for **Ready to transcribe locally**. Once the models are installed, you can record and transcribe offline.

## 3. Record a voice memo

1. Press `⌘1` and select **Microphone** at the bottom of the window.
2. Click **Start recording** or press `⌘⇧R`. If macOS asks for microphone access, click **Allow**.
3. Say “Call the print shop tomorrow.” Pause briefly, then say “Ask when the posters will be ready.” Watch the sentences settle into separate lines.
4. Press `⌘⇧R` again to stop. Sokgi saves the audio and transcript on your computer.

A short pause in the middle of a sentence doesn't start a new line: Sokgi listens to what comes next before it decides that the sentence is over.

## 4. Check the text

Click a timestamp to listen from that point. Click the words you want to correct, edit them, then click outside the line to save. When you’re done editing, press `Space` to play or pause.

## 5. Export your work

Press `⌘E` and choose a format. The file goes to your Downloads folder, named after the session.

- **Export as Markdown (.md)** saves the transcript with timestamps and session notes. Choose this for meeting minutes or a voice memo.
- **Export as Subtitles (.srt)** saves timed captions for a video editor.
- **Export audio** saves a copy of the recording. It’s there when the session has audio.

To save somewhere else, open **Settings** (`⌘,`) → **General** → **Download location**. You can choose a folder, or have Sokgi ask every time.

## Next steps

- [Record both sides of an online meeting](/guides/system-audio-macos/)
- [Choose a model for a different language](/guides/models-and-gguf/)
- [Keep or remove hesitations and repeated words](/explanation/clean-vs-verbatim/)
