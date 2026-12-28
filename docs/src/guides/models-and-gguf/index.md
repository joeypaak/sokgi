---
title: Choose a speech model
description: Compare Sokgi's speech models and choose Standard or Compact quality.
---

# Choose a speech model

**KoASR Nano 450M** appears first when either the app language or the transcription language is Korean. Otherwise, **Cohere Transcribe 2 Nano** appears first. If names or technical terms often come out wrong, [try the same recording again](/guides/transcribe-audio-files/) with the larger **Cohere Transcribe 2**. For other languages, try **Qwen3-ASR**, which covers 30.

If the same few names or terms keep coming out wrong, [teach Sokgi your words](/guides/my-words/). That works with every model.

## On a slower computer

If Sokgi warns that a model may slow down your computer, try **TinyASR**. You can also close other apps or choose **Compact** where available. The warning is an estimate. You can still use the model.

Sokgi checks available memory locally. On Windows it also considers the processor and the graphics card selected for the model. A warning can change when you switch quality or return to Sokgi after closing other apps.

- **[TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)** runs on the processor on Mac and Windows. One download installs Korean and English (about 68 MB total). The graphics setting has no effect on TinyASR.
- **Apple Speech** appears on supported Macs running macOS 26 or later. Choose **Download** if the language is missing. macOS manages these files and shares them with other apps, so Sokgi has no Delete button for them.

In **Settings → Models**, click **Download** once for either engine. Sokgi installs the missing Korean and English packs, subject to availability on your Mac for Apple Speech. In session or import settings, choose **Korean** or **English** under **Language**. Both engines work offline in the selected language. Choose another model for automatic language detection.

## Compare models

| Model | Standard download | Compact download | Clean / Verbatim | Best for |
| --- | --- | --- | --- | --- |
| TinyASR | About 68 MB | — | No | Computers without a dedicated graphics card |
| Apple Speech | Managed by macOS | — | No | Using system speech packs on macOS 26 or later |
| Cohere Transcribe 2 Nano | 503 MB | 319 MB | Yes | Live notes in Korean or English |
| Cohere Transcribe 2 | 2.19 GB | 1.31 GB | Yes | Interviews where accuracy matters more than speed |
| KoASR Nano 450M | 503 MB | — | Yes | Korean lectures or meetings with English terms |
| Qwen3-ASR 0.6B | 811 MB | 658 MB | No | Recordings in other languages on a smaller download |
| Qwen3-ASR 1.7B | 2.03 GB | 1.23 GB | No | Accurate transcripts of recordings in other languages |

Your first download from Hugging Face also installs Silero VAD (about 1 MB), which detects when you start and stop speaking.

[Conversation mode](/guides/conversation-mode/) uses one more model, Nemotron 3 Diarization (104 MB), to tell speakers apart. Sokgi downloads it when you first choose that mode.

## Choose Standard or Compact

For Cohere and Qwen3-ASR you can choose between two qualities:

- **Standard** is the full-accuracy file.
- **Compact** is a smaller file of the same model. In the model publisher's English tests it is about as accurate as Standard, but it has not been tested as thoroughly in other languages.

Choose Compact if disk space is tight. If most of your recordings are in Korean or another language besides English, and accuracy matters most, keep Standard.

Only one quality of each model is installed at a time.

## Install, switch, or remove a model

1. Open **Settings** (`⌘,`, or `Ctrl+,` on Windows) → **Models**.
2. Under the model you want, choose **Standard** or **Compact** if available, then click **Download**. You can cancel a download at any time.
3. To change the quality of an installed model, choose the other option and click **Switch to Compact** (or **Switch to Standard**). Sokgi removes the old file only after the new one has downloaded and been verified, so a cancelled switch keeps your current model working. Your sessions and default model are unaffected.
4. Click **Delete** to remove a file downloaded by Sokgi. macOS manages Apple Speech packs separately.

### If the chosen model isn't downloaded

When you transcribe a file or re-transcribe a session with a model that isn't on your computer, Sokgi asks whether to download it or to use one you have. If you leave that window open during the download, Sokgi goes on by itself afterwards.

If a compatible model is installed, recording starts with it and Sokgi tells you which one. For example, Apple Speech for Korean can take the place of a missing Korean TinyASR pack.

## Use a graphics card on Windows

A graphics card can speed up Cohere, KoASR and Qwen3-ASR. Sokgi works with NVIDIA, AMD and Intel cards that support Vulkan. Keep the driver up to date. TinyASR always runs on the processor.

Under **Settings** (`Ctrl+,`) → **Models** → **Run models on**, choose:

- **Automatic**: a dedicated graphics card if the PC has one with enough memory, and otherwise the processor.
- **The name of a graphics chip**: also one inside the processor. Newer ones can be faster than the processor, older ones are often slower.
- **Processor**: if the text looks wrong or Sokgi has problems with your card.

If the card fails, Sokgi continues on the processor by itself. The setting doesn't appear if Sokgi finds no graphics chip it can use, or on a Mac.

## Where the models come from

TinyASR uses [Telegram’s language packs](https://huggingface.co/TelegramMessenger/TinyASR/tree/7a22af6ecb5b28aab96afb92be6b528b079a4d7d/models) (`.tzf.gz`, GPL-3.0). Apple supplies the Apple Speech packs through macOS.

The developer of KoASR Nano, [minpeter](https://huggingface.co/minpeter), publishes its GGUF file. The other GGUF files come from [handy-computer](https://huggingface.co/handy-computer), the developers of `transcribe.cpp`. Sokgi downloads files from a specific revision on Hugging Face and checks each file’s size and SHA-256 before installing it.

| Model | Original model | GGUF files (pinned commit) | Standard | Compact | License |
| --- | --- | --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | [CohereLabs/cohere-transcribe-2.0-nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) | [handy-computer/cohere-transcribe-2.0-nano-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf) (`e964315`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| Cohere Transcribe 2 | [CohereLabs/cohere-transcribe-2.0](https://huggingface.co/CohereLabs/cohere-transcribe-2.0) | [handy-computer/cohere-transcribe-2.0-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf) (`c5ee570`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| KoASR Nano 450M | [minpeter/koasr-nano-450m](https://huggingface.co/minpeter/koasr-nano-450m) | [minpeter/koasr-nano-450m-gguf](https://huggingface.co/minpeter/koasr-nano-450m-gguf) (`f052263`) | `Q8_0` | — | Apache-2.0 |
| Qwen3-ASR 0.6B | [Qwen/Qwen3-ASR-0.6B](https://huggingface.co/Qwen/Qwen3-ASR-0.6B) | [handy-computer/Qwen3-ASR-0.6B-gguf](https://huggingface.co/handy-computer/Qwen3-ASR-0.6B-gguf) (`7e7c69a`) | `Q8_0` | `Q6_K` | Apache-2.0 |
| Qwen3-ASR 1.7B | [Qwen/Qwen3-ASR-1.7B](https://huggingface.co/Qwen/Qwen3-ASR-1.7B) | [handy-computer/Qwen3-ASR-1.7B-gguf](https://huggingface.co/handy-computer/Qwen3-ASR-1.7B-gguf) (`0e0a596`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| Silero VAD v6.2 | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) | [handy-computer/silero-vad-v6.2-gguf](https://huggingface.co/handy-computer/silero-vad-v6.2-gguf) (`a9b2d61`) | `F32` | — | MIT |
| Nemotron 3 Diarization | [nvidia/Nemotron-3-Diarization](https://huggingface.co/nvidia/Nemotron-3-Diarization) | [handy-computer/Nemotron-3-Diarization-gguf](https://huggingface.co/handy-computer/Nemotron-3-Diarization-gguf) (`dfb4385`) | `Q8_0` | — | OpenMDW-1.1 |

File names include the model name and quant, for example `Qwen3-ASR-1.7B-Q4_K_M.gguf`. `Q8_0` keeps about 8 bits per weight, while `Q6_K` and `Q4_K_M` keep about 6 and 4. In **Settings** → **Models**, **Model card** opens the original model's page and **GGUF files** opens the repository Sokgi downloads from.
