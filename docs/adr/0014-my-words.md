# My words are hints first, and replacements after

Speech models misspell names and terms: "Dockling" for Docling, "해파린" for 헤파린. The user can write such words down for one Session, or for all, and say how they get misheard. Sokgi uses the list twice:

1. **Before**, models that can take a vocabulary get the words as hints. Of ours, only Qwen3-ASR can.
2. **After**, the misheard spellings are replaced. That works with every Model, also with Cohere, our main one.

Both happen in one place, `words.Transcriber`, which stands between the speech model and everything that uses it. So recording, Import and re-transcribing get corrected text without knowing about it, and so does the Live draft: a word doesn't change its spelling when a line is committed. The list is read again each time, so a word that is added during a recording counts at once.

With 14 short spoken sentences (computer voices, Korean and English), hints raised the number of right terms from 7 to 14 of 16 with Qwen3-ASR 0.6B, and from 6 to 15 with 1.7B. Wrong characters went down from 5.8% to 2.6%, and from 6.1% to 0.3%. Six hints that had nothing to do with the sentences did little harm (6.6% and 4.6%).

Hints are a plain list and not instructions. In a test, "Always write Docling, never Dockling." made Qwen3-ASR 1.7B write "Dockling", which it had spelled right without any help. The model doesn't obey. It only becomes more likely to write what it has read.

Rules for replacing:

- Only whole words: "Sean" is not found in "seance".
- A Korean noun has its ending attached, so more may follow: "해파린을" becomes "헤파린을". For wrong spellings of one or two syllables it has to be a known ending, or else "해파" would be found in "해파리".
- The ending is adapted to the new word: "민준은" becomes "민수는".
- A text is gone through once, so one replacement never sets off another.

Small models sometimes write down their hints when there is little to hear. If all of them show up one after the other, Sokgi listens again without hints.

## Considered Options

- **A text in the user's own words** ("This is a lecture about…"): worked about as well as a list, but invites instructions, which do harm.
- **A second language model that corrects the text**: could do more, but needs much more memory and time, and could change things that were right.
- **One list for everything**: simpler, but hints that don't belong to a recording can cause mistakes. With only "Docling" as a hint, Qwen3-ASR 1.7B once wrote "편환" instead of "변환".

## Consequences

- Hints can also cause mistakes, above all in the small model: Qwen3-ASR 0.6B wrote "피브린ogen" for 피브리노겐 when "fibrinogen" was in the list. So words should be written the way they are wanted in the text.
- Text that was there before stays as it is. **Correct this session** applies the replacements to it, and can be undone. Hints need a new transcription.
- The table `words` is an addition that Sokgi 2.0 and 2.1 ignore, not a migration.
