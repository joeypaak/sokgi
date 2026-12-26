package recorder

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"github.com/joeypaak/sokgi/internal/audio"
)

func TestCannotContinueTruncatedFLAC(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "test.flac")
	if err := audio.Encode(tone(4), audio.FLAC, path); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	partial := data[:len(data)*2/3]
	if err := os.WriteFile(path, partial, 0600); err != nil {
		t.Fatal(err)
	}
	src := &fakeSource{}
	rec := New(nil, func(string, any) {})
	defer rec.Stop()
	_, err = rec.Start(Params{SessionID: "test", AudioDir: dir, Format: audio.FLAC,
		ExistingAudio: path, Sources: []Source{src}, Engine: fakeEngine{}})
	if err == nil || src.out != nil {
		t.Fatal("started despite truncated FLAC")
	}
	if got, err := os.ReadFile(path); err != nil || !bytes.Equal(got, partial) {
		t.Fatalf("earlier FLAC changed: %v", err)
	}
	if files, err := os.ReadDir(dir); err != nil || len(files) != 1 {
		t.Fatalf("temporary file left behind: %v, %v", files, err)
	}
}
