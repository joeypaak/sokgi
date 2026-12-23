package store

import (
	"errors"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/joeypaak/sokgi/internal/search"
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

func TestSearchItems(t *testing.T) {
	s := openTemp(t)
	a := newSession(t, s, "Morning lecture")
	b := newSession(t, s, "회의록")
	_ = s.AppendSegments(a.ID, []Segment{{ID: NewID(), Text: "Measure the pulse."}, {ID: NewID(), Text: "For sixty seconds."}}, 3)
	_ = s.UpdateNotes(a.ID, "Bring a stethoscope\n\nand a pen")
	if _, err := s.TogglePin(b.ID); err != nil {
		t.Fatal(err)
	}

	items, err := s.SearchItems()
	if err != nil {
		t.Fatal(err)
	}
	want := []search.Item{
		{ID: b.ID, Title: "회의록"}, // Pinned, so it comes first.
		{ID: a.ID, Title: "Morning lecture", Lines: []string{"Measure the pulse.", "For sixty seconds.", "Bring a stethoscope", "and a pen"}},
	}
	if !reflect.DeepEqual(items, want) {
		t.Errorf("got %+v, want %+v", items, want)
	}
}

func TestSettingsDefaultsAndPartialJSON(t *testing.T) {
	s := openTemp(t)
	got, err := s.Settings()
	if err != nil || !reflect.DeepEqual(got, DefaultSettings()) {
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
