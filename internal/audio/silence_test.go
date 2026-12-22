package audio

import (
	"testing"
	"time"
)

func TestSilenceFillerKeepsTime(t *testing.T) {
	out := make(chan []float32, 100)
	start := time.Now()
	f := &silenceFiller{started: start, out: out}

	f.fill(start.Add(200 * time.Millisecond)) // Only a little late: wait.
	if f.sent != 0 {
		t.Fatalf("filled %d samples too early", f.sent)
	}
	f.fill(start.Add(10 * time.Second)) // Nothing played for ten seconds.
	f.send(make([]float32, SampleRate)) // Then one second of sound.
	f.fill(start.Add(11 * time.Second)) // Nothing is missing now.

	want := int(10.7 * SampleRate)
	if f.sent != want {
		t.Fatalf("sent %d samples, not %d", f.sent, want)
	}
	got := 0
	for len(out) > 0 {
		got += len(<-out)
	}
	if got != want {
		t.Fatalf("passed on %d samples, not %d", got, want)
	}
}
