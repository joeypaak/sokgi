package models

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestPackLanguages(t *testing.T) {
	for _, tt := range []struct{ id, want string }{
		{"tinyasr-en", "English"}, {"tinyasr-ko", "Korean"}, {"apple-speech-en", "English"}, {"apple-speech-ja", "Auto-detect"},
		{NanoID, "Auto-detect"}, {"custom:tinyasr-ko", "Auto-detect"}, {"apple-speech-unknown", "Auto-detect"},
	} {
		t.Run(tt.id, func(t *testing.T) {
			if got := Language(tt.id, "Auto-detect"); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestTinyPackLifecycle(t *testing.T) {
	m, err := NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for _, pack := range tinyModels() {
		t.Run(pack.ID, func(t *testing.T) {
			if _, err := m.Path(pack.ID); !errors.Is(err, ErrNotInstalled) {
				t.Fatalf("before install: %v", err)
			}
			q := pack.Quants[0]
			if q.Filename == "" || q.SizeBytes == 0 || pack.Language != Language(pack.ID, "") {
				t.Fatalf("invalid pack: %+v", pack)
			}
			file := filepath.Join(m.dir, q.Filename)
			f, err := os.Create(file)
			if err != nil {
				t.Fatal(err)
			}
			err = f.Truncate(q.SizeBytes)
			f.Close()
			if err != nil {
				t.Fatal(err)
			}
			if got, err := m.Path(pack.ID); err != nil || got != file {
				t.Fatalf("installed path %q: %v", got, err)
			}
			if err := m.Delete(pack.ID); err != nil {
				t.Fatal(err)
			}
			if _, err := m.Path(pack.ID); !errors.Is(err, ErrNotInstalled) {
				t.Fatalf("after delete: %v", err)
			}
		})
	}
}

func TestUnknownSystemPack(t *testing.T) {
	m, err := NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Download(context.Background(), "apple-speech-unsupported", "", nil); err == nil {
		t.Fatal("accepted an unsupported system language")
	}
}

func TestAppleCatalog(t *testing.T) {
	list := appleCatalog("ko installed\nen available\nja installed\nfr installed\n")
	if len(list) != 2 || !list[0].Installed || !list[0].System || list[1].Installed {
		t.Fatalf("unexpected packs: %+v", list)
	}
}

func TestMarkCautions(t *testing.T) {
	list := append(Catalog(), appleCatalog("en installed")...)
	MarkCautions(list, func(size int64) bool { return size > 2<<30 })
	for _, m := range list {
		if m.ID == Cohere2ID && (!m.Caution || m.Quants[1].Caution) {
			t.Fatal("standard and compact must be assessed separately")
		}
	}
	MarkCautions(list, func(int64) bool { return true })
	for _, m := range list {
		if (m.Language != "" || !m.Transcribes()) && m.Caution {
			t.Errorf("unexpected warning on %s", m.ID)
		}
	}
}
