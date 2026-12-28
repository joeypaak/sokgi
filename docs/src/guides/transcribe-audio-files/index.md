---
title: Transcribe a file
description: Transcribe an audio or video file on your computer, and try a different model on a saved recording.
---

# Transcribe a file

Sokgi transcribes files on your computer without sending them anywhere. On Windows, press `Ctrl` instead of `⌘`.

## Turn a file into text

Sokgi runs one transcription at a time. Finish your live recording or the current transcription before starting another. If you select several files, Sokgi processes them in order.

1. Press `⌘2` to open **Import audio files**.
2. Click **Choose audio file** and pick one or more files, or drop them onto the window.
3. Wait while Sokgi reads the file (**Decoding audio...**) and transcribes it (**Transcribing locally...**).

Sokgi reads WAV, MP3, M4A, AAC, FLAC, and OGG files, and the sound of MP4 and MOV videos. On a Mac, it also reads AIFF and CAF.

If none of the files you drop are supported, Sokgi lists the formats available on your computer.

When it finishes, Sokgi opens the new session. You can search it, correct it, or export it with `⌘E`. If names or terms are often wrong, [teach Sokgi your words](/guides/my-words/).

If Sokgi saves only the transcript, keep your original file. You can still search and edit the text. To restore playback, check free disk space and import the original again.

## Transcribe a session again

If a session still has its audio, you can run it through another model, language, or transcript style. The new text replaces the old one, so export any edits you want to keep with `⌘E` first.

1. Open the session, then open **Session settings** in the bar at the bottom.
2. Change the **Local model**. For TinyASR or Apple Speech, choose the pack for the language you hear. For other models, select **Language** separately. Cohere and KoASR also offer **Transcript style**. In [conversation mode](/guides/conversation-mode/), speakers keep their names.
3. Click **Re-transcribe audio**, then **Confirm**. If the model isn't on your computer yet, Sokgi offers to download it.
