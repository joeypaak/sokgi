package store

import (
	"slices"
	"strings"
	"testing"
)

func TestWords(t *testing.T) {
	s := openTemp(t)
	one, err := s.CreateSession(NewSession{Title: "One"})
	if err != nil {
		t.Fatal(err)
	}
	two, err := s.CreateSession(NewSession{Title: "Two"})
	if err != nil {
		t.Fatal(err)
	}
	texts := func(sessionID string) string {
		t.Helper()
		list, err := s.Words(sessionID)
		if err != nil {
			t.Fatal(err)
		}
		var out []string
		for _, w := range list {
			out = append(out, w.Text)
		}
		return strings.Join(out, ",")
	}
	save := func(w Word) Word {
		t.Helper()
		saved, err := s.SaveWord(w)
		if err != nil {
			t.Fatal(err)
		}
		return saved
	}

	if list, err := s.Words(one.ID); err != nil || list == nil || len(list) != 0 {
		t.Errorf("want an empty list, not nil: %v %v", list, err)
	}
	save(Word{Text: "everywhere"})
	w := save(Word{SessionID: &one.ID, Text: "  Doc \n ling ", HeardAs: []string{" Dockling", "", "Doc ling", "\u1112\u1162"}})
	save(Word{SessionID: &two.ID, Text: "other"})
	if w.Text != "Doc ling" || !slices.Equal(w.HeardAs, []string{"Dockling", "해"}) {
		t.Errorf("not tidy: %+v", w)
	}
	if got := texts(one.ID); got != "Doc ling,everywhere" {
		t.Error(got)
	}
	if got := texts(""); got != "everywhere" {
		t.Error(got)
	}

	// For all Sessions from now on. It keeps its ID.
	w.SessionID, w.Text = nil, "Docling"
	if again := save(w); again.ID != w.ID {
		t.Error("it got a new ID")
	}
	if got := texts(two.ID); got != "other,everywhere,Docling" {
		t.Error(got)
	}
	if err := s.DeleteWord(w.ID); err != nil {
		t.Fatal(err)
	}
	// The words of a Session go with it.
	if _, err := s.DeleteSession(two.ID); err != nil {
		t.Fatal(err)
	}
	if got := texts(two.ID); got != "everywhere" {
		t.Error(got)
	}
	if _, err := s.SaveWord(Word{Text: " "}); err == nil {
		t.Error("an empty word was saved")
	}
}

func TestCorrectSegments(t *testing.T) {
	s := openTemp(t)
	sess, err := s.CreateSession(NewSession{Title: "One"})
	if err != nil {
		t.Fatal(err)
	}
	segs := []Segment{{ID: "a", Text: "bad"}, {ID: "b", Text: "fine"}, {ID: "c", Text: "bad bad"}}
	if err := s.AppendSegments(sess.ID, segs, 3); err != nil {
		t.Fatal(err)
	}
	fix := func(text string) string { return strings.ReplaceAll(text, "bad", "good") }
	for _, want := range []int{2, 0} { // The second time there is nothing left.
		if n, err := s.CorrectSegments(sess.ID, fix); err != nil || len(n) != want {
			t.Errorf("%v %v, want %d", n, err, want)
		}
	}
	got, _ := s.GetSession(sess.ID)
	if got.Segments[0].Text != "good" || got.Segments[1].Text != "fine" || got.Segments[2].Text != "good good" {
		t.Errorf("%+v", got.Segments)
	}
}
