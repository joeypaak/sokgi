package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

// Segment is one timestamped line of a Session's transcript.
//
// Go note: the text in backticks after each field is a "struct tag". The
// encoding/json package reads `json:"timestampSec"` to name the field in
// JSON, which is how the frontend's TypeScript types line up with these.
// A pointer type such as *float64 can be nil, which becomes `null` in JSON.
type Segment struct {
	ID           string   `json:"id"`
	TimestampSec float64  `json:"timestampSec"`
	EndSec       *float64 `json:"endSec"`
	Speaker      *string  `json:"speaker"` // "1", "2", ... or nil when not known.
	Text         string   `json:"text"`
}

// Session is one transcript, with its saved audio and notes.
type Session struct {
	ID             string  `json:"id"`
	Kind           string  `json:"kind"`
	Title          string  `json:"title"`
	Pinned         bool    `json:"pinned"`
	CreatedAt      string  `json:"createdAt"`
	UpdatedAt      string  `json:"updatedAt"`
	DurationSec    float64 `json:"durationSec"`
	Language       string  `json:"language"`
	Model          string  `json:"model"`
	TranscriptMode string  `json:"transcriptMode"`
	AudioSource    string  `json:"audioSource"`
	AudioPath      *string `json:"audioPath"`
	AudioFormat    *string `json:"audioFormat"`
	Notes          string  `json:"notes"`
	// Conversation is the Mode: true shows who says what, false only the text.
	Conversation bool `json:"conversation"`
	// SpeakerNames holds the names the user gave, such as {"1": "Dr. Kim"}.
	SpeakerNames map[string]string `json:"speakerNames"`
	Segments     []Segment         `json:"segments"`
}

// NewSession holds what is needed to create a Session.
type NewSession struct {
	Title          string
	Kind           string
	Language       string
	Model          string
	TranscriptMode string
	AudioSource    string
	Conversation   bool
}

const sessionColumns = `id, kind, title, pinned, created_at, updated_at, duration_sec,
	language, model, transcript_mode, audio_source, audio_path, audio_format, notes,
	COALESCE((SELECT conversation FROM session_speakers WHERE session_id = sessions.id), 0),
	COALESCE((SELECT names FROM session_speakers WHERE session_id = sessions.id), '{}')`

// scanner is anything with a Scan method: both *sql.Row and *sql.Rows.
// Go note: interfaces are satisfied implicitly. Any type with these methods
// "is" a scanner; no `implements` keyword needed.
type scanner interface {
	Scan(dest ...any) error
}

func scanSession(row scanner) (Session, error) {
	var s Session
	var names string
	err := row.Scan(&s.ID, &s.Kind, &s.Title, &s.Pinned, &s.CreatedAt, &s.UpdatedAt,
		&s.DurationSec, &s.Language, &s.Model, &s.TranscriptMode, &s.AudioSource,
		&s.AudioPath, &s.AudioFormat, &s.Notes, &s.Conversation, &names)
	s.SpeakerNames = map[string]string{}
	_ = json.Unmarshal([]byte(names), &s.SpeakerNames)
	s.Segments = []Segment{} // Empty list, not null, in JSON.
	return s, err
}

// ListSessions returns every Session, pinned first, then most recently changed.
func (s *Store) ListSessions() ([]Session, error) {
	rows, err := s.db.Query(`SELECT ` + sessionColumns + ` FROM sessions
		ORDER BY pinned DESC, updated_at DESC`)
	if err != nil {
		return nil, err
	}
	// defer runs when the function returns, whichever return it is.
	defer rows.Close()

	sessions := []Session{}
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	// Load every Segment in one query and hand them out, instead of one
	// query per Session (the "N+1 queries" problem).
	bySession, err := s.allSegments()
	if err != nil {
		return nil, err
	}
	for i := range sessions {
		if segs, ok := bySession[sessions[i].ID]; ok {
			sessions[i].Segments = segs
		}
	}
	return sessions, nil
}

// GetSession returns one Session with its Segments.
func (s *Store) GetSession(id string) (Session, error) {
	row := s.db.QueryRow(`SELECT `+sessionColumns+` FROM sessions WHERE id = ?`, id)
	session, err := scanSession(row)
	if errors.Is(err, sql.ErrNoRows) {
		return Session{}, fmt.Errorf("session %s: %w", id, ErrNotFound)
	}
	if err != nil {
		return Session{}, err
	}
	session.Segments, err = s.segments(id)
	return session, err
}

func (s *Store) segments(sessionID string) ([]Segment, error) {
	rows, err := s.db.Query(`SELECT id, timestamp_sec, end_sec, speaker, text
		FROM segments WHERE session_id = ? ORDER BY position, timestamp_sec`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Segment{}
	for rows.Next() {
		var seg Segment
		if err := rows.Scan(&seg.ID, &seg.TimestampSec, &seg.EndSec, &seg.Speaker, &seg.Text); err != nil {
			return nil, err
		}
		out = append(out, seg)
	}
	return out, rows.Err()
}

func (s *Store) allSegments() (map[string][]Segment, error) {
	rows, err := s.db.Query(`SELECT session_id, id, timestamp_sec, end_sec, speaker, text
		FROM segments ORDER BY session_id, position, timestamp_sec`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string][]Segment{}
	for rows.Next() {
		var sessionID string
		var seg Segment
		if err := rows.Scan(&sessionID, &seg.ID, &seg.TimestampSec, &seg.EndSec, &seg.Speaker, &seg.Text); err != nil {
			return nil, err
		}
		out[sessionID] = append(out[sessionID], seg)
	}
	return out, rows.Err()
}

// CreateSession adds an empty Session and returns it.
func (s *Store) CreateSession(n NewSession) (Session, error) {
	id := NewID()
	t := now()
	_, err := s.db.Exec(`INSERT INTO sessions
		(id, kind, title, created_at, updated_at, language, model, transcript_mode, audio_source)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, n.Kind, n.Title, t, t, n.Language, n.Model, n.TranscriptMode, n.AudioSource)
	if err == nil && n.Conversation {
		err = s.SetConversation(id, true)
	}
	if err != nil {
		return Session{}, err
	}
	return s.GetSession(id)
}

// execSession runs a statement that must change the row of a Session.
func (s *Store) execSession(id, query string, args ...any) error {
	res, err := s.db.Exec(query, args...)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fmt.Errorf("session %s: %w", id, ErrNotFound)
	}
	return nil
}

// inTx runs fn in a transaction: either all of its changes are saved, or none.
func (s *Store) inTx(fn func(tx *sql.Tx) error) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback() // Does nothing once Commit has succeeded.
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// touch notes that a Session has changed. db is the database or a transaction:
// both have the Exec method that this interface asks for.
func touch(db interface {
	Exec(query string, args ...any) (sql.Result, error)
}, sessionID string) error {
	_, err := db.Exec(`UPDATE sessions SET updated_at = ? WHERE id = ?`, now(), sessionID)
	return err
}

// RenameSession changes a Session's title.
func (s *Store) RenameSession(id, title string) error {
	return s.execSession(id, `UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?`,
		strings.TrimSpace(title), now(), id)
}

// TogglePin pins or unpins a Session and returns the new state.
func (s *Store) TogglePin(id string) (bool, error) {
	if err := s.execSession(id, `UPDATE sessions SET pinned = 1 - pinned, updated_at = ? WHERE id = ?`, now(), id); err != nil {
		return false, err
	}
	var pinned bool
	err := s.db.QueryRow(`SELECT pinned FROM sessions WHERE id = ?`, id).Scan(&pinned)
	return pinned, err
}

// MetaPatch changes some of a Session's transcription settings. Nil fields
// are left as they are.
type MetaPatch struct {
	Language       *string `json:"language"`
	Model          *string `json:"model"`
	TranscriptMode *string `json:"transcriptMode"`
	AudioSource    *string `json:"audioSource"`
	Conversation   *bool   `json:"conversation"`
}

// UpdateMeta applies a MetaPatch.
func (s *Store) UpdateMeta(id string, p MetaPatch) error {
	if p.Conversation != nil {
		if err := s.SetConversation(id, *p.Conversation); err != nil {
			return err
		}
	}
	// COALESCE(?, column) keeps the column's value when the argument is NULL.
	return s.execSession(id, `UPDATE sessions SET
		language = COALESCE(?, language),
		model = COALESCE(?, model),
		transcript_mode = COALESCE(?, transcript_mode),
		audio_source = COALESCE(?, audio_source),
		updated_at = ?
		WHERE id = ?`, p.Language, p.Model, p.TranscriptMode, p.AudioSource, now(), id)
}

// UpdateNotes replaces a Session's notes.
func (s *Store) UpdateNotes(id, notes string) error {
	return s.execSession(id, `UPDATE sessions SET notes = ?, updated_at = ? WHERE id = ?`, notes, now(), id)
}

// SetAudio records (or, with nil, forgets) a Session's saved audio file.
// A negative durationSec leaves the duration unchanged.
func (s *Store) SetAudio(id string, path, format *string, durationSec float64) error {
	if durationSec < 0 {
		return s.execSession(id, `UPDATE sessions SET audio_path = ?, audio_format = ?, updated_at = ? WHERE id = ?`,
			path, format, now(), id)
	}
	return s.execSession(id, `UPDATE sessions SET audio_path = ?, audio_format = ?, duration_sec = ?, updated_at = ? WHERE id = ?`,
		path, format, durationSec, now(), id)
}

// DeleteSession removes a Session and its Segments, and returns the path of
// its audio file (if any) so the caller can delete that too.
func (s *Store) DeleteSession(id string) (audioPath *string, err error) {
	err = s.db.QueryRow(`SELECT audio_path FROM sessions WHERE id = ?`, id).Scan(&audioPath)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, fmt.Errorf("session %s: %w", id, ErrNotFound)
	}
	if err != nil {
		return nil, err
	}
	_, err = s.db.Exec(`DELETE FROM sessions WHERE id = ?`, id)
	return audioPath, err
}

// AppendSegments adds Segments after the existing ones and extends the
// Session's duration to at least durationSec.
func (s *Store) AppendSegments(sessionID string, segs []Segment, durationSec float64) error {
	return s.inTx(func(tx *sql.Tx) error {
		if err := appendSegments(tx, sessionID, segs); err != nil {
			return err
		}
		_, err := tx.Exec(`UPDATE sessions SET duration_sec = MAX(duration_sec, ?), updated_at = ? WHERE id = ?`,
			durationSec, now(), sessionID)
		return err
	})
}

// ReplaceSegments swaps all of a Session's Segments for new ones, as after
// transcribing its audio again.
func (s *Store) ReplaceSegments(sessionID string, segs []Segment, durationSec float64) error {
	return s.inTx(func(tx *sql.Tx) error {
		if _, err := tx.Exec(`DELETE FROM segments WHERE session_id = ?`, sessionID); err != nil {
			return err
		}
		if err := appendSegments(tx, sessionID, segs); err != nil {
			return err
		}
		_, err := tx.Exec(`UPDATE sessions SET duration_sec = ?, updated_at = ? WHERE id = ?`,
			durationSec, now(), sessionID)
		return err
	})
}

func appendSegments(tx *sql.Tx, sessionID string, segs []Segment) error {
	var next int
	if err := tx.QueryRow(`SELECT COALESCE(MAX(position), -1) + 1 FROM segments WHERE session_id = ?`,
		sessionID).Scan(&next); err != nil {
		return err
	}
	stmt, err := tx.Prepare(`INSERT INTO segments
		(id, session_id, position, timestamp_sec, end_sec, speaker, text) VALUES (?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	for i, seg := range segs {
		if _, err := stmt.Exec(seg.ID, sessionID, next+i, seg.TimestampSec, seg.EndSec, seg.Speaker, seg.Text); err != nil {
			return err
		}
	}
	return nil
}

// UpdateSegment replaces one Segment's text, as after an edit in the UI.
func (s *Store) UpdateSegment(sessionID, segmentID, text string) error {
	res, err := s.db.Exec(`UPDATE segments SET text = ? WHERE id = ? AND session_id = ?`, text, segmentID, sessionID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fmt.Errorf("segment %s: %w", segmentID, ErrNotFound)
	}
	return touch(s.db, sessionID)
}

// DeleteSegment removes one Segment.
func (s *Store) DeleteSegment(sessionID, segmentID string) error {
	_, err := s.db.Exec(`DELETE FROM segments WHERE id = ? AND session_id = ?`, segmentID, sessionID)
	if err != nil {
		return err
	}
	return touch(s.db, sessionID)
}
