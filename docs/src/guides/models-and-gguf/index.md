---
title: Choose a speech model
description: Compare Sokgi's speech models and choose Standard or Compact quality.
---

# Choose a speech model

**KoASR** appears first when either the app language or the transcription language is Korean. Otherwise, **Fast** appears first. If names or technical terms often come out wrong, [try the same recording again](/guides/transcribe-audio-files/) with **All-rounder**. A download icon on the right means the model needs to be downloaded before use.

If the same few names or terms keep coming out wrong, [teach Sokgi your words](/guides/my-words/). That works with every model.

## On a slower computer

If Sokgi warns that a model may slow down your computer, try **Tiny**. You can also close other apps or choose **Compact** where available. The warning is an estimate. You can still use the model.

Sokgi checks available memory locally. On Windows it also considers the processor and the graphics card selected for the model. A warning can change when you switch quality or return to Sokgi after closing other apps.

**Tiny** ([TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)) runs on the processor on Mac and Windows. One download installs Korean and English (about 68 MB total). The graphics setting has no effect on it.

In **Settings → Models**, download **Tiny** once for both languages. Choose **Korean** or **English** under **Language** in session or import settings. Choose another model for automatic language detection.

## Compare models

| Model | Standard download | Compact download | Clean / Verbatim | Best for |
| --- | --- | --- | --- | --- |
| **Tiny** (TinyASR) | About 68 MB | — | No | Slower computers or PCs without a dedicated graphics card (Korean or English) |
| **Fast** (Cohere Transcribe 2 Nano) | 503 MB | 319 MB | Yes | Fast live notes in Korean or English |
| **All-rounder** (Cohere Transcribe 2) | 2.19 GB | 1.31 GB | Yes | Highest accuracy across 14 languages, or interviews where accuracy matters more than speed |
| **KoASR** (KoASR Nano 450M) | 503 MB | — | Yes | Korean lectures or meetings with English names and technical terms |

Your first download from Hugging Face also installs Silero VAD (about 1 MB), which detects when you start and stop speaking.

After the first speech model finishes downloading, Sokgi automatically downloads Nemotron 3 Diarization (104 MB) for [Conversation mode](/guides/conversation-mode/). You can start transcribing while it downloads.

## Choose Standard or Compact

Both **All-rounder** and **Fast** offer two qualities:

- **Standard** is the full-accuracy file.
- **Compact** is a smaller file of the same model. In the model publisher's English tests it is about as accurate as Standard, but it has not been tested as thoroughly in other languages.

Choose Compact if disk space is tight. If most of your recordings are in Korean or another language besides English, and accuracy matters most, keep Standard.

Only one quality of each model is installed at a time.

## Install, switch, or remove a model

1. Open **Settings** (`⌘,`, or `Ctrl+,` on Windows) → **Models**.
2. Under the model you want, choose **Standard** or **Compact** if available, then click **Download**. You can cancel a download at any time.
3. To change the quality of an installed model, choose the other option and click **Switch to Compact** (or **Switch to Standard**). Sokgi removes the old file only after the new one has downloaded and been verified, so a cancelled switch keeps your current model working. Your sessions and default model are unaffected.
4. Click **Delete** to remove a file downloaded by Sokgi.

### If the chosen model isn't downloaded

When you transcribe a file or re-transcribe a session with a model that isn't on your computer, Sokgi asks whether to download it or to use one you have. If you leave that window open during the download, Sokgi goes on by itself afterwards.

If you press **Record** with a missing model, the microphone stays off until you choose:

- **Download** starts recording when the download finishes if you leave the dialog open. If the download is already in progress, choose **Record when ready**.
- **Use** followed by an installed model’s name switches this session to that model and starts recording.
- **Cancel** keeps your selection and leaves the microphone off. **Close** during a download lets the download finish without recording.

## Use a graphics card on Windows

A graphics card can speed up **Fast**, **All-rounder**, and **KoASR**. Sokgi works with NVIDIA, AMD and Intel cards that support Vulkan. Keep the driver up to date. **Tiny** always runs on the processor.

Under **Settings** (`Ctrl+,`) → **Models** → **Run models on**, choose:

- **Automatic**: a dedicated graphics card if the PC has one with enough memory, and otherwise the processor.
- **The name of a graphics chip**: also one inside the processor. Newer ones can be faster than the processor, older ones are often slower.
- **Processor**: if the text looks wrong or Sokgi has problems with your card.

If the card fails, Sokgi continues on the processor by itself. The setting doesn't appear if Sokgi finds no graphics chip it can use, or on a Mac.

## Where the models come from

TinyASR uses [Telegram’s language packs](https://huggingface.co/TelegramMessenger/TinyASR/tree/7a22af6ecb5b28aab96afb92be6b528b079a4d7d/models) (`.tzf.gz`, GPL-3.0).

The developer of KoASR Nano, [minpeter](https://huggingface.co/minpeter), publishes its GGUF file. The other GGUF files come from [handy-computer](https://huggingface.co/handy-computer), the developers of `transcribe.cpp`. Sokgi downloads files from a specific revision on Hugging Face and checks each file’s size and SHA-256 before installing it.

| Model | Original model | GGUF files (pinned commit) | Standard | Compact | License |
| --- | --- | --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | [CohereLabs/cohere-transcribe-2.0-nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) | [handy-computer/cohere-transcribe-2.0-nano-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf) (`e964315`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| Cohere Transcribe 2 | [CohereLabs/cohere-transcribe-2.0](https://huggingface.co/CohereLabs/cohere-transcribe-2.0) | [handy-computer/cohere-transcribe-2.0-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf) (`c5ee570`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| KoASR Nano 450M | [minpeter/koasr-nano-450m](https://huggingface.co/minpeter/koasr-nano-450m) | [minpeter/koasr-nano-450m-gguf](https://huggingface.co/minpeter/koasr-nano-450m-gguf) (`f052263`) | `Q8_0` | — | Apache-2.0 |
| Silero VAD v6.2 | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) | [handy-computer/silero-vad-v6.2-gguf](https://huggingface.co/handy-computer/silero-vad-v6.2-gguf) (`a9b2d61`) | `F32` | — | MIT |
| Nemotron 3 Diarization | [nvidia/Nemotron-3-Diarization](https://huggingface.co/nvidia/Nemotron-3-Diarization) | [handy-computer/Nemotron-3-Diarization-gguf](https://huggingface.co/handy-computer/Nemotron-3-Diarization-gguf) (`dfb4385`) | `Q8_0` | — | OpenMDW-1.1 |

File names include the model name and quant, for example `cohere-transcribe-2.0-nano-Q4_K_M.gguf`. `Q8_0` keeps about 8 bits per weight, while `Q4_K_M` keeps about 4. In **Settings** → **Models**, **Model card** opens the original model's page and **GGUF files** opens the repository Sokgi downloads from.
