package store

// migrations upgrade the database schema one step at a time.
//
// The database remembers how many have run in `PRAGMA user_version`, a number
// SQLite keeps in the file header for exactly this purpose. On open, every
// migration after that number runs, in order, inside one transaction.
//
// Rules: never edit a migration that has shipped; add a new one instead.
// An older Sokgi refuses to open a database with more migrations than it knows.
// Each entry is plain SQL so you can read the whole schema history here.
var migrations = []string{
	// 1: the first Sokgi 2 schema.
	`
	CREATE TABLE sessions (
		id              TEXT PRIMARY KEY,
		kind            TEXT NOT NULL DEFAULT 'live',      -- 'live' or 'import'
		title           TEXT NOT NULL,
		pinned          INTEGER NOT NULL DEFAULT 0,        -- SQLite has no bool: 0 or 1
		created_at      TEXT NOT NULL,                     -- RFC 3339 time, e.g. 2026-12-22T09:00:00Z
		updated_at      TEXT NOT NULL,
		duration_sec    REAL NOT NULL DEFAULT 0,
		language        TEXT NOT NULL DEFAULT 'Auto-detect',
		model           TEXT NOT NULL DEFAULT '',
		transcript_mode TEXT NOT NULL DEFAULT 'clean',     -- 'clean' or 'verbatim'
		audio_source    TEXT NOT NULL DEFAULT 'mic',       -- 'mic', 'system' or 'both'
		audio_path      TEXT,                              -- NULL when no audio is saved
		audio_format    TEXT,
		notes           TEXT NOT NULL DEFAULT ''
	);

	CREATE TABLE segments (
		id            TEXT PRIMARY KEY,
		session_id    TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
		position      INTEGER NOT NULL,
		timestamp_sec REAL NOT NULL,
		end_sec       REAL,
		speaker       TEXT,
		text          TEXT NOT NULL
	);
	CREATE INDEX segments_by_session ON segments(session_id, position);

	-- Full-text search. The trigram tokenizer indexes every 3-character
	-- slice of text, so substring search works for Korean, Japanese and
	-- Chinese, which have no spaces between words to split on.
	CREATE VIRTUAL TABLE search_index USING fts5(
		session_id UNINDEXED,
		segment_id UNINDEXED,
		text,
		tokenize = 'trigram'
	);

	-- Triggers keep search_index in step with the real tables, so no Go code
	-- can forget to update it.
	CREATE TRIGGER segments_ai AFTER INSERT ON segments BEGIN
		INSERT INTO search_index (session_id, segment_id, text)
		VALUES (new.session_id, new.id, new.text);
	END;
	CREATE TRIGGER segments_au AFTER UPDATE OF text ON segments BEGIN
		UPDATE search_index SET text = new.text WHERE segment_id = new.id;
	END;
	CREATE TRIGGER segments_ad AFTER DELETE ON segments BEGIN
		DELETE FROM search_index WHERE segment_id = old.id;
	END;
	CREATE TRIGGER sessions_ai AFTER INSERT ON sessions BEGIN
		INSERT INTO search_index (session_id, segment_id, text)
		VALUES (new.id, NULL, new.title || char(10) || new.notes);
	END;
	CREATE TRIGGER sessions_au AFTER UPDATE OF title, notes ON sessions BEGIN
		UPDATE search_index SET text = new.title || char(10) || new.notes
		WHERE session_id = new.id AND segment_id IS NULL;
	END;
	CREATE TRIGGER sessions_ad AFTER DELETE ON sessions BEGIN
		DELETE FROM search_index WHERE session_id = old.id;
	END;

	CREATE TABLE settings (
		key   TEXT PRIMARY KEY,
		value TEXT NOT NULL      -- JSON
	);
	`,
}

// additions are tables that an older Sokgi can safely ignore, so they are not
// counted as migrations: 2.0 still opens a database that 2.1 has used.
// They run on every start, which is why each one says IF NOT EXISTS.
var additions = []string{
	// Added in 2.1. Which voice said a Segment is in segments.speaker, as a
	// number; names holds what the user calls them: {"1": "Dr. Kim"}.
	`CREATE TABLE IF NOT EXISTS session_speakers (
		session_id   TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
		conversation INTEGER NOT NULL DEFAULT 0,           -- 0 or 1: the Mode
		names        TEXT NOT NULL DEFAULT '{}'            -- JSON
	)`,
	// Added in 2.2: the names and terms that Sokgi should spell right.
	`CREATE TABLE IF NOT EXISTS words (
		id         TEXT PRIMARY KEY,
		session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE, -- NULL: for all Sessions
		text       TEXT NOT NULL,
		heard_as   TEXT NOT NULL DEFAULT '[]'                      -- JSON: wrong spellings
	)`,
}
