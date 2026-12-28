# Sokgi

Sokgi turns speech from the microphone, system audio, or audio files into text on the user's own device.

## Apps

**Sokgi**:
The windowed app for macOS and Windows. Version 2 is written in Go with Wails.

**Sokgi 1**:
The earlier Tauri + Rust app (identifier `com.sokgi.app`). Sokgi does not read its data.
_Avoid_: legacy app, old app (in user-facing text)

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
A speech recognition system the user can install and transcribe with, such as Cohere Transcribe 2 Nano or Qwen3-ASR 1.7B. Sokgi keeps one **Quant** per downloadable **Model**. TinyASR and Apple Speech each appear as one **Model**. A session uses the pack for the selected language. macOS manages Apple Speech without a **Quant** choice. Sokgi offers no Whisper Models (see ADR 0007).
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
The **Model** a new session transcribes with unless the user picks another. The user can choose it during **Onboarding** or in Settings. If it is still unset, the first speech **Model** downloaded through Sokgi becomes the default.

**Onboarding**:
The four steps a new user sees at the first start: welcome, choosing a **Model**, a **Sound check** and a first recording. Someone without a **Model** who skipped it is offered one in an empty **Session**.
_Avoid_: Introduction, setup wizard, tutorial

**Sound check**:
Listening without recording, to show that sound arrives.

**Tip**:
A short explanation next to what it is about. Each one shows once, and only to users who saw the **Onboarding**.
_Avoid_: Coach mark, tour

## Transcription

**Mode**:
What a **Session** shows. **Transcription mode** shows only the text, each **Segment** with its time. **Conversation mode** also shows who says what. The user picks one per **Session**, and a default in the settings.
_Avoid_: Speaker mode, diarization (in user-facing text)

**Speaker**:
One voice in a **Session**, numbered in the order in which they are first heard: Speaker 1, Speaker 2. The user can give a **Speaker** a name. Two **Speakers** with the same name are shown as one person.
_Avoid_: Participant, user, voice ID

**Turn**:
A stretch of time in which one **Speaker** talks. **Turns** can overlap. They come from the speaker model and are not saved; a **Segment** gets the **Speaker** who talks most during it.

**My words**:
The names and terms the user wants spelled right, each for one **Session** or for all. Some **Models** get them as hints. **Heard as** lists the wrong spellings of a word, which are replaced with every **Model**.
_Avoid_: Dictionary, vocabulary, custom words, prompt

**Clean mode**:
A transcript style that drops filler words and false starts. Only some **Models** support it; the opposite is **Verbatim**.

**Verbatim**:
A transcript style that keeps every spoken word, including fillers and repetitions.

**Live draft**:
The provisional text shown during live transcription, replaced each time the recent audio is transcribed again, until it is committed.

**Commit**:
Turning finished sentences of the **Live draft** into permanent **Segments**. A sentence is finished when the model still ends it at a pause after hearing what comes next, or after 3 seconds of silence. In **Conversation mode** it also ends where another **Speaker** begins. A sentence longer than 30 seconds is cut.

**Settle**:
The short animation in which a just-committed **Segment** changes from draft gray into ink.
