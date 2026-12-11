---
title: Manage Models and Custom GGUF Files
description: Download curated GGUF models in Settings → Models or import your own local .gguf speech-to-text models.
---

Sokgi runs quantized GGUF models locally using `transcribe.cpp` (`ggml` + Metal). You can download curated models directly in the app or import your own `.gguf` files.

## Curated models

Open **Settings** (`⌘,`) and go to the **Models** tab to view and download curated models:

| Model | Filename | Approx. size | Clean/Verbatim mode | Notes |
| --- | --- | --- | --- | --- |
| **Cohere Transcribe 2 Nano (Q8_0)** | `cohere-transcribe-2.0-nano-Q8_0.gguf` | ~500 MB | Yes | Recommended default. Fast 450M model with Korean & English support and word timestamps. |
| **Cohere Transcribe 2 (Q8_0)** | `cohere-transcribe-2.0-Q8_0.gguf` | ~2,350 MB | Yes | High-accuracy 2B model for Korean, English, and 14 languages. |
| **Whisper Large v3 Turbo (Q8_0)** | `whisper-large-v3-turbo-Q8_0.gguf` | ~874 MB | No | Multilingual 99-language Whisper model with fast Metal inference. |
| **Silero VAD v6.2 (F32)** | `silero-vad-v6.2-F32.gguf` | ~2 MB | N/A | Voice activity detector automatically downloaded with your first ASR model. |

### Download or delete a curated model

1. Open **Settings** (`⌘,`) → **Models**.
2. Click **Download** next to the model you want. You can cancel an in-progress download at any time.
3. To reclaim disk space later, click **Delete** next to an installed model.

## Import a custom local `.gguf` file

If you have a compatible `.gguf` model on disk:

1. Open **Settings** (`⌘,`) → **Models**.
2. Click **Import local GGUF** and select a `.gguf` file.
3. Sokgi copies the file into its local models directory and registers it as a custom model (`custom:<filename>`).

> **Note:** Only `.gguf` files are accepted. If the filename contains `cohere`, Sokgi automatically enables **Clean / Verbatim** transcript mode support for that model.
