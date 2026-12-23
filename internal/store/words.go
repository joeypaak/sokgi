package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// Word is a name or term that Sokgi should spell right (see GLOSSARY.md: My
// words).
type Word struct {
	ID string `json:"id"`
	// SessionID is the Session it belongs to, or nil: it is for all Sessions.
	SessionID *string  `json:"sessionId"`
	Text      string   `json:"text"`
	HeardAs   []string `json:"heardAs"` // Wrong spellings to replace.
}

// Words returns the words that count for a Session: first its own, then those
// for all Sessions, each in the order in which they were added. With "" it
// returns only those for all.
func (s *Store) Words(sessionID string) ([]Word, error) {
	// rowid is a number that SQLite gives each new row.
	rows, err := s.db.Query(`SELECT id, session_id, text, heard_as FROM words
		WHERE session_id = ? OR session_id IS NULL ORDER BY session_id IS NULL, rowid`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Word{} // Not nil, so that JavaScript gets [] and not null.
	for rows.Next() {
		var w Word
		var heardAs string
		if err := rows.Scan(&w.ID, &w.SessionID, &w.Text, &heardAs); err != nil {
			return nil, err
		}
		if err := json.Unmarshal([]byte(heardAs), &w.HeardAs); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

// SaveWord adds a word, or changes the one with the same ID. It returns the
// word as it was saved.
func (s *Store) SaveWord(w Word) (Word, error) {
	if w.Text = tidy(w.Text); w.Text == "" {
		return Word{}, errors.New("a word can't be empty")
	}
	heardAs := []string{}
	for _, wrong := range w.HeardAs {
		// Replacing a word with itself would do nothing.
		if wrong = tidy(wrong); wrong != "" && wrong != w.Text {
			heardAs = append(heardAs, wrong)
		}
	}
	w.HeardAs = heardAs
	encoded, err := json.Marshal(heardAs)
	if err != nil {
		return Word{}, err
	}
	if w.ID == "" {
		w.ID = NewID()
	}
	_, err = s.db.Exec(`INSERT INTO words (id, session_id, text, heard_as) VALUES (?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET session_id = excluded.session_id, text = excluded.text, heard_as = excluded.heard_as`,
		w.ID, w.SessionID, w.Text, string(encoded))
	return w, err
}

// tidy makes one line with single spaces. Korean can be written with whole
// syllables or with single letters, which look the same: NFC means syllables,
// as the speech models write them.
func tidy(s string) string { return strings.Join(strings.Fields(norm.NFC.String(s)), " ") }

func (s *Store) DeleteWord(id string) error {
	_, err := s.db.Exec(`DELETE FROM words WHERE id = ?`, id)
	return err
}

// CorrectSegments runs fix over every Segment of a Session and saves the ones
// that it changed. It returns their new text, by Segment id.
func (s *Store) CorrectSegments(sessionID string, fix func(text string) string) (map[string]string, error) {
	segs, err := s.segments(sessionID)
	if err != nil {
		return nil, err
	}
	changed := map[string]string{}
	err = s.inTx(func(tx *sql.Tx) error {
		for _, seg := range segs {
			text := fix(seg.Text)
			if text == seg.Text {
				continue
			}
			changed[seg.ID] = text
			if _, err := tx.Exec(`UPDATE segments SET text = ? WHERE id = ?`, text, seg.ID); err != nil {
				return err
			}
		}
		if len(changed) == 0 {
			return nil
		}
		return touch(tx, sessionID)
	})
	return changed, err
}
