// Package recorder runs live transcription: it listens to audio sources,
// shows a Live draft while someone speaks, and commits Segments when their
// sentence is finished. Package segmenter decides when that is.
//
// The shape of a recording, as a timeline:
//
//	speech ──► every ~0.9 s: transcribe the open line ──► "transcript-draft"
//	a sentence turns out to be finished ──► save ──► "transcript-committed"
//	stop ──► commit what is left ──► save the audio file ──► "recording-stopped"
package recorder

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"sync"
	"time"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/segmenter"
	"github.com/joeypaak/sokgi/internal/store"
)

// Event names, as the frontend listens for them.
const (
	EventDraft     = "transcript-draft"
	EventCommitted = "transcript-committed"
	EventLevel     = "recording-level"
	EventStopped   = "recording-stopped"
)

// DraftEvent carries the Live draft. Empty Text clears it.
type DraftEvent struct {
	SessionID    string  `json:"sessionId"`
	TimestampSec float64 `json:"timestampSec"`
	Text         string  `json:"text"`
}

// CommittedEvent carries Segments that were just saved, and the Live draft
// that is left. One event for both, so the screen changes only once.
type CommittedEvent struct {
	SessionID   string          `json:"sessionId"`
	Segments    []store.Segment `json:"segments"`
	DurationSec float64         `json:"durationSec"`
	Draft       DraftEvent      `json:"draft"`
}

// LevelEvent reports input loudness (0..1) about every 85 ms, plus a few
// recent loudness values so the UI can draw a waveform.
type LevelEvent struct {
	SessionID  string    `json:"sessionId"`
	Level      float32   `json:"level"`
	Peaks      []float32 `json:"peaks"`
	ElapsedSec float64   `json:"elapsedSec"`
}

// StoppedEvent is always the last event of a recording.
type StoppedEvent struct {
	SessionID   string  `json:"sessionId"`
	AudioPath   *string `json:"audioPath"`
	AudioFormat *string `json:"audioFormat"`
	DurationSec float64 `json:"durationSec"`
}

// Status answers "is anything recording?"
type Status struct {
	IsRecording bool    `json:"isRecording"`
	SessionID   *string `json:"sessionId"`
	ElapsedSec  float64 `json:"elapsedSec"`
}

// Source is somewhere audio comes from: a microphone, system audio, or a
// fake in tests. Start begins sending 16 kHz mono chunks to out.
type Source interface {
	Start(out chan<- []float32) error
	Stop()
}

// Store is the part of store.Store the recorder uses. Declaring it here
// ("accept interfaces") keeps the recorder easy to test.
type Store interface {
	AppendSegments(sessionID string, segs []store.Segment, durationSec float64) error
	SetAudio(id string, path, format *string, durationSec float64) error
}

// Params describe one recording.
type Params struct {
	SessionID       string
	Sources         []Source
	Engine          asr.Transcriber
	VAD             *asr.VAD
	Req             asr.Request
	Format          audio.Format
	AudioDir        string
	ExistingAudio   string  // Audio already saved for this Session, to continue it.
	InitialDuration float64 // Seconds already recorded in this Session.
}

// Tunables, named so the timeline above can be read in code.
const (
	tick       = 40 * time.Millisecond
	levelEvery = 85 * time.Millisecond
	draftEvery = 900 * time.Millisecond
)

// Recorder runs at most one recording at a time.
type Recorder struct {
	store Store
	emit  func(name string, data any)

	mu     sync.Mutex
	active *recording
}

type recording struct {
	sessionID string
	started   time.Time
	initial   float64
	sources   []Source
	stop      context.CancelFunc
	done      chan struct{}
}

// New makes a Recorder that saves to s and reports events through emit.
func New(s Store, emit func(name string, data any)) *Recorder {
	return &Recorder{store: s, emit: emit}
}

// Status reports the current recording.
func (r *Recorder) Status() Status {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.active == nil {
		return Status{}
	}
	id := r.active.sessionID
	return Status{IsRecording: true, SessionID: &id,
		ElapsedSec: r.active.initial + time.Since(r.active.started).Seconds()}
}

// Start begins recording. It fails if a recording is already running.
func (r *Recorder) Start(p Params) (Status, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.active != nil {
		return Status{}, errors.New("a recording is already running; stop it first")
	}
	if len(p.Sources) == 0 {
		return Status{}, errors.New("no audio source")
	}

	// One channel per source, so "Both" can be mixed sample by sample.
	// The buffer lets a source hand over audio even if the worker is busy
	// transcribing for a moment.
	inputs := make([]chan []float32, len(p.Sources))
	for i, src := range p.Sources {
		inputs[i] = make(chan []float32, 512)
		if err := src.Start(inputs[i]); err != nil {
			for _, started := range p.Sources[:i] {
				started.Stop()
			}
			return Status{}, fmt.Errorf("start audio: %w", err)
		}
	}

	ctx, cancel := context.WithCancel(context.Background())
	rec := &recording{sessionID: p.SessionID, started: time.Now(), initial: p.InitialDuration,
		sources: p.Sources, stop: cancel, done: make(chan struct{})}
	r.active = rec

	// `go` starts the worker as a goroutine: a function that runs at the
	// same time as the rest of the program. It closes rec.done when it ends.
	go func() {
		defer close(rec.done)
		w := worker{r: r, p: p, inputs: inputs, draftEvery: draftEvery,
			lines: segmenter.New(p.Engine, p.VAD, p.Req, p.InitialDuration)}
		w.run(ctx)
	}()

	id := p.SessionID
	return Status{IsRecording: true, SessionID: &id, ElapsedSec: p.InitialDuration}, nil
}

// Stop ends the recording and waits until its audio is saved. It returns
// the Session id, or "" if nothing was recording.
func (r *Recorder) Stop() string {
	r.mu.Lock()
	rec := r.active
	r.active = nil
	r.mu.Unlock()
	if rec == nil {
		return ""
	}
	for _, s := range rec.sources {
		s.Stop()
	}
	rec.stop()
	<-rec.done // Wait for the worker to finish saving.
	return rec.sessionID
}

// worker holds the state of one running recording.
type worker struct {
	r      *Recorder
	p      Params
	inputs []chan []float32

	lines      *segmenter.Segmenter
	full       []float32 // Earlier audio plus everything recorded now, for the saved file.
	newSamples int       // Samples recorded in this run.
	shown      string    // The Live draft on screen.
	lastDraft  time.Time
	draftEvery time.Duration // Longer than the constant when the model is slow.
	lastLevel  time.Time
	peaks      []float32
}

// now is the Session time in seconds: what was recorded before plus this run.
func (w *worker) now() float64 {
	return w.p.InitialDuration + float64(w.newSamples)/audio.SampleRate
}

func (w *worker) run(ctx context.Context) {
	if w.p.ExistingAudio != "" {
		// Continue the Session's earlier audio so the saved file has it all.
		if pcm, err := audio.DecodeAll(w.p.ExistingAudio); err == nil {
			w.full = pcm
		}
	}
	ticker := time.NewTicker(tick)
	defer ticker.Stop()
	for {
		// select waits for whichever happens first: stop, or the next tick.
		select {
		case <-ctx.Done():
			w.process(w.drain()) // Audio that arrived just before stop.
			w.finish()
			return
		case <-ticker.C:
			w.process(w.drain())
		}
	}
}

// drain takes everything waiting in the input channels and mixes it.
func (w *worker) drain() []float32 {
	var mixed []float32
	for _, in := range w.inputs {
		var got []float32
		for done := false; !done; {
			select {
			case chunk := <-in:
				got = append(got, chunk...)
			default: // Nothing more waiting right now.
				done = true
			}
		}
		mixed = audio.Mix(mixed, got)
	}
	return mixed
}

func (w *worker) process(chunk []float32) {
	if len(chunk) == 0 {
		return
	}
	w.full = append(w.full, chunk...)
	w.newSamples += len(chunk)
	now := w.now()

	level := min(asr.RMS(chunk)*6.5, 1)
	w.peaks = append(w.peaks, level)
	if time.Since(w.lastLevel) >= levelEvery {
		w.lastLevel = time.Now()
		w.r.emit(EventLevel, LevelEvent{SessionID: w.p.SessionID, Level: level, Peaks: w.peaks, ElapsedSec: now})
		w.peaks = nil
	}

	// Errors are not shown: the audio is safe, and can be transcribed later.
	finished, _ := w.lines.Push(context.Background(), chunk)
	w.commit(finished)
	if w.lines.Speaking() && time.Since(w.lastDraft) >= w.draftEvery {
		started := time.Now()
		finished, _ := w.lines.Draft(context.Background())
		// A slow model gets pauses, so it doesn't fall behind the speaker.
		w.draftEvery = max(draftEvery, time.Since(started)*2)
		w.lastDraft = started
		w.commit(finished)
	}
	w.showDraft()
}

// draft is what the Live draft should be now.
func (w *worker) draft() DraftEvent {
	text, at := w.lines.Open()
	return DraftEvent{SessionID: w.p.SessionID, TimestampSec: at, Text: text}
}

func (w *worker) showDraft() {
	if d := w.draft(); d.Text != w.shown {
		w.shown = d.Text
		w.r.emit(EventDraft, d)
	}
}

// commit saves finished lines as Segments.
func (w *worker) commit(lines []asr.Chunk) {
	if len(lines) == 0 {
		return
	}
	segs := make([]store.Segment, len(lines))
	for i, l := range lines {
		segs[i] = store.Segment{ID: store.NewID(), TimestampSec: l.StartSec, EndSec: &l.EndSec, Text: l.Text}
	}
	now := w.now()
	if err := w.r.store.AppendSegments(w.p.SessionID, segs, now); err != nil {
		return
	}
	d := w.draft()
	w.shown = d.Text
	w.r.emit(EventCommitted, CommittedEvent{SessionID: w.p.SessionID, Segments: segs, DurationSec: now, Draft: d})
}

func (w *worker) finish() {
	total := w.now()
	finished, _ := w.lines.Finish(context.Background())
	w.commit(finished)
	w.showDraft()
	ev := StoppedEvent{SessionID: w.p.SessionID, DurationSec: total}
	if len(w.full) > 0 {
		format := string(w.p.Format)
		dest := filepath.Join(w.p.AudioDir, w.p.SessionID+"."+format)
		if err := audio.Encode(w.full, w.p.Format, dest); err == nil {
			if err := w.r.store.SetAudio(w.p.SessionID, &dest, &format, total); err == nil {
				ev.AudioPath, ev.AudioFormat = &dest, &format
			}
		}
	}
	w.r.emit(EventStopped, ev)
}
