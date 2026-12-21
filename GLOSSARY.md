# Sokgi

Sokgi turns speech from the microphone, system audio, or audio files into text on the user's own device.

## Apps

**Desktop app**:
The windowed Sokgi app for macOS, Linux and Windows.

**Terminal app**:
The `sokgi` command, covering both its full-screen interface and its subcommands.
_Avoid_: TUI, CLI (in user-facing text)

**Mobile app**:
A Sokgi app for iOS and Android. Dropped in 1.2 and removed from the repository; the last version is in git history before the cross-platform merge.

## Sessions

**Session**:
One transcript, together with its saved audio and notes.
_Avoid_: Recording, transcript, document

**Segment**:
One timestamped line of a **Session**'s transcript.
_Avoid_: Line, chunk, utterance

**Audio source**:
Where live audio comes from: Microphone, System audio, or Both.
_Avoid_: Input, device

**Import**:
Transcribing an existing audio file into a new **Session**.
_Avoid_: Upload

## Models

**Model**:
A speech recognition system the user can install and transcribe with, such as Cohere Transcribe 2 Nano or Qwen3-ASR 1.7B. Each **Model** is installed as exactly one **Quant** at a time.
_Avoid_: Engine, ASR, GGUF (when meaning the model itself)

**Quant**:
One of a **Model**'s downloadable precision levels, which trade file size for accuracy. Sokgi offers at most two per **Model**: **Standard** and **Compact**.
_Avoid_: Quantization level, variant, precision, size option

**Standard**:
The full-accuracy **Quant** of a **Model**.

**Compact**:
A smaller **Quant** of a **Model**, offered only when its accuracy is close enough to **Standard**.
_Avoid_: Lite, small, Q4

**Default model**:
The **Model** a new session transcribes with unless the user picks another. There is none until the user chooses one during **Model onboarding**.

**Model onboarding**:
The first-run prompt where a user with no installed **Model** picks a **Model** and its **Quant** to download, and makes it the **Default model**.
_Avoid_: Setup wizard, recommendation popup

## Transcription

**Clean mode**:
A transcript style that drops filler words and false starts. Only some **Models** support it; the opposite is **Verbatim**.

**Verbatim**:
A transcript style that keeps every spoken word, including fillers and repetitions.

**Live draft**:
The provisional text shown during live transcription, replaced each time the recent audio is transcribed again, until it is committed.
