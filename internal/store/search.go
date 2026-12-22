package store

import (
	"strings"

	"github.com/joeypaak/sokgi/internal/search"
)

// SearchItems returns every Session with its lines and notes, for the search.
// The order is the one of the sidebar.
func (s *Store) SearchItems() ([]search.Item, error) {
	rows, err := s.db.Query(`SELECT id, title, notes FROM sessions ORDER BY pinned DESC, updated_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []search.Item{}
	notes := map[string]string{}
	place := map[string]int{} // Session ID to its place in items.
	for rows.Next() {
		var item search.Item
		var note string
		if err := rows.Scan(&item.ID, &item.Title, &note); err != nil {
			return nil, err
		}
		place[item.ID], notes[item.ID] = len(items), note
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	lines, err := s.db.Query(`SELECT session_id, text FROM segments ORDER BY session_id, position`)
	if err != nil {
		return nil, err
	}
	defer lines.Close()
	for lines.Next() {
		var id, text string
		if err := lines.Scan(&id, &text); err != nil {
			return nil, err
		}
		if i, ok := place[id]; ok {
			items[i].Lines = append(items[i].Lines, text)
		}
	}
	for i := range items {
		for line := range strings.Lines(notes[items[i].ID]) {
			if line = strings.TrimSpace(line); line != "" {
				items[i].Lines = append(items[i].Lines, line)
			}
		}
	}
	return items, lines.Err()
}
