package recorder

import (
	"errors"
	"testing"
	"time"
)

type countingSource struct {
	fakeSource
	stops int
	err   error
}

func (c *countingSource) Start(out chan<- []float32) error {
	if c.err != nil {
		return c.err
	}
	return c.fakeSource.Start(out)
}
func (c *countingSource) Stop() { c.stops++ }

func loud() []float32 {
	out := make([]float32, 320)
	for i := range out {
		out[i] = 0.1
	}
	return out
}

func TestSoundCheck(t *testing.T) {
	levels := make(chan LevelEvent, 100)
	r := New(nil, func(name string, data any) {
		if name != EventLevel {
			t.Errorf("unexpected event %s", name)
			return
		}
		levels <- data.(LevelEvent)
	})
	src := &countingSource{}
	if err := r.StartCheck([]Source{src}); err != nil {
		t.Fatal(err)
	}
	src.out <- loud()
	select {
	case ev := <-levels:
		if ev.SessionID != "" || ev.Level < 0.6 || ev.Level > 0.7 {
			t.Errorf("got %+v, want level 0.65 and no session", ev)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("no level")
	}
	if r.Status().IsRecording {
		t.Error("a sound check is not a recording")
	}
	r.StopCheck()
	r.StopCheck() // Nothing to stop: must not hang or panic.
	if src.stops != 1 {
		t.Errorf("source stopped %d times, want 1", src.stops)
	}
}

// If the second source fails, the first one must not keep listening.
func TestSoundCheckFails(t *testing.T) {
	r := New(nil, func(string, any) {})
	first, second := &countingSource{}, &countingSource{err: errors.New("not allowed")}
	if err := r.StartCheck([]Source{first, second}); err == nil {
		t.Fatal("want an error")
	}
	if first.stops != 1 {
		t.Error("the first source is still listening")
	}
}

func TestRecordingEndsSoundCheck(t *testing.T) {
	src := &countingSource{}
	h := start(t, func(p *Params) {})
	if err := h.rec.StartCheck([]Source{src}); err == nil {
		t.Error("want an error while recording")
	}
	h.rec.Stop()
	if err := h.rec.StartCheck([]Source{src}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.rec.Start(Params{SessionID: h.sessID, Sources: []Source{&fakeSource{}}, Engine: fakeEngine{}, Format: "wav", AudioDir: t.TempDir()}); err != nil {
		t.Fatal(err)
	}
	defer h.rec.Stop()
	if src.stops != 1 {
		t.Error("the sound check goes on during the recording")
	}
}
