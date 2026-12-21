package app

import (
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/paths"
)

// newTestService builds a Service in a temp folder whose models folder
// links to real model files found on this machine (they are only read).
func newTestService(t *testing.T) (*Service, *[]string) {
	t.Helper()
	home, _ := os.UserHomeDir()
	var src string
	for _, d := range []string{os.Getenv("SOKGI_MODELS_DIR"),
		filepath.Join(home, "Library/Application Support/sh.paak.sokgi/models"),
		filepath.Join(home, "Library/Application Support/com.sokgi.app/models")} {
		if d != "" {
			if _, err := os.Stat(filepath.Join(d, "cohere-transcribe-2.0-nano-Q8_0.gguf")); err == nil {
				src = d
				break
			}
		}
	}
	if src == "" {
		t.Skip("Cohere Transcribe 2 Nano not found; set SOKGI_MODELS_DIR")
	}
	root := t.TempDir()
	dirs := paths.Dirs{Data: root, Models: filepath.Join(root, "models")}
	os.MkdirAll(dirs.Models, 0o755)
	for _, f := range []string{"cohere-transcribe-2.0-nano-Q8_0.gguf", "silero-vad-v6.2-F32.gguf"} {
		os.Symlink(filepath.Join(src, f), filepath.Join(dirs.Models, f))
	}
	var mu sync.Mutex
	var events []string
	svc, err := New(dirs, Platform{Emit: func(name string, _ any) {
		mu.Lock()
		events = append(events, name)
		mu.Unlock()
	}})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	return svc, &events
}

func TestImportSearchRetranscribeAndServeAudio(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	svc, events := newTestService(t)
	file := filepath.Join(t.TempDir(), "강의.aiff")
	if out, err := exec.Command("say", "-v", "Yuna", "-o", file,
		"오늘 실습에서는 맥박과 호흡을 측정합니다. 결과는 차트에 기록하세요.").CombinedOutput(); err != nil {
		t.Skipf("say: %v %s", err, out)
	}

	// No default model yet: Sokgi uses the one that is installed.
	if got := svc.resolveModel(""); got != models.NanoID {
		t.Fatalf("resolveModel picked %q", got)
	}

	set, _ := svc.GetSettings()
	set.DefaultModel = models.NanoID
	set.DefaultLanguage = "Korean"
	if err := svc.UpdateSettings(set); err != nil {
		t.Fatal(err)
	}

	sess, err := svc.TranscribeAudioFile(file, ImportOptions{})
	if err != nil {
		t.Fatal(err)
	}
	var text strings.Builder
	for _, s := range sess.Segments {
		text.WriteString(s.Text)
	}
	t.Logf("title %q, %.1fs, text %q", sess.Title, sess.DurationSec, text.String())
	if sess.Kind != "import" || sess.Title != "강의" || !strings.Contains(text.String(), "맥박") {
		t.Fatalf("unexpected import: %+v", sess)
	}
	if sess.AudioPath == nil || *sess.AudioFormat != "m4a" {
		t.Fatalf("audio copy not saved: %+v", sess)
	}
	if (*events)[len(*events)-1] != "import-progress" {
		t.Fatalf("events: %v", *events)
	}

	hits, _ := svc.SearchSessions("호흡")
	if len(hits) != 1 {
		t.Fatalf("search: %+v", hits)
	}

	again, err := svc.RetranscribeSession(sess.ID)
	if err != nil || len(again.Segments) == 0 {
		t.Fatalf("retranscribe: %v %+v", err, again)
	}

	url, err := svc.GetPlayableAudioURL(sess.ID)
	if err != nil || !strings.HasPrefix(url, AudioURLPrefix) {
		t.Fatalf("url %q %v", url, err)
	}
	h := AudioMiddleware(svc)(http.NotFoundHandler())
	req := httptest.NewRequest("GET", url, nil)
	req.Header.Set("Range", "bytes=0-99")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Body.Len() != 100 {
		t.Fatalf("range request: %d, %d bytes", rec.Code, rec.Body.Len())
	}

	if err := svc.DeleteSession(sess.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(*sess.AudioPath); !os.IsNotExist(err) {
		t.Fatal("audio file should be deleted with the session")
	}
}
