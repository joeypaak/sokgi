# A Segment ends where a sentence ends, judged with what comes after it

Speech models end almost everything they hear with a period, also when the speaker only stopped to think. Sokgi used to commit a Segment at every 0.7-second pause, so one sentence often became two that both looked finished. Now a pause only marks a possible end. The audio stays, the model hears it again together with what is said next, and the Segment is committed only if the sentence end is still there. The code is in `internal/segmenter`, and live recording, Import and Re-transcribe all use it.

In a test with synthetic Korean and English speech, this was right at 64 of 64 pauses (16 pauses, 4 models). Trusting the period of the piece on its own was right at 24 of 64. Hearing whole sentences also made the models mishear less.

## Considered Options

- **Wait longer before a commit**: people who think for two seconds would still be split, and everyone else would wait.
- **Remove the period when the next piece seems to continue**: needs grammar rules for each language, and the model still hears only half a sentence.
- **Join Segments afterwards with a language model**: another model to download, and committed text would change again.

## Consequences

- Text stays a Live draft for longer: until about 1.5 seconds into the next sentence, or 3 seconds of silence.
- The same audio is transcribed more than once, so an Import takes about 2 to 3 times as long as before.
- Stopping for more than 3 seconds in the middle of a sentence still splits it.
