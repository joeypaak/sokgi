package store

import (
	"errors"
	"path/filepath"
	"testing"
)

// Go note: any function named TestXxx(t *testing.T) in a _test.go file is a
// test. Run them all with `go test ./...`.

func openTemp(t *testing.T) *Store {
	t.Helper()
	// t.TempDir is deleted automatically after the test.
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func newSession(t *testing.T, s *Store, title string) Session {
	t.Helper()
	sess, err := s.CreateSession(NewSession{Title: title, Kind: "live", Language: "Korean",
		Model: "cohere-transcribe-2-nano", TranscriptMode: "clean", AudioSource: "mic"})
	if err != nil {
		t.Fatal(err)
	}
	return sess
}

func ptr[T any](v T) *T { return &v }

func TestSessionLifecycle(t *testing.T) {
	s := openTemp(t)
	sess := newSession(t, s, "간호학 강의")
	if sess.Kind != "live" || len(sess.Segments) != 0 {
		t.Fatalf("unexpected new session: %+v", sess)
	}

	segs := []Segment{
		{ID: NewID(), TimestampSec: 0, EndSec: ptr(2.0), Text: "오늘은 활력징후에 대해 배웁니다."},
		{ID: NewID(), TimestampSec: 2, EndSec: ptr(4.0), Text: "Blood pressure comes first."},
	}
	if err := s.AppendSegments(sess.ID, segs, 4); err != nil {
		t.Fatal(err)
	}
	got, err := s.GetSession(sess.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Segments) != 2 || got.DurationSec != 4 {
		t.Fatalf("after append: %+v", got)
	}
	if got.Segments[0].Text != segs[0].Text {
		t.Fatalf("segments out of order: %+v", got.Segments)
	}

	if err := s.UpdateSegment(sess.ID, segs[1].ID, "Heart rate comes first."); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteSegment(sess.ID, segs[0].ID); err != nil {
		t.Fatal(err)
	}
	got, _ = s.GetSession(sess.ID)
	if len(got.Segments) != 1 || got.Segments[0].Text != "Heart rate comes first." {
		t.Fatalf("after edit/delete: %+v", got.Segments)
	}

	pinned, err := s.TogglePin(sess.ID)
	if err != nil || !pinned {
		t.Fatalf("pin: %v %v", pinned, err)
	}

	if err := s.UpdateMeta(sess.ID, MetaPatch{Language: ptr("English")}); err != nil {
		t.Fatal(err)
	}
	got, _ = s.GetSession(sess.ID)
	if got.Language != "English" || got.Model != "cohere-transcribe-2-nano" {
		t.Fatalf("meta patch changed the wrong fields: %+v", got)
	}

	if _, err := s.DeleteSession(sess.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetSession(sess.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

func TestSearchFindsKoreanAndEnglish(t *testing.T) {
	s := openTemp(t)
	a := newSession(t, s, "Morning lecture")
	b := newSession(t, s, "회의록")
	_ = s.AppendSegments(a.ID, []Segment{{ID: NewID(), Text: "Measure the pulse for sixty seconds."}}, 3)
	_ = s.AppendSegments(b.ID, []Segment{{ID: NewID(), Text: "다음 주 실습 일정을 정했습니다."}}, 3)
	_ = s.UpdateNotes(a.ID, "Bring a stethoscope (50% off at the store)")

	cases := []struct {
		query string
		want  string // session id, or "" for no hits
	}{
		{"pulse", a.ID},
		{"PULSE", a.ID},       // case-insensitive
		{"실습 일정", b.ID},       // Korean, 3+ characters: served by the trigram index
		{"실습", b.ID},          // Korean, 2 characters: still found
		{"회의록", b.ID},         // title
		{"stethoscope", a.ID}, // notes
		{"50%", a.ID},         // % is literal, not a wildcard
		{"5_%", ""},
		{"nothing like this", ""},
	}
	for _, c := range cases {
		hits, err := s.Search(c.query)
		if err != nil {
			t.Fatalf("%q: %v", c.query, err)
		}
		if c.want == "" {
			if len(hits) != 0 {
				t.Errorf("%q: want no hits, got %+v", c.query, hits)
			}
			continue
		}
		if len(hits) != 1 || hits[0].SessionID != c.want {
			t.Errorf("%q: want %s, got %+v", c.query, c.want, hits)
		}
	}

	// Deleting a session removes it from the index through the triggers.
	_, _ = s.DeleteSession(b.ID)
	if hits, _ := s.Search("실습"); len(hits) != 0 {
		t.Errorf("deleted session still found: %+v", hits)
	}
}

func TestSettingsDefaultsAndPartialJSON(t *testing.T) {
	s := openTemp(t)
	got, err := s.Settings()
	if err != nil || got != DefaultSettings() {
		t.Fatalf("defaults: %+v %v", got, err)
	}
	// A value saved by an older version lacks newer fields; they keep defaults.
	if err := s.SetJSON(settingsKey, map[string]any{"theme": "light"}); err != nil {
		t.Fatal(err)
	}
	got, _ = s.Settings()
	if got.Theme != "light" || got.AudioFormat != "m4a" || got.Design != "soft" || got.Layout != "standard" || got.Animations != "vivid" {
		t.Fatalf("partial JSON: %+v", got)
	}
}

func TestSettingsFontSize(t *testing.T) {
	s := openTemp(t)
	tests := []struct {
		saved any
		want  float64
	}{
		{"compact", 14}, // the words are from version 2.0
		{"default", 15.5},
		{"large", 17},
		{18, 18},
		{13.5, 13.5},
	}
	for _, tt := range tests {
		// "theme" comes after "fontSize", so this also checks that a word there
		// doesn't stop the rest from loading.
		if err := s.SetJSON(settingsKey, map[string]any{"fontSize": tt.saved, "theme": "light"}); err != nil {
			t.Fatal(err)
		}
		got, err := s.Settings()
		if err != nil || got.FontSize != tt.want || got.Theme != "light" {
			t.Errorf("saved %v: got size %v, theme %q, err %v; want size %v", tt.saved, got.FontSize, got.Theme, err, tt.want)
		}
	}
}

func TestMigrationsAreRecorded(t *testing.T) {
	path := filepath.Join(t.TempDir(), "m.db")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	s.Close()
	s, err = Open(path) // Opening again must not re-run migration 1.
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if v, _ := s.SchemaVersion(); v != len(migrations) {
		t.Fatalf("schema version %d, want %d", v, len(migrations))
	}
}
