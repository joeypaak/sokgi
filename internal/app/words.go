package app

import (
	"log"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/store"
	"github.com/joeypaak/sokgi/internal/words"
)

// ListWords returns the user's words that count for a Session.
func (s *Service) ListWords(sessionID string) ([]store.Word, error) {
	return s.store.Words(sessionID)
}

// SaveWord adds a word, or changes the one with the same ID.
func (s *Service) SaveWord(w store.Word) (store.Word, error) { return s.store.SaveWord(w) }

func (s *Service) DeleteWord(id string) error { return s.store.DeleteWord(id) }

// CorrectSession replaces the wrong spellings in text that is already there. It
// returns the new text of the Segments it changed, by id.
func (s *Service) CorrectSession(sessionID string) (map[string]string, error) {
	list, err := s.store.Words(sessionID)
	if err != nil {
		return nil, err
	}
	return s.store.CorrectSegments(sessionID, words.NewCorrector(entries(list)).Fix)
}

// transcriber is the speech model, with the user's words for this Session.
// Import passes "", because its Session doesn't exist yet.
func (s *Service) transcriber(sessionID string) asr.Transcriber {
	return words.Transcriber{Transcriber: s.engine, List: func() []words.Word {
		list, err := s.store.Words(sessionID)
		if err != nil {
			log.Printf("words: %v", err) // The transcript matters more.
		}
		return entries(list)
	}}
}

func entries(list []store.Word) []words.Word {
	out := make([]words.Word, 0, len(list))
	for _, w := range list {
		out = append(out, words.Word{Text: w.Text, HeardAs: w.HeardAs})
	}
	return out
}
