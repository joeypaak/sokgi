# Conversation mode: a second model tells the speakers apart

A Session has one of two Modes. Transcription mode is Sokgi as it was. Conversation mode also shows who says what. For that, Sokgi runs a second model next to the speech model: NVIDIA's Nemotron 3 Diarization (104 MB, OpenMDW-1.1), which transcribe.cpp supports. It knows voices, not words, so it has no language setting and works with every speech Model. How accurate it is can differ between languages; NVIDIA publishes no results for Korean. It is downloaded the first time someone picks Conversation mode.

The two models listen to the same audio. Where another Speaker begins, the open Segment ends, so no Segment has two Speakers. After a recording, the speaker model listens to all of it again and corrects Speakers it got wrong, but never one that the user has set by hand.

The speaker model is also a second ear. The speech detector (Silero VAD) often misses quiet voices, and then their words were lost. In Conversation mode, speech is what either of the two hears.

Measured with a real 17-minute meeting of four people (AMI corpus, ES2004a, 2,519 words, one microphone mix) and Cohere Transcribe 2 Nano:

| | Transcription mode | Conversation mode |
| --- | --- | --- |
| Words wrong or missing | 26.2% | 16.2% |
| Words missing | 22.6% | 11.1% |
| Words in a line of the right Speaker | 76.5%* | 89.3% |

\* If each finished Segment were given to the Speaker who talks most in it.

The speaker model alone gives 88.9% of all words to the right person, also where people talk at the same time. That is the same live, 1.5 seconds after each word, as with the whole file. It takes 3 seconds for the 17 minutes.

## Considered Options

- **Sortformer v2.1**: also supported by transcribe.cpp, but at most 4 Speakers, and more errors in its publisher's tests (14.7% against 9.2%).
- **Always recognize Speakers**: another download and more work for people who record only themselves, and the plain view is better for a lecture.
- **Only label finished Segments**: simpler, but then a Segment often holds two people (76.5% right).

## Consequences

- At most 8 Speakers.
- Similar voices can be taken for one person, and one person for two. The user can say that a part was someone else, or give two Speakers the same name.
- Speakers are numbered per Session. Sokgi does not recognize a person from another Session.
- `segments.speaker` holds the number as text. Names and the Mode are in the new table `session_speakers`. It is not counted as a migration, so Sokgi 2.0 can still open the database.
- Continuing a Session first plays the speaker model a few seconds of everyone who spoke before, so that they keep their numbers.
