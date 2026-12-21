package store

import "strings"

// SearchHit is one Session that matches a search, with a line to show.
type SearchHit struct {
	SessionID string `json:"sessionId"`
	Title     string `json:"title"`
	Snippet   string `json:"snippet"`
}

// Search finds Sessions whose title, notes or transcript contain query.
// Case is ignored. An empty query lists every Session.
func (s *Store) Search(query string) ([]SearchHit, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return s.allAsHits()
	}

	// search_index uses the trigram tokenizer, which can answer LIKE queries
	// from its index when the pattern has at least 3 characters. Shorter
	// patterns (common in Korean: "회의") still work; SQLite just scans.
	// Escape LIKE's wildcards so a search for "50%" means the text "50%".
	escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(query)
	pattern := "%" + escaped + "%"

	rows, err := s.db.Query(`
		WITH matches AS (
			SELECT session_id, segment_id, text
			FROM search_index
			WHERE text LIKE ? ESCAPE '\'
		)
		SELECT s.id, s.title,
			COALESCE(
				(SELECT seg.text FROM matches m JOIN segments seg ON seg.id = m.segment_id
				 WHERE m.session_id = s.id ORDER BY seg.position LIMIT 1),
				(SELECT text FROM segments WHERE session_id = s.id ORDER BY position LIMIT 1),
				''
			)
		FROM sessions s
		WHERE s.id IN (SELECT session_id FROM matches)
		ORDER BY s.pinned DESC, s.updated_at DESC
		LIMIT 50`, pattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	hits := []SearchHit{}
	for rows.Next() {
		var h SearchHit
		if err := rows.Scan(&h.SessionID, &h.Title, &h.Snippet); err != nil {
			return nil, err
		}
		hits = append(hits, h)
	}
	return hits, rows.Err()
}

func (s *Store) allAsHits() ([]SearchHit, error) {
	rows, err := s.db.Query(`
		SELECT s.id, s.title,
			COALESCE((SELECT text FROM segments WHERE session_id = s.id ORDER BY position LIMIT 1), '')
		FROM sessions s ORDER BY s.pinned DESC, s.updated_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	hits := []SearchHit{}
	for rows.Next() {
		var h SearchHit
		if err := rows.Scan(&h.SessionID, &h.Title, &h.Snippet); err != nil {
			return nil, err
		}
		hits = append(hits, h)
	}
	return hits, rows.Err()
}
