---
title: Clean vs. Verbatim Transcripts
description: Understanding Clean and Verbatim transcript styles in Cohere Transcribe 2 and KoASR Nano and when to use each.
---

# Clean vs. Verbatim Transcripts

If you say “Um, let’s meet on Friday, Friday morning,” **Clean** might produce “Let’s meet on Friday morning.” **Verbatim** keeps the hesitation and repeated word.

Choose **Session settings** → **Transcript style** with **Cohere Transcribe 2 Nano**, **Cohere Transcribe 2**, or **KoASR Nano 450M**. **Qwen3-ASR**, **TinyASR** and **Apple Speech** use their own formatting.

## How the two styles differ

| Aspect | Clean | Verbatim |
| --- | --- | --- |
| **Filler words** | Removes hesitations and fillers (e.g., *um*, *uh*, *like*, *어*, *음*, *그*) | Preserves fillers and hesitations as spoken |
| **False starts & repetitions** | Smooths out self-corrections and repeated words | Keeps false starts, stutters, and repetitions |
| **Punctuation & formatting** | Produces readable, publication-ready sentences | Reflects raw spoken phrasing |
| **Best suited for** | Meeting notes, lectures, interviews, quick summaries | Legal/compliance records, UX research, linguistics, verbatim quotes |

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
- If you notice a domain-specific English term or acronym being over-normalized, export the current text, switch to **Verbatim**, and [transcribe the saved audio again](/guides/transcribe-audio-files/). Compare the new text with your export.
