package store

import (
	"database/sql"
	"encoding/json"
	"strings"
)

// SetConversation switches a Session to conversation mode, which shows who says
// what, or back to transcription mode.
func (s *Store) SetConversation(sessionID string, on bool) error {
	// "Upsert": insert a row, or update the one that is there already.
	_, err := s.db.Exec(`INSERT INTO session_speakers (session_id, conversation) VALUES (?, ?)
		ON CONFLICT (session_id) DO UPDATE SET conversation = excluded.conversation`, sessionID, on)
	return err
}

// SetSpeakers says who spoke some Segments. The map goes from Segment id to
// speaker number.
func (s *Store) SetSpeakers(sessionID string, speakers map[string]string) error {
	return s.inTx(func(tx *sql.Tx) error {
		for id, speaker := range speakers {
			if _, err := tx.Exec(`UPDATE segments SET speaker = ? WHERE id = ? AND session_id = ?`,
				speaker, id, sessionID); err != nil {
				return err
			}
		}
		return touch(tx, sessionID)
	})
}

// RenameSpeaker gives a speaker a name, or takes it away when name is empty.
//
// Two speakers may have the same name. That is how the user says that the
// speaker model took one person for two. The numbers stay as they are, so it
// can be undone.
func (s *Store) RenameSpeaker(sessionID, speaker, name string) error {
	return s.renameSpeaker(sessionID, speaker, name, false)
}

// RenamePerson changes all speaker numbers joined under the same name.
func (s *Store) RenamePerson(sessionID, speaker, name string) error {
	return s.renameSpeaker(sessionID, speaker, name, true)
}

func (s *Store) renameSpeaker(sessionID, speaker, name string, together bool) error {
	name = strings.TrimSpace(name)
	return s.inTx(func(tx *sql.Tx) error {
		if _, err := tx.Exec(`INSERT INTO session_speakers (session_id) VALUES (?)
			ON CONFLICT (session_id) DO NOTHING`, sessionID); err != nil {
			return err
		}
		var raw string
		if err := tx.QueryRow(`SELECT names FROM session_speakers WHERE session_id = ?`, sessionID).Scan(&raw); err != nil {
			return err
		}
		var names map[string]string
		if err := json.Unmarshal([]byte(raw), &names); err != nil {
			return err
		}
		if names == nil {
			names = make(map[string]string)
		}
		old := names[speaker]
		names[speaker] = name
		for id, current := range names {
			if id == speaker || (together && old != "" && current == old) {
				if name == "" {
					delete(names, id)
				} else {
					names[id] = name
				}
			}
		}
		encoded, err := json.Marshal(names)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`UPDATE session_speakers SET names = ? WHERE session_id = ?`, string(encoded), sessionID); err != nil {
			return err
		}
		return touch(tx, sessionID)
	})
}
