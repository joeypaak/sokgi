---
title: Clean vs. Verbatim Transcripts
description: Understanding Cohere Transcribe 2's Clean and Verbatim transcript styles and when to use each.
---

Cohere Transcribe 2 models (`cohere-transcribe-2-nano` and `cohere-transcribe-2`) natively support two output styles controlled by `transcribe.cpp`: `TranscriptStyle::Clean` and `TranscriptStyle::Verbatim`.

In Sokgi, this setting is stored per session as `transcript_mode` (`"clean"` or `"verbatim"`) and mapped directly to `RunOptions.transcript_style` during both live recording and file transcription.

## How the two styles differ

| Aspect | Clean (`TranscriptStyle::Clean`) | Verbatim (`TranscriptStyle::Verbatim`) |
| --- | --- | --- |
| **Filler words** | Removes hesitations and fillers (e.g., *um*, *uh*, *like*, *어*, *음*, *그*) | Preserves fillers and hesitations as spoken |
| **False starts & repetitions** | Smooths out self-corrections and repeated words | Keeps false starts, stutters, and repetitions |
| **Punctuation & formatting** | Produces readable, publication-ready sentences | Reflects raw spoken phrasing |
| **Best suited for** | Meeting notes, lectures, interviews, quick summaries | Legal/compliance records, UX research, linguistics, verbatim quotes |

:::note
Clean vs. Verbatim is supported by **Cohere Transcribe 2 Nano** and **Cohere Transcribe 2** (`supportsCleanMode: true`). Models like **Whisper Large v3 Turbo** ignore the style toggle and always output their standard transcription format.
:::

## Practical guidance by language

### Korean speech

- **Use Clean** for team meetings, lectures, and voice memos. Spoken Korean frequently contains discourse fillers (*어*, *음*, *그니까*, *약간*, *이제*), and Clean mode removes them without altering the core meaning or honorifics.
- **Use Verbatim** when analyzing speaker hesitation, conducting qualitative user interviews, or capturing exact phrasing where pauses and fillers carry nuance.

### English speech

- **Use Clean** for standups, podcasts, and technical discussions. It strips fillers (*um*, *uh*, *you know*) and normalizes punctuation so transcripts can be pasted directly into docs.
- **Use Verbatim** for legal depositions, broadcast subtitling, or quoting speakers word-for-word.

### Korean–English code-switched speech

Technical and workplace conversations in Korea often mix Korean grammar with English terms (e.g., *"API 리스폰스 타임이 너무 길어서 캐싱을 붙여야 해요"*).

- Set the session language to **Auto-detect** (or **Korean** if the sentence structure is predominantly Korean) and start with **Clean** mode. Clean mode keeps English technical terms intact while removing bilingual hesitation markers.
- If you notice a domain-specific English term or acronym being over-normalized, switch the session to **Verbatim** and run **Re-transcribe** on the saved audio—Sokgi keeps the original audio file so you can compare both styles on the same recording without re-recording.
