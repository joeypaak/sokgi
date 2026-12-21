use std::path::Path;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptSegment {
    pub id: String,
    pub timestamp_sec: f64,
    pub end_sec: Option<f64>,
    pub speaker: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub pinned: bool,
    pub created_at: String,
    pub updated_at: String,
    pub duration_sec: f64,
    pub language: String,
    pub model: String,
    pub transcript_mode: String,
    pub audio_source: String,
    pub audio_path: Option<String>,
    pub audio_format: Option<String>,
    pub notes: String,
    pub segments: Vec<TranscriptSegment>,
}

/// Settings every app shares: how new Sessions are transcribed and saved.
/// Each app keeps its own presentation settings under its own key.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SharedSettings {
    pub default_model: String,
    pub default_language: String,
    pub default_transcript_mode: String,
    pub audio_format: String,
    pub auto_check_updates: bool,
}

impl Default for SharedSettings {
    fn default() -> Self {
        Self {
            default_model: "cohere-transcribe-2-nano".to_string(),
            default_language: "Auto-detect".to_string(),
            default_transcript_mode: "clean".to_string(),
            audio_format: "mp3".to_string(),
            auto_check_updates: true,
        }
    }
}

const SHARED_SETTINGS_KEY: &str = "shared_settings";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub session_id: String,
    pub title: String,
    pub snippet: String,
}

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        let db = Self { conn };
        db.init_schema()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        let db = Self { conn };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> AppResult<()> {
        self.conn.execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL DEFAULT 'live',
                title TEXT NOT NULL,
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                duration_sec REAL NOT NULL DEFAULT 0,
                language TEXT NOT NULL DEFAULT 'Auto-detect',
                model TEXT NOT NULL DEFAULT 'cohere-transcribe-2-nano',
                transcript_mode TEXT NOT NULL DEFAULT 'clean',
                audio_source TEXT NOT NULL DEFAULT 'mic',
                audio_path TEXT,
                audio_format TEXT,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS segments (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                position INTEGER NOT NULL,
                timestamp_sec REAL NOT NULL,
                end_sec REAL,
                speaker TEXT,
                text TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_segments_session_pos
                ON segments(session_id, position);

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

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            "#,
        )?;

        let has_kind: bool = self
            .conn
            .prepare("PRAGMA table_info(sessions)")?
            .query_map([], |row| row.get::<_, String>(1))?
            .filter_map(Result::ok)
            .any(|col| col == "kind");
        if !has_kind {
            self.conn.execute(
                "ALTER TABLE sessions ADD COLUMN kind TEXT NOT NULL DEFAULT 'live'",
                [],
            )?;
        }
        // Before 1.2, all settings lived in one 'app_settings' blob. Copy it to
        // the shared and desktop keys; each side ignores the other's fields.
        // The old row stays so an older desktop app still finds its settings.
        self.conn.execute_batch(
            "INSERT OR IGNORE INTO settings (key, value)
                 SELECT 'shared_settings', value FROM settings WHERE key = 'app_settings';
             INSERT OR IGNORE INTO settings (key, value)
                 SELECT 'desktop_settings', value FROM settings WHERE key = 'app_settings';",
        )?;
        // Imported files were stored with kind 'upload' before 1.2.
        self.conn.execute(
            "UPDATE sessions SET kind = 'import' WHERE kind = 'upload'",
            [],
        )?;

        Ok(())
    }

    /// A counter that changes whenever another connection (such as the other
    /// Sokgi app) commits a write. This connection's own writes leave it alone.
    pub fn data_version(&self) -> AppResult<i64> {
        Ok(self
            .conn
            .query_row("PRAGMA data_version", [], |row| row.get(0))?)
    }

    /// Read the JSON settings stored under `key`. Missing or unreadable
    /// settings fall back to defaults rather than failing.
    pub fn get_setting<T: DeserializeOwned + Default>(&self, key: &str) -> AppResult<T> {
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(raw
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default())
    }

    pub fn save_setting<T: Serialize>(&self, key: &str, value: &T) -> AppResult<()> {
        let json =
            serde_json::to_string(value).map_err(|e| AppError::InvalidInput(e.to_string()))?;
        self.conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, json],
        )?;
        Ok(())
    }

    pub fn get_shared_settings(&self) -> AppResult<SharedSettings> {
        self.get_setting(SHARED_SETTINGS_KEY)
    }

    pub fn save_shared_settings(&self, settings: &SharedSettings) -> AppResult<()> {
        self.save_setting(SHARED_SETTINGS_KEY, settings)
    }

    pub fn list_sessions(&self) -> AppResult<Vec<Session>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, kind, title, pinned, created_at, updated_at, duration_sec,
                    language, model, transcript_mode, audio_source, audio_path,
                    audio_format, notes
             FROM sessions
             ORDER BY pinned DESC, updated_at DESC",
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(Session {
                id: row.get(0)?,
                kind: row.get(1)?,
                title: row.get(2)?,
                pinned: row.get::<_, i64>(3)? != 0,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
                duration_sec: row.get(6)?,
                language: row.get(7)?,
                model: row.get(8)?,
                transcript_mode: row.get(9)?,
                audio_source: row.get(10)?,
                audio_path: row.get(11)?,
                audio_format: row.get(12)?,
                notes: row.get(13)?,
                segments: Vec::new(),
            })
        })?;

        let mut sessions = Vec::new();
        for row in rows {
            let mut session = row?;
            session.segments = self.list_segments(&session.id)?;
            sessions.push(session);
        }
        Ok(sessions)
    }

    pub fn get_session(&self, id: &str) -> AppResult<Session> {
        let mut session: Session = self
            .conn
            .query_row(
                "SELECT id, kind, title, pinned, created_at, updated_at, duration_sec,
                        language, model, transcript_mode, audio_source, audio_path,
                        audio_format, notes
                 FROM sessions WHERE id = ?1",
                params![id],
                |row| {
                    Ok(Session {
                        id: row.get(0)?,
                        kind: row.get(1)?,
                        title: row.get(2)?,
                        pinned: row.get::<_, i64>(3)? != 0,
                        created_at: row.get(4)?,
                        updated_at: row.get(5)?,
                        duration_sec: row.get(6)?,
                        language: row.get(7)?,
                        model: row.get(8)?,
                        transcript_mode: row.get(9)?,
                        audio_source: row.get(10)?,
                        audio_path: row.get(11)?,
                        audio_format: row.get(12)?,
                        notes: row.get(13)?,
                        segments: Vec::new(),
                    })
                },
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Session {id}")))?;

        session.segments = self.list_segments(id)?;
        Ok(session)
    }

    fn list_segments(&self, session_id: &str) -> AppResult<Vec<TranscriptSegment>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, timestamp_sec, end_sec, speaker, text
             FROM segments
             WHERE session_id = ?1
             ORDER BY position ASC, timestamp_sec ASC",
        )?;

        let rows = stmt.query_map(params![session_id], |row| {
            Ok(TranscriptSegment {
                id: row.get(0)?,
                timestamp_sec: row.get(1)?,
                end_sec: row.get(2)?,
                speaker: row.get(3)?,
                text: row.get(4)?,
            })
        })?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn create_session(
        &self,
        title: &str,
        kind: &str,
        language: &str,
        model: &str,
        transcript_mode: &str,
        audio_source: &str,
    ) -> AppResult<Session> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "INSERT INTO sessions (id, kind, title, pinned, created_at, updated_at, duration_sec,
                                   language, model, transcript_mode, audio_source, notes)
             VALUES (?1, ?2, ?3, 0, ?4, ?4, 0, ?5, ?6, ?7, ?8, '')",
            params![
                id,
                kind,
                title,
                now,
                language,
                model,
                transcript_mode,
                audio_source
            ],
        )?;
        self.conn.execute(
            "INSERT INTO sessions_fts (session_id, title, notes) VALUES (?1, ?2, '')",
            params![id, title],
        )?;
        self.get_session(&id)
    }

    pub fn rename_session(&self, id: &str, title: &str) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let changed = self.conn.execute(
            "UPDATE sessions SET title = ?1, updated_at = ?2 WHERE id = ?3",
            params![title, now, id],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound(format!("Session {id}")));
        }
        self.sync_session_fts(id)?;
        Ok(())
    }

    pub fn toggle_pin_session(&self, id: &str) -> AppResult<bool> {
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET pinned = CASE WHEN pinned = 0 THEN 1 ELSE 0 END, updated_at = ?1 WHERE id = ?2",
            params![now, id],
        )?;
        let pinned: i64 = self.conn.query_row(
            "SELECT pinned FROM sessions WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )?;
        Ok(pinned != 0)
    }

    pub fn update_session_meta(
        &self,
        id: &str,
        language: Option<&str>,
        model: Option<&str>,
        transcript_mode: Option<&str>,
        audio_source: Option<&str>,
    ) -> AppResult<()> {
        let current = self.get_session(id)?;
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions
             SET language = ?1, model = ?2, transcript_mode = ?3, audio_source = ?4, updated_at = ?5
             WHERE id = ?6",
            params![
                language.unwrap_or(&current.language),
                model.unwrap_or(&current.model),
                transcript_mode.unwrap_or(&current.transcript_mode),
                audio_source.unwrap_or(&current.audio_source),
                now,
                id,
            ],
        )?;
        Ok(())
    }

    pub fn update_session_notes(&self, id: &str, notes: &str) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET notes = ?1, updated_at = ?2 WHERE id = ?3",
            params![notes, now, id],
        )?;
        self.sync_session_fts(id)?;
        Ok(())
    }

    pub fn set_session_audio(
        &self,
        id: &str,
        audio_path: Option<&str>,
        audio_format: Option<&str>,
        duration_sec: Option<f64>,
    ) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        if let Some(dur) = duration_sec {
            self.conn.execute(
                "UPDATE sessions SET audio_path = ?1, audio_format = ?2, duration_sec = ?3, updated_at = ?4 WHERE id = ?5",
                params![audio_path, audio_format, dur, now, id],
            )?;
        } else {
            self.conn.execute(
                "UPDATE sessions SET audio_path = ?1, audio_format = ?2, updated_at = ?3 WHERE id = ?4",
                params![audio_path, audio_format, now, id],
            )?;
        }
        Ok(())
    }

    pub fn delete_session(&self, id: &str) -> AppResult<Option<String>> {
        let audio_path: Option<String> = self
            .conn
            .query_row(
                "SELECT audio_path FROM sessions WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?
            .flatten();

        self.conn.execute(
            "DELETE FROM segments_fts WHERE session_id = ?1",
            params![id],
        )?;
        self.conn.execute(
            "DELETE FROM sessions_fts WHERE session_id = ?1",
            params![id],
        )?;
        self.conn
            .execute("DELETE FROM sessions WHERE id = ?1", params![id])?;
        Ok(audio_path)
    }

    pub fn append_segments(
        &self,
        session_id: &str,
        new_segments: &[TranscriptSegment],
        duration_sec: f64,
    ) -> AppResult<()> {
        let max_pos: i64 = self.conn.query_row(
            "SELECT COALESCE(MAX(position), -1) FROM segments WHERE session_id = ?1",
            params![session_id],
            |row| row.get(0),
        )?;

        for (pos, seg) in (max_pos + 1..).zip(new_segments.iter()) {
            self.conn.execute(
                "INSERT INTO segments (id, session_id, position, timestamp_sec, end_sec, speaker, text)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    seg.id,
                    session_id,
                    pos,
                    seg.timestamp_sec,
                    seg.end_sec,
                    seg.speaker,
                    seg.text
                ],
            )?;
            self.conn.execute(
                "INSERT INTO segments_fts (segment_id, session_id, text) VALUES (?1, ?2, ?3)",
                params![seg.id, session_id, seg.text],
            )?;
        }

        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET duration_sec = MAX(duration_sec, ?1), updated_at = ?2 WHERE id = ?3",
            params![duration_sec, now, session_id],
        )?;
        Ok(())
    }

    pub fn replace_segments(
        &self,
        session_id: &str,
        segments: &[TranscriptSegment],
        duration_sec: f64,
    ) -> AppResult<()> {
        self.conn.execute(
            "DELETE FROM segments WHERE session_id = ?1",
            params![session_id],
        )?;
        self.conn.execute(
            "DELETE FROM segments_fts WHERE session_id = ?1",
            params![session_id],
        )?;
        self.append_segments(session_id, segments, duration_sec)
    }

    pub fn update_segment(&self, session_id: &str, segment_id: &str, text: &str) -> AppResult<()> {
        let changed = self.conn.execute(
            "UPDATE segments SET text = ?1 WHERE id = ?2 AND session_id = ?3",
            params![text, segment_id, session_id],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound(format!("Segment {segment_id}")));
        }
        self.conn.execute(
            "DELETE FROM segments_fts WHERE segment_id = ?1",
            params![segment_id],
        )?;
        self.conn.execute(
            "INSERT INTO segments_fts (segment_id, session_id, text) VALUES (?1, ?2, ?3)",
            params![segment_id, session_id, text],
        )?;
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET updated_at = ?1 WHERE id = ?2",
            params![now, session_id],
        )?;
        Ok(())
    }

    pub fn delete_segment(&self, session_id: &str, segment_id: &str) -> AppResult<()> {
        self.conn.execute(
            "DELETE FROM segments WHERE id = ?1 AND session_id = ?2",
            params![segment_id, session_id],
        )?;
        self.conn.execute(
            "DELETE FROM segments_fts WHERE segment_id = ?1",
            params![segment_id],
        )?;
        Ok(())
    }

    pub fn search_sessions(&self, query: &str) -> AppResult<Vec<SearchHit>> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            let sessions = self.list_sessions()?;
            return Ok(sessions
                .into_iter()
                .map(|s| SearchHit {
                    snippet: s
                        .segments
                        .first()
                        .map(|seg| seg.text.clone())
                        .unwrap_or_else(|| "Empty session".to_string()),
                    session_id: s.id,
                    title: s.title,
                })
                .collect());
        }

        let like_pattern = format!("%{}%", trimmed);
        let mut stmt = self.conn.prepare(
            "SELECT DISTINCT s.id, s.title,
                COALESCE(
                    (SELECT seg.text FROM segments seg
                     WHERE seg.session_id = s.id AND seg.text LIKE ?1
                     ORDER BY seg.position ASC LIMIT 1),
                    (SELECT seg.text FROM segments seg
                     WHERE seg.session_id = s.id
                     ORDER BY seg.position ASC LIMIT 1),
                    'Empty session'
                ) AS snippet
             FROM sessions s
             LEFT JOIN segments seg ON seg.session_id = s.id
             WHERE s.title LIKE ?1 OR s.notes LIKE ?1 OR seg.text LIKE ?1
             ORDER BY s.pinned DESC, s.updated_at DESC
             LIMIT 30",
        )?;

        let rows = stmt.query_map(params![like_pattern], |row| {
            Ok(SearchHit {
                session_id: row.get(0)?,
                title: row.get(1)?,
                snippet: row.get(2)?,
            })
        })?;

        let mut hits = Vec::new();
        for row in rows {
            hits.push(row?);
        }
        Ok(hits)
    }

    fn sync_session_fts(&self, id: &str) -> AppResult<()> {
        let row: Option<(String, String)> = self
            .conn
            .query_row(
                "SELECT title, notes FROM sessions WHERE id = ?1",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        self.conn.execute(
            "DELETE FROM sessions_fts WHERE session_id = ?1",
            params![id],
        )?;
        if let Some((title, notes)) = row {
            self.conn.execute(
                "INSERT INTO sessions_fts (session_id, title, notes) VALUES (?1, ?2, ?3)",
                params![id, title, notes],
            )?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crud_and_search_work() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let s = db
            .create_session(
                "Harry Potter",
                "live",
                "English",
                "cohere-transcribe-2-nano",
                "clean",
                "mic",
            )
            .expect("create session");
        assert_eq!(s.kind, "live");

        let imported = db
            .create_session(
                "lecture.mp3",
                "import",
                "English",
                "cohere-transcribe-2-nano",
                "clean",
                "mic",
            )
            .expect("create import session");
        assert_eq!(imported.kind, "import");
        db.delete_session(&imported.id)
            .expect("delete import session");

        let seg = TranscriptSegment {
            id: "seg-1".to_string(),
            timestamp_sec: 0.0,
            end_sec: Some(2.0),
            speaker: None,
            text: "Harry Potter is a fictional, fantasy novel.".to_string(),
        };
        db.append_segments(&s.id, &[seg], 2.0).expect("append");

        let hits = db.search_sessions("fictional").expect("search");
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].session_id, s.id);

        db.update_segment(&s.id, "seg-1", "Edited line")
            .expect("update");
        let loaded = db.get_session(&s.id).expect("get");
        assert_eq!(loaded.segments[0].text, "Edited line");

        db.delete_segment(&s.id, "seg-1").expect("delete segment");
        let loaded = db.get_session(&s.id).expect("get after delete");
        assert!(loaded.segments.is_empty());

        db.delete_session(&s.id).expect("delete session");
        assert!(db.list_sessions().expect("list").is_empty());
    }

    #[test]
    fn sessions_saved_as_upload_are_migrated_to_import() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let old = db
            .create_session(
                "lecture.mp3",
                "upload",
                "English",
                "cohere-transcribe-2-nano",
                "clean",
                "mic",
            )
            .expect("create legacy session");
        db.init_schema().expect("reopen schema");
        let loaded = db.get_session(&old.id).expect("get");
        assert_eq!(loaded.kind, "import");
    }

    const SETTINGS_1_1: &str = r#"{"theme":"light","showTimestamps":false,"autoScroll":true,"fontSize":"large","defaultModel":"whisper-large-v3-turbo","defaultLanguage":"Korean","defaultTranscriptMode":"verbatim","audioFormat":"flac","globalShortcut":null}"#;

    #[test]
    fn settings_saved_before_auto_updates_keep_their_values() {
        let settings: SharedSettings = serde_json::from_str(SETTINGS_1_1).unwrap();
        assert_eq!(
            (
                settings.default_language.as_str(),
                settings.auto_check_updates
            ),
            ("Korean", true)
        );
    }

    #[test]
    fn settings_from_1_1_are_split_into_shared_and_desktop_keys() {
        let db = Database::open_in_memory().unwrap();
        db.conn
            .execute(
                "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)",
                params![SETTINGS_1_1],
            )
            .unwrap();
        db.init_schema().unwrap();

        assert_eq!(
            db.get_shared_settings().unwrap(),
            SharedSettings {
                default_model: "whisper-large-v3-turbo".into(),
                default_language: "Korean".into(),
                default_transcript_mode: "verbatim".into(),
                audio_format: "flac".into(),
                auto_check_updates: true,
            }
        );
        let desktop: serde_json::Value = db.get_setting("desktop_settings").unwrap();
        assert_eq!(desktop["theme"], "light");
        assert_eq!(desktop["fontSize"], "large");
        let legacy: serde_json::Value = db.get_setting("app_settings").unwrap();
        assert_eq!(legacy["theme"], "light", "1.1 settings stay for downgrades");
    }

    #[test]
    fn migration_does_not_overwrite_newer_settings() {
        let db = Database::open_in_memory().unwrap();
        db.conn
            .execute(
                "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)",
                params![SETTINGS_1_1],
            )
            .unwrap();
        db.init_schema().unwrap();
        let changed = SharedSettings {
            default_language: "English".into(),
            ..db.get_shared_settings().unwrap()
        };
        db.save_shared_settings(&changed).unwrap();

        db.init_schema().unwrap();
        assert_eq!(
            db.get_shared_settings().unwrap().default_language,
            "English"
        );
    }

    #[test]
    fn missing_or_corrupt_settings_fall_back_to_defaults() {
        let db = Database::open_in_memory().unwrap();
        assert_eq!(db.get_shared_settings().unwrap(), SharedSettings::default());
        db.conn
            .execute(
                "INSERT INTO settings (key, value) VALUES ('shared_settings', 'not json')",
                [],
            )
            .unwrap();
        assert_eq!(db.get_shared_settings().unwrap(), SharedSettings::default());
    }
}
