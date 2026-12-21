---
title: Data Storage & SQLite Schema
description: Reference for Sokgi's local application data directory layout and SQLite database schema.
---

# Data Storage & SQLite Schema

Sokgi stores all user data locally on disk. No transcripts, audio files, or settings are sent to external servers.

## Directory layout

Sokgi keeps its data in one folder per user, named after the app identifier `com.sokgi.app`:

| OS | Data folder | Models |
| --- | --- | --- |
| macOS | `~/Library/Application Support/com.sokgi.app/` | `models/` in the data folder |
| Linux | `~/.local/share/com.sokgi.app/` (or `$XDG_DATA_HOME/com.sokgi.app/`) | `models/` in the data folder |
| Windows | `%APPDATA%\com.sokgi.app\` | `%LOCALAPPDATA%\com.sokgi.app\models\`, kept out of the roaming profile |

```text
com.sokgi.app/
├── sokgi.db        # SQLite database (WAL mode, foreign keys enabled)
├── audio/          # Encoded session recordings (<session_id>.<mp3|ogg|flac|wav>)
├── models/         # Downloaded and imported GGUF weights (ASR + Silero VAD v6.2); on Windows, under %LOCALAPPDATA%
└── cache/          # Temporary playback WAV conversions for WebView compatibility
```

You can open the data folder directly from **Settings** (`⌘` `,` or `Ctrl` `,`) → **General** → **Local data folder**.
## SQLite schema

`sokgi.db` initializes with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.

### `sessions`

Stores one row per transcription session.

| Column | Type | Constraints / Default | Description |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 session identifier. |
| `kind` | `TEXT` | `NOT NULL DEFAULT 'live'` | Live recording (`live`) or Import (`import`). Rows saved as `upload` before 1.2 are migrated to `import`. |
| `title` | `TEXT` | `NOT NULL` | Display title of the session. |
| `pinned` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` if pinned to the top of the sidebar, `0` otherwise. |
| `created_at` | `TEXT` | `NOT NULL` | RFC 3339 UTC timestamp. |
| `updated_at` | `TEXT` | `NOT NULL` | RFC 3339 UTC timestamp, updated on edits and appends. |
| `duration_sec` | `REAL` | `NOT NULL DEFAULT 0` | Total recorded or imported audio duration in seconds. |
| `language` | `TEXT` | `NOT NULL DEFAULT 'Auto-detect'` | Session language label (e.g. `Auto-detect`, `Korean`, `English`). |
| `model` | `TEXT` | `NOT NULL DEFAULT 'cohere-transcribe-2-nano'` | Model ID used for transcription. |
| `transcript_mode` | `TEXT` | `NOT NULL DEFAULT 'clean'` | Transcript style: `clean` or `verbatim`. |
| `audio_source` | `TEXT` | `NOT NULL DEFAULT 'mic'` | Capture source: `mic`, `system`, or `both`. |
| `audio_path` | `TEXT` | nullable | Absolute path to the saved audio file in `audio/`. |
| `audio_format` | `TEXT` | nullable | File extension (`mp3`, `ogg`, `flac`, or `wav`). |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | User notes attached to the session. |

### `segments`

Stores ordered transcript segments belonging to a session.

| Column | Type | Constraints / Default | Description |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 segment identifier. |
| `session_id` | `TEXT` | `NOT NULL REFERENCES sessions(id) ON DELETE CASCADE` | Parent session ID. |
| `position` | `INTEGER` | `NOT NULL` | Zero-based ordering index within the session. |
| `timestamp_sec` | `REAL` | `NOT NULL` | Segment start time in seconds. |
| `end_sec` | `REAL` | nullable | Segment end time in seconds. |
| `speaker` | `TEXT` | nullable | Speaker label. Currently `NULL`; reserved for v2 speaker diarization. |
| `text` | `TEXT` | `NOT NULL` | Transcribed (or user-edited) text. |

Index: `idx_segments_session_pos` on `segments(session_id, position)`.

### `sessions_fts` and `segments_fts`

SQLite FTS5 virtual tables kept in sync with `sessions` and `segments` on create, rename, note update, segment append/edit/delete, and session delete:

```sql
CREATE VIRTUAL TABLE IF NOT EXISTS sessions_fts USING fts5(
    session_id UNINDEXED,
    title,
    notes
);

CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
    segment_id UNINDEXED,
    session_id UNINDEXED,
    text
);
```

### `settings`

Key-value table storing application configuration. Each value is a JSON object.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `key` | `TEXT` | `PRIMARY KEY` | Setting key. |
| `value` | `TEXT` | `NOT NULL` | JSON-serialized settings object. |

| Key | Fields |
| --- | --- |
| `shared_settings` | `defaultModel`, `defaultLanguage`, `defaultTranscriptMode`, `audioFormat`, `autoCheckUpdates` |
| `desktop_settings` | `theme`, `showTimestamps`, `autoScroll`, `fontSize`, `globalShortcut` |

Before 1.2, all settings lived in one `app_settings` row. On first launch, Sokgi copies it into both keys and leaves the old row in place.
