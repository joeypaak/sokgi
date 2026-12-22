package app

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

func TestFileName(t *testing.T) {
	tests := []struct{ title, want string }{
		{"사례 회의", "사례 회의"},
		{"Coagulation Lab — Lecture 04", "Coagulation Lab — Lecture 04"},
		{"3:30 회의/정리?", "3-30 회의-정리-"},
		{"  two\n lines ", "two lines"},
		{"../../etc/passwd", "-..-etc-passwd"},
		{".hidden.", "hidden"},
		{"", "Sokgi"},
		{" . ", "Sokgi"},
		{"con", "_con"},
		{"console", "console"},
	}
	for _, tt := range tests {
		if got := fileName(tt.title); got != tt.want {
			t.Errorf("%q: got %q, want %q", tt.title, got, tt.want)
		}
	}

	long := fileName(strings.Repeat("가", 300))
	if len(long) > 200 || len(long) < 190 || !utf8.ValidString(long) {
		t.Errorf("long title: %d bytes, valid %v", len(long), utf8.ValidString(long))
	}
}

// exportService has one Session with audio and exports to a temporary folder.
func exportService(t *testing.T, p Platform) (svc *Service, sess store.Session, dir string) {
	t.Helper()
	data := t.TempDir()
	svc, err := New(paths.Dirs{Data: data, Models: t.TempDir()}, p)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	if sess, err = svc.CreateSession(CreateSessionInput{Title: "사례 회의"}); err != nil {
		t.Fatal(err)
	}
	audio, format := filepath.Join(data, "audio", "1234.m4a"), "m4a"
	if err := os.WriteFile(audio, []byte("the recording"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := svc.store.SetAudio(sess.ID, &audio, &format, 3); err != nil {
		t.Fatal(err)
	}
	dir = t.TempDir()
	setLocation(t, svc, dir)
	sess, _ = svc.store.GetSession(sess.ID)
	return svc, sess, dir
}

func setLocation(t *testing.T, svc *Service, location string) {
	t.Helper()
	set, _ := svc.GetSettings()
	set.DownloadLocation = location
	if err := svc.UpdateSettings(set); err != nil {
		t.Fatal(err)
	}
}

func wantFile(t *testing.T, path, content string) {
	t.Helper()
	if got, err := os.ReadFile(path); err != nil || string(got) != content {
		t.Errorf("%s: %q %v, want %q", filepath.Base(path), got, err, content)
	}
}

func TestExportToFolder(t *testing.T) {
	var shown []string
	svc, sess, dir := exportService(t, Platform{ShowFile: func(p string) error { shown = append(shown, p); return nil }})

	// A second export gets its own name, and the first one stays as it was.
	for _, want := range []string{"사례 회의.m4a", "사례 회의 2.m4a"} {
		path, err := svc.ExportAudio(sess.ID)
		if err != nil || path != filepath.Join(dir, want) {
			t.Fatalf("got %q %v, want %s", path, err, want)
		}
		wantFile(t, path, "the recording")
	}
	path, err := svc.ExportText(sess.Title, "md", "# 회의")
	if err != nil || filepath.Base(path) != "사례 회의.md" {
		t.Fatalf("text: %q %v", path, err)
	}
	wantFile(t, path, "# 회의")

	if err := svc.ShowExport(path); err != nil || len(shown) != 1 || shown[0] != path {
		t.Errorf("show: %v %v", shown, err)
	}
	if svc.ShowExport("/etc/passwd") == nil || len(shown) != 1 {
		t.Error("only files that Sokgi exported may be shown")
	}
	if _, err := svc.ExportText("x", "app", ""); err == nil {
		t.Error("only text formats may be exported")
	}

	// A folder on a disk that is gone is an error, not a new folder.
	gone := filepath.Join(dir, "gone")
	setLocation(t, svc, gone)
	if path, err := svc.ExportAudio(sess.ID); err == nil {
		t.Errorf("exported to a missing folder: %s", path)
	}
	if _, err := os.Stat(gone); err == nil {
		t.Error("the missing folder was created")
	}
}

func TestExportAsksWhere(t *testing.T) {
	var answer, suggested string
	svc, sess, dir := exportService(t, Platform{SaveFile: func(_, name string) (string, error) {
		suggested = name
		return answer, nil
	}})
	t.Setenv("HOME", t.TempDir()) // the save window starts in Downloads, which is created if missing
	setLocation(t, svc, store.AskForLocation)

	if path, err := svc.ExportAudio(sess.ID); path != "" || err != nil {
		t.Errorf("cancelled: %q %v", path, err)
	}
	if suggested != "사례 회의.m4a" {
		t.Errorf("suggested %q", suggested)
	}

	// The window has asked about replacing this longer file.
	answer = filepath.Join(dir, "mine.m4a")
	os.WriteFile(answer, []byte("something much longer than the recording"), 0o600)
	if path, err := svc.ExportAudio(sess.ID); err != nil || path != answer {
		t.Fatalf("replace: %q %v", path, err)
	}
	wantFile(t, answer, "the recording")

	// Without an ending, it is added; that name was not asked about.
	answer = filepath.Join(dir, "mine")
	if path, err := svc.ExportAudio(sess.ID); err != nil || filepath.Base(path) != "mine 2.m4a" {
		t.Errorf("no ending: %q %v", path, err)
	}

	// Choosing the recording itself must not destroy it.
	answer = *sess.AudioPath
	if _, err := svc.ExportAudio(sess.ID); err == nil {
		t.Error("exporting onto the recording should fail")
	}
	wantFile(t, *sess.AudioPath, "the recording")
}
