package transcribe

import (
	"testing"

	"golang.org/x/text/unicode/norm"
)

func TestTitleFromPath(t *testing.T) {
	for path, want := range map[string]string{
		"/a/lecture 3.mp3":                   "lecture 3",
		"/a/" + norm.NFD.String("여성 강의.m4a"): "여성 강의",
		"/a/.mp3": "Imported audio",
	} {
		if got := TitleFromPath(path); got != want {
			t.Errorf("%q: got %q, want %q", path, got, want)
		}
	}
}
