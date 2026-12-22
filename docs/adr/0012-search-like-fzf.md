# Search works like fzf, in memory

The search window (⌘K) gave every whole transcript to cmdk, whose fuzzy matching is made for short names. Typing "Settings" with 41 sessions froze the app for up to 2.7 seconds per letter, and found 15 sessions of which one had the word. Now Go searches, with the matching code of [fzf](https://github.com/junegunn/fzf) (MIT), and the window only shows the results. The code is in `internal/search`.

When the window opens, all titles, lines and notes are read into memory (2 ms for 41 sessions). Each line is matched on its own, on all processor cores: 100 sessions of one hour take less than 30 ms per letter.

Three rules differ from the fzf command, because a transcript is prose and not a list of file names:

- The word itself always ranks above its letters with others in between.
- In lines, the letters have to be in one word. In titles and commands they may be spread out.
- Two letters have to be together, except in Korean: "보복" finds "보건복지부". With 2,525 two-syllable searches in real sessions, this added 0.13 sessions to a search on average.

To fzf a Korean syllable is one letter, so a half-typed word ("녹으" for "녹음") would find nothing, and first consonants ("ㄴㅇ") neither. `korean.go` adds both, but only for names: titles of Sessions and commands. In a transcript they would match nearly anything.

The same Korean word can be stored as syllables or as separate letters, which is common in file names on a Mac. Search joins both into syllables (Unicode NFC), and an Import does so for the new title. Titles saved before stay as they are.

## Considered Options

- **Only exact text**: simple and fast, but "stngs" finds nothing.
- **The full-text index in SQLite** (`search_index`): fast too, but it can't leave out letters or rank matches.
- **A JavaScript version of fzf**: no call to Go, but it would run on one core, in the thread that draws the window.

## Consequences

- Text that is added while the window is open is found the next time it opens.
- Letters may be missing, but not swapped: "recroding" doesn't find "recording".
- Nothing uses `search_index` any more. It stays for now, since removing it changes the database.
