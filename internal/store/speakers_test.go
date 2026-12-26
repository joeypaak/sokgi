package store

import (
	"path/filepath"
	"testing"
)

func TestSpeakers(t *testing.T) {
	s, err := Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	sess, err := s.CreateSession(NewSession{Title: "Meeting", Conversation: true})
	if err != nil || !sess.Conversation || len(sess.SpeakerNames) != 0 {
		t.Fatalf("new session: %+v, %v", sess, err)
	}
	one, three := "1", "3"
	if err := s.AppendSegments(sess.ID, []Segment{{ID: "a", Speaker: &one}, {ID: "b"}, {ID: "c", Speaker: &three}}, 9); err != nil {
		t.Fatal(err)
	}
	check := func(step string, names map[string]string, speakers ...string) {
		t.Helper()
		got, err := s.GetSession(sess.ID)
		if err != nil {
			t.Fatal(err)
		}
		if len(got.SpeakerNames) != len(names) {
			t.Errorf("%s: names %v, want %v", step, got.SpeakerNames, names)
		}
		for k, v := range names {
			if got.SpeakerNames[k] != v {
				t.Errorf("%s: names %v, want %v", step, got.SpeakerNames, names)
			}
		}
		for i, want := range speakers {
			have := ""
			if p := got.Segments[i].Speaker; p != nil {
				have = *p
			}
			if have != want {
				t.Errorf("%s: segment %d is by %q, want %q", step, i, have, want)
			}
		}
	}
	do := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	do(s.RenameSpeaker(sess.ID, "1", " Dr. Kim "))
	do(s.SetSpeakers(sess.ID, map[string]string{"b": "2"}))
	check("named", map[string]string{"1": "Dr. Kim"}, "1", "2", "3")
	do(s.RenameSpeaker(sess.ID, "3", "Dr. Kim"))
	check("one person with two numbers", map[string]string{"1": "Dr. Kim", "3": "Dr. Kim"}, "1", "2", "3")
	do(s.RenamePerson(sess.ID, "1", "Kim"))
	check("renamed together", map[string]string{"1": "Kim", "3": "Kim"}, "1", "2", "3")
	do(s.RenamePerson(sess.ID, "1", ""))
	check("both names removed", map[string]string{}, "1", "2", "3")
	do(s.RenameSpeaker(sess.ID, "1", "Dr. Kim"))
	do(s.RenameSpeaker(sess.ID, "3", "Dr. Kim"))
	do(s.RenameSpeaker(sess.ID, "1", ""))
	check("name removed", map[string]string{"3": "Dr. Kim"}, "1", "2", "3")

	off := false
	do(s.UpdateMeta(sess.ID, MetaPatch{Conversation: &off}))
	if got, _ := s.GetSession(sess.ID); got.Conversation {
		t.Error("speaker recognition is still on")
	}
	if _, err := s.DeleteSession(sess.ID); err != nil {
		t.Fatal(err)
	}
	var rows int
	s.db.QueryRow(`SELECT COUNT(*) FROM session_speakers`).Scan(&rows)
	if rows != 0 {
		t.Error("deleting a Session left its speakers behind")
	}
}

// Sokgi 2.0 refuses a database with more migrations than it knows (1).
func TestOlderSokgiCanStillOpenTheDatabase(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sokgi.db")
	for range 2 { // The additions must also survive a second start.
		s, err := Open(path)
		if err != nil {
			t.Fatal(err)
		}
		if v, _ := s.SchemaVersion(); v != 1 {
			t.Errorf("schema version %d, want 1", v)
		}
		s.Close()
	}
}
