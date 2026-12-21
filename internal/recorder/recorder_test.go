package recorder

import (
	"context"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/store"
)

// fakeSource lets a test push audio as if from a microphone.
type fakeSource struct{ out chan<- []float32 }

func (f *fakeSource) Start(out chan<- []float32) error { f.out = out; return nil }
func (f *fakeSource) Stop()                            {}

// fakeEngine "transcribes" by reporting how much audio it heard.
type fakeEngine struct{}

func (fakeEngine) Load(string, string) error { return nil }
func (fakeEngine) Transcribe(_ context.Context, pcm []float32, _ asr.Request) ([]asr.Chunk, error) {
	sec := float64(len(pcm)) / audio.SampleRate
	return []asr.Chunk{{StartSec: 0, EndSec: sec, Text: fmt.Sprintf("heard %.1fs", sec)}}, nil
}

type event struct {
	name string
	data any
}

type harness struct {
	t      *testing.T
	st     *store.Store
	rec    *Recorder
	src    *fakeSource
	sessID string
	mu     sync.Mutex
	events []event
}

func start(t *testing.T) *harness {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	sess, _ := st.CreateSession(store.NewSession{Title: "t", Kind: "live", AudioSource: "mic"})
	h := &harness{t: t, st: st, src: &fakeSource{}, sessID: sess.ID}
	h.rec = New(st, func(name string, data any) {
		h.mu.Lock()
		h.events = append(h.events, event{name, data})
		h.mu.Unlock()
	})
	_, err = h.rec.Start(Params{SessionID: sess.ID, Sources: []Source{h.src}, Engine: fakeEngine{},
		Format: audio.WAV, AudioDir: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	return h
}

// feed sends audio in real time, 100 ms at a time.
func (h *harness) feed(speech bool, ms int) {
	for i := 0; i < ms/100; i++ {
		chunk := make([]float32, audio.SampleRate/10)
		if speech {
			for j := range chunk {
				chunk[j] = float32(0.2 * math.Sin(float64(j)/5))
			}
		}
		h.src.out <- chunk
		time.Sleep(100 * time.Millisecond)
	}
}

// names lists events without level updates; an empty draft is "cleared".
func (h *harness) names() []string {
	h.mu.Lock()
	defer h.mu.Unlock()
	var out []string
	for _, e := range h.events {
		switch d := e.data.(type) {
		case LevelEvent:
			continue
		case DraftEvent:
			if d.Text == "" {
				out = append(out, "cleared")
				continue
			}
		}
		out = append(out, e.name)
	}
	return out
}

func TestPauseCommitsThenStopSavesAudio(t *testing.T) {
	h := start(t)
	h.feed(true, 1500)
	h.feed(false, 1200)
	h.rec.Stop()

	names := h.names()
	commit := -1
	for i, n := range names {
		if n == EventCommitted {
			commit = i
			break
		}
	}
	if commit < 1 {
		t.Fatalf("want drafts then a commit, got %v", names)
	}
	for _, n := range names[:commit] {
		if n != EventDraft {
			t.Fatalf("only drafts may come before the commit: %v", names)
		}
	}
	tail := names[commit:]
	want := []string{EventCommitted, "cleared", EventStopped}
	if fmt.Sprint(tail) != fmt.Sprint(want) {
		t.Fatalf("tail %v, want %v", tail, want)
	}

	h.mu.Lock()
	stopped := h.events[len(h.events)-1].data.(StoppedEvent)
	h.mu.Unlock()
	if stopped.AudioPath == nil {
		t.Fatal("audio not saved")
	}
	if _, err := os.Stat(*stopped.AudioPath); err != nil {
		t.Fatal(err)
	}
	if stopped.DurationSec < 2.4 || stopped.DurationSec > 3.0 {
		t.Fatalf("duration %.2f", stopped.DurationSec)
	}
	sess, _ := h.st.GetSession(h.sessID)
	if len(sess.Segments) != 1 || sess.AudioFormat == nil || *sess.AudioFormat != "wav" {
		t.Fatalf("session after stop: %+v", sess)
	}
	if sess.Segments[0].TimestampSec > 0.2 {
		t.Fatalf("segment should start near 0, got %.2f", sess.Segments[0].TimestampSec)
	}
}

func TestStopMidSpeechCommitsBeforeStopped(t *testing.T) {
	h := start(t)
	h.feed(true, 1200)
	h.rec.Stop()
	names := h.names()
	if len(names) < 2 || names[len(names)-2] != EventCommitted || names[len(names)-1] != EventStopped {
		t.Fatalf("got %v", names)
	}
}

func TestLongSpeechCommitsAtCap(t *testing.T) {
	h := start(t)
	h.src.out <- make([]float32, 0) // no-op
	long := make([]float32, audio.SampleRate*19)
	for i := range long {
		long[i] = float32(0.2 * math.Sin(float64(i)/5))
	}
	h.src.out <- long
	time.Sleep(400 * time.Millisecond)
	found := false
	for _, n := range h.names() {
		if n == EventCommitted {
			found = true
		}
	}
	if !found {
		t.Fatal("expected a commit at the 18 s cap without a pause")
	}
	h.rec.Stop()
	if st := h.rec.Status(); st.IsRecording {
		t.Fatal("still recording after Stop")
	}
}

func TestOnlyOneRecordingAtATime(t *testing.T) {
	h := start(t)
	defer h.rec.Stop()
	_, err := h.rec.Start(Params{SessionID: "other", Sources: []Source{&fakeSource{}}, Engine: fakeEngine{}})
	if err == nil {
		t.Fatal("second Start should fail")
	}
}
