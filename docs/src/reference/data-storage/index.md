---
title: Storage and SQLite schema
description: Where Sokgi 2 keeps its database, recordings, and models, and what the SQLite tables contain.
---

# Storage and SQLite schema

Sokgi keeps everything on your computer. It never uploads transcripts, recordings, or settings.

## Files

To open the data folder, go to **Settings** (`⌘,`, or `Ctrl+,` on Windows) → **General** → **Local data folder**.

```text
~/Library/Application Support/sh.paak.sokgi/
├── sokgi.db    # SQLite database
├── audio/      # Recordings (<session_id>.<m4a|flac|wav>)
├── models/     # Downloaded models
└── cache/      # Temporary files
```

On Windows, everything is in `%APPDATA%\sh.paak.sokgi`, except for the models: those are in `%LOCALAPPDATA%\sh.paak.sokgi\models`.

`models/` holds GGUF files and compressed TinyASR packs (`.tzf.gz`). macOS stores and manages Apple Speech packs separately.

Sokgi 1 used `~/Library/Application Support/com.sokgi.app/` (`%APPDATA%\com.sokgi.app` on Windows). Sokgi 2 doesn't change that folder.

## Tables

The database uses WAL mode and foreign keys. `PRAGMA user_version` holds the number of migrations that have run; see `internal/store/migrations.go`.

### `sessions`

One row per session.

| Column | Type | Description |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `kind` | `TEXT` | `live` or `import`. |
| `title` | `TEXT` | Name shown in the sidebar. |
| `pinned` | `INTEGER` | `1` if pinned, otherwise `0`. |
| `created_at`, `updated_at` | `TEXT` | RFC 3339 times in UTC. |
| `duration_sec` | `REAL` | Length of the audio in seconds. |
| `language` | `TEXT` | Such as `Auto-detect` or `Korean`. |
| `model` | `TEXT` | Model ID, such as `cohere-transcribe-2-nano`. |
| `transcript_mode` | `TEXT` | `clean` or `verbatim`. |
| `audio_source` | `TEXT` | `mic`, `system`, or `both`. |
| `audio_path`, `audio_format` | `TEXT` | The saved audio, or `NULL` if there is none. |
| `notes` | `TEXT` | Session notes. |

### `segments`

One row per line of a transcript. Deleting a session deletes its segments.

| Column | Type | Description |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `session_id` | `TEXT` | The session it belongs to. |
| `position` | `INTEGER` | Order within the session, from 0. |
| `timestamp_sec`, `end_sec` | `REAL` | Start and end in seconds. `end_sec` can be `NULL`. |
| `speaker` | `TEXT` | Who said it: `1`, `2`, and so on. `NULL` if that isn't known. |
| `text` | `TEXT` | The text, including your corrections. |

### `session_speakers`

The mode of a session and its speakers' names. A session that never left transcription mode has no row. Added in 2.1.

| Column | Type | Description |
| --- | --- | --- |
| `session_id` | `TEXT` | Primary key; the session it belongs to. |
| `conversation` | `INTEGER` | `1` in conversation mode, `0` in transcription mode. |
| `names` | `TEXT` | JSON, such as `{"1": "Dr. Kim"}`. Speakers without a name are missing. |

### `words`

The names and terms from **My words**. Added in 2.2.

| Column | Type | Description |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `session_id` | `TEXT` | The session it belongs to. `NULL` means all sessions. |
| `text` | `TEXT` | The right spelling. |
| `heard_as` | `TEXT` | The wrong spellings, as a JSON list. |

### `search_index`

A full-text index (FTS5) over titles, notes, and segments. Triggers keep it up to date. It uses the `trigram` tokenizer, which indexes every three characters, so searching for part of a word works in Korean and other languages too. The search window no longer uses it: see [decision 0012](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0012-search-like-fzf.md).

```sql
CREATE VIRTUAL TABLE search_index USING fts5(
    session_id UNINDEXED,
    segment_id UNINDEXED,   -- NULL for a session's title and notes
    text,
    tokenize = 'trigram'
);
```

### `settings`

Pairs of `key` and `value`. All settings are one JSON object: `theme`, `design`, `layout`, `animations`, `uiLanguage`, `showTimestamps`, `autoScroll`, `fontSize`, `defaultModel`, `defaultLanguage`, `defaultTranscriptMode`, `defaultConversation`, `defaultAudioSource`, `audioFormat`, `globalShortcut`, `autoCheckUpdates`, `downloadLocation`, `device` (what models run on), `onboarded`, and `seenTips`.
