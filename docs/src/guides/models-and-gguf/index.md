---
title: Choose a speech model
description: Download curated GGUF models in Settings → Models or import your own local .gguf speech-to-text models.
---

# Choose a speech model

Start with **Cohere Transcribe 2 Nano** for Korean or English meetings. If names or technical terms often come out wrong, [try the same recording again](/guides/transcribe-audio-files/) with the larger **Cohere Transcribe 2**. For a wider range of languages, try **Whisper Large v3 Turbo**.

## Compare models

| Model | Download size | Clean / Verbatim | Best for |
| --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | About 530 MB | Yes | Live notes in Korean or English |
| Cohere Transcribe 2 | About 2.35 GB | Yes | Interviews where accuracy matters more than speed |
| Whisper Large v3 Turbo | About 874 MB | No | Recordings in a wider range of languages (99 supported) |

Your first download includes Silero VAD (about 2 MB), which detects when you start and stop speaking.

## Install or remove a model

1. Open **Settings** (`⌘,`) → **Models**.
2. Click **Download** next to the model you want. You can cancel an in-progress download at any time.
3. To reclaim disk space later, click **Delete** next to an installed model.

## Import a custom local `.gguf` file

If you have a compatible `.gguf` model on disk:

1. Open **Settings** (`⌘,`) → **Models**.
2. Click **Import local .gguf** and select a `.gguf` file.
3. Sokgi copies the file into its local models directory and registers it as a custom model.

> **Note:** Only `.gguf` files are accepted. If the filename contains `cohere`, Sokgi automatically enables **Clean / Verbatim** transcript mode support for that model.
