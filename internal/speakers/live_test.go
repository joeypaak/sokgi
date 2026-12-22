package speakers

import (
	"context"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
)

// fakeModel "recognizes" a voice by its level: audio full of 0.1 is one voice,
// 0.2 another. Like the real one, it numbers them in the order it hears them.
type fakeModel struct {
	heard   []float32
	running bool
	busy    int // How many more times it has no time to listen.
}

func (m *fakeModel) Turns(_ context.Context, pcm []float32) ([]asr.Turn, error) {
	var out []asr.Turn
	numbers := map[float32]int{}
	for i, v := range pcm {
		if v == 0 {
			continue
		}
		if numbers[v] == 0 {
			numbers[v] = len(numbers) + 1
		}
		sec := float64(i) / asr.SampleRate
		if n := len(out); n > 0 && out[n-1].Speaker == numbers[v] && sec-out[n-1].EndSec < 0.01 {
			out[n-1].EndSec = sec
		} else {
			out = append(out, asr.Turn{StartSec: sec, EndSec: sec, Speaker: numbers[v]})
		}
	}
	return out, nil
}
func (m *fakeModel) Begin() error {
	if m.busy > 0 {
		m.busy--
		return asr.ErrBusy
	}
	m.heard, m.running = nil, true
	return nil
}
func (m *fakeModel) End() { m.running = false }
func (m *fakeModel) Feed(pcm []float32) ([]asr.Turn, float64, error) {
	if m.busy > 0 {
		m.busy--
		return nil, 0, asr.ErrBusy
	}
	m.heard = append(m.heard, pcm...)
	turns, err := m.Turns(context.Background(), m.heard)
	return turns, float64(len(m.heard)) / asr.SampleRate, err
}

func voice(level float32, sec float64) []float32 {
	out := make([]float32, int(sec*asr.SampleRate))
	for i := range out {
		out[i] = level
	}
	return out
}

func TestLiveKeepsNumbersWhenASessionGoesOn(t *testing.T) {
	// Before: a doctor (0.1) for 20 s, then a patient (0.2) for 3 s.
	earlier := append(voice(0.1, 20), voice(0.2, 3)...)
	lines := []Line{{0, 9, 1}, {9, 20, 1}, {20, 23, 2}, {23, 23.5, 0}}

	model := &fakeModel{}
	l := Listen(model, earlier, lines, 30) // 30: more was recorded than was saved.
	if err := l.Feed(nil); err != nil {
		t.Fatal(err)
	}
	if sec := float64(len(model.heard)) / asr.SampleRate; sec > 16 {
		t.Errorf("played %.1f s of earlier voices first", sec)
	}
	if len(l.Turns()) != 0 {
		t.Errorf("the introduction must not count: %v", l.Turns())
	}
	// Now the patient speaks first, then somebody new, then the doctor.
	for _, v := range []float32{0.2, 0.3, 0.1} {
		model.busy = 7 // It is working on a file for a moment. No audio may get lost.
		for range 20 {
			if err := l.Feed(voice(v, 0.1)); err != nil {
				t.Fatal(err)
			}
		}
	}
	var who []int
	for _, turn := range l.Turns() {
		who = append(who, turn.Speaker)
	}
	if len(who) != 3 || who[0] != 2 || who[1] != 3 || who[2] != 1 {
		t.Fatalf("speakers %v, want 2 3 1", who)
	}
	if start := l.Turns()[0].StartSec; start < 29.99 || start > 30.01 {
		t.Errorf("begins at %.2f, want 30", start)
	}

	at, ok := l.NextChange()
	if !ok || at < 31.99 || at > 32.01 {
		t.Fatalf("first change at %.2f, %v", at, ok)
	}
	l.ChangeHandled(at)
	if at, ok = l.NextChange(); !ok || at < 33.99 || at > 34.01 {
		t.Fatalf("second change at %.2f, %v", at, ok)
	}
	l.ChangeHandled(at)
	if _, ok = l.NextChange(); ok {
		t.Error("there is no third change")
	}
	if l.Close(); model.running {
		t.Error("the model still listens")
	}
}

func TestLiveWaitsForABusyModel(t *testing.T) {
	model := &fakeModel{busy: 5}
	l := Listen(model, nil, nil, 0)
	for i := range 10 {
		if err := l.Feed(voice(0.1, 0.1)); err != nil {
			t.Fatal(err)
		}
		if i < 5 && len(l.Turns()) != 0 {
			t.Error("a busy model can't have heard anything")
		}
	}
	if got := l.Turns(); len(got) != 1 || got[0].StartSec != 0 || got[0].EndSec < 0.99 {
		t.Errorf("got %v, want one voice from 0 to 1 s", got)
	}
	l.Close()
	Listen(&fakeModel{}, nil, nil, 0).Close() // Stopped before anything was heard.
}
