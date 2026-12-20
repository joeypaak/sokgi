---
title: Choose a speech model
description: Compare Sokgi's speech models, choose Standard or Compact quality, and import your own local .gguf models.
---

# Choose a speech model

Start with **Cohere Transcribe 2 Nano** for Korean or English meetings. If names or technical terms often come out wrong, [try the same recording again](/guides/transcribe-audio-files/) with the larger **Cohere Transcribe 2**. For other languages, try **Qwen3-ASR** (30 languages) or **Whisper Large v3 Turbo** (99 languages).

## Compare models

| Model | Standard download | Compact download | Clean / Verbatim | Best for |
| --- | --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | 503 MB | 319 MB | Yes | Live notes in Korean or English |
| Cohere Transcribe 2 | 2.19 GB | 1.31 GB | Yes | Interviews where accuracy matters more than speed |
| Qwen3-ASR 0.6B | 811 MB | 658 MB | No | Recordings in other languages on a smaller download |
| Qwen3-ASR 1.7B | 2.03 GB | 1.23 GB | No | Accurate transcripts of recordings in other languages |
| Whisper Large v3 Turbo | 845 MB | — | No | Languages the other models don't cover |

Your first download also installs Silero VAD (about 1 MB), which detects when you start and stop speaking.

Qwen3-ASR gives one timestamp for each passage of up to 30 seconds, not for each sentence. Choose a Cohere model if you need to jump to an exact sentence in the recording.

## Choose Standard or Compact

Most models come in two qualities:

- **Standard** is the full-accuracy file.
- **Compact** is a smaller file of the same model. In the model publisher's English tests it is about as accurate as Standard, but it has not been tested as thoroughly in other languages.

Choose Compact if disk space is tight. If most of your recordings are in Korean or another language besides English, and accuracy matters most, keep Standard.

Only one quality of each model is installed at a time.

## Install, switch, or remove a model

1. Open **Settings** (`⌘,`) → **Models**.
2. Under the model you want, choose **Standard** or **Compact**, then click **Download**. You can cancel a download at any time.
3. To change the quality of an installed model, choose the other option and click **Switch to Compact** (or **Switch to Standard**). Sokgi removes the old file only after the new one has downloaded and been verified, so a cancelled switch keeps your current model working. Your sessions and default model are unaffected.
4. To reclaim disk space, click **Delete** next to an installed model.

## Import a custom local `.gguf` file

If you have a compatible `.gguf` model on disk:

1. Open **Settings** (`⌘,`) → **Models**.
2. Click **Import local .gguf** and select a `.gguf` file.
3. Sokgi copies the file into its local models directory and registers it as a custom model.

> **Note:** Only `.gguf` files are accepted. If the filename contains `cohere`, Sokgi automatically enables **Clean / Verbatim** transcript mode support for that model.
