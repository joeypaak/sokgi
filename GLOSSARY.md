# Sokgi

Sokgi turns speech from the microphone, system audio, or audio files into text on the user's own device.

## Apps

**Sokgi**:
The windowed app for macOS, Linux and Windows. Version 2 is written in Go with Wails.

**Sokgi 1**:
The earlier Tauri + Rust app (identifier `com.sokgi.app`). Its data can be brought over once with **Bring over**.
_Avoid_: legacy app, old app (in user-facing text)

**Bring over**:
The one-time import of **Sokgi 1**'s Sessions, audio, settings and Models. Sessions and audio are copied, Models are moved, and the old folder stays as a backup.
_Avoid_: migrate, sync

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
A speech recognition system the user can install and transcribe with, such as Cohere Transcribe 2 Nano or Qwen3-ASR 1.7B. Each **Model** is installed as exactly one **Quant** at a time. Sokgi offers no Whisper Models (see ADR 0007).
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
The **Model** a new session transcribes with unless the user picks another. There is none until the first **Model** is downloaded, which then becomes the **Default model**.

**Model onboarding**:
The first-run state where a user with no installed **Model** is offered one to download.
_Avoid_: Setup wizard, recommendation popup

## Transcription

**Clean mode**:
A transcript style that drops filler words and false starts. Only some **Models** support it; the opposite is **Verbatim**.

**Verbatim**:
A transcript style that keeps every spoken word, including fillers and repetitions.

**Live draft**:
The provisional text shown during live transcription, replaced each time the recent audio is transcribed again, until it is committed.

**Commit**:
Turning the **Live draft** into permanent **Segments**, after a pause in speech or 18 seconds of continuous speech.

**Settle**:
The short animation in which a just-committed **Segment** changes from draft gray into ink.
