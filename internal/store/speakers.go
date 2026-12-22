package store

import (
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
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for id, speaker := range speakers {
		if _, err := tx.Exec(`UPDATE segments SET speaker = ? WHERE id = ? AND session_id = ?`,
			speaker, id, sessionID); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`UPDATE sessions SET updated_at = ? WHERE id = ?`, now(), sessionID); err != nil {
		return err
	}
	return tx.Commit()
}

// RenameSpeaker gives a speaker a name, or takes it away when name is empty.
//
// Two speakers may have the same name. That is how the user says that the
// speaker model took one person for two. The numbers stay as they are, so it
// can be undone.
func (s *Store) RenameSpeaker(sessionID, speaker, name string) error {
	sess, err := s.GetSession(sessionID)
	if err != nil {
		return err
	}
	names := sess.SpeakerNames
	names[speaker] = strings.TrimSpace(name)
	if names[speaker] == "" {
		delete(names, speaker)
	}
	encoded, err := json.Marshal(names)
	if err != nil {
		return err
	}
	if _, err := s.db.Exec(`INSERT INTO session_speakers (session_id, names) VALUES (?, ?)
		ON CONFLICT (session_id) DO UPDATE SET names = excluded.names`, sessionID, string(encoded)); err != nil {
		return err
	}
	_, err = s.db.Exec(`UPDATE sessions SET updated_at = ? WHERE id = ?`, now(), sessionID)
	return err
}
