package audio

import (
	"sync"
	"time"
)

// silenceFiller keeps a recording as long as the time that passed. While
// nothing plays, Windows sends no system audio at all, not even silence.
// Without this, a minute of silence would be missing from the recording, and
// the times of all lines after it would be wrong.
type silenceFiller struct {
	out     chan<- []float32
	started time.Time

	mu   sync.Mutex
	sent int // samples
}

// late is how far the sound may be behind the clock. Below that, it is only
// on its way, and silence would cut a hole into it.
const late = 300 * time.Millisecond

// send passes on sound that arrived.
func (f *silenceFiller) send(samples []float32) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sent += len(samples)
	select {
	case f.out <- samples:
	default: // The consumer is far behind; drop rather than block the audio thread.
	}
}

// fill adds silence if the sound is behind at this time.
func (f *silenceFiller) fill(now time.Time) {
	f.mu.Lock()
	due := int((now.Sub(f.started)-late).Seconds()*SampleRate) - f.sent
	f.mu.Unlock()
	if due > 0 {
		f.send(make([]float32, due))
	}
}

func (f *silenceFiller) run(stop <-chan struct{}) {
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	for {
		select {
		case <-stop:
			return
		case now := <-tick.C:
			f.fill(now)
		}
	}
}
