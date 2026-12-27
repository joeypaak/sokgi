package models

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCatalogIsPinnedAndHasNoWhisper(t *testing.T) {
	for _, m := range Catalog() {
		if strings.Contains(strings.ToLower(m.ID), "whisper") {
			t.Errorf("whisper must not be offered: %s", m.ID)
		}
		if len(m.Quants) == 0 || m.Quants[0].Tier != Standard {
			t.Errorf("%s: first quant must be standard", m.ID)
		}
		for _, q := range m.Quants {
			if !strings.Contains(q.DownloadURL, m.Source.Revision) {
				t.Errorf("%s: url not pinned to a commit: %s", m.ID, q.DownloadURL)
			}
			if len(q.SHA256) != 64 {
				t.Errorf("%s: bad sha256", q.Filename)
			}
		}
	}
}

func TestKoASRNanoCatalog(t *testing.T) {
	mgr, err := NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	m, err := mgr.Find(KoASRNanoID)
	if err != nil {
		t.Fatal(err)
	}
	if !m.Transcribes() || !m.SupportsCleanMode || m.TakesWords || m.Recommended {
		t.Fatalf("unexpected KoASR capabilities: %+v", m)
	}
	const repo = "https://huggingface.co/minpeter/koasr-nano-450m-gguf"
	if m.Source.GGUFURL != repo || m.DownloadURL != repo+"/resolve/"+m.Source.Revision+"/"+m.Filename {
		t.Fatalf("unexpected KoASR source: %s", m.DownloadURL)
	}
}

// fakeQuant serves body from a local test server.
func fakeQuant(t *testing.T, body []byte, claimedHash string) Quant {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write(body)
	}))
	t.Cleanup(srv.Close)
	return Quant{Filename: "test-Q8_0.gguf", DownloadURL: srv.URL, SizeBytes: int64(len(body)), SHA256: claimedHash}
}

func TestDownloadVerifiesHash(t *testing.T) {
	body := []byte("pretend this is a speech model")
	sum := sha256.Sum256(body)
	dir := t.TempDir()

	var last Progress
	q := fakeQuant(t, body, hex.EncodeToString(sum[:]))
	if err := download(context.Background(), dir, "test", q, func(p Progress) { last = p }); err != nil {
		t.Fatal(err)
	}
	if last.Status != "completed" || last.Percent != 100 {
		t.Fatalf("last progress: %+v", last)
	}
	if _, err := os.Stat(filepath.Join(dir, q.Filename)); err != nil {
		t.Fatal("file not in place:", err)
	}

	// A wrong hash must leave nothing behind, not even the .part file.
	dir2 := t.TempDir()
	bad := fakeQuant(t, body, strings.Repeat("0", 64))
	if err := download(context.Background(), dir2, "test", bad, nil); err == nil {
		t.Fatal("expected verification failure")
	}
	entries, _ := os.ReadDir(dir2)
	if len(entries) != 0 {
		t.Fatalf("files left after failed download: %v", entries)
	}
}

func TestListFindsInstalledAndCustomModels(t *testing.T) {
	dir := t.TempDir()
	m, err := NewManager(dir)
	if err != nil {
		t.Fatal(err)
	}
	// A custom model is any .gguf file that is not in the catalog.
	os.WriteFile(filepath.Join(dir, "my-model.gguf"), []byte("x"), 0o644)
	// A catalog file with the wrong size is not "installed".
	os.WriteFile(filepath.Join(dir, "silero-vad-v6.2-F32.gguf"), []byte("short"), 0o644)

	list, err := m.List()
	if err != nil {
		t.Fatal(err)
	}
	var custom, vad *Info
	for i := range list {
		switch list[i].ID {
		case "custom:my-model":
			custom = &list[i]
		case SileroVADID:
			vad = &list[i]
		}
	}
	if custom == nil || !custom.Installed || !custom.IsCustom {
		t.Fatalf("custom model: %+v", custom)
	}
	if vad == nil || vad.Installed {
		t.Fatalf("truncated vad must not count as installed: %+v", vad)
	}
	if m.VADPath() != "" {
		t.Fatal("VADPath should be empty")
	}
}
