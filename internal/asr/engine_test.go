package asr

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/joeypaak/sokgi/internal/audio"
)

func TestCancellationFinishesBeforeNextRun(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithCancel(t.Context())
		started, release := make(chan struct{}), make(chan struct{})
		stop := watchAbort(ctx, func() {
			close(started)
			<-release
		})
		cancel()
		<-started
		next := make(chan struct{})
		go func() {
			stop()
			close(next)
		}()
		synctest.Wait()
		select {
		case <-next:
			t.Error("next run started while previous abort was pending")
		default:
		}
		close(release)
		<-next
	})
}

// These tests use real models. They look in SOKGI_MODELS_DIR, then in
// Sokgi 1's and Sokgi 2's model folders, and skip when nothing is found.
func modelFile(t *testing.T, name string) string {
	t.Helper()
	home, _ := os.UserHomeDir()
	dirs := []string{
		os.Getenv("SOKGI_MODELS_DIR"),
		filepath.Join(home, "Library/Application Support/sh.paak.sokgi/models"),
		filepath.Join(home, "Library/Application Support/com.sokgi.app/models"),
	}
	for _, d := range dirs {
		if d == "" {
			continue
		}
		p := filepath.Join(d, name)
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	t.Skipf("model %s not found; set SOKGI_MODELS_DIR", name)
	return ""
}

// speech makes a Korean test sentence with macOS's text-to-speech.
func speech(t *testing.T, text string) []float32 {
	t.Helper()
	if runtime.GOOS != "darwin" {
		t.Skip("needs macOS `say`")
	}
	path := filepath.Join(t.TempDir(), "speech.aiff")
	if out, err := exec.Command("say", "-v", "Yuna", "-o", path, text).CombinedOutput(); err != nil {
		if out2, err2 := exec.Command("say", "-v", "Eddy (Korean (South Korea))", "-o", path, text).CombinedOutput(); err2 != nil {
			t.Skipf("no Korean voice: %s %s", out, out2)
		}
	}
	pcm, err := audio.DecodeAll(path)
	if err != nil {
		t.Fatal(err)
	}
	return pcm
}

func TestTranscribeKorean(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	path := modelFile(t, "cohere-transcribe-2.0-nano-Q8_0.gguf")
	pcm := speech(t, "안녕하세요. 오늘은 혈압을 재는 방법을 배워 보겠습니다.")

	e := NewEngine()
	defer e.Unload("")
	if err := e.Load("cohere-transcribe-2-nano", path); err != nil {
		t.Fatal(err)
	}
	e.Unload("")
	if e.abort != nil {
		t.Fatal("unloaded session kept its cancellation flag")
	}
	if err := e.Load("cohere-transcribe-2-nano", path); err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	chunks, err := e.Transcribe(context.Background(), pcm, Request{Language: "Korean", Clean: true})
	if err != nil {
		t.Fatal(err)
	}
	var text strings.Builder
	for _, c := range chunks {
		text.WriteString(c.Text)
	}
	t.Logf("%.1fs of audio in %v: %q", float64(len(pcm))/SampleRate, time.Since(start), text.String())
	if !strings.Contains(text.String(), "혈압") {
		t.Fatalf("expected 혈압 in %q", text.String())
	}

	// Cancelling before the run returns ErrCancelled at once.
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := e.Transcribe(ctx, pcm, Request{}); !errors.Is(err, ErrCancelled) {
		t.Fatalf("want ErrCancelled, got %v", err)
	}
}

func TestVAD(t *testing.T) {
	path := modelFile(t, "silero-vad-v6.2-F32.gguf")
	v := LoadVAD(path)
	defer v.Close()
	silence := make([]float32, SampleRate)
	if v.IsSpeech(silence) {
		t.Fatal("silence detected as speech")
	}
	pcm := speech(t, "지금부터 회의를 시작하겠습니다.")
	padded := append(append(make([]float32, SampleRate), pcm...), make([]float32, SampleRate)...)
	start, end, ok := v.SpeechRange(padded)
	if !ok {
		t.Fatal("speech not detected")
	}
	if start < SampleRate/2 || end > len(padded)-SampleRate/2 {
		t.Fatalf("range %d..%d of %d is not tight around the speech", start, end, len(padded))
	}
}

// It only shows that hints reach the model, not how well they work (see ADR 0014).
// Without this one, it writes 프로 세미드.
func TestWordsAsHints(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	path := modelFile(t, "Qwen3-ASR-0.6B-Q8_0.gguf")
	pcm := speech(t, "푸로세미드를 주고 소변량을 기록하세요.")

	e := NewEngine()
	defer e.Unload("")
	if err := e.Load("qwen3-asr-0.6b", path); err != nil {
		t.Fatal(err)
	}
	chunks, err := e.Transcribe(context.Background(), pcm, Request{Language: "Korean", Words: []string{"푸로세미드"}})
	if err != nil || len(chunks) != 1 || !strings.Contains(chunks[0].Text, "푸로세미드를") {
		t.Fatalf("got %v %v", chunks, err)
	}
}
