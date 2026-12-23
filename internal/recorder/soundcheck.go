package recorder

import (
	"errors"
	"fmt"
	"time"

	"github.com/joeypaak/sokgi/internal/asr"
)

// soundCheck listens without recording, so that people can see whether their
// microphone works. It only measures how loud it is: nothing is kept.
type soundCheck struct {
	sources []Source
	stop    chan struct{}
	done    chan struct{}
}

// StartCheck begins a sound check. Its LevelEvents have no Session id.
func (r *Recorder) StartCheck(sources []Source) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.active != nil {
		return errors.New("a recording is running")
	}
	r.stopCheck()

	in := make(chan []float32, 512) // The sources share it: only loudness matters.
	for i, src := range sources {
		if err := src.Start(in); err != nil {
			for _, started := range sources[:i] {
				started.Stop()
			}
			return fmt.Errorf("start audio: %w", err)
		}
	}
	c := &soundCheck{sources: sources, stop: make(chan struct{}), done: make(chan struct{})}
	r.check = c
	go func() {
		defer close(c.done)
		ticker := time.NewTicker(levelEvery)
		defer ticker.Stop()
		var peaks []float32
		for {
			select {
			case <-c.stop:
				return
			case chunk := <-in:
				peaks = append(peaks, loudness(chunk))
			case <-ticker.C:
				if len(peaks) > 0 {
					r.emit(EventLevel, LevelEvent{Level: peaks[len(peaks)-1], Peaks: peaks})
					peaks = nil
				}
			}
		}
	}()
	return nil
}

// StopCheck ends the sound check, if there is one.
func (r *Recorder) StopCheck() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.stopCheck()
}

// stopCheck is for callers that already hold r.mu. Locking it twice would wait
// forever.
func (r *Recorder) stopCheck() {
	c := r.check
	if c == nil {
		return
	}
	r.check = nil
	for _, s := range c.sources {
		s.Stop()
	}
	close(c.stop)
	<-c.done
}

// loudness of a piece of audio, from 0 to 1. Speech is quiet as a number, so
// it is made larger.
func loudness(chunk []float32) float32 { return min(asr.RMS(chunk)*6.5, 1) }
